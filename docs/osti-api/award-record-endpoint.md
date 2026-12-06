---
type: API Endpoint
title: "GET /{osti_id}"
description: "The Award DOI Service record endpoint, which returns the full metadata of one award by OSTI ID, including investigator affiliations, or HTTP 404."
resource: "https://www.osti.gov/award-doi-service/api/v1/{osti_id}"
tags: [osti-api, awards, endpoint, upstream]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: adsapi-openapi
    resource: https://www.osti.gov/api/docs/api/openapi/adsapi.yaml
    title: "Award DOI Service OpenAPI specification"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: fx-award
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-60012460.json
    title: "Live GET /60012460 record"
  - id: fx-rich
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-60018216.json
    title: "Live GET /60018216 record (ORCID and ROR IDs)"
  - id: fx-missing
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-missing.json
    title: "Live 404 body of GET /99999999"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
---

# GET /{osti_id}

`GET https://www.osti.gov/award-doi-service/api/v1/<osti_id>` returns one award's full metadata. The OpenAPI
specification marks it public (`security: []`), and it answered without a key when probed.[^adsapi-openapi]
[^probe]

The record uses different field names from search docs: `award_date_range_start` and `award_date_range_end`
(plain dates), `investigator[]` with `affiliations[]` of `organization_name`, `organization_country` and `ror_id`,
`investigator_orcid` as 16 bare digits, `additional_fund_org[]`, `award_funding_type`, `related_idents`,
`award_urls`, `ident_nums`, `doi_infix` and `is_hidden`.[^fx-award] [^fx-rich] Some records have no end date.
[^fx-rich] See [Award record](../reference/award-record.md) for the mapping.

A missing ID answers HTTP 404 with `{"errors":[{"status":"404","detail":"Record was not found."}]}`; the client
returns no record for it.[^fx-missing] [^award-client]

To find an award by DOI the server searches with `award_doi` and then fetches the full record by OSTI ID.
[^award-client]

[^adsapi-openapi]: Award DOI Service OpenAPI specification
[^probe]: Live API probe script (run 2026-12-06)
[^fx-award]: Live GET /60012460 record
[^fx-rich]: Live GET /60018216 record (ORCID and ROR IDs)
[^fx-missing]: Live 404 body of GET /99999999
[^award-client]: OSTI Award DOI Service client
