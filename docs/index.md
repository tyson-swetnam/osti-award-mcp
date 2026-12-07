---
okf_version: "0.3"
title: OSTI Award MCP Server
description: Documentation for the OSTI Award MCP server, which gives AI assistants read-only access to DOE awards in the OSTI Award DOI Service and to DOE research outputs in OSTI.GOV; use it to install, connect, call and develop the server.
license: MIT
---

# Start here

* [OSTI Award MCP Server overview](overview.md) - What the OSTI Award MCP server does, its five public and two keyed read-only tools, its three resource templates, how it talks to clients and to the two OSTI APIs, and where to start in these docs.

# Sections

* [Guides](guides/index.md) - Install the server, connect MCP clients, run it over HTTP and troubleshoot problems.
* [Tools](tools/index.md) - The seven read-only MCP tools, their parameters and their results.
* [Resources](resources/index.md) - The `osti://award/{ostiId}`, `osti://record/{ostiId}` and `osti://vocabulary/{name}` resource templates.
* [Reference](reference/index.md) - Search results, award and OSTI.GOV records, errors, configuration and MCP protocol details.
* [OSTI APIs](osti-api/index.md) - The upstream Award DOI Service and OSTI.GOV v1 endpoints, and the behaviour this project has verified against them.
* [Architecture](architecture/index.md) - How the server is built: request flow, the OSTI clients and record normalization.
* [Development](development/index.md) - Set up a checkout, run the tests and add a tool.

# History

* [Change log](log.md) - Changes to this bundle, newest first.
