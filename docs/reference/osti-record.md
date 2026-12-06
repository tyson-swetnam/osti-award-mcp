---
type: Reference
title: "OSTI.GOV record"
description: "Fields of the normalized OSTI.GOV record, how they map from the v1 records API, and which fields summary records keep."
tags: [reference, osti-gov, publications, normalization]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: normalize
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/normalize.ts
    title: "Record normalization and summaries"
  - id: api-types
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/osti-api.types.ts
    title: "Upstream and normalized types"
  - id: fx-record
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/record-17258222.json
    title: "Live OSTI.GOV GET /records/17258222"
  - id: normalize-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/utils/normalize.test.ts
    title: "Normalization tests"
---

# OSTI.GOV record

The client normalizes every v1 record into an `OstiRecord`; empty values are left out.[^normalize] [^api-types]

| Field | From v1 | Notes |
|---|---|---|
| `ostiId` | `osti_id` | Always a string (the API serves a string) |
| `title` | `title` | cleaned |
| `productType` | `product_type` | e.g. `Journal Article`, `Technical Report`, `Dataset` |
| `authors` | `authors[]` | parsed into `{name, affiliation, orcid}` |
| `publicationDate` | `publication_date` | YYYY-MM-DD |
| `doi` | `doi` | |
| `journal`, `journalVolume`, `journalIssue` | `journal_name`, `journal_volume`, `journal_issue` | |
| `publisher` | `publisher` | |
| `sponsorOrgs`, `researchOrgs` | `sponsor_orgs`, `research_orgs` | lists |
| `doeContractNumbers` | `doe_contract_number` | split on `;` |
| `reportNumber` | `report_number` | |
| `subjects` | `subjects` | |
| `description` | `description` | the abstract, cleaned |
| `language` | `language` | |
| `citationUrl` | `links[rel=citation]` | falls back to `https://www.osti.gov/biblio/<id>` |
| `fulltextUrl` | `links[rel=fulltext]` | |
| `entryDate` | `entry_date` | YYYY-MM-DD |

[^normalize] [^fx-record]

Authors are served as strings such as
`Howard, N. T. [MIT Plasma Science and Fusion Center, Cambridge, MA (United States)] (ORCID:0000000287876309)`; the
bracketed part becomes `affiliation` and the ORCID is hyphenated.[^normalize] [^normalize-tests]

Summary records keep `ostiId`, `title`, `productType`, author names (at most 10, then `+N more`),
`publicationDate`, `doi`, `journal`, `sponsorOrgs`, `researchOrgs`, `doeContractNumbers` and `citationUrl`.
[^normalize]

[^normalize]: Record normalization and summaries
[^api-types]: Upstream and normalized types
[^fx-record]: Live OSTI.GOV GET /records/17258222
[^normalize-tests]: Normalization tests
