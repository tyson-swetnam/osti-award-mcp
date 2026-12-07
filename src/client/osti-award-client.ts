/**
 * Client for the OSTI Award DOI Service API
 * (https://www.osti.gov/award-doi-service/api/v1). Read-only: it never calls
 * the create, replace or patch endpoints.
 *
 * Public: GET /search, GET /{osti_id}, GET /tools/<vocabulary>.
 * Keyed (Authorization: Bearer <OSTI_API_KEY>): GET /?site_award_id=&lead_site=,
 * GET /tools/ror-lookup/{frag}, GET /tools/affil-lookup/{frag}. The key is
 * sent only on these calls and is redacted from every error and log line.
 */

import type { AxiosInstance } from 'axios';
import type {
  AwardSearchParams,
  OrganizationMatch,
  OstiAward,
  RawFullAward,
  RawSearchResponse,
  Vocabulary,
  VocabularyEntry
} from '../types/osti-api.types.js';
import { normalizeAward } from '../utils/normalize.js';
import {
  apiKeyFromEnv,
  type ClientConfig,
  createHttpClient,
  OstiApiError,
  type RequestOptions,
  sharedConfigFromEnv,
  toApiError,
  TtlCache
} from './http-base.js';

export const OSTI_AWARD_API_BASE_URL = 'https://www.osti.gov/award-doi-service/api/v1';
const SERVICE = 'OSTI Award API';

/** Largest page the client requests (the API accepts rows=1000) */
export const AWARD_MAX_ROWS = 1000;
/** Page size used by date scans */
export const SCAN_PAGE_SIZE = 500;
/** Default cap on records examined by one date scan */
export const DEFAULT_MAX_SCAN = 3000;
/** Vocabularies change rarely: cache them for a day */
const VOCABULARY_TTL_MS = 24 * 60 * 60 * 1000;

export interface AwardClientConfig extends ClientConfig {
  apiKey?: string;
}

export interface AwardSearchResult {
  awards: OstiAward[];
  totalResults: number;
}

export type DateField = 'startDate' | 'endDate';

export interface DateScanOptions extends RequestOptions {
  field: DateField;
  /** YYYY-MM-DD, inclusive */
  from?: string;
  /** YYYY-MM-DD, inclusive */
  to?: string;
  maxScan?: number;
}

export interface DateScanResult {
  /** Every scanned award whose date falls in the range, in scan order */
  awards: OstiAward[];
  /** Upstream matches for the non-date criteria */
  baseTotal: number;
  /** Records examined */
  scanned: number;
  /** True when every record that could match was examined */
  complete: boolean;
}

const SOLR_DATE_FIELD: Record<DateField, string> = {
  startDate: 'date_start',
  endDate: 'date_end'
};

/** Client configuration from OSTI_* environment variables */
export function awardConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AwardClientConfig {
  return {
    ...sharedConfigFromEnv(env),
    baseURL: env.OSTI_AWARD_API_BASE_URL || undefined,
    apiKey: apiKeyFromEnv(env)
  };
}

export class OstiAwardClient {
  private readonly client: AxiosInstance;
  private readonly cache: TtlCache;
  private readonly cacheTtlMs: number;
  private readonly apiKey?: string;

  constructor(config: AwardClientConfig = {}) {
    this.client = createHttpClient(SERVICE, config, OSTI_AWARD_API_BASE_URL);
    this.cacheTtlMs = config.cacheTtlMs ?? 5 * 60 * 1000;
    this.cache = new TtlCache(this.cacheTtlMs);
    this.apiKey = config.apiKey;
  }

  /** True when an API key is configured (the keyed lookups are available) */
  get hasApiKey(): boolean {
    return Boolean(this.apiKey);
  }

  /** One page of GET /search */
  async search(
    params: AwardSearchParams,
    options: RequestOptions = {}
  ): Promise<AwardSearchResult> {
    const query = prepareSearchParams(params);
    try {
      const response = await this.client.get<RawSearchResponse>('/search', {
        params: query,
        signal: options.signal
      });
      const data = response.data;
      const body = data?.response;
      if (typeof body !== 'object' || body === null || !Array.isArray(body.docs)) {
        throw new OstiApiError(`Unexpected ${SERVICE} search response (no "response.docs" list)`);
      }
      return {
        awards: body.docs.map((doc) => normalizeAward(doc)),
        totalResults: Number(body.numFound ?? body.docs.length)
      };
    } catch (error) {
      throw toApiError(error, SERVICE, 'search', this.apiKey);
    }
  }

