/**
 * Live tests of the OSTI clients against the real APIs. Each filter must
 * narrow an unfiltered baseline, and every returned record must satisfy the
 * filter; no test asserts an exact count, because the data keeps growing.
 *
 * Skipped unless OSTI_LIVE=1 (npm run test:live).
 */

import { OstiAwardClient } from '../../src/client/osti-award-client.js';
import { OstiRecordsClient } from '../../src/client/osti-records-client.js';
import { toSearchParams } from '../../src/tools/search-awards.js';
import { SearchOstiAwardsSchema } from '../../src/types/mcp-tools.types.js';

const live = process.env.OSTI_LIVE === '1' ? describe : describe.skip;
const hasKey = Boolean(process.env.OSTI_API_KEY?.trim());

const awards = new OstiAwardClient({
  cacheTtlMs: 0,
  timeout: 60000,
  apiKey: process.env.OSTI_API_KEY
});
const records = new OstiRecordsClient({ timeout: 60000 });
const params = (input: Record<string, unknown>) =>
  toSearchParams(SearchOstiAwardsSchema.parse(input));

live('Award DOI Service (live)', () => {
  let baseline = 0;

  beforeAll(async () => {
    baseline = (await awards.search({ q: '*', rows: 0 })).totalResults;
  });

  it('has a large baseline', () => {
    expect(baseline).toBeGreaterThan(10000);
  });

  it('keyword narrows the baseline and title requires every word', async () => {
    const keyword = await awards.search(params({ keyword: 'fusion', limit: 5 }));
    expect(keyword.totalResults).toBeGreaterThan(0);
    expect(keyword.totalResults).toBeLessThan(baseline);

    const title = await awards.search(params({ title: 'fusion energy', limit: 20 }));
    expect(title.totalResults).toBeGreaterThan(0);
    expect(title.totalResults).toBeLessThan(keyword.totalResults);
    for (const award of title.awards) {
      expect(award.title?.toLowerCase()).toMatch(/fusion/);
      expect(award.title?.toLowerCase()).toMatch(/energ/);
    }
  });

  it('hyphenated keywords still match (hyphens sent as spaces)', async () => {
    const result = await awards.search(params({ keyword: 'self-assembly', limit: 1 }));
    expect(result.totalResults).toBeGreaterThan(0);
  });

  it('leadSite, investigator, awardNumber and awardDoi filter exactly', async () => {
    const site = await awards.search(params({ leadSite: 'ASCRINCITE', limit: 50 }));
    expect(site.totalResults).toBeLessThan(baseline);
    expect(site.awards.every((a) => a.leadSite === 'ASCRINCITE')).toBe(true);

    const person = await awards.search(params({ investigator: 'Merzari', limit: 10 }));
    expect(person.totalResults).toBeGreaterThan(0);
    expect(person.awards.every((a) => a.investigators?.some((i) => /merzari/i.test(i.name)))).toBe(
      true
    );

    const number = await awards.search(params({ awardNumber: 'FUS166.OLCF' }));
    expect(number.awards.map((a) => a.awardNumber)).toContain('FUS166.OLCF');

    const doi = await awards.search(params({ awardDoi: '10.46936/INCITE/60012460' }));
    expect(doi.awards.map((a) => a.ostiId)).toEqual([60012460]);
  });

  it('every documented sort is accepted, with a stable osti_id tiebreak', async () => {
    for (const sort of [
      'relevance',
      'newest',
      'oldest',
      'endingSoon',
      'recentlySubmitted',
      'title'
    ]) {
      const result = await awards.search(params({ keyword: 'fusion', sort, limit: 3 }));
      expect(result.awards.length).toBeGreaterThan(0);
    }
    const newest = await awards.search(params({ leadSite: 'EMSL', sort: 'newest', limit: 20 }));
    const dates = newest.awards.map((a) => a.startDate ?? '');
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('a date scan returns only awards in range and completes when narrow', async () => {
    const scan = await awards.scanByDate(params({ leadSite: 'EMSL' }), {
      field: 'startDate',
      from: '2026-01-01',
      to: '2026-06-30'
    });
    expect(scan.complete).toBe(true);
    expect(scan.awards.length).toBeGreaterThan(0);
    for (const award of scan.awards) {
      expect(award.leadSite).toBe('EMSL');
      expect(award.startDate! >= '2026-01-01' && award.startDate! <= '2026-06-30').toBe(true);
    }
  });

  it('endingSoon lists dated awards in ascending end-date order', async () => {
    const result = await awards.search(params({ leadSite: 'EMSL', sort: 'endingSoon', limit: 20 }));
    const dates = result.awards.map((a) => a.endDate);
    expect(dates.every((d) => d !== undefined)).toBe(true);
    expect([...dates].sort()).toEqual(dates);
  });

  it('an upper-bound-only end-date scan skips undated awards and completes', async () => {
    const scan = await awards.scanByDate(params({ leadSite: 'EMSL' }), {
      field: 'endDate',
      to: '2008-12-31'
    });
    expect(scan.complete).toBe(true);
    expect(scan.awards.length).toBeGreaterThan(0);
    expect(scan.awards.every((a) => a.endDate !== undefined && a.endDate <= '2008-12-31')).toBe(
      true
    );
  });

  it('gets a full record with affiliations, and null for a missing one', async () => {
    const award = await awards.getAward(60012460);
    expect(award?.investigators?.[0].affiliations?.[0].name).toBe('Pennsylvania State University');
    await expect(awards.getAward(99999999)).resolves.toBeNull();
  });

  it('serves the vocabularies', async () => {
    const sites = await awards.getVocabulary('sites');
    expect(sites.map((s) => s.code)).toEqual(expect.arrayContaining(['EMSL', 'JGI', 'ANL-APS']));
    const roles = await awards.getVocabulary('roles');
    expect(roles.map((r) => r.code)).toContain('lead_investigator');
  });

  it('reports the Solr message of a bad query', async () => {
    await expect(awards.search({ q: '*', sort: 'bogus' })).rejects.toThrow(/HTTP 400: .*sort/i);
  });

  (hasKey ? it : it.skip)('keyed lookups work with OSTI_API_KEY', async () => {
    const award = await awards.lookupByAwardNumber('FUS166.OLCF', 'ASCRINCITE');
    expect(award?.ostiId).toBe(60012460);
    const orgs = await awards.lookupOrganization('Pacific Northwest', 'name');
    expect(orgs.length).toBeGreaterThan(0);
  });
});

live('OSTI.GOV records (live)', () => {
  it('searches with a total and pages by page number', async () => {
    const first = await records.searchRecords({ q: 'fusion', rows: 5, page: 1 });
    const second = await records.searchRecords({ q: 'fusion', rows: 5, page: 2 });
    expect(first.totalResults).toBeGreaterThan(1000);
    expect(first.records).toHaveLength(5);
    const ids = new Set(first.records.map((r) => r.ostiId));
    expect(second.records.some((r) => !ids.has(r.ostiId))).toBe(true);
  });

  it('honours publication dates and the newest sort', async () => {
    const result = await records.searchRecords({
      q: 'fusion',
      publication_date_start: '01/01/2025',
      publication_date_end: '12/31/2025',
      sort: 'publication_date desc',
      rows: 10
    });
    const dates = result.records.map((r) => r.publicationDate ?? '');
    expect(dates.every((d) => d >= '2025-01-01' && d <= '2025-12-31')).toBe(true);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('gets one record and null for a missing one', async () => {
    const rec = await records.getRecord('17258222');
    expect(rec?.doi).toBe('10.1063/5.0353742');
    await expect(records.getRecord('0')).resolves.toBeNull();
  });
});
