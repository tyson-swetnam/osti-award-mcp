/**
 * Client for the public OSTI.GOV v1 records API (https://www.osti.gov/api/v1):
 * DOE-funded journal articles, technical reports, datasets and software.
 *
 * - Without Accept: application/json the API may answer in XML, so the header
 *   is always sent.
 * - Paging is page/rows (1-based page). The total match count comes only in
 *   the X-Total-Count header.
 * - GET /records/{osti_id} returns a one-element array; a missing ID is a 404
 *   with {statusCode, statusMessage, errorDescription}.
 */

import type { AxiosInstance, AxiosResponse } from 'axios';
import type { OstiRecord, RawOstiRecord, RecordSearchParams } from '../types/osti-api.types.js';
import { normalizeRecord } from '../utils/normalize.js';
import {
  type ClientConfig,
  createHttpClient,
  OstiApiError,
  type RequestOptions,
  sharedConfigFromEnv,
  toApiError
} from './http-base.js';

export const OSTI_RECORDS_API_BASE_URL = 'https://www.osti.gov/api/v1';
const SERVICE = 'OSTI.GOV records API';

export interface RecordSearchResult {
  records: OstiRecord[];
  totalResults: number;
}

export function recordsConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ClientConfig {
  return { ...sharedConfigFromEnv(env), baseURL: env.OSTI_RECORDS_API_BASE_URL || undefined };
}

export class OstiRecordsClient {
  private readonly client: AxiosInstance;

  constructor(config: ClientConfig = {}) {
    this.client = createHttpClient(SERVICE, config, OSTI_RECORDS_API_BASE_URL);
  }

  /** One page of GET /records */
  async searchRecords(
    params: RecordSearchParams,
    options: RequestOptions = {}
  ): Promise<RecordSearchResult> {
    const query: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(params)) {
      const value: unknown = typeof raw === 'string' ? raw.trim() : raw;
      if (value !== undefined && value !== null && value !== '') {
        query[key] = value;
      }
    }
    try {
      const response = await this.client.get<unknown>('/records', {
        params: query,
        signal: options.signal
      });
      const list = expectArray(response, 'search');
      const header: unknown = response.headers?.['x-total-count'];
      const total = Number(header);
      return {
        records: list.map((r) => normalizeRecord(r)),
        totalResults: header !== undefined && Number.isFinite(total) ? total : list.length
      };
    } catch (error) {
      throw toApiError(error, SERVICE, 'search');
    }
  }

  /** One record by OSTI ID, or null when it doesn't exist */
  async getRecord(ostiId: string, options: RequestOptions = {}): Promise<OstiRecord | null> {
    try {
      const response = await this.client.get<unknown>(`/records/${encodeURIComponent(ostiId)}`, {
        signal: options.signal
      });
      const list = expectArray(response, 'record lookup');
      return list[0] ? normalizeRecord(list[0]) : null;
    } catch (error) {
      if ((error as { response?: { status?: number } })?.response?.status === 404) {
        return null;
      }
      throw toApiError(error, SERVICE, 'record lookup');
    }
  }

  /** The first record with this DOI, or null */
  async getRecordByDoi(doi: string, options: RequestOptions = {}): Promise<OstiRecord | null> {
    const result = await this.searchRecords({ doi, rows: 1 }, options);
    return result.records[0] ?? null;
  }
}

/** First characters of a body, whitespace collapsed, for error messages */
const SNIPPET_LENGTH = 200;

/** Describe a response body that is not a JSON list: status, content type, size and a snippet */
export function describeBody(response: Pick<AxiosResponse, 'data' | 'status' | 'headers'>): string {
  const { data, status } = response;
  const contentType: unknown = response.headers?.['content-type'];
  const parts = [`HTTP ${status}`];
  if (typeof contentType === 'string' && contentType) {
    parts.push(contentType);
  }
  if (typeof data === 'string') {
    const text = data.replace(/\s+/g, ' ').trim();
    parts.push(`${data.length} characters`);
    parts.push(
      text
        ? `body: ${JSON.stringify(text.length > SNIPPET_LENGTH ? `${text.slice(0, SNIPPET_LENGTH)}...` : text)}`
        : 'empty body'
    );
  } else {
    parts.push(data === null ? 'null body' : `${typeof data} body`);
  }
  return parts.join(', ');
}

function expectArray(
  response: Pick<AxiosResponse, 'data' | 'status' | 'headers'>,
  operation: string
): RawOstiRecord[] {
  const data: unknown = response.data;
  if (!Array.isArray(data)) {
    throw new OstiApiError(
      `Unexpected ${SERVICE} ${operation} response (not a JSON list): ${describeBody(response)}`
    );
  }
  return data.filter(
    (r): r is RawOstiRecord => typeof r === 'object' && r !== null && 'osti_id' in r
  );
}

/** Shared client configured from the environment */
export const ostiRecordsClient = new OstiRecordsClient(recordsConfigFromEnv());
