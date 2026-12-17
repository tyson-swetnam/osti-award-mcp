# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MCP server (TypeScript, ESM, `@modelcontextprotocol/server` v2.4) for two public U.S. Department of
Energy OSTI APIs: the **Award DOI Service API** (`https://www.osti.gov/award-doi-service/api/v1`,
DOE awards with DOIs) and the **OSTI.GOV v1 records API** (`https://www.osti.gov/api/v1`,
DOE-funded publications, reports, datasets and software). It is a sibling of `../nsf-awards-mcp`
(same stack and layout) and `../nih-reporter-mcp`.

It is **read-only**: it never calls the Award DOI Service's create (POST), replace (PUT) or patch
(PATCH) endpoints, which mint or change real DOIs.

- Public tools (always registered): `search_osti_awards`, `get_osti_award`, `list_osti_vocabularies`,
  `search_osti_records`, `get_osti_record`.
- Keyed tools (registered only when `OSTI_API_KEY` is set): `lookup_award_by_number`,
  `lookup_organization`.
- Resource templates: `osti://award/{ostiId}`, `osti://record/{ostiId}`, `osti://vocabulary/{name}`.

It serves MCP 2025-11-25 and 2026-07-28 over stdio (the default) or Streamable HTTP (`--http` or
`MCP_TRANSPORT=http`).

## Commands

```bash
npm run build                 # tsc -> build/
npm run dev                   # tsx watch src/index.ts
npm test                      # offline Jest suite (clients mocked); tests/live is excluded
npx jest tests/tools/search-awards.test.ts   # one file
npx jest -t "date scan"                      # tests matching a name
npm run test:live             # builds, then OSTI_LIVE=1 Jest against the real APIs (serial)
npm run validate:live         # fast live smoke test of the built server over stdio
npm run lint                  # eslint over src/ and tests/
npm run type-check            # tsc for src (tsconfig.json) and tests (tsconfig.test.json)
npm run format:check          # prettier check, as in CI; npm run format fixes it
MCP_TRANSPORT=http PORT=3000 node build/index.js     # HTTP mode: /mcp and /health
scripts/probe-osti-api.sh [outdir]  # curl probes of API parameter behaviour (default live-probe/, git-ignored)
scripts/check-docs.sh [--build|--serve]  # validate docs/ as an OKF 0.3 bundle; --build renders it with Zensical (site/), --serve previews
```

CI (`.github/workflows/ci.yml`) gates on type-check, lint, prettier, test and build, audits
dependencies, then smoke-tests the Docker image's MCP handshake over stdio and HTTP.
`.github/workflows/live-api.yml` runs `test:live` and `validate-live.mjs` weekly and on demand (the
keyed tests run only if the `OSTI_API_KEY` secret exists). `.github/workflows/docs.yml` validates and
builds `docs/` and deploys it to GitHub Pages from `main`. For end-to-end checks, use the `/verify`
skill (`.claude/skills/verify/SKILL.md`).

## Architecture

Request flow: `src/index.ts` (transport) → `src/server.ts` (`createServer` factory) → `src/tools/*`
→ `ostiAwardClient` / `ostiRecordsClient` (`src/client/`) → OSTI APIs.

- **Entry and transports.** Identical to nsf-awards-mcp: `index.ts` calls `serveStdio(factory)` or
  `startHttpServer()` in `http.ts` (`createMcpHandler` + `toNodeHandler`, `/health`, Host/Origin
  checks configured by `HOST`, `PORT`, `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`).
- **Server (`server.ts`).** Registers every tool in `allTools` with read-only annotations; tools with
  `requiresApiKey` only when `createServer({ keyedTools })` (default: whether a key is configured).
  `toCallToolResult` returns `structuredContent` plus a JSON text copy, and repeats `hint` as a
  second text block. A handler that throws becomes an `isError` result. `SERVER_INSTRUCTIONS`
  explains the API quirks; `KEYED_TOOLS_NOTE` is appended when the keyed tools are registered.
