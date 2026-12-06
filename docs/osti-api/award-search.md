---
type: API Endpoint
title: "GET /search"
description: "The Award DOI Service search endpoint, a Solr query over award metadata, and the parameter behaviour this project verified live: hyphen stripping, ignored parameters, exact-match dates, sort fields and page sizes."
resource: "https://www.osti.gov/award-doi-service/api/v1/search"
tags: [osti-api, search, endpoint, upstream]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: adsapi-openapi
    resource: https://www.osti.gov/api/docs/api/openapi/adsapi.yaml
    title: "Award DOI Service OpenAPI specification"
  - id: fx-search
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/search-fusion-page.json
    title: "Live GET /search?q=fusion page (3 awards)"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: search-awards
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-awards.ts
    title: "search_osti_awards handler"
  - id: api-types
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/osti-api.types.ts
    title: "Upstream and normalized types"
  - id: search-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/search-awards.test.ts
    title: "search_osti_awards tests"
  - id: fx-solr400
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/solr-400.json
    title: "Live HTTP 400 body for sort=bogus"
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
---

# GET /search

`GET https://www.osti.gov/award-doi-service/api/v1/search` is public and returns a Solr response:
`responseHeader` (with the parameters Solr received) and `response` with `numFound`, `start` and `docs`.
[^adsapi-openapi] [^fx-search] There were 18,099 awards when probed.[^probe]

## Parameters as verified on 2026-12-06

| Parameter | Behaviour |
|---|---|
| `q` | Solr query, default OR operator; field syntax such as `award_title:fusion` and `AND`/`OR` work. **Every hyphen is deleted**: `self-assembly` arrives as `selfassembly`, `2025-01-01` as `20250101`, `NOW-1YEAR` as `NOW1YEAR` |
| `award_num`, `award_doi`, `osti_id` | Exact filters, sent as `fq`; hyphens survive (`award_num=2024-21-04` matches) |
| `investigator` | Join on person `full_name:*<value>*`, case-insensitive; `First Last` works, `Last, First` does not |
| `lead_site` | Exact filter, **case-sensitive** (`EMSL` matches 7,086 awards, `emsl` none) |
| `award_date_start`, `award_date_end` | **Exact match** on `date_start` / `date_end`; only `YYYY-MM-DDT00:00:00Z` is accepted, a bare date is HTTP 400 |
| `sort` | Works on `score`, `date_start`, `date_end`, `date_award_submitted_last`, `award_title`, `osti_id`, with two-field tiebreaks; an unknown field is HTTP 400 |
| `rows` | Default 20; 1000 is accepted |
| `start` | 0-based offset; `start=10000` works |
| `title` | **Ignored**: returns every award |
| `fq`, `fl` | **Ignored** |

[^probe]

Field queries on funders or persons inside `q` (`funder_name:"Office of Science"`,
`award_funding_type:grant`) return nothing, because those are child documents.[^probe]

## Consequences for the server

- Hyphens in `keyword` and `title` are sent as spaces, so the words stay separate.[^award-client]
- `title` becomes a `q` clause `award_title:(w1 AND w2 ...)`.[^search-awards]
- Date ranges cannot be expressed upstream, so they are applied by a bounded client-side scan; see
  [search_osti_awards](../tools/search-osti-awards.md).[^award-client]
- The client only sends the parameter names in `AWARD_SEARCH_PARAM_NAMES`, and a unit test checks that no other
  name (such as `title`) is sent.[^api-types] [^search-tests]

## Errors

Errors have the shape `{"errors": [{"status": "400", "detail": "..."}]}`. For Solr errors, `detail` is itself a
JSON document whose `error.msg` explains the problem; the client extracts it.[^fx-solr400] [^http-base]

[^adsapi-openapi]: Award DOI Service OpenAPI specification
[^fx-search]: Live GET /search?q=fusion page (3 awards)
[^probe]: Live API probe script (run 2026-12-06)
[^award-client]: OSTI Award DOI Service client
[^search-awards]: search_osti_awards handler
[^api-types]: Upstream and normalized types
[^search-tests]: search_osti_awards tests
[^fx-solr400]: Live HTTP 400 body for sort=bogus
[^http-base]: Shared HTTP plumbing: retries, errors, cache
