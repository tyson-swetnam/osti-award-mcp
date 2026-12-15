/**
 * Shared HTTP plumbing for the OSTI clients: environment configuration, an
 * axios instance with the retry policy, error mapping and a small TTL cache.
 *
 * Retry policy: network errors, timeouts, 429, 502, 503 and 504 are retried
 * with exponential backoff (each attempt gets the full timeout). 4xx answers
 * (bad query syntax, 401 without a key, 404) and HTTP 500 are not: the Award
 * DOI Service answers deterministic request errors with them.
 */

import axios, { AxiosError, AxiosInstance } from 'axios';
import axiosRetry from 'axios-retry';
import { logger } from '../utils/logger.js';
import { VERSION } from '../version.js';

export const USER_AGENT = `osti-award-mcp/${VERSION}`;

/** Retries after the first attempt, unless ClientConfig.maxRetries says otherwise */
export const DEFAULT_MAX_RETRIES = 2;
/** Base backoff delay in ms, unless ClientConfig.retryDelay says otherwise */
export const DEFAULT_RETRY_DELAY_MS = 1000;

export interface ClientConfig {
  baseURL?: string;
  /** Per-attempt timeout in ms */
  timeout?: number;
  /** Retries after the first attempt */
  maxRetries?: number;
  /** Base delay for exponential backoff in ms */
  retryDelay?: number;
  /** How long cached responses live, in ms (0 disables) */
  cacheTtlMs?: number;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

function envNumber(env: NodeJS.ProcessEnv, name: string): number | undefined {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Shared settings from OSTI_API_* environment variables */
export function sharedConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ClientConfig {
  return {
    timeout: envNumber(env, 'OSTI_API_TIMEOUT_MS'),
    maxRetries: envNumber(env, 'OSTI_API_MAX_RETRIES'),
    cacheTtlMs: envNumber(env, 'OSTI_API_CACHE_TTL_MS')
  };
}

/** Optional Award DOI Service API key (enables the keyed lookup tools) */
export function apiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const key = env.OSTI_API_KEY?.trim();
  return key ? key : undefined;
}

const RETRY_STATUSES = new Set([429, 502, 503, 504]);

export function isCancel(error: unknown): boolean {
  return axios.isCancel(error) || (axios.isAxiosError(error) && error.code === 'ERR_CANCELED');
}

/** Build an axios instance with the shared headers and retry policy */
export function createHttpClient(
  service: string,
  config: ClientConfig,
  defaultBaseURL: string
): AxiosInstance {
  const {
    baseURL = defaultBaseURL,
    timeout = 15000,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryDelay = DEFAULT_RETRY_DELAY_MS
  } = config;
  const client = axios.create({
    baseURL,
    timeout,
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }
  });

  axiosRetry(client, {
    retries: maxRetries,
    // Each attempt gets the full timeout; otherwise a timed-out request
    // would never be retried
    shouldResetTimeout: true,
    retryDelay: (retryCount) => {
      const delay = retryDelay * 2 ** (retryCount - 1);
      logger.debug(`Retrying ${service} request`, { retryCount, delay });
      return delay;
    },
    retryCondition: (error: AxiosError) => {
      if (isCancel(error)) {
        return false;
      }
      const status = error.response?.status;
      return (
        axiosRetry.isNetworkError(error) ||
        error.code === 'ECONNABORTED' ||
        (status !== undefined && RETRY_STATUSES.has(status))
      );
    }
  });

  client.interceptors.request.use((request) => {
    logger.debug(`${service} request`, { url: request.url, params: request.params as unknown });
    return request;
  });
  return client;
}

/** Error raised for a failed upstream call; status is the HTTP status if any */
export class OstiApiError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = 'OstiApiError';
  }
}

/**
 * Pull a readable reason out of an error body. Handles the Award DOI
 * Service's {"errors":[{status,detail}]} (where a Solr 400's detail is itself
 * a JSON document with error.msg) and OSTI.GOV v1's {statusCode,
 * statusMessage, errorDescription}.
 */
