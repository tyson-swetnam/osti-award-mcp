import { ostiAwardClient } from '../../src/client/osti-award-client.js';
import {
  AWARD_SORT_SPECS,
  buildQuery,
  searchOstiAwardsTool,
  sortAwards,
  titleClause,
  toSearchParams
} from '../../src/tools/search-awards.js';
import {
  SearchAwardsOutputSchema,
  SearchOstiAwardsSchema
} from '../../src/types/mcp-tools.types.js';
import { AWARD_SEARCH_PARAM_NAMES, type OstiAward } from '../../src/types/osti-api.types.js';
import { searchAwards } from '../support/fixtures.js';

const parse = (input: Record<string, unknown>) => SearchOstiAwardsSchema.parse(input);

afterEach(() => jest.restoreAllMocks());

describe('toSearchParams', () => {
  it('sends only parameter names the API honours (never title, fq or fl)', () => {
    const params = toSearchParams(
      parse({
        keyword: 'fusion',
        title: 'plasma edge',
        awardNumber: 'A-1',
        awardDoi: 'https://doi.org/10.46936/X/1',
        investigator: 'Merzari',
        leadSite: 'EMSL',
        sort: 'newest'
      })
    );
    for (const key of Object.keys(params)) {
      expect(AWARD_SEARCH_PARAM_NAMES).toContain(key);
    }
    expect(params).toEqual({
      q: '(fusion) AND award_title:(plasma AND edge)',
      award_num: 'A-1',
      award_doi: '10.46936/X/1',
      investigator: 'Merzari',
      lead_site: 'EMSL',
      sort: 'date_start desc, osti_id desc',
      start: 0,
      rows: 25
    });
  });

  it('defaults to relevance with text and to newest without', () => {
    expect(toSearchParams(parse({ keyword: 'x' })).sort).toBe(AWARD_SORT_SPECS.relevance);
    expect(toSearchParams(parse({ leadSite: 'JGI' })).sort).toBe(AWARD_SORT_SPECS.newest);
  });

  it('keeps only dated awards for the ascending date sorts and says so', async () => {
    expect(toSearchParams(parse({ leadSite: 'JGI', sort: 'endingSoon' })).q).toBe(
      'date_end:[* TO *]'
    );
    expect(toSearchParams(parse({ keyword: 'fusion', sort: 'oldest' })).q).toBe(
      '(fusion) AND date_start:[* TO *]'
    );
    expect(toSearchParams(parse({ keyword: 'fusion', sort: 'title' })).q).toBe('fusion');
    jest.spyOn(ostiAwardClient, 'search').mockResolvedValue({ awards: [], totalResults: 0 });
    const out = await searchOstiAwardsTool.handler(parse({ leadSite: 'JGI', sort: 'endingSoon' }));
    expect(out.hint).toContain('leaves out awards without one');
  });

  it('gives every sort an osti_id tiebreak', () => {
    for (const spec of Object.values(AWARD_SORT_SPECS)) {
      expect(spec).toMatch(/, osti_id (asc|desc)$/);
    }
  });
});

describe('query building', () => {
  it('builds a title clause requiring every word, without hyphens or parentheses', () => {
    expect(titleClause('self-assembly (in) soils')).toBe(
      'award_title:(self AND assembly AND in AND soils)'
    );
  });

  it('passes keyword through alone', () => {
    expect(buildQuery({ keyword: '"fusion energy"' })).toBe('"fusion energy"');
    expect(buildQuery({})).toBeUndefined();
  });
});

describe('SearchOstiAwardsSchema', () => {
  it('requires at least one criterion', () => {
    expect(() => parse({})).toThrow('Give at least one search criterion');
  });

  it('rejects bad dates, reversed ranges and mixed date fields', () => {
    expect(() => parse({ startDateFrom: '2025-13-01' })).toThrow('expected YYYY-MM-DD');
    expect(() => parse({ startDateFrom: '2025-02-01', startDateTo: '2025-01-01' })).toThrow(
      'is after startDateTo'
    );
    expect(() => parse({ startDateFrom: '2025-01-01', endDateTo: '2026-01-01' })).toThrow(
      'not both'
    );
  });

  it('rejects unbalanced quotes and parentheses', () => {
    expect(() => parse({ keyword: '"fusion' })).toThrow('unmatched double quote');
    expect(() => parse({ keyword: '(a OR b' })).toThrow('unbalanced parentheses');
  });

  it('caps limit at 100 and applies defaults', () => {
    expect(() => parse({ keyword: 'x', limit: 101 })).toThrow();
    expect(parse({ keyword: 'x' })).toMatchObject({ offset: 0, limit: 25, detail: 'summary' });
  });
});

