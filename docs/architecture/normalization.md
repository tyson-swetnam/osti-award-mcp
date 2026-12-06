---
type: Architecture
title: "Normalization"
description: "Why and how upstream records are reshaped into stable camelCase records, the text cleaning rules, and how summary records are derived."
tags: [architecture, normalization, records]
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
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: fx-search
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/search-fusion-page.json
    title: "Live GET /search?q=fusion page (3 awards)"
  - id: fx-award
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-60012460.json
    title: "Live GET /60012460 record"
  - id: fx-rich
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-60018216.json
    title: "Live GET /60018216 record (ORCID and ROR IDs)"
  - id: fx-records
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/records-search.json
    title: "Live OSTI.GOV GET /records?q=fusion page"
---

# Normalization

The Award DOI Service serves an award in two shapes (search docs and full records use different field names and
nest people and funders differently), and OSTI.GOV uses a third style. `src/utils/normalize.ts` maps all of them
to two camelCase types, so tools, resources and output schemas deal with one shape each.[^normalize] [^api-types]

- `normalizeAward(raw)` detects a full record by the presence of `award_date_range_start`, `investigator`,
  `additional_fund_org`, `award_funding_type` or `is_hidden`, and maps either shape to `OstiAward`.[^normalize]
  Field by field: [Award record](../reference/award-record.md).
- `normalizeRecord(raw)` maps a v1 record to `OstiRecord`, parsing author strings into name, affiliation and ORCID.
  [^normalize] Field by field: [OSTI.GOV record](../reference/osti-record.md).

## Rules

- Empty strings, `null` and empty lists are dropped, so absent data is absent rather than blank.[^normalize]
- Text is cleaned: `~` padding removed, whitespace (including no-break spaces) collapsed, ends trimmed.
  [^normalize] [^normalize-tests]
- Dates are reduced to `YYYY-MM-DD`; ORCID iDs are hyphenated.[^normalize]
- Unknown upstream fields are ignored, and the output schemas are loose, so new upstream fields do not break
  calls.[^normalize] [^schemas]

## Summaries

`toAwardSummary` and `toRecordSummary` derive the compact records used by `detail: "summary"`: a fixed field list,
people and organizations as plain names, and at most 10 authors followed by `+N more`.[^normalize]
[^normalize-tests] Tests run every function against captured live responses.[^normalize-tests] [^fx-search]
[^fx-award] [^fx-rich] [^fx-records]

[^normalize]: Record normalization and summaries
[^api-types]: Upstream and normalized types
[^normalize-tests]: Normalization tests
[^schemas]: Tool input and output schemas
[^fx-search]: Live GET /search?q=fusion page (3 awards)
[^fx-award]: Live GET /60012460 record
[^fx-rich]: Live GET /60018216 record (ORCID and ROR IDs)
[^fx-records]: Live OSTI.GOV GET /records?q=fusion page
