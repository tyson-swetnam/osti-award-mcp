---
type: Reference
title: "Configuration"
description: "Every environment variable and command-line flag the server reads, with defaults from the code and fallback rules."
tags: [reference, configuration, environment]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
  - id: http
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/http.ts
    title: "Streamable HTTP transport (src/http.ts)"
  - id: env-example
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/.env.example
    title: "Example environment (.env.example)"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: records-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-records-client.ts
    title: "OSTI.GOV records client"
  - id: http-base-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/http-base.test.ts
    title: "HTTP plumbing tests"
  - id: entry
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/index.ts
    title: "Server entry point (src/index.ts)"
  - id: logger
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/logger.ts
    title: "Logger configuration (src/utils/logger.ts)"
---

# Configuration

The server reads only environment variables and one flag; it does not load `.env` files.[^http-base] [^http]
[^env-example]

## OSTI APIs

| Variable | Default | Meaning |
|---|---|---|
| `OSTI_API_KEY` | unset | Award DOI Service API key. Enables the keyed tools; sent only to keyed endpoints |
| `OSTI_AWARD_API_BASE_URL` | `https://www.osti.gov/award-doi-service/api/v1` | Award DOI Service root |
| `OSTI_RECORDS_API_BASE_URL` | `https://www.osti.gov/api/v1` | OSTI.GOV records API root |
| `OSTI_API_TIMEOUT_MS` | `15000` | Per-attempt timeout |
| `OSTI_API_MAX_RETRIES` | `2` | Retries after the first attempt |
| `OSTI_API_CACHE_TTL_MS` | `300000` | Lifetime of cached date scans; `0` disables caching, including the 24-hour vocabulary cache |

[^award-client] [^records-client] [^http-base]

Numbers that are blank, not finite or negative fall back to the default. A blank `OSTI_API_KEY` counts as unset.
[^http-base] [^http-base-tests]

## Transport

| Setting | Default | Meaning |
|---|---|---|
| `--http` flag or `MCP_TRANSPORT=http` | stdio | Serve Streamable HTTP instead of stdio |
| `HOST` | `127.0.0.1` | HTTP bind address |
| `PORT` | `3000` | HTTP port |
| `MCP_ALLOWED_HOSTS` | localhost names on loopback, else none | Host header allow list |
| `MCP_ALLOWED_ORIGINS` | localhost names | Origin allow list |

[^entry] [^http] See [HTTP transport](../guides/http-transport.md).

## Logging

| Variable | Default | Meaning |
|---|---|---|
| `LOG_LEVEL` | `info` | `error`, `warn`, `info`, `debug` |
| `NODE_ENV` | unset | `production` adds `logs/error.log` and `logs/combined.log` |

Every log line goes to stderr.[^logger]

[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^http]: Streamable HTTP transport (src/http.ts)
[^env-example]: Example environment (.env.example)
[^award-client]: OSTI Award DOI Service client
[^records-client]: OSTI.GOV records client
[^http-base-tests]: HTTP plumbing tests
[^entry]: Server entry point (src/index.ts)
[^logger]: Logger configuration (src/utils/logger.ts)
