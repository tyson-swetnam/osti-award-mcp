import type { AxiosInstance } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { OstiRecordsClient } from '../../src/client/osti-records-client.js';
import { fixture, record17258222, recordsPage } from '../support/fixtures.js';

function setup() {
  const client = new OstiRecordsClient({
    baseURL: 'https://osti.test/api/v1',
    maxRetries: 1,
    retryDelay: 1
  });
  const mock = new MockAdapter((client as unknown as { client: AxiosInstance }).client);
  return { client, mock };
}

describe('OstiRecordsClient', () => {
  it('asks for JSON and reads the total from X-Total-Count', async () => {
    const { client, mock } = setup();
    mock.onGet('/records').reply(200, recordsPage(), { 'x-total-count': '153651' });

    const result = await client.searchRecords({ q: 'fusion', rows: 2, page: 1, title: ' ' });

    const request = mock.history.get[0];
    expect((request.headers as Record<string, string>).Accept).toBe('application/json');
    expect(request.params).toEqual({ q: 'fusion', rows: 2, page: 1 });
    expect(result.totalResults).toBe(153651);
    expect(result.records).toHaveLength(2);
    expect(result.records[0].ostiId).toBe('17258222');
  });

  it('falls back to the page length without X-Total-Count', async () => {
    const { client, mock } = setup();
    mock.onGet('/records').reply(200, recordsPage());
    expect((await client.searchRecords({ q: 'x' })).totalResults).toBe(2);
  });

  it('rejects an XML body at once, describing it', async () => {
    const { client, mock } = setup();
    mock
      .onGet('/records')
      .reply(200, '<?xml version="1.0"?>\n<records/>', { 'content-type': 'application/xml' });
    await expect(client.searchRecords({ q: 'x' })).rejects.toThrow(
      'OSTI.GOV records API search response (not a JSON list): HTTP 200, application/xml, ' +
        '32 characters, body: "<?xml version=\\"1.0\\"?> <records/>"'
    );
    expect(mock.history.get).toHaveLength(1);
  });

  // OSTI.GOV rate-limits with HTTP 200 and an HTML page (seen from GitHub
  // Actions runners on 2026-12-15), not with a 429
  const TOO_MANY = [
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">',
    '<title>Too Many Requests</title>\n</head><body>Too Many Requests</body></html>'
  ].join('\n');

  it('waits and retries a "Too Many Requests" page', async () => {
    const { client, mock } = setup();
    mock
      .onGet('/records/17258222')
      .replyOnce(200, TOO_MANY, { 'content-type': 'text/html; charset=utf-8' })
      .onGet('/records/17258222')
      .replyOnce(200, record17258222());
    expect((await client.getRecord('17258222'))?.doi).toBe('10.1063/5.0353742');
    expect(mock.history.get).toHaveLength(2);
  });

  it('reports a rate limit that outlasts its retries', async () => {
    const { client, mock } = setup();
    mock.onGet('/records').reply(200, TOO_MANY, { 'content-type': 'text/html' });
    const error = await client.searchRecords({ q: 'x' }).catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 429,
      message:
        'OSTI.GOV records API search was rate limited: OSTI.GOV answered with a ' +
        '"Too Many Requests" page 2 times. Wait a minute and try again.'
    });
    expect(mock.history.get).toHaveLength(2);
  });

  it('stops waiting on a rate limit when cancelled', async () => {
    const client = new OstiRecordsClient({
      baseURL: 'https://osti.test/api/v1',
      maxRetries: 2,
      retryDelay: 60000
    });
    const mock = new MockAdapter((client as unknown as { client: AxiosInstance }).client);
    mock.onGet('/records/1').reply(200, TOO_MANY);
    const controller = new AbortController();
    const pending = client.getRecord('1', { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    await expect(pending).rejects.toThrow('OSTI.GOV records API record lookup was cancelled');
    expect(mock.history.get).toHaveLength(1);
  });

  it('surfaces the v1 error description', async () => {
    const { client, mock } = setup();
    mock.onGet('/records').reply(400, {
      statusCode: 400,
      statusMessage: 'Bad Request',
      errorDescription: 'Invalid date'
    });
    await expect(client.searchRecords({ q: 'x' })).rejects.toThrow(
      'OSTI.GOV records API search failed (HTTP 400: Invalid date)'
    );
  });

  it('gets one record from the one-element list', async () => {
    const { client, mock } = setup();
    mock.onGet('/records/17258222').reply(200, record17258222());
    expect((await client.getRecord('17258222'))?.doi).toBe('10.1063/5.0353742');
  });

  it('returns null on 404', async () => {
    const { client, mock } = setup();
    mock.onGet('/records/0').reply(404, fixture('record-missing.json'));
    await expect(client.getRecord('0')).resolves.toBeNull();
  });

  it('looks a record up by DOI', async () => {
    const { client, mock } = setup();
    mock.onGet('/records').reply(200, record17258222(), { 'x-total-count': '1' });
    const rec = await client.getRecordByDoi('10.1063/5.0353742');
    expect(mock.history.get[0].params).toEqual({ doi: '10.1063/5.0353742', rows: 1 });
    expect(rec?.ostiId).toBe('17258222');
  });
});
