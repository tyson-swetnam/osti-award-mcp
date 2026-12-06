---
type: API Endpoint
title: "GET /tools vocabularies"
description: "The six public vocabulary endpoints of the Award DOI Service: sites, funding types, roles, relation types, identifier types and countries."
resource: "https://www.osti.gov/award-doi-service/api/v1/tools/sites"
tags: [osti-api, vocabularies, endpoint, upstream]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: adsapi-openapi
    resource: https://www.osti.gov/api/docs/api/openapi/adsapi.yaml
    title: "Award DOI Service OpenAPI specification"
  - id: fx-sites
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/vocab-sites.json
    title: "Live GET /tools/sites (first five entries)"
  - id: fx-funding
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/vocab-funding-types.json
    title: "Live GET /tools/funding-types"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
---

# GET /tools vocabularies

Six endpoints under `https://www.osti.gov/award-doi-service/api/v1/tools/` are public and answered without a key
when probed: `sites`, `funding-types`, `roles`, `relation-types`, `identifier-types` and `countries`.[^probe]
[^adsapi-openapi]

- `sites` is a JSON object keyed by site code; each value has `code`, `name`, `displayName` and `rorid`.[^fx-sites]
- The others are lists of `{code, description}`; `countries` entries also have `is_US`.[^fx-funding] [^probe]
- Roles are `co-lead_investigator`, `investigator` and `lead_investigator`.[^probe]
- Funding type codes use hyphens (`salary-award`, `seed-funding`, `training-grant`) and include `fellowship`.
  [^fx-funding]

The client turns the `sites` map into a list and caches each vocabulary for 24 hours.[^award-client]

[^probe]: Live API probe script (run 2026-12-06)
[^adsapi-openapi]: Award DOI Service OpenAPI specification
[^fx-sites]: Live GET /tools/sites (first five entries)
[^fx-funding]: Live GET /tools/funding-types
[^award-client]: OSTI Award DOI Service client