  /**
   * Filter by a date range on the client. The API can't: its date parameters
   * are exact-match and the hyphens a range needs are stripped from q. The
   * scan sorts by the date field and pages until it passes the bound (or
   * reaches maxScan), so it is complete whenever it stops at the bound.
   * Results are cached so paging through them doesn't rescan.
   */
  async scanByDate(params: AwardSearchParams, options: DateScanOptions): Promise<DateScanResult> {
    const { field, from, to, maxScan = DEFAULT_MAX_SCAN } = options;
    const { start: _start, rows: _rows, sort: _sort, ...filters } = params;
    const key = JSON.stringify(['scan', filters, field, from, to, maxScan]);
    return this.cache.wrap(
      key,
      (signal) => this.runScan(filters, field, from, to, maxScan, signal),
      options.signal,
      `${SERVICE} search was cancelled`
    );
  }

  private async runScan(
    filters: AwardSearchParams,
    field: DateField,
    from: string | undefined,
    to: string | undefined,
    maxScan: number,
    signal: AbortSignal | undefined
  ): Promise<DateScanResult> {
    // Newest first when there is a lower bound (stop once past it), oldest
    // first when there is only an upper bound
    const descending = from !== undefined;
    const solrField = SOLR_DATE_FIELD[field];
    const sort = `${solrField} ${descending ? 'desc' : 'asc'}, osti_id ${descending ? 'desc' : 'asc'}`;

    const awards: OstiAward[] = [];
    let scanned = 0;
    let baseTotal = 0;
    let complete = false;

    while (scanned < maxScan) {
      const rows = Math.min(SCAN_PAGE_SIZE, maxScan - scanned);
      const page = await this.search(
        { ...filters, q: withField(filters.q, solrField), sort, start: scanned, rows },
        { signal }
      );
      baseTotal = page.totalResults;
      let passedBound = false;
      for (const award of page.awards) {
        const date = award[field];
        if (date !== undefined) {
          if (descending && from !== undefined && date < from) {
            passedBound = true;
            break;
          }
          if (!descending && to !== undefined && date > to) {
            passedBound = true;
            break;
          }
          if ((from === undefined || date >= from) && (to === undefined || date <= to)) {
            awards.push(award);
          }
        }
        scanned++;
      }
      if (passedBound || page.awards.length < rows || scanned >= baseTotal) {
        complete = true;
        break;
      }
    }
    return { awards, baseTotal, scanned, complete };
  }

  /** Full record of one award, or null when the OSTI ID matches nothing */
  async getAward(ostiId: number, options: RequestOptions = {}): Promise<OstiAward | null> {
    try {
      const response = await this.client.get<RawFullAward>(`/${encodeURIComponent(ostiId)}`, {
        signal: options.signal
      });
      return this.toFullAward(response.data);
    } catch (error) {
      if (isNotFound(error)) {
        return null;
      }
      throw toApiError(error, SERVICE, 'award lookup', this.apiKey);
    }
  }

  /** Full record of the award with this DOI, or null */
  async getAwardByDoi(doi: string, options: RequestOptions = {}): Promise<OstiAward | null> {
    const found = await this.search({ award_doi: doi, rows: 1 }, options);
    const hit = found.awards[0];
    return hit ? this.getAward(hit.ostiId, options) : null;
  }

  /** Entries of one controlled vocabulary (GET /tools/<name>), cached for a day */
  async getVocabulary(name: Vocabulary, options: RequestOptions = {}): Promise<VocabularyEntry[]> {
    return this.cache.wrap(
      `vocabulary:${name}`,
      async (signal) => {
        try {
          const response = await this.client.get<unknown>(`/tools/${name}`, { signal });
          return toVocabulary(response.data, name);
        } catch (error) {
          throw toApiError(error, SERVICE, `${name} lookup`, this.apiKey);
        }
      },
      options.signal,
      `${SERVICE} ${name} lookup was cancelled`,
      this.cacheTtlMs > 0 ? VOCABULARY_TTL_MS : 0
    );
  }

  /**
   * Keyed: the award with this site award number at this lead site, or null.
   * leadSite is required; upstream would otherwise default to the key owner's
   * site.
   */
  async lookupByAwardNumber(
    awardNumber: string,
    leadSite: string,
    options: RequestOptions = {}
  ): Promise<OstiAward | null> {
    try {
      const response = await this.client.get<RawFullAward>('/', {
        params: { site_award_id: awardNumber, lead_site: leadSite },
        headers: this.authHeaders(),
        signal: options.signal
      });
      return this.toFullAward(response.data);
    } catch (error) {
      if (isNotFound(error)) {
        return null;
      }
      throw toApiError(error, SERVICE, 'award number lookup', this.apiKey);
    }
  }

