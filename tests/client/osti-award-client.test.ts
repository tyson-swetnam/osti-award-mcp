import type { AxiosInstance } from 'axios';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import {
  hyphensToSpaces,
  OstiAwardClient,
  prepareSearchParams,
  withField,
  type AwardClientConfig
} from '../../src/client/osti-award-client.js';
import type { RawSearchAward } from '../../src/types/osti-api.types.js';
import { award60012460, fixture, searchPage } from '../support/fixtures.js';

const KEY = 'secret-key-123';

function setup(config: AwardClientConfig = {}) {
  const client = new OstiAwardClient({
    baseURL: 'https://osti.test/api/v1',
    maxRetries: 2,
    retryDelay: 1,
    cacheTtlMs: 0,
    ...config
  });
  const mock = new MockAdapter((client as unknown as { client: AxiosInstance }).client);
  return { client, mock };
}

const sent = (mock: MockAdapter, n = 0) => mock.history.get[n].params as Record<string, unknown>;

function doc(ostiId: number, dateStart?: string, dateEnd?: string): RawSearchAward {
  return {
    osti_id: ostiId,
    award_title: `Award ${ostiId}`,
    ...(dateStart ? { date_start: `${dateStart}T00:00:00Z` } : {}),
    ...(dateEnd ? { date_end: `${dateEnd}T00:00:00Z` } : {})
  };
}

function page(docs: RawSearchAward[], numFound: number) {
  return { responseHeader: { status: 0 }, response: { numFound, start: 0, docs } };
}

describe('prepareSearchParams', () => {
  it('trims, drops empty values, clamps rows and turns hyphens in q into spaces', () => {
    expect(
      prepareSearchParams({
        q: ' self-assembly ',
        lead_site: '',
        award_num: ' 2024-21-04 ',
        rows: 5000,
        start: -3
      })
    ).toEqual({ q: 'self assembly', award_num: '2024-21-04', rows: 1000, start: 0 });
  });

  it('drops a q that is only hyphens', () => {
    expect(prepareSearchParams({ q: ' - ' })).toEqual({});
  });

  it('withField adds a has-value clause without a hyphen', () => {
    expect(withField(undefined, 'date_end')).toBe('date_end:[* TO *]');
    expect(withField('*', 'date_end')).toBe('date_end:[* TO *]');
    expect(withField('a OR b', 'date_start')).toBe('(a OR b) AND date_start:[* TO *]');
  });

  it('hyphensToSpaces collapses whitespace', () => {
    expect(hyphensToSpaces('a-b  -c')).toBe('a b c');
  });
});

describe('OstiAwardClient.search', () => {
  it('sends the mapped parameters and normalizes docs', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(200, searchPage());

    const result = await client.search({ q: 'fusion', rows: 3, start: 0, sort: 'score desc' });

    expect(sent(mock)).toEqual({ q: 'fusion', rows: 3, start: 0, sort: 'score desc' });
    expect(result.totalResults).toBe(195);
    expect(result.awards.map((a) => a.ostiId)).toEqual([60012460, 60012475, 60005844]);
    expect(result.awards[0].startDate).toBe('2024-01-01');
  });

  it('sends a User-Agent and no Authorization header, even with a key', async () => {
    const { client, mock } = setup({ apiKey: KEY });
    mock.onGet('/search').reply(200, searchPage());
    await client.search({ q: 'x' });
    const headers = mock.history.get[0].headers as Record<string, string>;
    expect(headers['User-Agent']).toMatch(/^osti-award-mcp\//);
    expect(headers.Authorization).toBeUndefined();
  });

  it('surfaces the Solr message of a 400 without retrying', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(400, fixture('solr-400.json'));

    await expect(client.search({ q: 'x', sort: 'bogus' })).rejects.toThrow(
      "OSTI Award API search failed (HTTP 400: Can't determine a Sort Order (asc or desc) in sort spec 'bogus', pos=5)"
    );
    expect(mock.history.get).toHaveLength(1);
  });

  it('retries 503 and network errors, then succeeds', async () => {
    const { client, mock } = setup();
    mock
      .onGet('/search')
      .replyOnce(503)
      .onGet('/search')
      .replyOnce((config) =>
        Promise.reject(
          new AxiosError('socket hang up', 'ECONNRESET', config as InternalAxiosRequestConfig)
        )
      )
      .onGet('/search')
      .replyOnce(200, searchPage());

    const result = await client.search({ q: 'fusion' });
    expect(result.awards).toHaveLength(3);
    expect(mock.history.get).toHaveLength(3);
  });

  it('does not retry HTTP 500', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(500, { errors: [{ status: '500', detail: 'boom' }] });
    await expect(client.search({ q: 'x' })).rejects.toThrow('HTTP 500: boom');
    expect(mock.history.get).toHaveLength(1);
  });

  it('rejects a body without response.docs', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(200, '<html>maintenance</html>');
    await expect(client.search({ q: 'x' })).rejects.toThrow(
      'Unexpected OSTI Award API search response'
    );
  });

  it('reports cancellation', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(200, searchPage());
    const controller = new AbortController();
    controller.abort();
    await expect(client.search({ q: 'x' }, { signal: controller.signal })).rejects.toThrow(
      'OSTI Award API search was cancelled'
    );
  });
});

