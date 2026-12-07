import { ostiRecordsClient } from '../../src/client/osti-records-client.js';
import { getOstiRecordTool } from '../../src/tools/get-record.js';
import {
  RECORD_SORT_SPECS,
  searchOstiRecordsTool,
  toRecordParams,
  toUsDate
} from '../../src/tools/search-records.js';
import {
  GetOstiRecordSchema,
  RecordDetailsOutputSchema,
  SearchOstiRecordsSchema,
  SearchRecordsOutputSchema
} from '../../src/types/mcp-tools.types.js';
import { record, records } from '../support/fixtures.js';

const parse = (input: Record<string, unknown>) => SearchOstiRecordsSchema.parse(input);

afterEach(() => jest.restoreAllMocks());

describe('search_osti_records input', () => {
  it('maps tool names to v1 parameters, dates to MM/DD/YYYY and offset to page', () => {
    expect(
      toRecordParams(
        parse({
          keyword: 'fusion',
          sponsorOrg: 'Fusion Energy Sciences',
          researchOrg: 'General Atomics',
          publicationDateFrom: '2025-01-01',
          publicationDateTo: '2025-12-31',
          hasFulltext: true,
          sort: 'newest',
          offset: 40,
          limit: 20
        })
      )
    ).toEqual({
      q: 'fusion',
      title: undefined,
      author: undefined,
      doi: undefined,
      identifier: undefined,
      sponsor_org: 'Fusion Energy Sciences',
      research_org: 'General Atomics',
      subject: undefined,
      publication_date_start: '01/01/2025',
      publication_date_end: '12/31/2025',
      has_fulltext: true,
      sort: 'publication_date desc',
      page: 3,
      rows: 20
    });
  });

  it('sends no sort for relevance and never uses the ignored order parameter', () => {
    expect(RECORD_SORT_SPECS.relevance).toBeUndefined();
    expect(toRecordParams(parse({ keyword: 'x', sort: 'relevance' }))).not.toHaveProperty('order');
    expect(toUsDate(undefined)).toBeUndefined();
  });

  it('requires a criterion, an offset that is a multiple of limit and ordered dates', () => {
    expect(() => parse({})).toThrow('at least one');
    expect(() => parse({ keyword: 'x', offset: 5, limit: 20 })).toThrow('multiple of limit');
    expect(() =>
      parse({ keyword: 'x', publicationDateFrom: '2025-02-01', publicationDateTo: '2025-01-01' })
    ).toThrow('is after');
  });
});

describe('search_osti_records handler', () => {
  it('returns summaries and paging', async () => {
    const spy = jest
      .spyOn(ostiRecordsClient, 'searchRecords')
      .mockResolvedValue({ records: records(), totalResults: 153651 });
    const out = await searchOstiRecordsTool.handler(parse({ keyword: 'fusion', limit: 2 }));
    expect(spy.mock.calls[0][0]).toMatchObject({ q: 'fusion', page: 1, rows: 2 });
    expect(SearchRecordsOutputSchema.parse(out)).toEqual(out);
    expect(out).toMatchObject({ returned: 2, hasMore: true, nextOffset: 2 });
    expect(out.records[0]).not.toHaveProperty('description');
  });
});

describe('search_osti_records paging', () => {
  it('hands out offset + limit as nextOffset even after a short page', async () => {
    jest
      .spyOn(ostiRecordsClient, 'searchRecords')
      .mockResolvedValue({ records: records().slice(0, 1), totalResults: 100 });
    const out = await searchOstiRecordsTool.handler(parse({ keyword: 'x', limit: 2, offset: 4 }));
    expect(out).toMatchObject({ returned: 1, hasMore: true, nextOffset: 6 });
    expect(() => parse({ keyword: 'x', limit: 2, offset: out.nextOffset })).not.toThrow();
  });
});

describe('get_osti_record', () => {
  it('accepts numeric strings and numbers', () => {
    expect(GetOstiRecordSchema.parse({ ostiId: 17258222 }).ostiId).toBe('17258222');
    expect(() => GetOstiRecordSchema.parse({ ostiId: 'abc' })).toThrow('OSTI IDs are numeric');
  });

  it('returns the record, optionally without the abstract', async () => {
    jest.spyOn(ostiRecordsClient, 'getRecord').mockResolvedValue(record());
    const out = await getOstiRecordTool.handler(
      GetOstiRecordSchema.parse({ ostiId: '17258222', includeDescription: false })
    );
    expect(RecordDetailsOutputSchema.parse(out)).toEqual(out);
    expect(out.record).not.toHaveProperty('description');
    expect(out.record.doi).toBe('10.1063/5.0353742');
  });

  it('throws for a missing record', async () => {
    jest.spyOn(ostiRecordsClient, 'getRecord').mockResolvedValue(null);
    await expect(
      getOstiRecordTool.handler(GetOstiRecordSchema.parse({ ostiId: '0' }))
    ).rejects.toThrow('No OSTI.GOV record with OSTI ID 0');
  });
});