  /** Keyed: organizations matching a ROR ID fragment or a name fragment */
  async lookupOrganization(
    query: string,
    by: 'ror' | 'name',
    options: RequestOptions = {}
  ): Promise<OrganizationMatch[]> {
    const path = by === 'ror' ? 'ror-lookup' : 'affil-lookup';
    try {
      const response = await this.client.get<Record<string, unknown>>(
        `/tools/${path}/${encodeURIComponent(query)}`,
        { headers: this.authHeaders(), signal: options.signal }
      );
      const data = response.data ?? {};
      const list = data[by === 'ror' ? 'ror_obj' : 'affil_obj'];
      if (!Array.isArray(list)) {
        throw new OstiApiError(`Unexpected ${SERVICE} ${path} response`);
      }
      return list.map((item: Record<string, unknown>) => {
        const match: OrganizationMatch = {};
        if (typeof item.ror_id === 'string' && item.ror_id) {
          match.rorId = item.ror_id;
        }
        if (typeof item.ror_name === 'string' && item.ror_name) {
          match.name = item.ror_name;
        }
        if (typeof item.country_code === 'string' && item.country_code) {
          match.countryCode = item.country_code;
        }
        return match;
      });
    } catch (error) {
      throw toApiError(error, SERVICE, 'organization lookup', this.apiKey);
    }
  }

  private authHeaders(): Record<string, string> {
    if (!this.apiKey) {
      throw new OstiApiError(
        'This lookup needs an OSTI Award DOI Service API key; set OSTI_API_KEY'
      );
    }
    return { Authorization: `Bearer ${this.apiKey}` };
  }

  private toFullAward(data: RawFullAward): OstiAward {
    if (typeof data !== 'object' || data === null || data.osti_id === undefined) {
      throw new OstiApiError(`Unexpected ${SERVICE} record response (no osti_id)`);
    }
    return normalizeAward(data);
  }
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { response?: { status?: number } }).response?.status === 404
  );
}

/**
 * Prepare GET /search parameters: trim strings, drop empty values, strip
 * hyphens from q (the API would strip them anyway, gluing the words
 * together), clamp rows, and default q to "*" when nothing else is given.
 */
export function prepareSearchParams(params: AwardSearchParams): AwardSearchParams {
  const query: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(params)) {
    const value: unknown = typeof raw === 'string' ? raw.trim() : raw;
    if (value !== undefined && value !== null && value !== '') {
      query[key] = value;
    }
  }
  const prepared = query as AwardSearchParams;
  if (prepared.q !== undefined) {
    prepared.q = hyphensToSpaces(prepared.q);
    if (prepared.q === '') {
      delete prepared.q;
    }
  }
  if (prepared.rows !== undefined) {
    prepared.rows = Math.min(Math.max(0, Math.trunc(prepared.rows)), AWARD_MAX_ROWS);
  }
  if (prepared.start !== undefined) {
    prepared.start = Math.max(0, Math.trunc(prepared.start));
  }
  return prepared;
}

/**
 * Restrict q to awards that have a value in a date field. Solr sorts missing
 * values first in ascending order (about 7,300 awards have no date_end), so
 * ascending date sorts and scans would otherwise start with undated awards.
 * The range clause has no hyphen, so it survives the API's hyphen stripping.
 */
export function withField(q: string | undefined, solrField: string): string {
  const clause = `${solrField}:[* TO *]`;
  const base = q?.trim();
  return base && base !== '*' && base !== '*:*' ? `(${base}) AND ${clause}` : clause;
}

/** The API deletes every "-" from q; a space keeps the words apart instead */
export function hyphensToSpaces(text: string): string {
  return text.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
}

function toVocabulary(data: unknown, name: string): VocabularyEntry[] {
  // /tools/sites is a map of code -> entry; the others are arrays
  const list = Array.isArray(data)
    ? data
    : typeof data === 'object' && data !== null
      ? Object.values(data)
      : undefined;
  if (!list) {
    throw new OstiApiError(`Unexpected ${SERVICE} ${name} response`);
  }
  return list
    .filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null)
    .map((e) => ({
      ...e,
      code: typeof e.code === 'string' || typeof e.code === 'number' ? String(e.code) : ''
    }))
    .filter((e) => e.code !== '');
}

/** Shared client configured from the environment */
export const ostiAwardClient = new OstiAwardClient(awardConfigFromEnv());