describe('OstiAwardClient.scanByDate', () => {
  it('scans newest first and stops once past a lower bound', async () => {
    const { client, mock } = setup();
    mock
      .onGet('/search')
      .reply(
        200,
        page(
          [
            doc(5, '2026-05-01'),
            doc(4, '2025-06-01'),
            doc(3),
            doc(2, '2024-12-31'),
            doc(1, '2024-01-01')
          ],
          5000
        )
      );

    const result = await client.scanByDate(
      { lead_site: 'EMSL', rows: 25, start: 50, sort: 'score desc' },
      { field: 'startDate', from: '2025-01-01' }
    );

    expect(sent(mock)).toEqual({
      lead_site: 'EMSL',
      q: 'date_start:[* TO *]',
      sort: 'date_start desc, osti_id desc',
      start: 0,
      rows: 500
    });
    expect(result.awards.map((a) => a.ostiId)).toEqual([5, 4]);
    expect(result).toMatchObject({ baseTotal: 5000, scanned: 3, complete: true });
  });

  it('scans oldest first for an upper bound only, across pages', async () => {
    const { client, mock } = setup();
    const first = Array.from({ length: 500 }, (_, i) => doc(i + 1, '2010-01-01', '2012-01-01'));
    mock
      .onGet('/search')
      .replyOnce(200, page(first, 2000))
      .onGet('/search')
      .replyOnce(
        200,
        page([doc(900, '2011-01-01', '2013-06-30'), doc(901, '2011-01-01', '2014-01-01')], 2000)
      );

    const result = await client.scanByDate({ q: 'fusion' }, { field: 'endDate', to: '2013-12-31' });

    // Undated awards sort first ascending, so the scan only asks for dated ones
    expect(sent(mock, 0)).toMatchObject({
      q: '(fusion) AND date_end:[* TO *]',
      sort: 'date_end asc, osti_id asc',
      start: 0,
      rows: 500
    });
    expect(sent(mock, 1)).toMatchObject({ start: 500, rows: 500 });
    expect(result.awards).toHaveLength(501);
    expect(result.complete).toBe(true);
  });

  it('reports an incomplete scan when it hits maxScan', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(
      200,
      page(
        Array.from({ length: 4 }, (_, i) => doc(i, '2026-01-01')),
        100
      )
    );
    const result = await client.scanByDate(
      {},
      { field: 'startDate', from: '2020-01-01', maxScan: 4 }
    );
    expect(result).toMatchObject({ scanned: 4, complete: false, baseTotal: 100 });
    expect(result.awards).toHaveLength(4);
  });

  it('caches a scan so paging through it does not rescan', async () => {
    const { client, mock } = setup({ cacheTtlMs: 60000 });
    mock.onGet('/search').reply(200, page([doc(1, '2026-01-01')], 1));
    await client.scanByDate({ start: 0 }, { field: 'startDate', from: '2025-01-01' });
    await client.scanByDate({ start: 25 }, { field: 'startDate', from: '2025-01-01' });
    expect(mock.history.get).toHaveLength(1);
  });
});

describe('OstiAwardClient.getAward', () => {
  it('normalizes the full record', async () => {
    const { client, mock } = setup();
    mock.onGet('/60012460').reply(200, award60012460());
    const award = await client.getAward(60012460);
    expect(award?.investigators?.[0].affiliations?.[0].name).toBe('Pennsylvania State University');
  });

  it('returns null on 404', async () => {
    const { client, mock } = setup();
    mock.onGet('/99999999').reply(404, fixture('award-missing.json'));
    await expect(client.getAward(99999999)).resolves.toBeNull();
  });

  it('rejects a body without osti_id', async () => {
    const { client, mock } = setup();
    mock.onGet('/1').reply(200, {});
    await expect(client.getAward(1)).rejects.toThrow('no osti_id');
  });

  it('resolves a DOI through search, then fetches the full record', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(200, page([searchPage().response!.docs![0]], 1));
    mock.onGet('/60012460').reply(200, award60012460());
    const award = await client.getAwardByDoi('10.46936/INCITE/60012460');
    expect(sent(mock)).toEqual({ award_doi: '10.46936/INCITE/60012460', rows: 1 });
    expect(award?.fundingType).toBe('facilities');
  });

  it('returns null for an unknown DOI', async () => {
    const { client, mock } = setup();
    mock.onGet('/search').reply(200, page([], 0));
    await expect(client.getAwardByDoi('10.1/none')).resolves.toBeNull();
  });
});

