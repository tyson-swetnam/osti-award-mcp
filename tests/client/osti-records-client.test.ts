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

  it('rejects an XML body', async () => {
    const { client, mock } = setup();
    mock.onGet('/records').reply(200, '<?xml version="1.0"?><records/>');
    await expect(client.searchRecords({ q: 'x' })).rejects.toThrow('not a JSON list');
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
