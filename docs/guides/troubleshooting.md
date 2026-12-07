---
type: Guide
title: "Troubleshooting"
description: "Symptoms, causes and fixes for common problems: missing tools, failing tool calls, empty or partial searches, HTTP 403 and connection errors, and where to find logs."
tags: [troubleshooting, errors, logs]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: search-awards
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-awards.ts
    title: "search_osti_awards handler"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: http
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/http.ts
    title: "Streamable HTTP transport (src/http.ts)"
  - id: logger
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/logger.ts
    title: "Logger configuration (src/utils/logger.ts)"
---

# Troubleshooting

## The keyed tools are missing

`lookup_award_by_number` and `lookup_organization` are registered only when `OSTI_API_KEY` is set (and not blank)
in the server's environment when it starts.[^server] [^http-base] Set it in the client's `env` block and restart
the client.

## A keyed tool fails with HTTP 401 or 403

The message reads `... failed (HTTP 401: the API key is missing, invalid or lacks permission)`, or the same with
`HTTP 403` when the API rejects the key. Check the key in
your Award DOI Service profile.[^http-base]

## A search finds nothing

- `leadSite` is case-sensitive: `EMSL` matches, `emsl` does not. Use `list_osti_vocabularies` with
  `vocabulary: "sites"` for the codes.[^probe]
- `keyword` words are ORed, but Solr field syntax such as `funder_name:` or `award_funding_type:` matches nothing,
  because funders and persons are child documents upstream.[^probe]
- `title` requires every word to appear in the title.[^search-awards]

## A date search says the result may be partial

Date ranges are applied by scanning at most 3,000 awards on the client.[^award-client] When `dateScan.complete` is
`false`, add criteria such as `leadSite`, `keyword` or `investigator` so the scan reaches the date bound. See
[search_osti_awards](../tools/search-osti-awards.md).

## search_osti_records rejects the offset

OSTI.GOV pages by page number, so `offset` must be a multiple of `limit`; use `nextOffset` from the previous
result.[^schemas]

## HTTP 403 from /mcp

The Host or Origin check rejected the request. Set `MCP_ALLOWED_HOSTS` (and `MCP_ALLOWED_ORIGINS` for browsers)
to the names clients use. See [HTTP transport](http-transport.md).[^http]

## Upstream errors

Messages such as `OSTI Award API search failed (HTTP 503)` come from the API after the client's retries;
`timed out` means every attempt exceeded `OSTI_API_TIMEOUT_MS`. See [Errors](../reference/errors.md).[^http-base]

## Logs

All logs go to stderr (never stdout, which carries MCP messages in stdio mode). Set `LOG_LEVEL=debug` to see each
upstream request. With `NODE_ENV=production` the server also writes `logs/error.log` and `logs/combined.log`.
[^logger]

[^server]: MCP server factory, instructions and resources (src/server.ts)
[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^probe]: Live API probe script (run 2026-12-06)
[^search-awards]: search_osti_awards handler
[^award-client]: OSTI Award DOI Service client
[^schemas]: Tool input and output schemas
[^http]: Streamable HTTP transport (src/http.ts)
[^logger]: Logger configuration (src/utils/logger.ts)
