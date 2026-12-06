import {
  apiKeyFromEnv,
  errorDetail,
  redact,
  sharedConfigFromEnv,
  TtlCache
} from '../../src/client/http-base.js';
import { fixture } from '../support/fixtures.js';

describe('errorDetail', () => {
  it('extracts the Solr message from an Award API 400', () => {
    expect(errorDetail(fixture('solr-400.json'))).toBe(
      "Can't determine a Sort Order (asc or desc) in sort spec 'bogus', pos=5"
    );
  });

  it('reads plain Award API details and v1 descriptions', () => {
    expect(errorDetail(fixture('award-missing.json'))).toBe('Record was not found.');
    expect(errorDetail(fixture('record-missing.json'))).toBe('No data found for record 0');
    expect(errorDetail(JSON.stringify({ errors: [{ detail: 'x' }] }))).toBe('x');
  });

  it('returns undefined for bodies it does not understand', () => {
    expect(errorDetail('<html>')).toBeUndefined();
    expect(errorDetail(null)).toBeUndefined();
    expect(errorDetail({ errors: [{}] })).toBeUndefined();
  });
});

describe('redact', () => {
  it('removes bearer tokens and the key itself', () => {
    expect(redact('Authorization: Bearer abc.def', undefined)).toBe(
      'Authorization: Bearer [redacted]'
    );
    expect(redact('key=s3cret&x', 's3cret')).toBe('key=[redacted]&x');
  });
});

describe('configuration from the environment', () => {
  it('reads numbers and ignores invalid ones', () => {
    expect(
      sharedConfigFromEnv({
        OSTI_API_TIMEOUT_MS: '5000',
        OSTI_API_MAX_RETRIES: '-1',
        OSTI_API_CACHE_TTL_MS: ' '
      })
    ).toEqual({ timeout: 5000, maxRetries: undefined, cacheTtlMs: undefined });
  });

  it('treats a blank key as no key', () => {
    expect(apiKeyFromEnv({ OSTI_API_KEY: '  ' })).toBeUndefined();
    expect(apiKeyFromEnv({ OSTI_API_KEY: ' k ' })).toBe('k');
  });
});

describe('TtlCache', () => {
  it('shares one in-flight computation and never caches failures', async () => {
    const cache = new TtlCache(60000);
    let calls = 0;
    const compute = async () => {
      calls++;
      return calls;
    };
    const [a, b] = await Promise.all([
      cache.wrap('k', compute, undefined, 'cancelled'),
      cache.wrap('k', compute, undefined, 'cancelled')
    ]);
    expect([a, b, calls]).toEqual([1, 1, 1]);

    await expect(
      cache.wrap('bad', () => Promise.reject(new Error('boom')), undefined, 'cancelled')
    ).rejects.toThrow('boom');
    await expect(cache.wrap('bad', async () => 'ok', undefined, 'cancelled')).resolves.toBe('ok');
  });

  it('lets one caller cancel without failing the shared computation', async () => {
    const cache = new TtlCache(60000);
    let resolve: (v: string) => void = () => undefined;
    const pending = new Promise<string>((r) => (resolve = r));
    const controller = new AbortController();
    const cancelled = cache.wrap('k', () => pending, controller.signal, 'was cancelled');
    const other = cache.wrap('k', () => pending, undefined, 'was cancelled');
    controller.abort();
    resolve('done');
    await expect(cancelled).rejects.toThrow('was cancelled');
    await expect(other).resolves.toBe('done');
  });

  it('bypasses the cache when the TTL is 0', async () => {
    const cache = new TtlCache(0);
    let calls = 0;
    await cache.wrap('k', async () => ++calls, undefined, 'c');
    await cache.wrap('k', async () => ++calls, undefined, 'c');
    expect(calls).toBe(2);
  });
});
