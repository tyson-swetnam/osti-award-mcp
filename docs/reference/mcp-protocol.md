---
type: Reference
title: "MCP protocol"
description: "The MCP protocol eras the server speaks, its server info and instructions, the tools and resource templates it registers, and the annotations and result format of every tool."
tags: [reference, mcp, protocol]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: entry
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/index.ts
    title: "Server entry point (src/index.ts)"
  - id: http
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/http.ts
    title: "Streamable HTTP transport (src/http.ts)"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
  - id: http-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/http.test.ts
    title: "HTTP transport tests"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: package-json
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/package.json
    title: "package.json"
  - id: tools-index
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/index.ts
    title: "Tool registry (src/tools/index.ts)"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
---

# MCP protocol

## Eras

The server is built on the MCP TypeScript SDK 2.x and serves both protocol eras from one factory: 2025-era clients
that open with `initialize` (for example `2025-11-25`) and clients that negotiate the `2026-07-28` revision.
[^entry] [^http] The protocol and HTTP tests run every check on both eras.[^server-tests] [^http-tests]

## Server info

| Field | Value |
|---|---|
| `name` | `osti-award-mcp` (from package.json) |
| `title` | `OSTI Awards` |
| `version` | from package.json |
| `websiteUrl` | `https://www.osti.gov/api/docs/adsapi/introduction` |

[^server] [^package-json]

## Instructions

Without an API key the server sends these instructions:[^server]

```text
Tools for two public U.S. Department of Energy OSTI APIs: the Award DOI Service (DOE awards with DOIs, mostly user-facility allocations and lab awards, about 18,000) and OSTI.GOV (DOE-funded articles, reports, datasets and software).

- search_osti_awards returns 25 compact awards per call by default (limit up to 100); page with offset (use nextOffset). Default order is relevance with keyword/title, newest start date otherwise.
- keyword matches any of its words; join words with uppercase AND to require all, or quote one phrase. Field syntax such as award_description:plasma works in keyword only. The API deletes hyphens from keyword text, so hyphens are sent as spaces.
- title, awardNumber, awardDoi, investigator (any part of the name, case-insensitive) and leadSite (exact, case-sensitive code such as EMSL, JGI, ANL-APS; list_osti_vocabularies "sites" lists them) are exact filters.
- Date ranges (startDateFrom/To or endDateFrom/To, YYYY-MM-DD) are applied by scanning on the client, up to 3,000 awards. dateScan.complete false means the result may be partial: add other criteria to narrow it.
- Search results have investigator names but no affiliations, ORCID iDs or related identifiers: call get_osti_award (by ostiId or doi) for the full record. Award status codes such as "V" are passed through as served.
- search_osti_records and get_osti_record cover OSTI.GOV publications. Their offset must be a multiple of limit. There is no reliable link from an award to its publications; get_osti_award with resolveRelated looks up the award's related DOIs when it lists any.
- Resources: osti://award/{ostiId}, osti://record/{ostiId}, osti://vocabulary/{name}.
```

With a key it appends one line:[^server]

```text
- lookup_award_by_number and lookup_organization use the configured OSTI API key.
```

## Tools

Five tools are always registered: `search_osti_awards`, `get_osti_award`, `list_osti_vocabularies`,
`search_osti_records` and `get_osti_record`. `lookup_award_by_number` and `lookup_organization` are added when
`OSTI_API_KEY` is set.[^server] [^tools-index] Every tool has an input and an output schema and the annotations
`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true` and `openWorldHint: true`.[^server]
[^server-tests]

A successful result has `structuredContent` (validated by the SDK against the output schema) and a text block with
the same JSON; search results add their `hint` as a second text block.[^server] Output schemas are loose, so new
upstream fields do not cause errors, but a wrong type does (`Output validation error`).[^schemas] [^server-tests]

## Resource templates

`osti://award/{ostiId}`, `osti://record/{ostiId}` and `osti://vocabulary/{name}`, all `application/json` and
not listable. See [Resources](../resources/index.md).[^server]

[^entry]: Server entry point (src/index.ts)
[^http]: Streamable HTTP transport (src/http.ts)
[^server-tests]: MCP protocol tests
[^http-tests]: HTTP transport tests
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^package-json]: package.json
[^tools-index]: Tool registry (src/tools/index.ts)
[^schemas]: Tool input and output schemas