export function errorDetail(body: unknown): string | undefined {
  if (typeof body === 'string') {
    const text = body.trim();
    if (text.startsWith('{') || text.startsWith('[')) {
      try {
        return errorDetail(JSON.parse(text));
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
  if (typeof body !== 'object' || body === null) {
    return undefined;
  }
  const record = body as Record<string, unknown>;

  if (Array.isArray(record.errors)) {
    const details = record.errors
      .map((e: unknown) => {
        const detail = (e as { detail?: unknown } | null)?.detail;
        if (typeof detail !== 'string') {
          return undefined;
        }
        return solrMessage(detail) ?? detail.trim();
      })
      .filter((d): d is string => Boolean(d));
    return details.length > 0 ? details.join('; ') : undefined;
  }
  if (typeof record.errorDescription === 'string') {
    return record.errorDescription;
  }
  const solr = (record.error as { msg?: unknown } | undefined)?.msg;
  return typeof solr === 'string' ? solr : undefined;
}

function solrMessage(detail: string): string | undefined {
  const text = detail.trim();
  if (!text.startsWith('{')) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(text) as { error?: { msg?: unknown } };
    return typeof parsed.error?.msg === 'string' ? parsed.error.msg : undefined;
  } catch {
    return undefined;
  }
}

/** Remove a bearer token or api key from text that may reach logs or users */
export function redact(text: string, secret: string | undefined): string {
  let out = text.replace(/Bearer\s+[^\s"',]+/gi, 'Bearer [redacted]');
  if (secret) {
    out = out.split(secret).join('[redacted]');
  }
  return out;
}

/** Map any failure to an Error with a short, model-readable message */
export function toApiError(
  error: unknown,
  service: string,
  operation: string,
  secret?: string
): Error {
  if (error instanceof OstiApiError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    if (isCancel(error)) {
      return new OstiApiError(`${service} ${operation} was cancelled`);
    }
    const status = error.response?.status;
    const detail = errorDetail(error.response?.data);
    let reason: string;
    if (status === 401 || status === 403) {
      reason = `HTTP ${status}: the API key is missing, invalid or lacks permission`;
    } else if (status) {
      reason = `HTTP ${status}${detail ? `: ${detail}` : ''}`;
    } else if (error.code === 'ECONNABORTED') {
      reason = 'timed out';
    } else {
      reason = error.message || 'network error';
    }
    logger.error(`${service} request failed`, {
      operation,
      status,
      url: redact(error.config?.url ?? '', secret)
    });
    return new OstiApiError(redact(`${service} ${operation} failed (${reason})`, secret), status);
  }
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Small TTL cache for successful responses. Concurrent identical calls share
 * one in-flight promise; failures are never cached. The shared fetch never
 * uses a caller's signal, so one caller cancelling doesn't fail the others;
 * each caller's signal only abandons its own wait.
 */
export class TtlCache {
  private readonly entries = new Map<string, { expires: number; value: Promise<unknown> }>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 200
  ) {}

  async wrap<T>(
    key: string,
    compute: (signal: AbortSignal | undefined) => Promise<T>,
    signal: AbortSignal | undefined,
    cancelledMessage: string,
    ttlMs = this.ttlMs
  ): Promise<T> {
    if (ttlMs <= 0) {
      return compute(signal);
    }
    const cached = this.entries.get(key);
    if (cached && cached.expires > Date.now()) {
      return withAbort(cached.value as Promise<T>, signal, cancelledMessage);
    }
    const value = compute(undefined);
    this.entries.set(key, { expires: Date.now() + ttlMs, value });
    this.prune();
    value.catch(() => {
      if (this.entries.get(key)?.value === value) {
        this.entries.delete(key);
      }
    });
    return withAbort(value, signal, cancelledMessage);
  }

  clear(): void {
    this.entries.clear();
  }

  private prune(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expires <= now || this.entries.size > this.maxEntries) {
        this.entries.delete(key);
      }
    }
  }
}

/** Wait ms milliseconds, or reject with cancelledMessage as soon as the signal aborts */
export function sleep(
  ms: number,
  signal: AbortSignal | undefined,
  cancelledMessage: string
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new OstiApiError(cancelledMessage));
      return;
    }
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new OstiApiError(cancelledMessage));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Settle with the promise, or reject as cancelled when the signal aborts first */
export function withAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal | undefined,
  cancelledMessage: string
): Promise<T> {
  if (!signal) {
    return promise;
  }
  const cancelled = (): Error => new OstiApiError(cancelledMessage);
  if (signal.aborted) {
    return Promise.reject(cancelled());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(cancelled());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    );
  });
}
