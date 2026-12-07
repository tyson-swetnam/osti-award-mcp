---
type: Overview
title: "OSTI Award MCP Server overview"
description: "What the OSTI Award MCP server does, its five public and two keyed read-only tools, its three resource templates, how it talks to clients and to the two OSTI APIs, and where to start in these docs."
resource: "https://github.com/tyson-swetnam/osti-award-mcp"
tags: [overview, mcp, osti, doe, awards]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: mcp-spec
    resource: https://modelcontextprotocol.io/
    title: "Model Context Protocol"
  - id: adsapi-docs
    resource: https://www.osti.gov/api/docs/adsapi/introduction
    title: "OSTI Award DOI Service API documentation"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: v1-docs
    resource: https://www.osti.gov/api/v1/docs
    title: "OSTI.GOV API v1 documentation"
  - id: package-json
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/package.json
    title: "package.json"
  - id: claude-md
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/CLAUDE.md
    title: "Project notes and live API behaviour (CLAUDE.md)"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: normalize
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/normalize.ts
    title: "Record normalization and summaries"
---

# OSTI Award MCP Server overview

The OSTI Award MCP server is a [Model Context Protocol](https://modelcontextprotocol.io/) server for two public
APIs of the U.S. Department of Energy's Office of Scientific and Technical Information (OSTI):[^server] [^mcp-spec]

- the [Award DOI Service API](https://www.osti.gov/api/docs/adsapi/introduction), which registers DOE awards
  (mostly user-facility allocations and laboratory awards, about 18,000 when probed) with DOIs under the `10.46936`
  prefix;[^adsapi-docs] [^probe]
- the [OSTI.GOV v1 records API](https://www.osti.gov/api/v1/docs), DOE's repository of journal articles, technical
  reports, datasets and software.[^v1-docs]

It is written in TypeScript on the MCP TypeScript SDK 2.x, is MIT-licensed, and is at version 0.1.0.[^package-json]
It is a sibling of the nsf-awards-mcp server and follows the same architecture.[^claude-md]

The server is read-only. It never calls the Award DOI Service's create, replace or patch endpoints, which would
mint or change real DOIs.[^award-client] The public endpoints need no credentials. An optional `OSTI_API_KEY`
enables two keyed lookup tools.[^server]

## Tools

| Tool | Needs a key | What it does |
|---|---|---|
| [search_osti_awards](tools/search-osti-awards.md) | no | Search awards by keyword, title, number, DOI, investigator, lead site and date range |
| [get_osti_award](tools/get-osti-award.md) | no | Full award record by OSTI ID or DOI, with affiliations and related identifiers |
| [list_osti_vocabularies](tools/list-osti-vocabularies.md) | no | Lead sites, funding types, roles, relation and identifier types, countries |
| [search_osti_records](tools/search-osti-records.md) | no | Search OSTI.GOV publications, reports, datasets and software |
| [get_osti_record](tools/get-osti-record.md) | no | One OSTI.GOV record by OSTI ID |
| [lookup_award_by_number](tools/lookup-award-by-number.md) | yes | Award by site award number at a lead site |
| [lookup_organization](tools/lookup-organization.md) | yes | ROR organization lookup by name or ROR ID fragment |

Every tool is annotated read-only, non-destructive, idempotent and open-world.[^server] Resource templates
[`osti://award/{ostiId}`](resources/award.md), [`osti://record/{ostiId}`](resources/record.md) and
[`osti://vocabulary/{name}`](resources/vocabulary.md) return the same data as JSON.[^server]

## What the server handles for you

The live API has quirks that the server absorbs, each verified on 2026-12-06:[^probe]

- The Award DOI Service deletes hyphens from its `q` parameter, ignores `title=`, and only filters dates by exact
  match. The server sends hyphens as spaces, builds title clauses into `q`, and applies date ranges by scanning
  sorted results on the client. See [GET /search](osti-api/award-search.md).
- Search results and full records use different shapes. Both are normalized into one
  [award record](reference/award-record.md).[^normalize]
- OSTI.GOV may answer in XML, pages by page number, and only honours two sort forms. See the
  [records API](osti-api/records-api.md).

## Where to go next

Start with [Installation](guides/installation.md) and [Connecting clients](guides/connecting-clients.md). For the
result format read [Search results](reference/search-results.md); for development read
[Development setup](development/setup.md).

[^server]: MCP server factory, instructions and resources (src/server.ts)
[^mcp-spec]: Model Context Protocol
[^adsapi-docs]: OSTI Award DOI Service API documentation
[^probe]: Live API probe script (run 2026-12-06)
[^v1-docs]: OSTI.GOV API v1 documentation
[^package-json]: package.json
[^claude-md]: Project notes and live API behaviour (CLAUDE.md)
[^award-client]: OSTI Award DOI Service client
[^normalize]: Record normalization and summaries
