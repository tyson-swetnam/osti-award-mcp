/**
 * Input and output schemas for the MCP tools. The SDK validates arguments
 * against the input schemas (applying defaults) before a handler runs, and
 * validates structuredContent against the output schemas.
 */

import { z } from 'zod';
import { VOCABULARIES } from './osti-api.types.js';

// ---------------------------------------------------------------------------
// Shared input pieces
// ---------------------------------------------------------------------------

const text = (description: string) => z.string().trim().min(1).optional().describe(description);

/** Calendar date, rejected up front so a typo can't silently widen a search */
const isoDate = (description: string) =>
  z.iso
    .date('Invalid date: expected YYYY-MM-DD')
    .optional()
    .describe(`${description} (YYYY-MM-DD)`);

const detail = z
  .enum(['summary', 'full'])
  .optional()
  .default('summary')
  .describe(
    'summary (default): compact records. full: complete records with descriptions, about 1-3 KB each, so lower limit'
  );

const offset = z
  .number()
  .int()
  .min(0)
  .optional()
  .default(0)
  .describe('0-based record offset for paging (use nextOffset from the previous result)');

const limit = (max: number, fallback: number) =>
  z
    .number()
    .int()
    .min(1)
    .max(max)
    .optional()
    .default(fallback)
    .describe(`Results per page (1-${max}, default ${fallback})`);

/** Accept a bare DOI or a doi.org URL */
const doi = (description: string) =>
  z
    .string()
    .trim()
    .min(1)
    .transform((v) => v.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:)/i, ''))
    .optional()
    .describe(description);

/**
 * Catch keyword syntax Solr rejects with an opaque 400: unbalanced double
 * quotes or parentheses.
 */
function checkSyntax(value: string | undefined, path: string, ctx: z.RefinementCtx): void {
  if (!value) {
    return;
  }
  if ((value.split('"').length - 1) % 2 === 1) {
    ctx.addIssue({
      code: 'custom',
      path: [path],
      message: `${path} has an unmatched double quote`
    });
  }
  let depth = 0;
  for (const char of value) {
    depth += char === '(' ? 1 : char === ')' ? -1 : 0;
    if (depth < 0) {
      break;
    }
  }
  if (depth !== 0) {
    ctx.addIssue({ code: 'custom', path: [path], message: `${path} has unbalanced parentheses` });
  }
}

function checkRange(
  input: Record<string, unknown>,
  fromKey: string,
  toKey: string,
  ctx: z.RefinementCtx
): void {
  const from = input[fromKey];
  const to = input[toKey];
  if (typeof from === 'string' && typeof to === 'string' && from > to) {
    ctx.addIssue({
      code: 'custom',
      path: [toKey],
      message: `${fromKey} (${from}) is after ${toKey} (${to})`
    });
  }
}

function requireOne(
  input: Record<string, unknown>,
  keys: readonly string[],
  ctx: z.RefinementCtx
): void {
  if (!keys.some((k) => input[k] !== undefined)) {
    ctx.addIssue({
      code: 'custom',
      message: `Give at least one search criterion: ${keys.join(', ')}`
    });
  }
}

// ---------------------------------------------------------------------------
// Award DOI Service tools
// ---------------------------------------------------------------------------

export const AWARD_SORTS = [
  'relevance',
  'newest',
  'oldest',
  'endingSoon',
  'recentlySubmitted',
  'title'
] as const;

const AWARD_CRITERIA = [
  'keyword',
  'title',
  'awardNumber',
  'awardDoi',
  'investigator',
  'leadSite',
  'startDateFrom',
  'startDateTo',
  'endDateFrom',
  'endDateTo'
] as const;