describe('sortAwards', () => {
  const a = (ostiId: number, startDate?: string, title?: string): OstiAward => ({
    ostiId,
    startDate,
    title
  });

  it('sorts newest first with missing dates last and an id tiebreak', () => {
    const sorted = sortAwards(
      [a(1, '2024-01-01'), a(2), a(3, '2025-01-01'), a(4, '2025-01-01')],
      'newest'
    );
    expect(sorted.map((x) => x.ostiId)).toEqual([4, 3, 1, 2]);
  });

  it('sorts by title case-insensitively', () => {
    const sorted = sortAwards([a(1, undefined, 'beta'), a(2, undefined, 'Alpha')], 'title');
    expect(sorted.map((x) => x.ostiId)).toEqual([2, 1]);
  });
});

describe('search_osti_awards handler', () => {
  it('pages a plain search and returns summaries', async () => {
    const awards = searchAwards();
    jest.spyOn(ostiAwardClient, 'search').mockResolvedValue({ awards, totalResults: 195 });

    const out = await searchOstiAwardsTool.handler(parse({ keyword: 'fusion', limit: 3 }));

    expect(SearchAwardsOutputSchema.parse(out)).toEqual(out);
    expect(out).toMatchObject({ totalResults: 195, returned: 3, hasMore: true, nextOffset: 3 });
    expect(out.awards[0]).not.toHaveProperty('description');
    expect(out.awards[0].investigators).toEqual(['Elia Merzari']);
    expect(out.dateScan).toBeUndefined();
  });

  it('returns full records on request', async () => {
    jest
      .spyOn(ostiAwardClient, 'search')
      .mockResolvedValue({ awards: searchAwards(), totalResults: 3 });
    const out = await searchOstiAwardsTool.handler(parse({ keyword: 'fusion', detail: 'full' }));
    expect(out.awards[0].description).toBeDefined();
    expect(out.hasMore).toBe(false);
  });

  it('applies a date range by scanning and pages the matches locally', async () => {
    const matches: OstiAward[] = Array.from({ length: 30 }, (_, i) => ({
      ostiId: 100 + i,
      startDate: `2025-01-${String(i + 1).padStart(2, '0')}`
    }));
    const scan = jest
      .spyOn(ostiAwardClient, 'scanByDate')
      .mockResolvedValue({ awards: matches, baseTotal: 500, scanned: 31, complete: true });

    const out = await searchOstiAwardsTool.handler(
      parse({ leadSite: 'EMSL', startDateFrom: '2025-01-01', offset: 25, limit: 25 })
    );

    expect(scan.mock.calls[0][1]).toMatchObject({ field: 'startDate', from: '2025-01-01' });
    expect(scan.mock.calls[0][0]).toMatchObject({ lead_site: 'EMSL' });
    expect(out).toMatchObject({ totalResults: 30, returned: 5, offset: 25, hasMore: false });
    // newest first by default
    expect(out.awards[0].ostiId).toBe(104);
    expect(out.dateScan).toMatchObject({ field: 'startDate', scanned: 31, complete: true });
    expect(out.hint).toContain('the result is complete');
  });

  it('flags an incomplete scan as a lower bound', async () => {
    jest.spyOn(ostiAwardClient, 'scanByDate').mockResolvedValue({
      awards: [{ ostiId: 1, endDate: '2030-01-01' }],
      baseTotal: 18000,
      scanned: 3000,
      complete: false
    });
    const out = await searchOstiAwardsTool.handler(parse({ endDateTo: '2031-01-01' }));
    expect(out.dateScan?.complete).toBe(false);
    expect(out.hint).toContain('at least 1');
    expect(out.hint).toContain('more matches may exist');
  });
});
