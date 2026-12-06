---
type: MCP Tool
title: "list_osti_vocabularies"
description: "Tool that lists one controlled vocabulary of the Award DOI Service, such as the lead site codes that search_osti_awards accepts."
resource: "https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/list-vocabularies.ts"
tags: [tools, vocabularies, reference-data]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: list-vocab
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/list-vocabularies.ts
    title: "list_osti_vocabularies handler"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: fx-sites
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/vocab-sites.json
    title: "Live GET /tools/sites (first five entries)"
  - id: award-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-award-client.test.ts
    title: "Award client tests"
  - id: fx-funding
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/vocab-funding-types.json
    title: "Live GET /tools/funding-types"
---

# list_osti_vocabularies

`list_osti_vocabularies` returns one of the Award DOI Service's controlled vocabularies from
[`GET /tools/{name}`](../osti-api/vocabularies.md).[^list-vocab] The most useful is `sites`: its codes are the
values `leadSite` accepts in [search_osti_awards](search-osti-awards.md), and lead site matching is
case-sensitive.[^probe]

The description that clients see in `tools/list` is:[^list-vocab]

> List one controlled vocabulary of the OSTI Award DOI Service: sites (the lead site codes search_osti_awards accepts as leadSite, with names and ROR IDs), funding-types, roles, relation-types, identifier-types or countries.

## Schema

| Parameter | Type | Required | Default | Constraints | Upstream mapping | Description |
|---|---|---|---|---|---|---|
| `vocabulary` | enum | yes |  | one of `sites`, `funding-types`, `roles`, `relation-types`, `identifier-types`, `countries` | path of `GET /tools/{vocabulary}` | sites (lead site codes for leadSite), funding-types, roles (investigator roles), relation-types, identifier-types, countries |

## Output

```json
{ "vocabulary": "funding-types", "count": 15, "entries": [{ "code": "award", "description": "Award" }, "..."] }
```

Entries keep every upstream field. The `sites` endpoint returns a map keyed by code; the client turns it into a list
of its values, which have `code`, `name`, `displayName` and `rorid`.[^award-client] [^fx-sites] Vocabularies are
cached for 24 hours (unless the client cache is disabled with `OSTI_API_CACHE_TTL_MS=0`).[^award-client]

## Example

```json
{ "vocabulary": "sites" }
```

First entries of the captured response:[^fx-sites] [^award-client-tests]

```json
{
  "vocabulary": "sites",
  "entries": [
    { "code": "LBNL-ALS", "name": "Advanced Light Source", "displayName": "Advanced Light Source (ALS)", "rorid": "00319zh75" },
    { "code": "ANL-APS", "name": "Advanced Photon Source", "displayName": "Advanced Photon Source (APS)", "rorid": "04qxsr837" },
    "..."
  ]
}
```

Funding type codes include `award`, `contract`, `facilities`, `fellowship`, `grant`, `salary-award`,
`seed-funding` and `training-grant`.[^fx-funding]

[^list-vocab]: list_osti_vocabularies handler
[^probe]: Live API probe script (run 2026-12-06)
[^award-client]: OSTI Award DOI Service client
[^fx-sites]: Live GET /tools/sites (first five entries)
[^award-client-tests]: Award client tests
[^fx-funding]: Live GET /tools/funding-types