export const SearchOstiAwardsSchema = z
  .object({
    keyword: text(
      'Words to match anywhere in the award (any word matches; join with uppercase AND to require all; one "quoted phrase" matches exactly). Solr field syntax also works, e.g. award_description:plasma. Hyphens are treated as spaces.'
    ),
    title: text('Words that must all appear in the award title'),
    awardNumber: text('Site award number, exact (e.g. FUS166.OLCF or 2024-21-04)'),
    awardDoi: doi('Award DOI, exact (e.g. 10.46936/INCITE/60012460); a doi.org URL also works'),
    investigator: text(
      'Investigator name or name fragment (matched anywhere in the full name, e.g. a last name)'
    ),
    leadSite: text(
      'Lead site code, exact and case-sensitive (e.g. EMSL, JGI, ANL-APS, ASCRINCITE); list_osti_vocabularies {vocabulary:"sites"} lists them'
    ),
    startDateFrom: isoDate('Award start date on or after'),
    startDateTo: isoDate('Award start date on or before'),
    endDateFrom: isoDate('Award end date on or after'),
    endDateTo: isoDate('Award end date on or before'),
    sort: z
      .enum(AWARD_SORTS)
      .optional()
      .describe(
        'relevance (default with keyword/title), newest start date (default otherwise), oldest, endingSoon (earliest end date first), recentlySubmitted, title. oldest and endingSoon leave out awards without that date'
      ),
    detail,
    offset,
    limit: limit(100, 25)
  })
  .superRefine((input, ctx) => {
    requireOne(input, AWARD_CRITERIA, ctx);
    checkSyntax(input.keyword, 'keyword', ctx);
    checkSyntax(input.title, 'title', ctx);
    checkRange(input, 'startDateFrom', 'startDateTo', ctx);
    checkRange(input, 'endDateFrom', 'endDateTo', ctx);
    const startRange = input.startDateFrom !== undefined || input.startDateTo !== undefined;
    const endRange = input.endDateFrom !== undefined || input.endDateTo !== undefined;
    if (startRange && endRange) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDateFrom'],
        message: 'Filter on start dates or end dates, not both in one search'
      });
    }
  });

export const GetOstiAwardSchema = z
  .object({
    ostiId: z.number().int().positive().optional().describe('OSTI ID of the award (e.g. 60012460)'),
    doi: doi('Award DOI (e.g. 10.46936/INCITE/60012460); give this or ostiId'),
    includeDescription: z
      .boolean()
      .optional()
      .default(true)
      .describe('Include the award description'),
    resolveRelated: z
      .boolean()
      .optional()
      .default(false)
      .describe('Best effort: look up related identifiers of type doi in OSTI.GOV (at most 10)')
  })
  .superRefine((input, ctx) => {
    if ((input.ostiId === undefined) === (input.doi === undefined)) {
      ctx.addIssue({ code: 'custom', message: 'Give exactly one of ostiId or doi' });
    }
  });

export const ListVocabularySchema = z.object({
  vocabulary: z
    .enum(VOCABULARIES)
    .describe(
      'sites (lead site codes for leadSite), funding-types, roles (investigator roles), relation-types, identifier-types, countries'
    )
});

export const LookupAwardByNumberSchema = z.object({
  awardNumber: z.string().trim().min(1).describe('Site award number, exact'),
  leadSite: z
    .string()
    .trim()
    .min(1)
    .describe("Lead site code (required: the API would otherwise use the API key owner's site)")
});

export const LookupOrganizationSchema = z.object({
  query: z.string().trim().min(2).describe('ROR ID (or fragment) or organization name fragment'),
  by: z
    .enum(['name', 'ror'])
    .optional()
    .default('name')
    .describe('name (default): match organization names; ror: match ROR IDs')
});

// ---------------------------------------------------------------------------
// OSTI.GOV records tools
// ---------------------------------------------------------------------------

export const RECORD_SORTS = ['relevance', 'newest', 'oldest', 'recentlyAdded'] as const;

const RECORD_CRITERIA = [
  'keyword',
  'title',
  'author',
  'doi',
  'identifier',
  'sponsorOrg',
  'researchOrg',
  'subject',
  'publicationDateFrom',
  'publicationDateTo'
] as const;

export const SearchOstiRecordsSchema = z
  .object({
    keyword: text('Full-text search terms (q)'),
    title: text('Words in the title'),
    author: text('Author name (e.g. "Howard" or "Howard, N. T.")'),
    doi: doi('DOI of the record'),
    identifier: text(
      'Report, contract or other identifier number, e.g. a DOE contract number such as SC0014264'
    ),
    sponsorOrg: text(
      'Sponsoring organization, e.g. "Fusion Energy Sciences" or "USDOE Office of Science"'
    ),
    researchOrg: text('Research organization, e.g. "Oak Ridge National Laboratory"'),
    subject: text('Subject term'),
    publicationDateFrom: isoDate('Published on or after'),
    publicationDateTo: isoDate('Published on or before'),
    hasFulltext: z
      .boolean()
      .optional()
      .describe('Only records with (true) or without (false) full text'),
    sort: z
      .enum(RECORD_SORTS)
      .optional()
      .describe(
        'relevance (default), newest or oldest publication date, recentlyAdded to OSTI.GOV'
      ),
    detail,
    offset: offset.describe(
      '0-based record offset; must be a multiple of limit because the API pages by page number (use nextOffset)'
    ),
    limit: limit(100, 20)
  })
  .superRefine((input, ctx) => {
    requireOne(input, RECORD_CRITERIA, ctx);
    checkRange(input, 'publicationDateFrom', 'publicationDateTo', ctx);
    if (input.offset % input.limit !== 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['offset'],
        message: `offset (${input.offset}) must be a multiple of limit (${input.limit}); the OSTI.GOV API pages by page number`
      });
    }
  });

