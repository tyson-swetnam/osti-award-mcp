---
type: Guide
title: "Connecting clients"
description: "How to register the server with Claude Desktop, Claude Code and other MCP clients, over stdio, through Docker, or by URL over HTTP, and how to pass the optional API key."
tags: [clients, claude, configuration, stdio]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: entry
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/index.ts
    title: "Server entry point (src/index.ts)"
  - id: mcp-config
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/mcp-config.json
    title: "Example Claude Desktop config"
  - id: mcp-example
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/.mcp.json.example
    title: "Example Claude Code project config"
  - id: dockerfile
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/Dockerfile
    title: "Dockerfile"
  - id: http
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/http.ts
    title: "Streamable HTTP transport (src/http.ts)"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: adsapi-docs
    resource: https://www.osti.gov/api/docs/adsapi/introduction
    title: "OSTI Award DOI Service API documentation"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
---

# Connecting clients

The server speaks MCP over stdio by default, which is what desktop clients start as a subprocess.[^entry] Use the
absolute path of `build/index.js` after [Installation](installation.md).

## Claude Desktop

Add the server to `claude_desktop_config.json`:[^mcp-config]

```json
{
  "mcpServers": {
    "osti-awards": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/osti-award-mcp/build/index.js"],
      "env": { "LOG_LEVEL": "info" }
    }
  }
}
```

## Claude Code

```bash
claude mcp add osti-awards -- node /ABSOLUTE/PATH/TO/osti-award-mcp/build/index.js
```

Or copy `.mcp.json.example` to `.mcp.json` in the checkout; it runs `node build/index.js` and passes
`OSTI_API_KEY` through from your environment if it is set.[^mcp-example]

## Docker

Use `docker` as the command and `["run", "--rm", "-i", "osti-award-mcp"]` as the arguments; `-i` keeps stdin open
for the stdio transport.[^dockerfile]

## Over HTTP

Clients that connect by URL use `http://<host>:3000/mcp` after starting the server with `--http`; see
[HTTP transport](http-transport.md).[^http]

## The optional API key

Set `OSTI_API_KEY` in the server's `env` block to enable [lookup_award_by_number](../tools/lookup-award-by-number.md)
and [lookup_organization](../tools/lookup-organization.md).[^server] Keys come from a service account profile in the
Award DOI Service.[^adsapi-docs] The key is sent only to the keyed endpoints and is redacted from errors and logs.
[^award-client] [^http-base]

## Check the connection

Ask the assistant to list the tools, or to run `list_osti_vocabularies` with `vocabulary: "sites"`. Without a key
there are five tools; with one there are seven.[^server-tests]

[^entry]: Server entry point (src/index.ts)
[^mcp-config]: Example Claude Desktop config
[^mcp-example]: Example Claude Code project config
[^dockerfile]: Dockerfile
[^http]: Streamable HTTP transport (src/http.ts)
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^adsapi-docs]: OSTI Award DOI Service API documentation
[^award-client]: OSTI Award DOI Service client
[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^server-tests]: MCP protocol tests
