# Usage

## Connecting clients

See [README.md](README.md#quick-start) for Claude Code, Claude Desktop and HTTP setup.

## Tool reference

All tools are read-only (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`,
`openWorldHint: true`). Invalid arguments return a tool error that starts with
`Input validation error`, before any API call.

### search_osti_awards

Searches the Award DOI Service. Give at least one criterion.

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `keyword` | string | | Any word matches; uppercase `AND` requires all; one `"quoted phrase"` is exact. Solr field syntax works (`award_description:plasma`). Hyphens become spaces. |
| `title` | string | | Every word must appear in the title |
| `awardNumber` | string | | Exact site award number (case-insensitive), e.g. `FUS166.OLCF` |
| `awardDoi` | string | | Exact award DOI; a `https://doi.org/` URL or `doi:` prefix is stripped |
| `investigator` | string | | Any part of an investigator's name, case-insensitive (e.g. `Merzari` or `Elia Merzari`) |
| `leadSite` | string | | Exact, case-sensitive lead site code (`EMSL`, `JGI`, `ANL-APS`, `ASCRINCITE`, ...) |
| `startDateFrom` / `startDateTo` | YYYY-MM-DD | | Start date range (client-side scan) |
| `endDateFrom` / `endDateTo` | YYYY-MM-DD | | End date range (client-side scan); not combined with start dates |
| `sort` | enum | `relevance` with keyword/title, else `newest` | `relevance`, `newest`, `oldest`, `endingSoon`, `recentlySubmitted`, `title`. `oldest` and `endingSoon` leave out awards without that date |
| `detail` | `summary` \| `full` | `summary` | `full` adds descriptions, funder types, ORCIDs, submission dates |
| `offset` | integer | `0` | Use `nextOffset` |
| `limit` | 1-100 | `25` | |

Summary records: `ostiId`, `awardNumber`, `leadSite`, `doi`, `title`, `startDate`, `endDate`,
`fundingType`, `funders` (names), `investigators` (names, with a role suffix such as
`(lead_investigator)` when it isn't plain `investigator`).

**Date ranges.** The API cannot filter by date range, so the server sorts the matches for the other
criteria by the date and scans them, 500 per request and up to 3,000 awards, stopping when it passes
the bound. `dateScan.complete: true` means the result is exact; `false` means more matches may exist
(and `totalResults` is a lower bound), so add other criteria. Scans are cached for 5 minutes, so
paging through them costs nothing extra.

### get_osti_award

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `ostiId` | integer | | Give this or `doi` |
| `doi` | string | | Award DOI |
| `includeDescription` | boolean | `true` | |
| `resolveRelated` | boolean | `false` | Look up related identifiers of type `doi` in OSTI.GOV (at most 10, best effort) |

Returns `{ award, relatedRecords?, notes? }`. The full record has `investigators[]` with `name`,
`role`, `orcid` (hyphenated), dates and `affiliations[]` (`name`, `country`, `rorId`), `funders[]`
(the additional funding organizations), `fundingType`, `relatedIdentifiers`, `urls`,
`identifierNumbers`, `doiUrl` and `landingUrl`.

### list_osti_vocabularies

`vocabulary`: `sites`, `funding-types`, `roles`, `relation-types`, `identifier-types` or
`countries`. Returns `{ vocabulary, count, entries }`. Site entries carry `code`, `name`,
`displayName` and `rorid`; use the `code` as `leadSite`.

### search_osti_records

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `keyword` | string | | Full-text search |
| `title`, `author`, `doi`, `identifier`, `sponsorOrg`, `researchOrg`, `subject` | string | | `identifier` matches report and contract numbers (e.g. `SC0014264`) |
| `publicationDateFrom` / `publicationDateTo` | YYYY-MM-DD | | |
| `hasFulltext` | boolean | | |
| `sort` | enum | `relevance` | `relevance`, `newest`, `oldest`, `recentlyAdded` |
| `detail` | `summary` \| `full` | `summary` | |
| `offset` | integer | `0` | Must be a multiple of `limit` |
| `limit` | 1-100 | `20` | |

### get_osti_record

`ostiId` (number or numeric string), `includeDescription` (default `true`). Returns `{ record }`
with authors (`name`, `affiliation`, `orcid`), DOI, journal, organizations, DOE contract numbers,
subjects, `citationUrl` and `fulltextUrl`.

### lookup_award_by_number (needs OSTI_API_KEY)

`awardNumber` and `leadSite` (both required). Returns `{ award }`.

### lookup_organization (needs OSTI_API_KEY)

`query` (2+ characters) and `by` (`name`, default, or `ror`). Returns
`{ query, by, count, organizations: [{ rorId, name, countryCode }] }`.

## Results and errors

- `structuredContent` holds the data; `content[0]` is the same JSON; search tools add `content[1]`,
  a one-line paging hint.
- Upstream failures become tool errors such as
  `OSTI Award API search failed (HTTP 400: <Solr message>)` or
  `OSTI.GOV records API search failed (timed out)`. A missing record is
  `No OSTI award with OSTI ID <id>`.

## Tips

- Start broad with `keyword`, then add `leadSite` or `investigator`.
- Use `list_osti_vocabularies { "vocabulary": "sites" }` to find lead site codes.
- Search summaries have no affiliations; call `get_osti_award` for the people and institutions.
- For publications tied to a DOE contract, search OSTI.GOV with `identifier` set to the contract
  number.
