---
type: MCP Tool
title: "lookup_organization"
description: "Keyed lookup tool that finds organizations (ROR ID, name, country) by name fragment or ROR ID fragment; registered only when OSTI_API_KEY is set."
resource: "https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/lookup-organization.ts"
tags: [tools, lookup, ror, api-key]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: lookup-org
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/lookup-organization.ts
    title: "lookup_organization handler"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: adsapi-openapi
    resource: https://www.osti.gov/api/docs/api/openapi/adsapi.yaml
    title: "Award DOI Service OpenAPI specification"
  - id: award-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-award-client.test.ts
    title: "Award client tests"
---

# lookup_organization

`lookup_organization` calls the keyed ROR lookups of the Award DOI Service,
`GET /tools/affil-lookup/{frag}` (by name) or `GET /tools/ror-lookup/{frag}` (by ROR ID).[^lookup-org]
[^award-client] The server registers it only when `OSTI_API_KEY` is set.[^server]

The description that clients see in `tools/list` is:[^lookup-org]

> Find organizations (ROR ID, name, country) by name fragment or ROR ID fragment, through the keyed Award DOI Service lookup.

## Schema

| Parameter | Type | Required | Default | Constraints | Upstream mapping | Description |
|---|---|---|---|---|---|---|
| `query` | string | yes |  | trimmed, at least 2 characters | path segment `{frag}` (URL-encoded) | ROR ID (or fragment) or organization name fragment |
| `by` | enum | no | `"name"` | one of `name`, `ror` | `affil-lookup` or `ror-lookup` | name (default): match organization names; ror: match ROR IDs |

## Output

```json
{ "query": "Pacific Northwest", "by": "name", "count": 1, "organizations": [{ "rorId": "05h992307", "name": "Pacific Northwest National Laboratory", "countryCode": "US" }] }
```

Each organization maps the upstream `ror_id`, `ror_name` and `country_code`, read from `affil_obj` or `ror_obj`.
[^award-client] [^adsapi-openapi] A body without that list fails with `Unexpected OSTI Award API ror-lookup response`
(or `affil-lookup`).[^award-client]

This tool has been tested against mocked responses only (modelled on the OpenAPI examples): no API key was
available when it was written.[^award-client-tests] [^adsapi-openapi]

[^lookup-org]: lookup_organization handler
[^award-client]: OSTI Award DOI Service client
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^adsapi-openapi]: Award DOI Service OpenAPI specification
[^award-client-tests]: Award client tests
