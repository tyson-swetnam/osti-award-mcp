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
 * - Rate limiting is not a 429: OSTI.GOV answers HTTP 200 with an HTML
 *   "Too Many Requests" page (seen from GitHub Actions runners, 2026-12-15).
 *   The client waits and retries that page (getList), since the axios retry
 *   policy only sees error statuses.
 */

import type { AxiosInstance, AxiosResponse } from 'axios';
import type { OstiRecord, RawOstiRecord, RecordSearchParams } from '../types/osti-api.types.js';
import { normalizeRecord } from '../utils/normalize.js';
import {
  type ClientConfig,
  createHttpClient,
  DEFAULT_MAX_RETRIES,
  DEFAULT_RETRY_DELAY_MS,
  OstiApiError,
  type RequestOptions,
  sharedConfigFromEnv,
  sleep,
  toApiError
} from './http-base.js';

export const OSTI_RECORDS_API_BASE_URL = 'https://www.osti.gov/api/v1';
const SERVICE = 'OSTI.GOV records API';
/** Rate-limit waits are this multiple of the retry delay: 2 s, then 4 s by default */
const RATE_LIMIT_DELAY_FACTOR = 2;

export interface RecordSearchResult {
  records: OstiRecord[];
  totalResults: number;
}

export function recordsConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ClientConfig {
  return { ...sharedConfigFromEnv(env), baseURL: env.OSTI_RECORDS_API_BASE_URL || undefined };
}

export class OstiRecordsClient {
  private readonly client: AxiosInstance;
  private readonly maxRetries: number;
  private readonly retryDelay: number;

  constructor(config: ClientConfig = {}) {
    this.client = createHttpClient(SERVICE, config, OSTI_RECORDS_API_BASE_URL);
    this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryDelay = config.retryDelay ?? DEFAULT_RETRY_DELAY_MS;
  }

  /**
   * GET a JSON list of records. A "Too Many Requests" page is retried with
   * backoff up to maxRetries times; any other body that is not a JSON list
   * fails at once.
   */
  private async getList(
    url: string,
    params: Record<string, unknown> | undefined,
    operation: string,
    signal: AbortSignal | undefined
  ): Promise<{ list: RawOstiRecord[]; response: AxiosResponse<unknown> }> {
    for (let attempt = 0; ; attempt++) {
      const response = await this.client.get<unknown>(url, { params, signal });
      if (Array.isArray(response.data)) {
        return { list: recordsOf(response.data), response };
      }
      if (!isRateLimitPage(response)) {
        throw new OstiApiError(
          `Unexpected ${SERVICE} ${operation} response (not a JSON list): ${describeBody(response)}`
        );
      }
      if (attempt >= this.maxRetries) {
        throw new OstiApiError(
          `${SERVICE} ${operation} was rate limited: OSTI.GOV answered with a "Too Many Requests" page ` +
            `${attempt + 1} times. Wait a minute and try again.`,
          429
        );
      }
      await sleep(
        this.retryDelay * RATE_LIMIT_DELAY_FACTOR * 2 ** attempt,
        signal,
        `${SERVICE} ${operation} was cancelled`
      );
    }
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
      const { list, response } = await this.getList('/records', query, 'search', options.signal);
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
      const { list } = await this.getList(
        `/records/${encodeURIComponent(ostiId)}`,
        undefined,
        'record lookup',
        options.signal
      );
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
  const data: unknown = response.data;
  const { status } = response;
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

/** True for OSTI.GOV's rate-limit answer: an HTML page titled "Too Many Requests" */
export function isRateLimitPage(response: Pick<AxiosResponse, 'data'>): boolean {
  return typeof response.data === 'string' && /<title>\s*Too Many Requests/i.test(response.data);
}

function recordsOf(data: unknown[]): RawOstiRecord[] {
  return data.filter(
    (r): r is RawOstiRecord => typeof r === 'object' && r !== null && 'osti_id' in r
  );
}

/** Shared client configured from the environment */
export const ostiRecordsClient = new OstiRecordsClient(recordsConfigFromEnv());
