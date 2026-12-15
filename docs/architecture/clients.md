---
type: Architecture
title: "API clients"
description: "The two upstream clients and their shared HTTP plumbing: base URLs, headers, retries with backoff, timeouts, cancellation, the TTL cache, the bounded date scan and API key handling."
tags: [architecture, http, retries, cache]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-15T17:38:26Z" }
sources:
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: records-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-records-client.ts
    title: "OSTI.GOV records client"
  - id: award-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-award-client.test.ts
    title: "Award client tests"
  - id: records-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-records-client.test.ts
    title: "Records client tests"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: http-base-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/http-base.test.ts
    title: "HTTP plumbing tests"
  - id: search-records
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-records.ts
    title: "search_osti_records handler"
---

# API clients

Two clients share the plumbing in `src/client/http-base.ts`:[^http-base]

| Client | Module | Base URL | Calls |
|---|---|---|---|
| `ostiAwardClient` | `src/client/osti-award-client.ts` | `OSTI_AWARD_API_BASE_URL` | search, record, vocabularies, keyed lookups |
| `ostiRecordsClient` | `src/client/osti-records-client.ts` | `OSTI_RECORDS_API_BASE_URL` | `/records` search and one record |

[^award-client] [^records-client] Both are module singletons configured from the environment at start-up; tests
build their own instances with a mocked axios adapter.[^award-client-tests] [^records-client-tests]

## HTTP plumbing

- **Headers.** `User-Agent: osti-award-mcp/<version>` and `Accept: application/json` on every request.[^http-base]
- **Timeouts.** `OSTI_API_TIMEOUT_MS` per attempt (default 15 s); the timeout restarts on each retry.[^http-base]
- **Retries.** axios-retry retries network errors, timeouts and HTTP 429, 502, 503 and 504, by default twice,
  waiting `retryDelay * 2^(n-1)` (1 s, then 2 s). Other 4xx answers and HTTP 500 are not retried: the APIs answer deterministic
  request errors with them (OSTI.GOV answers 500 for an ISO date, for example).[^http-base] [^probe]
- **Cancellation.** The MCP request's `AbortSignal` is passed to axios; a cancelled request is never retried and
  fails with `... was cancelled`.[^http-base] [^http-base-tests]
- **Errors.** `toApiError` turns every failure into an `OstiApiError` with a message built from the status and
  the upstream detail, and redacts the API key.[^http-base] See [Errors](../reference/errors.md).

## Cache

`TtlCache` holds at most 200 entries, never stores failures, and shares one in-flight promise between concurrent
callers of the same key.[^http-base] [^http-base-tests] It caches only two things: date-scan results (for
`OSTI_API_CACHE_TTL_MS`, default 5 minutes, so paging through a scan does not rescan) and vocabularies (24 hours).
Plain searches and record fetches are not cached. `OSTI_API_CACHE_TTL_MS=0` disables both.[^award-client]

## Award search and the date scan

`prepareSearchParams` trims values, drops empty ones, turns hyphens in `q` into spaces (the API deletes them),
clamps `rows` to 0-1000 and keeps `start` at 0 or more.[^award-client] [^award-client-tests]

`scanByDate` reads pages of 500 sorted by the date field, keeps awards inside the inclusive range, and stops when
a date passes the bound, the results end, or 3,000 awards have been read. It reports how many it scanned and
whether the scan was complete.[^award-client] See [GET /search](../osti-api/award-search.md) for why it exists.

## API key

`OSTI_API_KEY` is read once. The award client sends `Authorization: Bearer <key>` only on the keyed endpoints, and
throws before any request when a keyed method is called without a key. The records client never sends it.
[^award-client] [^records-client] [^award-client-tests]

## Records client

The records client trims and drops empty parameters, reads the total from `X-Total-Count`, and rejects a body
that is not a JSON list instead of returning an empty list, describing its status, content type, length and first
200 characters. The one exception is OSTI.GOV's rate-limit answer, an HTTP 200 HTML page titled "Too Many
Requests": the client waits and retries it with backoff, because the axios retry policy only acts on error
statuses.[^records-client] [^records-client-tests] The
[search_osti_records](../tools/search-osti-records.md) handler converts `offset` and `limit` to `page` and `rows`
and dates to `MM/DD/YYYY` before calling it.[^search-records] See [OSTI.GOV records API](../osti-api/records-api.md).

[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^award-client]: OSTI Award DOI Service client
[^records-client]: OSTI.GOV records client
[^award-client-tests]: Award client tests
[^records-client-tests]: Records client tests
[^probe]: Live API probe script (run 2026-12-06)
[^http-base-tests]: HTTP plumbing tests
[^search-records]: search_osti_records handler
