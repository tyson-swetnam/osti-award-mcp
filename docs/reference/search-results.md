---
type: Reference
title: "Search results"
description: "The paging envelope that search_osti_awards and search_osti_records return: the record page, counts, paging fields, the paging hint and the dateScan report of client-side date filters."
tags: [reference, search, paging]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: tools-shared
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/shared.ts
    title: "Tool definition and paging envelope"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
  - id: search-awards
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-awards.ts
    title: "search_osti_awards handler"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: live-mcp-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/live/mcp.live.test.ts
    title: "Live end-to-end tests of the built server"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
---

# Search results

Both search tools return one page in the same envelope; the list is `awards` for
[search_osti_awards](../tools/search-osti-awards.md) and `records` for
[search_osti_records](../tools/search-osti-records.md).[^tools-shared] [^schemas]

| Field | Type | Meaning |
|---|---|---|
| `awards` / `records` | array | The page of records, shaped by `detail` |
| `totalResults` | integer | Total matches; a lower bound when `dateScan.complete` is `false` |
| `offset` | integer | The offset requested |
| `limit` | integer | The page size requested |
| `returned` | integer | Records on this page |
| `hasMore` | boolean | `true` when the page is not empty and the next offset is below `totalResults`. The next offset is `offset + returned` for awards and `offset + limit` for OSTI.GOV records, which page by page number |
| `nextOffset` | integer | Present only when `hasMore`: pass it as `offset` |
| `hint` | string | One line of paging guidance |
| `dateScan` | object | Awards only, when a date bound was given (below) |

[^tools-shared]

## The hint

The hint reads `Showing <returned> of <total> matching <awards|records> (offset <offset>).`, followed by
` More results are available: call again with offset=<next>.` when there is more.[^tools-shared] For an
incomplete date scan, `<total>` is written `at least <n>`. The server also sends the hint as a second text content
block, because some clients forward only the first block.[^server] [^server-tests]

## dateScan

Date bounds on awards are applied by scanning on the client (see [GET /search](../osti-api/award-search.md)):
[^search-awards] [^award-client]

| Field | Meaning |
|---|---|
| `field` | `startDate` or `endDate` |
| `scanned` | Awards examined before the scan stopped |
| `complete` | `false` when the scan hit its cap of 3,000 awards before passing the date bound |
| `note` | The sentence also appended to `hint` |

A complete note reads `Date filter applied on the client: examined <n> of <m> awards matching the other criteria;
the result is complete.`; an incomplete one ends `so more matches may exist. Narrow the search (keyword, leadSite,
investigator) for a complete result.`[^search-awards]

## Paging rules

- Award searches page with `start`/`rows` upstream and sort with an `osti_id` tiebreak, so pages do not overlap.
  [^search-awards] [^live-mcp-tests]
- OSTI.GOV pages by page number, so `offset` must be a multiple of `limit`.[^schemas]
- Neither API caps paging the way the NSF Award API does: `start=10000` works on the Award DOI Service.[^probe]

[^tools-shared]: Tool definition and paging envelope
[^schemas]: Tool input and output schemas
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^server-tests]: MCP protocol tests
[^search-awards]: search_osti_awards handler
[^award-client]: OSTI Award DOI Service client
[^live-mcp-tests]: Live end-to-end tests of the built server
[^probe]: Live API probe script (run 2026-12-06)