describe('OstiAwardClient.getVocabulary', () => {
  it('turns the sites map into a list', async () => {
    const { client, mock } = setup();
    mock.onGet('/tools/sites').reply(200, fixture('vocab-sites.json'));
    const sites = await client.getVocabulary('sites');
    expect(sites.map((s) => s.code)).toEqual(['LBNL-ALS', 'ANL-APS', 'ALCF', 'ARM', 'DIII-D']);
    expect(sites[0]).toMatchObject({ name: 'Advanced Light Source', rorid: '00319zh75' });
  });

  it('passes list vocabularies through and caches them', async () => {
    const { client, mock } = setup({ cacheTtlMs: 1000 });
    mock.onGet('/tools/funding-types').reply(200, fixture('vocab-funding-types.json'));
    const first = await client.getVocabulary('funding-types');
    await client.getVocabulary('funding-types');
    expect(first.find((e) => e.code === 'grant')?.description).toBe('Grant');
    expect(mock.history.get).toHaveLength(1);
  });
});

describe('keyed lookups', () => {
  it('refuse to run without a key', async () => {
    const { client, mock } = setup();
    await expect(client.lookupByAwardNumber('A1', 'EMSL')).rejects.toThrow('set OSTI_API_KEY');
    expect(mock.history.get).toHaveLength(0);
    expect(client.hasApiKey).toBe(false);
  });

  it('send the bearer token and both parameters to the award-number lookup', async () => {
    const { client, mock } = setup({ apiKey: KEY });
    mock.onGet('/').reply(200, award60012460());
    const award = await client.lookupByAwardNumber('FUS166.OLCF', 'ASCRINCITE');
    expect(sent(mock)).toEqual({ site_award_id: 'FUS166.OLCF', lead_site: 'ASCRINCITE' });
    expect((mock.history.get[0].headers as Record<string, string>).Authorization).toBe(
      `Bearer ${KEY}`
    );
    expect(award?.ostiId).toBe(60012460);
    expect(client.hasApiKey).toBe(true);
  });

  it('return null for an unknown award number', async () => {
    const { client, mock } = setup({ apiKey: KEY });
    mock.onGet('/').reply(404, fixture('award-missing.json'));
    await expect(client.lookupByAwardNumber('nope', 'EMSL')).resolves.toBeNull();
  });

  it('explain a 401 without leaking the key', async () => {
    const { client, mock } = setup({ apiKey: KEY });
    mock.onGet('/').reply(401, `invalid token ${KEY}`);
    const error = (await client
      .lookupByAwardNumber('A1', 'EMSL')
      .catch((e: unknown) => e)) as Error;
    expect(error.message).toContain(
      'HTTP 401: the API key is missing, invalid or lacks permission'
    );
    expect(error.message).not.toContain(KEY);
  });

  it('map ROR and name lookups', async () => {
    const { client, mock } = setup({ apiKey: KEY });
    mock.onGet('/tools/ror-lookup/02x0w').reply(200, {
      ror_obj: [
        { ror_id: '02x0wmd77', ror_name: "St. John's Health Sciences Centre", country_code: 'CA' }
      ],
      success: true
    });
    mock.onGet('/tools/affil-lookup/Office%20of').reply(200, {
      affil_obj: [
        { ror_id: '00dtqsj35', ror_name: 'Office Of Health Economics', country_code: 'GB' }
      ],
      success: true
    });
    await expect(client.lookupOrganization('02x0w', 'ror')).resolves.toEqual([
      { rorId: '02x0wmd77', name: "St. John's Health Sciences Centre", countryCode: 'CA' }
    ]);
    await expect(client.lookupOrganization('Office of', 'name')).resolves.toEqual([
      { rorId: '00dtqsj35', name: 'Office Of Health Economics', countryCode: 'GB' }
    ]);
  });

  it('reject an unexpected lookup body', async () => {
    const { client, mock } = setup({ apiKey: KEY });
    mock.onGet('/tools/ror-lookup/x').reply(200, { success: true });
    await expect(client.lookupOrganization('x', 'ror')).rejects.toThrow('Unexpected');
  });
});
