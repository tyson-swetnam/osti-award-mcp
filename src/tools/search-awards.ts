/**
 * MCP tool: search_osti_awards. Searches the OSTI Award DOI Service. Date
 * ranges are applied by a bounded client-side scan, because the API's date
 * parameters are exact-match and q loses the hyphens a range needs.
 */

import {
  SearchAwardsOutputSchema,
  SearchOstiAwardsSchema,
  type SearchAwardsOutput,
  type SearchOstiAwardsInput
} from '../types/mcp-tools.types.js';
import type { AwardSearchParams, OstiAward } from '../types/osti-api.types.js';
import { type DateField, ostiAwardClient, withField } from '../client/osti-award-client.js';
import { toAwardSummary } from '../utils/normalize.js';
import { buildPaging, type Detail, type ToolDefinition } from './shared.js';

type AwardSort = NonNullable<SearchOstiAwardsInput['sort']>;

/** Solr sort per tool sort; every one ends with an osti_id tiebreak so paging is stable */
export const AWARD_SORT_SPECS: Record<AwardSort, string> = {
  relevance: 'score desc, osti_id desc',
  newest: 'date_start desc, osti_id desc',
  oldest: 'date_start asc, osti_id asc',
  endingSoon: 'date_end asc, osti_id asc',
  recentlySubmitted: 'date_award_submitted_last desc, osti_id desc',
  title: 'award_title asc, osti_id asc'
};

/** Words that must all appear in the title, as a Solr clause */
export function titleClause(title: string): string {
  const words = title
    .replace(/-/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/[()]/g, ''))
    .filter(Boolean);
  return `award_title:(${words.join(' AND ')})`;
}

/** Build q from keyword and title (title is not an API parameter: upstream ignores it) */
export function buildQuery(
  input: Pick<SearchOstiAwardsInput, 'keyword' | 'title'>
): string | undefined {
  const parts: string[] = [];
  if (input.keyword) {
    parts.push(input.title ? `(${input.keyword})` : input.keyword);
  }
  if (input.title) {
    parts.push(titleClause(input.title));
  }
  return parts.length > 0 ? parts.join(' AND ') : undefined;
}

export function resolveSort(input: SearchOstiAwardsInput): AwardSort {
  return input.sort ?? (input.keyword || input.title ? 'relevance' : 'newest');
}

/**
 * Ascending date sorts would list undated awards first (Solr sorts missing
 * values first), so these sorts keep only awards that have the date.
 */
export const SORT_REQUIRED_FIELD: Partial<Record<AwardSort, string>> = {
  oldest: 'date_start',
  endingSoon: 'date_end'
};

/** Map tool arguments to GET /search parameters (only names the API honours) */
export function toSearchParams(input: SearchOstiAwardsInput): AwardSearchParams {
  const required = SORT_REQUIRED_FIELD[resolveSort(input)];
  const q = buildQuery(input);
  return {
    q: required ? withField(q, required) : q,
    award_num: input.awardNumber,
    award_doi: input.awardDoi,
    investigator: input.investigator,
    lead_site: input.leadSite,
    sort: AWARD_SORT_SPECS[resolveSort(input)],
    start: input.offset,
    rows: input.limit
  };
}

export function shapeAward(award: OstiAward, detail: Detail): Record<string, unknown> {
  return detail === 'summary' ? toAwardSummary(award) : { ...award };
}

/** Compare two values, missing values always last whatever the direction */
function compare(
  a: string | number | undefined,
  b: string | number | undefined,
  direction: 1 | -1
): number {
  if (a === b) {
    return 0;
  }
  if (a === undefined) {
    return 1;
  }
  if (b === undefined) {
    return -1;
  }
  return (a < b ? -1 : 1) * direction;
}

