---
type: Reference
title: "Errors"
description: "How tool calls, resource reads and HTTP requests fail, with the exact messages the server and its clients produce and which failures are retried."
tags: [reference, errors, retries, validation]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-15T17:38:26Z" }
sources:
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: get-award
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/get-award.ts
    title: "get_osti_award handler"
  - id: get-record
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/get-record.ts
    title: "get_osti_record handler"
  - id: lookup-number
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/lookup-award-by-number.ts
    title: "lookup_award_by_number handler"
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
  - id: award-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-award-client.test.ts
    title: "Award client tests"
  - id: fx-solr400
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/solr-400.json
    title: "Live HTTP 400 body for sort=bogus"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: records-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-records-client.ts
    title: "OSTI.GOV records client"
  - id: http-base-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/http-base.test.ts
    title: "HTTP plumbing tests"
  - id: http
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/http.ts
    title: "Streamable HTTP transport (src/http.ts)"
  - id: http-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/http.test.ts
    title: "HTTP transport tests"
---

# Errors

## Tool errors

A failed tool call returns a result with `isError: true` and one text block holding the message; it is never a
protocol error.[^server] [^server-tests]

**Invalid input.** The SDK validates arguments before the handler runs; the text starts with
`Input validation error` and names the rule, for example `Give at least one search criterion: ...`,
`Invalid date: expected YYYY-MM-DD`, `keyword has an unmatched double quote`,
`Filter on start dates or end dates, not both in one search`, `Give exactly one of ostiId or doi` or
`offset (3) must be a multiple of limit (20); the OSTI.GOV API pages by page number`.[^schemas] No API call is
made.[^server-tests]

**Not found.**[^get-award] [^get-record] [^lookup-number]

- `No OSTI award with OSTI ID <id>`
- `No OSTI award with DOI <doi>`
- `No OSTI.GOV record with OSTI ID <id>`
- `No award <awardNumber> at lead site <leadSite>`

**Upstream failures** read `<service> <operation> failed (<reason>)`, where the service is `OSTI Award API` or
`OSTI.GOV records API`, and the reason is:[^http-base]

| Reason | When |
|---|---|
| `HTTP <status>: <detail>` | An error status; the detail is the Solr `error.msg` of a 400, the Award API's `errors[].detail`, or v1's `errorDescription` |
| `HTTP 401: the API key is missing, invalid or lacks permission` (or `HTTP 403: ...`) | 401 (no key) or 403 (invalid key) |
| `timed out` | Every attempt exceeded the timeout |
| the network error message | Connection failures |

For example, `sort=bogus` gives `OSTI Award API search failed (HTTP 400: Can't determine a Sort Order (asc or desc)
in sort spec 'bogus', pos=5)`.[^award-client-tests] [^fx-solr400] A cancelled call gives
`<service> <operation> was cancelled`.[^http-base]

**Unexpected bodies** are errors, never empty results: `Unexpected OSTI Award API search response (no
"response.docs" list)`, `Unexpected OSTI Award API record response (no osti_id)`, and
`Unexpected OSTI.GOV records API search response (not a JSON list): HTTP 200, application/xml, 32 characters, body:
"..."`.[^award-client] [^records-client]

**Rate limits.** OSTI.GOV signals a rate limit with an HTTP 200 "Too Many Requests" HTML page. The records client
retries it with backoff; if it persists the error is `OSTI.GOV records API <operation> was rate limited: OSTI.GOV
answered with a "Too Many Requests" page <n> times. Wait a minute and try again.`[^records-client]
See [OSTI.GOV records API](../osti-api/records-api.md).

**Missing key.** Calling a keyed client method without a key fails with
`This lookup needs an OSTI Award DOI Service API key; set OSTI_API_KEY` (the tools are not registered then).
[^award-client]

## Retries

Network errors, timeouts and HTTP 429, 502, 503 and 504 are retried, by default twice, with exponential backoff
from 1 second; each attempt gets the full timeout. HTTP 400, 401, 403, 404 and 500 are not retried, and neither
are cancellations.[^http-base] [^award-client-tests]

## Redaction

The API key is removed from every error message and log line, and any `Bearer` token is replaced by
`Bearer [redacted]`.[^http-base] [^http-base-tests]

## Resource errors

A missing award or record, a malformed ID, or an unknown vocabulary is a protocol error (`ResourceNotFoundError`,
JSON-RPC code -32602).[^server] [^server-tests]

## HTTP errors

Over HTTP, a rejected Host or Origin gets 403 with a JSON-RPC error, an unknown path gets 404, and a non-GET
`/health` gets 405.[^http] [^http-tests]

[^server]: MCP server factory, instructions and resources (src/server.ts)
[^server-tests]: MCP protocol tests
[^schemas]: Tool input and output schemas
[^get-award]: get_osti_award handler
[^get-record]: get_osti_record handler
[^lookup-number]: lookup_award_by_number handler
[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^award-client-tests]: Award client tests
[^fx-solr400]: Live HTTP 400 body for sort=bogus
[^award-client]: OSTI Award DOI Service client
[^records-client]: OSTI.GOV records client
[^http-base-tests]: HTTP plumbing tests
[^http]: Streamable HTTP transport (src/http.ts)
[^http-tests]: HTTP transport tests