export const GetOstiRecordSchema = z.object({
  ostiId: z
    .union([z.number().int().positive(), z.string().trim().regex(/^\d+$/, 'OSTI IDs are numeric')])
    .transform(String)
    .describe('OSTI ID of the publication, report or dataset (e.g. 17258222)'),
  includeDescription: z.boolean().optional().default(true).describe('Include the abstract')
});

export type SearchOstiAwardsInput = z.output<typeof SearchOstiAwardsSchema>;
export type GetOstiAwardInput = z.output<typeof GetOstiAwardSchema>;
export type ListVocabularyInput = z.output<typeof ListVocabularySchema>;
export type LookupAwardByNumberInput = z.output<typeof LookupAwardByNumberSchema>;
export type LookupOrganizationInput = z.output<typeof LookupOrganizationSchema>;
export type SearchOstiRecordsInput = z.output<typeof SearchOstiRecordsSchema>;
export type GetOstiRecordInput = z.output<typeof GetOstiRecordSchema>;

// ---------------------------------------------------------------------------
// Output schemas. Loose on purpose: the client validates structuredContent
// against these, so a strict schema would turn upstream drift into errors.
// ---------------------------------------------------------------------------

export const AwardRecordSchema = z
  .looseObject({
    ostiId: z.number().optional(),
    awardNumber: z.string().optional(),
    leadSite: z.string().optional(),
    doi: z.string().optional(),
    title: z.string().optional(),
    startDate: z.string().optional().describe('YYYY-MM-DD'),
    endDate: z.string().optional().describe('YYYY-MM-DD'),
    fundingType: z.string().optional(),
    funders: z.array(z.unknown()).optional(),
    investigators: z.array(z.unknown()).optional(),
    description: z.string().optional()
  })
  .describe('OSTI award record');

export const OstiRecordSchema = z
  .looseObject({
    ostiId: z.string().optional(),
    title: z.string().optional(),
    productType: z.string().optional(),
    authors: z.array(z.unknown()).optional(),
    publicationDate: z.string().optional().describe('YYYY-MM-DD'),
    doi: z.string().optional(),
    citationUrl: z.string().optional()
  })
  .describe('OSTI.GOV record (journal article, report, dataset, software, ...)');

const paging = {
  totalResults: z.number().int().describe('Total matches (a lower bound when complete is false)'),
  offset: z.number().int(),
  limit: z.number().int(),
  returned: z.number().int(),
  hasMore: z.boolean(),
  nextOffset: z.number().int().optional().describe('Pass as offset to get the next page'),
  hint: z.string().optional().describe('One-line paging guidance for this result')
};

const DateScanSchema = z
  .object({
    field: z.enum(['startDate', 'endDate']),
    scanned: z.number().int().describe('Awards examined on the client'),
    complete: z
      .boolean()
      .describe('False when the scan stopped at its cap before reaching the date bound'),
    note: z.string().optional()
  })
  .describe('Present when date filters were applied by scanning on the client');

export const SearchAwardsOutputSchema = z.object({
  awards: z.array(AwardRecordSchema),
  ...paging,
  dateScan: DateScanSchema.optional()
});

export const AwardDetailsOutputSchema = z.object({
  award: AwardRecordSchema,
  relatedRecords: z
    .array(
      z.looseObject({
        identifier: z.string(),
        type: z.string().optional(),
        relation: z.string().optional(),
        record: OstiRecordSchema.optional(),
        error: z.string().optional()
      })
    )
    .optional()
    .describe('OSTI.GOV records found for related identifiers (resolveRelated only)'),
  notes: z.array(z.string()).optional()
});

export const VocabularyOutputSchema = z.object({
  vocabulary: z.string(),
  count: z.number().int(),
  entries: z.array(z.looseObject({ code: z.string(), description: z.string().optional() }))
});

export const OrganizationOutputSchema = z.object({
  query: z.string(),
  by: z.string(),
  count: z.number().int(),
  organizations: z.array(
    z.looseObject({
      rorId: z.string().optional(),
      name: z.string().optional(),
      countryCode: z.string().optional()
    })
  )
});

export const SearchRecordsOutputSchema = z.object({
  records: z.array(OstiRecordSchema),
  ...paging
});

export const RecordDetailsOutputSchema = z.object({
  record: OstiRecordSchema
});

export type SearchAwardsOutput = z.output<typeof SearchAwardsOutputSchema>;
export type SearchRecordsOutput = z.output<typeof SearchRecordsOutputSchema>;
export type AwardDetailsOutput = z.output<typeof AwardDetailsOutputSchema>;
