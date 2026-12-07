---
type: MCP Tool
title: "search_osti_awards"
description: "Search tool for DOE awards in the OSTI Award DOI Service by keyword, title words, award number, DOI, investigator, lead site and start or end date range, one page at a time."
resource: "https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-awards.ts"
tags: [tools, search, awards]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: search-awards
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/search-awards.ts
    title: "search_osti_awards handler"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: search-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/search-awards.test.ts
    title: "search_osti_awards tests"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: tools-shared
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/shared.ts
    title: "Tool definition and paging envelope"
  - id: normalize
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/normalize.ts
    title: "Record normalization and summaries"
  - id: validate-live
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/validate-live.mjs
    title: "Live smoke check of the built server"
  - id: fx-search
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/search-fusion-page.json
    title: "Live GET /search?q=fusion page (3 awards)"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
---

# search_osti_awards

`search_osti_awards` searches the awards registered in the OSTI Award DOI Service: DOE user-facility allocations,
laboratory and program awards that carry a DOI under the `10.46936` prefix.[^search-awards] [^probe] It returns one
page of compact award records with paging fields, and is always registered (no API key needed).[^server]

The description that clients see in `tools/list` is:[^search-awards]

> Search DOE awards registered with DOIs in the OSTI Award DOI Service (user-facility allocations, lab and program awards) by keyword, title words, award number, award DOI, investigator, lead site, and start or end date range. Returns up to 25 compact awards per call (limit up to 100); page with offset/nextOffset. Search results carry no affiliations or related identifiers: call get_osti_award for the full record.

## Schema

Descriptions are the exact strings in the Zod schema.[^schemas] Upstream names are parameters of
[GET /search](../osti-api/award-search.md).[^search-awards]

| Parameter | Type | Required | Default | Constraints | Upstream mapping | Description |
|---|---|---|---|---|---|---|
| `keyword` | string | no |  | trimmed, at least 1 character | `q` (hyphens become spaces) | Words to match anywhere in the award (any word matches; join with uppercase AND to require all; one "quoted phrase" matches exactly). Solr field syntax also works, e.g. award_description:plasma. Hyphens are treated as spaces. |
| `title` | string | no |  | trimmed, at least 1 character | `q` clause `award_title:(w1 AND w2 ...)` | Words that must all appear in the award title |
| `awardNumber` | string | no |  | trimmed, at least 1 character | `award_num` | Site award number, exact (e.g. FUS166.OLCF or 2024-21-04) |
| `awardDoi` | string | no |  | trimmed, at least 1 character | `award_doi` | Award DOI, exact (e.g. 10.46936/INCITE/60012460); a doi.org URL also works |
| `investigator` | string | no |  | trimmed, at least 1 character | `investigator` | Investigator name or name fragment (matched anywhere in the full name, e.g. a last name) |
| `leadSite` | string | no |  | trimmed, at least 1 character | `lead_site` | Lead site code, exact and case-sensitive (e.g. EMSL, JGI, ANL-APS, ASCRINCITE); list_osti_vocabularies {vocabulary:"sites"} lists them |
| `startDateFrom` | string | no |  | YYYY-MM-DD calendar date | client-side date scan on `date_start` | Award start date on or after (YYYY-MM-DD) |
| `startDateTo` | string | no |  | YYYY-MM-DD calendar date | client-side date scan on `date_start` | Award start date on or before (YYYY-MM-DD) |
| `endDateFrom` | string | no |  | YYYY-MM-DD calendar date | client-side date scan on `date_end` | Award end date on or after (YYYY-MM-DD) |
| `endDateTo` | string | no |  | YYYY-MM-DD calendar date | client-side date scan on `date_end` | Award end date on or before (YYYY-MM-DD) |
| `sort` | enum | no |  | one of `relevance`, `newest`, `oldest`, `endingSoon`, `recentlySubmitted`, `title` | `sort` (see below) | relevance (default with keyword/title), newest start date (default otherwise), oldest, endingSoon (earliest end date first), recentlySubmitted, title |
| `detail` | enum | no | `"summary"` | one of `summary`, `full` | none (applied by the server) | summary (default): compact records. full: complete records with descriptions, about 1-3 KB each, so lower limit |
| `offset` | integer | no | `0` | integer >= 0 | `start` | 0-based record offset for paging (use nextOffset from the previous result) |
| `limit` | integer | no | `25` | integer 1-100 | `rows` | Results per page (1-100, default 25) |

Validation, before any API call:[^schemas] [^search-tests]

- At least one of `keyword`, `title`, `awardNumber`, `awardDoi`, `investigator`, `leadSite` or a date bound is
  required; otherwise the error is `Give at least one search criterion: keyword, title, awardNumber, ...`.
- `keyword` and `title` with an odd number of double quotes fail with `keyword has an unmatched double quote`;
  unbalanced parentheses fail with `keyword has unbalanced parentheses`, because Solr would answer HTTP 400.
- A `...From` date after its `...To` date fails with `startDateFrom (<from>) is after startDateTo (<to>)`.
- Start-date and end-date bounds cannot be combined: `Filter on start dates or end dates, not both in one search`.
- `awardDoi` may be a bare DOI, a `https://doi.org/` URL or `doi:` prefixed; the prefix is stripped.