- **Tools** are `{ name, title, description, inputSchema, outputSchema, requiresApiKey?, handler }`
  (`src/tools/shared.ts`). The SDK has validated `args` and applied defaults, so handlers must not
  re-parse them. Handlers return data or throw (`NotFoundError`); `ctx.signal` carries cancellation
  to axios. Search tools return `{ awards|records, totalResults, offset, limit, returned, hasMore,
  nextOffset?, hint }` built by `buildPaging`; `search_osti_awards` adds `dateScan` when it scanned.
- **Tool inputs are not API params.** `toSearchParams` (`tools/search-awards.ts`) maps tool inputs
  to the only `/search` parameters the API honours (`AWARD_SEARCH_PARAM_NAMES`, unit-tested):
  `keyword`/`title` → `q` (title becomes `award_title:(w1 AND w2)` because the `title` parameter is
  ignored upstream), `awardNumber` → `award_num`, `awardDoi` → `award_doi`, `leadSite` →
  `lead_site`, `sort` → a Solr sort with an `osti_id` tiebreak, `offset`/`limit` → `start`/`rows`.
  `toRecordParams` (`tools/search-records.ts`) maps v1 inputs, converting dates to MM/DD/YYYY and
  offset to a 1-based `page` (offset must be a multiple of limit).
- **Date ranges are client-side.** The API's date parameters are exact-match and `q` loses hyphens,
  so `OstiAwardClient.scanByDate` restricts `q` to awards with the date, sorts by the date field, pages with `rows=500` until past the bound
  or `DEFAULT_MAX_SCAN` (3000), and reports `complete`. Scan results are cached so paging is cheap.
- **Clients.** `client/http-base.ts` holds the shared axios factory (User-Agent
  `osti-award-mcp/<version>`, `Accept: application/json`), the retry policy (network errors,
  timeouts, 429, 502, 503, 504; never 4xx, 500 or cancellations), `toApiError` (Solr `error.msg`
  extraction, 401/403 explanation, key redaction), and `TtlCache` (single-flight, failures not
  cached, per-caller abort). `OstiAwardClient` sends the bearer key **only** on the keyed lookups.
  404 on a record lookup returns `null`.
- **Normalization (`utils/normalize.ts`).** `normalizeAward` accepts both upstream award shapes (search
  docs and `GET /{id}` records) and returns one camelCase `OstiAward`: dates `YYYY-MM-DD`, cleaned
  descriptions, hyphenated ORCIDs, landing/DOI URLs. `normalizeRecord` does the same for v1
  records (parsed author strings, split contract numbers).
- **Output schemas are loose** (`z.looseObject`) on purpose, so upstream drift doesn't become tool
  errors.
- **Logging** (winston) goes entirely to **stderr**. Never `console.log` in `src/`.
- **ESM, `NodeNext`.** Relative imports in `src/` need the `.js` extension. Jest (ts-jest, CommonJS)
  strips `.js` and maps `src/version.ts` to `tests/support/version.ts`.
- **Version.** `package.json` is the only version source (`src/version.ts`).

To add a tool: schemas in `src/types/mcp-tools.types.ts`, handler in `src/tools/<tool>.ts`, add it to
`allTools` in `tools/index.ts`, then update every hard-coded tool list: `tests/server/server.test.ts`,
`tests/server/http.test.ts`, `tests/live/mcp.live.test.ts`, `scripts/validate-live.mjs`,
`SERVER_INSTRUCTIONS`, README, USAGE, this file and `docs/tools/`.

## Testing

- Fixtures in `tests/fixtures/` are real API responses (captured 2026-12-06); `tests/support/fixtures.ts`
  loads and normalizes them. Build test data from them rather than hand-writing upstream shapes.
- `tests/client/` uses axios-mock-adapter on each client's axios instance; `tests/tools/` and
  `tests/server/` stub clients with `jest.spyOn(ostiAwardClient, ...)`.