/** Order scanned matches like the API would for the requested sort */
export function sortAwards(awards: OstiAward[], sort: AwardSort): OstiAward[] {
  const sorted = [...awards];
  const byId = (a: OstiAward, b: OstiAward, direction: 1 | -1) => (a.ostiId - b.ostiId) * direction;
  switch (sort) {
    case 'newest':
      return sorted.sort((a, b) => compare(a.startDate, b.startDate, -1) || byId(a, b, -1));
    case 'oldest':
      return sorted.sort((a, b) => compare(a.startDate, b.startDate, 1) || byId(a, b, 1));
    case 'endingSoon':
      return sorted.sort((a, b) => compare(a.endDate, b.endDate, 1) || byId(a, b, 1));
    case 'recentlySubmitted':
      return sorted.sort((a, b) => compare(a.lastSubmitted, b.lastSubmitted, -1) || byId(a, b, -1));
    case 'title':
      return sorted.sort(
        (a, b) => compare(a.title?.toLowerCase(), b.title?.toLowerCase(), 1) || byId(a, b, 1)
      );
    default:
      // relevance: keep scan order (date order); the scan can't rank by score
      return sorted;
  }
}

async function searchWithDates(
  input: SearchOstiAwardsInput,
  field: DateField,
  from: string | undefined,
  to: string | undefined,
  signal: AbortSignal | undefined
): Promise<SearchAwardsOutput> {
  const sort = resolveSort(input);
  const scan = await ostiAwardClient.scanByDate(toSearchParams(input), { field, from, to, signal });
  const matches = sortAwards(scan.awards, sort);
  const page = matches.slice(input.offset, input.offset + input.limit);
  const paging = buildPaging({
    totalResults: matches.length,
    offset: input.offset,
    limit: input.limit,
    returned: page.length,
    noun: 'awards',
    partial: !scan.complete
  });
  const note = scan.complete
    ? `Date filter applied on the client: examined ${scan.scanned} of ${scan.baseTotal} dated awards matching the other criteria; the result is complete.`
    : `Date filter applied on the client: stopped after examining ${scan.scanned} of ${scan.baseTotal} dated awards, so more matches may exist. Narrow the search (keyword, leadSite, investigator) for a complete result.`;
  return {
    awards: page.map((a) => shapeAward(a, input.detail)),
    ...paging,
    hint: `${paging.hint} ${note}`,
    dateScan: { field, scanned: scan.scanned, complete: scan.complete, note }
  };
}

export const searchOstiAwardsTool: ToolDefinition<
  typeof SearchOstiAwardsSchema,
  typeof SearchAwardsOutputSchema
> = {
  name: 'search_osti_awards',
  title: 'Search OSTI Awards',
  description:
    'Search DOE awards registered with DOIs in the OSTI Award DOI Service (user-facility allocations, lab and program awards) ' +
    'by keyword, title words, award number, award DOI, investigator, lead site, and start or end date range. ' +
    'Returns up to 25 compact awards per call (limit up to 100); page with offset/nextOffset. ' +
    'Search results carry no affiliations or related identifiers: call get_osti_award for the full record.',
  inputSchema: SearchOstiAwardsSchema,
  outputSchema: SearchAwardsOutputSchema,
  handler: async (input, ctx) => {
    if (input.startDateFrom || input.startDateTo) {
      return searchWithDates(
        input,
        'startDate',
        input.startDateFrom,
        input.startDateTo,
        ctx?.signal
      );
    }
    if (input.endDateFrom || input.endDateTo) {
      return searchWithDates(input, 'endDate', input.endDateFrom, input.endDateTo, ctx?.signal);
    }
    const result = await ostiAwardClient.search(toSearchParams(input), { signal: ctx?.signal });
    const paging = buildPaging({
      totalResults: result.totalResults,
      offset: input.offset,
      limit: input.limit,
      returned: result.awards.length,
      noun: 'awards'
    });
    const sort = resolveSort(input);
    const note = SORT_REQUIRED_FIELD[sort]
      ? ` Sorting by ${sort === 'oldest' ? 'start' : 'end'} date leaves out awards without one.`
      : '';
    return {
      awards: result.awards.map((a) => shapeAward(a, input.detail)),
      ...paging,
      hint: `${paging.hint}${note}`
    };
  }
};
