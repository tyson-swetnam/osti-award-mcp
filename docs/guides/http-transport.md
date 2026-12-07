---
type: Guide
title: "HTTP transport"
description: "How to run the server over Streamable HTTP, with the /mcp and /health endpoints, the HOST and PORT settings, and the Host and Origin checks that protect against DNS rebinding."
tags: [http, transport, security, deployment]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: entry
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/index.ts
    title: "Server entry point (src/index.ts)"
  - id: http
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/http.ts
    title: "Streamable HTTP transport (src/http.ts)"
  - id: http-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/http.test.ts
    title: "HTTP transport tests"
  - id: compose
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/docker-compose.yml
    title: "Docker Compose file"
---

# HTTP transport

Start the server with `--http` or `MCP_TRANSPORT=http`:[^entry]

```bash
npm start -- --http
# or
MCP_TRANSPORT=http PORT=8080 node build/index.js
```

## Endpoints

| Path | Method | Response |
|---|---|---|
| `/mcp` | POST, GET, DELETE | MCP Streamable HTTP, both protocol eras |
| `/health` | GET | `{"status":"ok","version":"<version>"}`; other methods get 405 |
| anything else | any | 404 with `{"error":"Not found; the MCP endpoint is /mcp"}` |

Each request to `/mcp` is served by a server built from the same factory as stdio, so the tools are identical.
[^http] [^http-tests]

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `3000` | Port; an invalid value falls back to 3000 |
| `MCP_ALLOWED_HOSTS` | localhost names when bound to loopback; empty otherwise | Comma-separated Host header names to accept; empty disables the check |
| `MCP_ALLOWED_ORIGINS` | `localhost`, `127.0.0.1`, `[::1]` | Comma-separated Origin hostnames browsers may use |

[^http]

## Host and Origin checks

On loopback the server rejects requests whose Host header is not a localhost name, which blocks DNS-rebinding
attacks from web pages; it answers 403 with a JSON-RPC error.[^http] [^http-tests] When you bind to `0.0.0.0` (as
the Docker image does) the Host check is off unless you set `MCP_ALLOWED_HOSTS` to the names clients use, such as
your proxy's public host.[^http] [^compose]

There is no authentication on `/mcp`; put the server behind a proxy that authenticates if you expose it.

[^entry]: Server entry point (src/index.ts)
[^http]: Streamable HTTP transport (src/http.ts)
[^http-tests]: HTTP transport tests
[^compose]: Docker Compose file
