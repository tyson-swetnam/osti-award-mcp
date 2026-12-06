---
type: MCP Resource Template
title: "osti://award/{ostiId}"
description: "Resource template that returns the full normalized record of one award in the OSTI Award DOI Service as JSON."
resource: "osti://award/{ostiId}"
tags: [resources, awards, json]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
---

# osti://award/{ostiId}

Reading `osti://award/<ostiId>` returns the same normalized [award record](../reference/award-record.md) that
[get_osti_award](../tools/get-osti-award.md) returns, with the description, as one `application/json` content
item.[^server]

- The template is not listable: clients read a known URI.[^server]
- `ostiId` must be 1 to 12 digits; anything else is rejected without an API call.[^server] [^server-tests]
- A missing award is a protocol error (`ResourceNotFoundError`, JSON-RPC code -32602) with the message
  `No OSTI award with OSTI ID <ostiId>`, not an empty read.[^server] [^server-tests]

Example: `osti://award/60012460`.

[^server]: MCP server factory, instructions and resources (src/server.ts)
[^server-tests]: MCP protocol tests