- `tests/server/server.test.ts` drives `createServer()` on both eras (legacy: `InMemoryTransport` +
  `server.connect`; modern: `serveStdio(factory, { transport })` pinned to `2026-07-28`), with and
  without the keyed tools.
- `tests/setup.ts` mocks the logger and, unless `OSTI_LIVE=1`, points both clients at a closed local
  port and clears `OSTI_API_KEY`, so an unmocked request fails fast and the tool list is stable.
- `tests/live/` only runs with `OSTI_LIVE=1`. Every filter must narrow a baseline and every record
  must satisfy it; never assert exact counts. The keyed tools are covered by mocks only unless
  `OSTI_API_KEY` is set.
- Stable live fixtures: award 60012460 (FUS166.OLCF, ASCRINCITE, one investigator with a Penn State
  affiliation), 60018216 (EMSL, five investigators with ORCIDs and ROR IDs, no end date), OSTI.GOV
  record 17258222 (journal article, DOI 10.1063/5.0353742).

## Documentation site (`docs/`)

`docs/` is an Open Knowledge Format (OKF) v0.3 bundle rendered by Zensical (`zensical.toml`, pinned in
`requirements-docs.txt`) at https://tyson-swetnam.github.io/osti-award-mcp/. `overrides/main.html` renders each
concept's `type`, `generated` and `sources` as a provenance panel; keep templates and config outside `docs/`.
A new page must also be added to `nav` in `zensical.toml`. Keep the bundle OKF-conformant:
- A concept is a `.md` file whose frontmatter has `type`, `sources` (GitHub URLs of the files its
  facts come from), footnote citations whose labels are source ids, and `generated: { by, at }`.
- Never add `verified` or a `human:` actor unless that person confirmed the page and gave their id.
- `index.md` (below the root) and `log.md` have no frontmatter. Add a dated `log.md` entry per change.
- Body links are file-relative `.md` links. Escape `|` in table cells.
- When behaviour changes, update the matching pages, then run `scripts/check-docs.sh`.

## OSTI API Integration