## Query building and sorting

- `keyword` goes to `q` as written, so the Solr default OR operator applies: `fusion energy` matches either word,
  `fusion AND energy` requires both, `"fusion energy"` is a phrase, and field syntax such as
  `award_description:plasma` works.[^search-awards] [^probe] The API deletes every hyphen from `q`, which glues
  words together (`self-assembly` becomes `selfassembly` and matches nothing), so the client sends hyphens as
  spaces.[^award-client] [^probe]
- `title` is not an API parameter (upstream ignores `title=` and returns every award), so it becomes the clause
  `award_title:(w1 AND w2 ...)` in `q`, ANDed with the keyword when both are given.[^search-awards] [^probe]
- `sort` maps to a Solr sort with an `osti_id` tiebreak, so offset paging is stable:[^search-awards]

| sort | Upstream `sort` |
|---|---|
| `relevance` (default when `keyword` or `title` is given) | `score desc, osti_id desc` |
| `newest` (default otherwise) | `date_start desc, osti_id desc` |
| `oldest` | `date_start asc, osti_id asc`, with `date_start:[* TO *]` added to `q` |
| `endingSoon` | `date_end asc, osti_id asc`, with `date_end:[* TO *]` added to `q` |
| `recentlySubmitted` | `date_award_submitted_last desc, osti_id desc` |
| `title` | `award_title asc, osti_id asc` |

Solr sorts awards without a value first in ascending order, and about 7,300 of the roughly 18,100 awards have no
end date (probed 2026-12-06), so `oldest` and `endingSoon` keep only awards that have the date, and the hint says
so. The `[* TO *]` clause has no hyphen, so it survives the API's hyphen stripping.[^search-awards] [^probe]

## Date ranges

The API cannot filter by a date range: `award_date_start` and `award_date_end` are exact-match filters, and the
hyphens a Solr range needs are stripped from `q`.[^probe] [^award-client] When a date bound is given, the server
scans instead:[^award-client]

1. It runs the other criteria, restricted to awards that have the date (`date_start:[* TO *]` or
   `date_end:[* TO *]` in `q`), sorted by the date field: newest first when there is a lower bound, oldest first
   when there is only an upper bound, with an `osti_id` tiebreak.
2. It reads pages of 500 and keeps awards whose date falls in the inclusive range, stopping once a date passes the
   bound, the results run out, or 3,000 awards have been examined.
3. The matches are sorted by the requested `sort` (relevance keeps scan order), then `offset` and `limit` page
   through them locally. Scan results are cached for the client cache TTL, so paging does not rescan.[^search-awards]

The result then carries `dateScan: { field, scanned, complete, note }`. `complete: false` means the scan stopped
at its cap before reaching the bound: `totalResults` is a lower bound and the hint says `at least`.[^search-awards]
[^search-tests] Awards with no value for the date field never match.[^award-client]

## Output

A [search result](../reference/search-results.md) with `awards`, `totalResults`, `offset`, `limit`, `returned`,
`hasMore`, `nextOffset` (only when there is more), `hint`, and `dateScan` for date searches.[^tools-shared]
[^schemas] With `detail: "summary"` each award has `ostiId`, `awardNumber`, `leadSite`, `doi`, `title`,
`startDate`, `endDate`, `fundingType`, funder names and investigator names (with the role in parentheses unless it
is `investigator`). `detail: "full"` returns the whole normalized [award record](../reference/award-record.md),
including `description`.[^normalize] Search results never carry affiliations, ORCID iDs or related identifiers;
use [get_osti_award](get-osti-award.md).[^probe]

## Examples

Fusion awards at the ASCR INCITE site (three matched when probed):[^validate-live]

```json
{ "keyword": "fusion", "leadSite": "ASCRINCITE", "limit": 5 }
```

The first award of `keyword: "fusion"` as a summary, from the captured search page:[^fx-search] [^search-tests]

```json
{
  "ostiId": 60012460,
  "awardNumber": "FUS166.OLCF",
  "leadSite": "ASCRINCITE",
  "doi": "10.46936/INCITE/60012460",
  "title": "Advancing Fusion and Fission Energy through Exascale",
  "startDate": "2024-01-01",
  "endDate": "2027-01-01",
  "funders": ["Office of Advanced Scientific Computing Research", "ORNL-OLCF"],
  "investigators": ["Elia Merzari"]
}
```

EMSL awards starting in 2026, applied by a scan:[^validate-live]

```json
{ "leadSite": "EMSL", "startDateFrom": "2026-01-01", "limit": 5 }
```

The hint for a plain search reads, for example:[^server-tests]

```text
Showing 3 of 195 matching awards (offset 0). More results are available: call again with offset=3.
```

[^search-awards]: search_osti_awards handler
[^probe]: Live API probe script (run 2026-12-06)
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^schemas]: Tool input and output schemas
[^search-tests]: search_osti_awards tests
[^award-client]: OSTI Award DOI Service client
[^tools-shared]: Tool definition and paging envelope
[^normalize]: Record normalization and summaries
[^validate-live]: Live smoke check of the built server
[^fx-search]: Live GET /search?q=fusion page (3 awards)
[^server-tests]: MCP protocol tests
