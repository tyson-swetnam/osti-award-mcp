---
type: Guide
title: "Adding a tool"
description: "Steps to add a new MCP tool: schemas, handler, registry, tests and documentation."
tags: [development, tools, how-to]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
  - id: api-types
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/osti-api.types.ts
    title: "Upstream and normalized types"
  - id: normalize
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/normalize.ts
    title: "Record normalization and summaries"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: tools-shared
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/shared.ts
    title: "Tool definition and paging envelope"
  - id: tools-index
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/index.ts
    title: "Tool registry (src/tools/index.ts)"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: award-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-award-client.test.ts
    title: "Award client tests"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
  - id: live-api-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/live/api.live.test.ts
    title: "Live client tests"
  - id: check-docs
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/check-docs.sh
    title: "Docs bundle check script"
---

# Adding a tool

1. **Probe the endpoint.** Call it with curl (or extend `scripts/probe-osti-api.sh`) and note which parameters it
   honours; the documentation is not always right.[^probe] Save a trimmed response under `tests/fixtures/`.
2. **Client method.** Add a method to the right client in `src/client/`, taking `RequestOptions` so it gets the
   abort signal, and going through the shared error handling. Send the API key only if the endpoint needs it.
   [^award-client] [^http-base]
3. **Types.** Add the raw upstream type to `src/types/osti-api.types.ts` and normalize it in
   `src/utils/normalize.ts` if it is a record.[^api-types] [^normalize]
4. **Schemas.** Add the Zod input and output schemas to `src/types/mcp-tools.types.ts`. Give every field a
   description; the SDK publishes them to clients and validates both directions.[^schemas]
5. **Handler.** Create `src/tools/<name>.ts` exporting a `ToolDefinition` (`name`, `title`, `description`,
   `inputSchema`, `outputSchema`, `handler`, and `requiresApiKey: true` if it needs a key). Throw `NotFoundError`
   or let client errors propagate; the server turns them into tool errors.[^tools-shared]
6. **Register.** Add it to `allTools` in `src/tools/index.ts`, and mention it in `SERVER_INSTRUCTIONS` in
   `src/server.ts`.[^tools-index] [^server]
7. **Tests.** Add client tests with the fixture and handler tests with the client spied on, update the tool list
   in the protocol tests, and add a live test.[^award-client-tests] [^server-tests] [^live-api-tests]
8. **Docs.** Add a page under `docs/tools/`, link it from `docs/tools/index.md`, add an entry to `docs/log.md`, and
   run `scripts/check-docs.sh`.[^check-docs]

All tools get the same read-only annotations in `src/server.ts`; a tool that writes would need different ones, and
this server deliberately has none.[^server]

[^probe]: Live API probe script (run 2026-12-06)
[^award-client]: OSTI Award DOI Service client
[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^api-types]: Upstream and normalized types
[^normalize]: Record normalization and summaries
[^schemas]: Tool input and output schemas
[^tools-shared]: Tool definition and paging envelope
[^tools-index]: Tool registry (src/tools/index.ts)
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^award-client-tests]: Award client tests
[^server-tests]: MCP protocol tests
[^live-api-tests]: Live client tests
[^check-docs]: Docs bundle check script
