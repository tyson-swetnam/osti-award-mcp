---
type: Architecture
title: "Request flow"
description: "How a tool call travels through the server: transport, SDK validation, the tool handler, the API clients, normalization and the result, with where each kind of failure is caught."
tags: [architecture, request-flow, mcp]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: entry
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/index.ts
    title: "Server entry point (src/index.ts)"
  - id: http
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/http.ts
    title: "Streamable HTTP transport (src/http.ts)"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: tools-index
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/index.ts
    title: "Tool registry (src/tools/index.ts)"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: tools-shared
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/shared.ts
    title: "Tool definition and paging envelope"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
---

# Request flow

```text
MCP client
  -> transport: stdio, or Streamable HTTP at /mcp            src/index.ts, src/http.ts
  -> McpServer (SDK 2.x): validates arguments with Zod        src/server.ts, src/types/mcp-tools.types.ts
  -> tool handler: maps arguments to API parameters           src/tools/*.ts
  -> API client: HTTP with retries, cache, cancellation       src/client/*.ts
  -> normalize: upstream record -> OstiAward / OstiRecord     src/utils/normalize.ts
  -> envelope: summary or full records, paging, hint          src/tools/shared.ts
  -> CallToolResult: structuredContent + JSON text (+ hint)   src/server.ts
```

1. **Transport.** `src/index.ts` picks stdio unless `--http` or `MCP_TRANSPORT=http` is set. The HTTP transport
   checks Origin (and Host, when an allow list applies) and hands the request to an SDK handler that builds its
   server with the same `createServer()` factory.[^entry] [^http]
2. **Server.** `createServer()` builds an `McpServer` with the instructions, registers each tool in the registry
   (skipping `requiresApiKey` tools when no key is set) and the three resource templates.[^server]
   [^tools-index]
3. **Validation.** The SDK parses arguments with the tool's Zod input schema, applying defaults and refinements.
   A failure becomes an `Input validation error` tool result; the handler never runs.[^server] [^schemas]
4. **Handler.** Each tool is a `ToolDefinition` with name, title, description, schemas and a `handler(args, ctx)`.
   The handler gets the request's `AbortSignal`, so a client cancellation aborts the HTTP request.[^tools-shared]
   [^server]
5. **Client.** The handler calls `ostiAwardClient` or `ostiRecordsClient`; see [API clients](clients.md).
6. **Normalization.** Raw records become `OstiAward` or `OstiRecord`; see [Normalization](normalization.md).
7. **Result.** `toCallToolResult` returns `structuredContent`, a JSON text copy, and the paging hint as a second
   text block; the SDK checks `structuredContent` against the output schema.[^server] [^server-tests]

Any error thrown by a handler (not found, upstream failure, unexpected body) is caught in the registration wrapper
and returned as an `isError` result with the message; each call is logged with its duration.[^server] Resource
reads follow the same path but throw `ResourceNotFoundError` instead.[^server] See [Errors](../reference/errors.md).

[^entry]: Server entry point (src/index.ts)
[^http]: Streamable HTTP transport (src/http.ts)
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^tools-index]: Tool registry (src/tools/index.ts)
[^schemas]: Tool input and output schemas
[^tools-shared]: Tool definition and paging envelope
[^server-tests]: MCP protocol tests
