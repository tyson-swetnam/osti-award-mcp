---
type: MCP Tool
title: "search_osti_records"
description: "Search tool for DOE-funded research outputs in OSTI.GOV (articles, reports, datasets, software) through the public v1 records API."
resource: "https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-records.ts"
tags: [tools, search, publications, osti-gov]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: search-records
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-records.ts
    title: "search_osti_records handler"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: records-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/records.test.ts
    title: "OSTI.GOV records tool tests"
  - id: normalize
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/normalize.ts
    title: "Record normalization and summaries"
  - id: records-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-records-client.ts
    title: "OSTI.GOV records client"
  - id: fx-records
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/records-search.json
    title: "Live OSTI.GOV GET /records?q=fusion page"
  - id: fx-record
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/record-17258222.json
    title: "Live OSTI.GOV GET /records/17258222"
---

# search_osti_records

`search_osti_records` searches OSTI.GOV, DOE's repository of research outputs, through the public
[v1 records API](../osti-api/records-api.md).[^search-records] It is independent of the Award DOI Service: there is
no reliable link from an award to its publications.[^probe]

The description that clients see in `tools/list` is:[^search-records]

> Search OSTI.GOV for DOE-funded research outputs (journal articles, technical reports, datasets, software, conference papers) by keyword, title, author, DOI, identifier (e.g. DOE contract number), sponsoring or research organization, subject and publication date range. Returns up to 20 compact records per call (limit up to 100); page with offset/nextOffset (offset must be a multiple of limit).

## Schema

| Parameter | Type | Required | Default | Constraints | Upstream mapping | Description |
|---|---|---|---|---|---|---|
| `keyword` | string | no |  | trimmed, at least 1 character | `q` | Full-text search terms (q) |
| `title` | string | no |  | trimmed, at least 1 character | `title` | Words in the title |
| `author` | string | no |  | trimmed, at least 1 character | `author` | Author name (e.g. "Howard" or "Howard, N. T.") |
| `doi` | string | no |  | trimmed, at least 1 character | `doi` | DOI of the record |
| `identifier` | string | no |  | trimmed, at least 1 character | `identifier` | Report, contract or other identifier number, e.g. a DOE contract number such as SC0014264 |
| `sponsorOrg` | string | no |  | trimmed, at least 1 character | `sponsor_org` | Sponsoring organization, e.g. "Fusion Energy Sciences" or "USDOE Office of Science" |
| `researchOrg` | string | no |  | trimmed, at least 1 character | `research_org` | Research organization, e.g. "Oak Ridge National Laboratory" |
| `subject` | string | no |  | trimmed, at least 1 character | `subject` | Subject term |
| `publicationDateFrom` | string | no |  | YYYY-MM-DD calendar date | `publication_date_start` (MM/DD/YYYY) | Published on or after (YYYY-MM-DD) |
| `publicationDateTo` | string | no |  | YYYY-MM-DD calendar date | `publication_date_end` (MM/DD/YYYY) | Published on or before (YYYY-MM-DD) |
| `hasFulltext` | boolean | no |  |  | `has_fulltext` | Only records with (true) or without (false) full text |
| `sort` | enum | no |  | one of `relevance`, `newest`, `oldest`, `recentlyAdded` | `sort` (see below) | relevance (default), newest or oldest publication date, recentlyAdded to OSTI.GOV |
| `detail` | enum | no | `"summary"` | one of `summary`, `full` | none (applied by the server) | summary (default): compact records. full: complete records with descriptions, about 1-3 KB each, so lower limit |
| `offset` | integer | no | `0` | integer >= 0 | `page = offset / limit + 1` | 0-based record offset; must be a multiple of limit because the API pages by page number (use nextOffset) |
| `limit` | integer | no | `20` | integer 1-100 | `rows` | Results per page (1-100, default 20) |

Validation:[^schemas] [^records-tests]

- At least one search criterion is required (`Give at least one search criterion: ...`).
- `offset` must be a multiple of `limit`, because the API pages by page number:
  `offset (<offset>) must be a multiple of limit (<limit>); the OSTI.GOV API pages by page number`.
- A `publicationDateFrom` after `publicationDateTo` is rejected.

## Sorting and dates

The v1 API honours `sort` only as `<field> <direction>` for `publication_date` and `entry_date`; any other value,
and the documented `order` parameter, is silently ignored, leaving relevance order.[^probe] [^search-records] The
tool therefore maps `newest` to `publication_date desc`, `oldest` to `publication_date asc`, `recentlyAdded` to
`entry_date desc`, and sends nothing for `relevance`. Publication dates are sent as `MM/DD/YYYY`, because ISO dates
make the API answer HTTP 500.[^probe] [^search-records]

## Output

A [search result](../reference/search-results.md) with `records` instead of `awards`. Summary records carry
`ostiId`, `title`, `productType`, author names (at most 10, then `+N more`), `publicationDate`, `doi`, `journal`,
`sponsorOrgs`, `researchOrgs`, `doeContractNumbers` and `citationUrl`; `detail: "full"` returns the whole
[OSTI.GOV record](../reference/osti-record.md).[^normalize] `totalResults` comes from the API's `X-Total-Count`
header.[^records-client]

## Example

```json
{ "keyword": "fusion", "sponsorOrg": "Fusion Energy Sciences", "sort": "newest", "limit": 20 }
```

A summary record from the captured search page:[^fx-records] [^fx-record]

```json
{
  "ostiId": "17258222",
  "title": "A multi-pulse, multi-species laser blow-off system on DIII-D for impurity transport studies",
  "productType": "Journal Article",
  "authors": ["Biwole, A. Tema", "Howard, N. T.", "Odstrcil, T.", "..."],
  "publicationDate": "2026-10-01",
  "doi": "10.1063/5.0353742",
  "journal": "Review of Scientific Instruments",
  "sponsorOrgs": ["USDOE Office of Science (SC), Fusion Energy Sciences (FES)"],
  "researchOrgs": ["General Atomics, San Diego, CA (United States)"],
  "doeContractNumbers": ["FC02-04ER54698", "SC0014264"],
  "citationUrl": "https://www.osti.gov/biblio/17258222"
}
```

[^search-records]: search_osti_records handler
[^probe]: Live API probe script (run 2026-12-06)
[^schemas]: Tool input and output schemas
[^records-tests]: OSTI.GOV records tool tests
[^normalize]: Record normalization and summaries
[^records-client]: OSTI.GOV records client
[^fx-records]: Live OSTI.GOV GET /records?q=fusion page
[^fx-record]: Live OSTI.GOV GET /records/17258222
