/**
 * MCP tool: search_osti_records. Searches OSTI.GOV (v1 records API) for
 * DOE-funded journal articles, reports, datasets and software.
 */

import {
  SearchOstiRecordsSchema,
  SearchRecordsOutputSchema,
  type SearchOstiRecordsInput
} from '../types/mcp-tools.types.js';
import type { OstiRecord, RecordSearchParams } from '../types/osti-api.types.js';
import { ostiRecordsClient } from '../client/osti-records-client.js';
import { toRecordSummary } from '../utils/normalize.js';
import { buildPaging, type Detail, type ToolDefinition } from './shared.js';

/**
 * The v1 API only honours sort as "<field> <direction>" for publication_date
 * and entry_date (verified 2026-12-06); other values and the documented order
 * parameter are silently ignored, leaving relevance order.
 */
export const RECORD_SORT_SPECS: Record<
  NonNullable<SearchOstiRecordsInput['sort']>,
  string | undefined
> = {
  relevance: undefined,
  newest: 'publication_date desc',
  oldest: 'publication_date asc',
  recentlyAdded: 'entry_date desc'
};

/** YYYY-MM-DD to the MM/DD/YYYY the v1 API requires (ISO dates are HTTP 500) */
export function toUsDate(date: string | undefined): string | undefined {
  if (!date) {
    return undefined;
  }
  const [y, m, d] = date.split('-');
  return `${m}/${d}/${y}`;
}

export function toRecordParams(input: SearchOstiRecordsInput): RecordSearchParams {
  return {
    q: input.keyword,
    title: input.title,
    author: input.author,
    doi: input.doi,
    identifier: input.identifier,
    sponsor_org: input.sponsorOrg,
    research_org: input.researchOrg,
    subject: input.subject,
    publication_date_start: toUsDate(input.publicationDateFrom),
    publication_date_end: toUsDate(input.publicationDateTo),
    has_fulltext: input.hasFulltext,
    sort: input.sort ? RECORD_SORT_SPECS[input.sort] : undefined,
    page: Math.floor(input.offset / input.limit) + 1,
    rows: input.limit
  };
}

export function shapeRecord(record: OstiRecord, detail: Detail): Record<string, unknown> {
  return detail === 'summary' ? toRecordSummary(record) : { ...record };
}

export const searchOstiRecordsTool: ToolDefinition<
  typeof SearchOstiRecordsSchema,
  typeof SearchRecordsOutputSchema
> = {
  name: 'search_osti_records',
  title: 'Search OSTI.GOV Records',
  description:
    'Search OSTI.GOV for DOE-funded research outputs (journal articles, technical reports, datasets, software, conference papers) ' +
    'by keyword, title, author, DOI, identifier (e.g. DOE contract number), sponsoring or research organization, subject and publication date range. ' +
    'Returns up to 20 compact records per call (limit up to 100); page with offset/nextOffset (offset must be a multiple of limit).',
  inputSchema: SearchOstiRecordsSchema,
  outputSchema: SearchRecordsOutputSchema,
  handler: async (input, ctx) => {
    const result = await ostiRecordsClient.searchRecords(toRecordParams(input), {
      signal: ctx?.signal
    });
    return {
      records: result.records.map((r) => shapeRecord(r, input.detail)),
      ...buildPaging({
        totalResults: result.totalResults,
        offset: input.offset,
        limit: input.limit,
        returned: result.records.length,
        noun: 'records',
        pageBased: true
      })
    };
  }
};
