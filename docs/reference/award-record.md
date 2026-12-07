---
type: Reference
title: "Award record"
description: "Fields of the normalized OSTI award record, how the two upstream shapes (search docs and full records) map onto it, and which fields summary records keep."
tags: [reference, awards, normalization]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: normalize
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/normalize.ts
    title: "Record normalization and summaries"
  - id: api-types
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/osti-api.types.ts
    title: "Upstream and normalized types"
  - id: normalize-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/utils/normalize.test.ts
    title: "Normalization tests"
  - id: fx-search
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/search-fusion-page.json
    title: "Live GET /search?q=fusion page (3 awards)"
  - id: fx-award
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-60012460.json
    title: "Live GET /60012460 record"
  - id: fx-rich
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-60018216.json
    title: "Live GET /60018216 record (ORCID and ROR IDs)"
  - id: adsapi-openapi
    resource: https://www.osti.gov/api/docs/api/openapi/adsapi.yaml
    title: "Award DOI Service OpenAPI specification"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
---

# Award record

The Award DOI Service serves an award in two shapes: `GET /search` docs and `GET /{osti_id}` records. The client
normalizes both into one `OstiAward`.[^normalize] [^api-types] Fields with no value (and empty lists) are left out.

| Field | Type | From a search doc | From a full record |
|---|---|---|---|
| `ostiId` | number | `osti_id` | `osti_id` |
| `awardNumber` | string | `award_num` | `award_num` |
| `leadSite` | string | `lead_site` | `lead_site` |
| `doi` | string | `award_doi` | `award_doi` |
| `doiUrl` | string | `https://doi.org/` + DOI | same |
| `landingUrl` | string | `award_landing_url` | built from the DOI |
| `title` | string | `award_title` | `award_title` |
| `description` | string | `award_description` (cleaned) | same |
| `startDate` | YYYY-MM-DD | `date_start` (an ISO date-time) | `award_date_range_start` |
| `endDate` | YYYY-MM-DD | `date_end` | `award_date_range_end` |
| `status` | string | `award_status`, passed through | same |
| `fundingType` | string | not served | `award_funding_type` |
| `funders` | list of `{name, fundingType, funderId}` | `funders.docs[]` (includes the sponsoring office) | `additional_fund_org[]` (additional funders only; no `funderId`) |
| `investigators` | list | `persons.docs[]`, no affiliations | `investigator[]` with affiliations |
| `relatedIdentifiers` | list of `{identifier, type, relation}` | not served | `related_idents[]`, flattened |
| `urls` | list | not served | `award_urls` |
| `identifierNumbers` | list | not served | `ident_nums` |
| `doiInfix` | string | not served | `doi_infix` |
| `hidden` | boolean | not served | `is_hidden` |
| `firstSubmitted`, `lastSubmitted` | YYYY-MM-DD | `date_award_submitted_first`, `..._last` | not served |

[^normalize] [^normalize-tests] [^fx-search] [^fx-award]

An investigator has `name` (first and last name joined, or `Unknown`), `firstName`, `lastName`, `role`
(`investigator`, `lead_investigator` or `co-lead_investigator`), `orcid`, `startDate`, `endDate`, and, from full
records, `affiliations` of `{name, country, rorId}`.[^normalize] [^fx-rich]

## Cleaning

- Dates are cut to `YYYY-MM-DD`.[^normalize]
- ORCID iDs, served as 16 bare digits, are hyphenated: `0000000238292454` becomes `0000-0002-3829-2454`.
  [^normalize] [^normalize-tests]
- Descriptions lose the `~` and no-break-space padding some sites submit, and runs of whitespace collapse.
  [^normalize] [^fx-award]
- `related_idents` is typed as a list of lists in the OpenAPI specification but served as a flat list in its
  examples; both are flattened.[^normalize] [^adsapi-openapi]
- `award_status` (for example `V`) is undocumented and passed through unchanged.[^probe]

## Summary records

With `detail: "summary"` a search keeps `ostiId`, `awardNumber`, `leadSite`, `doi`, `title`, `startDate`,
`endDate`, `fundingType`, `funders` as unique names and `investigators` as names, with the role in parentheses
unless it is `investigator` (for example `Nicholas Reichart (lead_investigator)`).[^normalize] [^normalize-tests]

[^normalize]: Record normalization and summaries
[^api-types]: Upstream and normalized types
[^normalize-tests]: Normalization tests
[^fx-search]: Live GET /search?q=fusion page (3 awards)
[^fx-award]: Live GET /60012460 record
[^fx-rich]: Live GET /60018216 record (ORCID and ROR IDs)
[^adsapi-openapi]: Award DOI Service OpenAPI specification
[^probe]: Live API probe script (run 2026-12-06)