**Award DOI Service** (`https://www.osti.gov/award-doi-service/api/v1`, docs
https://www.osti.gov/api/docs/adsapi/introduction, OpenAPI `.../api/docs/api/openapi/adsapi.yaml`):
- Public: `GET /search`, `GET /{osti_id}`, `GET /tools/{sites,funding-types,roles,relation-types,identifier-types,countries}`.
- Keyed (`Authorization: Bearer <key>`; 401 without a key, 403 with an invalid one): `GET /?site_award_id=&lead_site=`,
  `GET /tools/ror-lookup/{frag}`, `GET /tools/affil-lookup/{frag}`. Keys come from a service account
  profile at https://www.osti.gov/award-doi-service.
- Write endpoints (`POST /`, `PUT /{id}`, `PATCH /{id}`) exist; this server deliberately never calls them.

**Live API behaviour** (verified 2026-12-06; see `scripts/probe-osti-api.sh`):
- `q` is Solr syntax with OR as the default operator (`fusion energy` = 1768, `fusion AND energy` =
  58). Field queries work in `q` (`award_title:fusion`, `award_description:plasma`,
  `lead_site:X`). **Every hyphen in `q` is deleted** (`self-assembly` → `selfassembly`, 0 hits;
  `2025-01-01` → `20250101`; `NOW-1YEAR` → `NOW1YEAR`), so date ranges cannot be expressed in `q`.
  The client sends hyphens as spaces.
- `award_num`, `award_doi`, `osti_id`, `lead_site` and `investigator` become `fq` filters and keep
  hyphens. `lead_site` is exact and case-sensitive (`emsl` = 0). `award_num` is case-insensitive.
  `investigator` is a wildcard join on person `full_name` (`*Merzari*`), case-insensitive; "First
  Last" works, "Last, First" does not.
- **Silently ignored:** `title` (returns all ~18,100 awards), `fq`, `fl`.
- `award_date_start` / `award_date_end` are **exact-match** on `date_start` / `date_end` and need
  `YYYY-MM-DDT00:00:00Z` (a bare date is HTTP 400). Not offered as tool inputs.
- `funder_name:` / `award_funding_type:` in `q` return 0 (funders and persons are child documents).
- Sort: `score`, `date_start`, `date_end`, `date_award_submitted_last`, `award_title`, `osti_id`, each
  `asc`/`desc`, comma-separated multi-field sorts work. **Missing values sort first in ascending order**
  (about 7,300 awards have no `date_end`; some lack `date_start`), so ascending date sorts and scans add
  `<field>:[* TO *]` to `q` (`withField`; no hyphen, so it survives stripping). The `-` NOT operator is
  stripped like any hyphen. An unknown field is HTTP 400 with the Solr
  message JSON-encoded inside `errors[0].detail`.
- Paging: `start` + `rows` (default 20). `rows=1000` works and `start=10000` works (no 10k cap).
- Search docs: `date_start`/`date_end` as ISO date-times, `funders.docs[]` (includes the sponsoring
  office), `persons.docs[]` (no affiliations, ORCID rarely). Some docs lack `award_description` or
  `date_end`.
- `GET /{osti_id}`: `award_date_range_start/end` (plain dates), `investigator[]` with
  `affiliations[]` (`organization_name`, `organization_country`, `ror_id`, often `""`),
  ORCIDs as 16 bare digits, `additional_fund_org[]` (not the sponsoring office), `award_urls`,
  `ident_nums`, `related_idents` (rare). Missing ID: HTTP 404 `{"errors":[{"status":"404","detail":"Record was not found."}]}`.
- Descriptions may end in NBSP and `~` padding. `award_status` is `"V"` for every record seen; its
  meaning is undocumented, so it is passed through.
- `/tools/sites` is a map of code → `{code, name, displayName, rorid}`; the other vocabularies are
  arrays of `{code, description}`.
- `identifier-types` has no OSTI ID type (ark, arxiv, accession, doi, ecli, handle, isbn, issn, other,
  pmcid, pmid, purl, uri, uuid), so `resolveRelated` follows only `doi` identifiers.

**OSTI.GOV v1 records** (`https://www.osti.gov/api/v1`, docs https://www.osti.gov/api/v1/docs):
- Public, GET only. Send `Accept: application/json` (some clients get XML otherwise).
- **Rate limiting is HTTP 200 + an HTML page titled "Too Many Requests"** (`text/html`, ~12 KB), not a
  429 (seen from GitHub Actions runners on 2026-12-15, in 4 of 6 live runs). axios-retry never sees it, so
  `OstiRecordsClient.getList` retries that page itself (2 s, 4 s; `maxRetries`) and then fails with status 429.
- Paging: `page` (1-based) and `rows`; the total is only in the `X-Total-Count` header, and `Link`
  gives next/last.
- `sort` works only as `"publication_date desc|asc"` or `"entry_date desc|asc"`; any other value and
  the documented `order` parameter are silently ignored (relevance order).
- `publication_date_start/end` need `MM/DD/YYYY`; an ISO date is HTTP 500.
- `GET /records/{id}` returns a one-element array; a missing ID is HTTP 404
  `{statusCode, statusMessage, errorDescription}`. `osti_id` is a string.
- `authors` are strings like `"Last, F. [Affiliation] (ORCID:0000000247052743)"`;
  `doe_contract_number` is `;`-separated.
- No probe linked an award DOI or award number to v1 records (all returned 0), so the server
  promises no award→publication link; `resolveRelated` only follows an award's own related DOIs.

## Git Workflow

Commit only when the user asks. Use a conventional prefix (`feat:`, `fix:`, `docs:`, `test:`,
`chore:`), a subject of 50 characters or fewer, and a body covering what changed, why and the files
affected.
