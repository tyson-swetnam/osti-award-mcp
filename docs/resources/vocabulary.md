---
type: MCP Resource Template
title: "osti://vocabulary/{name}"
description: "Resource template that returns one controlled vocabulary of the Award DOI Service as a JSON list."
resource: "osti://vocabulary/{name}"
tags: [resources, vocabularies, json]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: api-types
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/osti-api.types.ts
    title: "Upstream and normalized types"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
---

# osti://vocabulary/{name}

Reading `osti://vocabulary/<name>` returns the entries that [list_osti_vocabularies](../tools/list-osti-vocabularies.md)
returns, as a JSON list (without the count wrapper).[^server] `name` is one of `sites`, `funding-types`, `roles`,
`relation-types`, `identifier-types` and `countries`.[^api-types]

An unknown name fails without an API call: `Unknown vocabulary <name>; one of sites, funding-types, roles,
relation-types, identifier-types, countries`.[^server] [^server-tests] Vocabularies are cached for 24 hours.
[^award-client]

[^server]: MCP server factory, instructions and resources (src/server.ts)
[^api-types]: Upstream and normalized types
[^server-tests]: MCP protocol tests
[^award-client]: OSTI Award DOI Service client
