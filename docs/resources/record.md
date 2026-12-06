---
type: MCP Resource Template
title: "osti://record/{ostiId}"
description: "Resource template that returns the full normalized OSTI.GOV record of one publication, report, dataset or software as JSON."
resource: "osti://record/{ostiId}"
tags: [resources, osti-gov, json]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
---

# osti://record/{ostiId}

Reading `osti://record/<ostiId>` returns the normalized [OSTI.GOV record](../reference/osti-record.md) that
[get_osti_record](../tools/get-osti-record.md) returns, as `application/json`.[^server]

- `ostiId` must be 1 to 12 digits; anything else is rejected without an API call.[^server]
- A missing record fails with `No OSTI.GOV record with OSTI ID <ostiId>` (JSON-RPC code -32602).[^server]

Example: `osti://record/17258222`.

[^server]: MCP server factory, instructions and resources (src/server.ts)
