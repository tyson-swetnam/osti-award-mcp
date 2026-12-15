# OSTI Award MCP Server

[![CI](https://github.com/tyson-swetnam/osti-award-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/tyson-swetnam/osti-award-mcp/actions/workflows/ci.yml)
[![Live API](https://github.com/tyson-swetnam/osti-award-mcp/actions/workflows/live-api.yml/badge.svg)](https://github.com/tyson-swetnam/osti-award-mcp/actions/workflows/live-api.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Docs](https://github.com/tyson-swetnam/osti-award-mcp/actions/workflows/docs.yml/badge.svg)](https://tyson-swetnam.github.io/osti-award-mcp/)

**Documentation:** https://tyson-swetnam.github.io/osti-award-mcp/

An MCP (Model Context Protocol) server that gives AI assistants read-only access to two public U.S.
Department of Energy (DOE) Office of Scientific and Technical Information (OSTI) APIs:

- the [**Award DOI Service API**](https://www.osti.gov/api/docs/adsapi/introduction): about 18,000 DOE
  awards registered with DOIs, mostly user-facility allocations (EMSL, JGI, APS, ALS, INCITE, NERSC,
  ARM, ...) and laboratory awards, with investigators, ORCID iDs, affiliations and ROR IDs;
- the [**OSTI.GOV records API**](https://www.osti.gov/api/v1/docs): DOE-funded journal articles,
  technical reports, datasets and software.

It is a sibling of [nsf-awards-mcp](https://github.com/tyson-swetnam/nsf-awards-mcp) and
[nih-reporter-mcp](https://github.com/tyson-swetnam/nih-reporter-mcp), built on the same stack.

Documentation: https://tyson-swetnam.github.io/osti-award-mcp/

## Features

- Search DOE awards by keyword, title words, award number, award DOI, investigator, lead site and
  start or end date range; read full award records with investigators, roles, ORCID iDs,
  affiliations, funders and related identifiers.
- Search and read OSTI.GOV publications, reports and datasets by keyword, author, DOI, DOE contract
  number, sponsoring or research organization, subject and publication date.
- List the Award DOI Service's controlled vocabularies (lead sites, funding types, roles, ...).
- Read-only by design: the server never calls the API's create, replace or patch endpoints.
- Works around verified API quirks (ignored `title` parameter, hyphens deleted from queries,
  exact-match date parameters, XML-by-default records API) so results mean what they say.
- MCP 2025-11-25 and 2026-07-28 over stdio or Streamable HTTP, structured output with output schemas,
  read-only tool annotations, and resource templates.

## Tools

| Tool | What it does | API key |
|---|---|---|
| `search_osti_awards` | Search awards; 25 compact records per call (up to 100), paged with `offset`/`nextOffset` | no |
| `get_osti_award` | Full award record by OSTI ID or DOI; optional best-effort lookup of related DOIs in OSTI.GOV | no |
| `list_osti_vocabularies` | Lead sites, funding types, roles, relation types, identifier types or countries | no |
| `search_osti_records` | Search OSTI.GOV publications, reports and datasets; 20 per call (up to 100) | no |
| `get_osti_record` | Full OSTI.GOV record by OSTI ID | no |
| `lookup_award_by_number` | Award by site award number and lead site (keyed endpoint) | `OSTI_API_KEY` |
| `lookup_organization` | Organizations by name or ROR ID fragment (keyed endpoint) | `OSTI_API_KEY` |

The two keyed tools are registered only when `OSTI_API_KEY` is set. Keys come from an Award DOI
Service account profile at https://www.osti.gov/award-doi-service. The key is sent only to those two
endpoints.

### Result shape

Every tool returns `structuredContent` plus the same JSON as text. Search tools return:

```json
{
  "awards": [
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
  ],
  "totalResults": 3,
  "offset": 0,
  "limit": 25,
  "returned": 3,
  "hasMore": false,
  "hint": "Showing 3 of 3 matching awards (offset 0)."
}
```

Date-filtered award searches add `dateScan: { field, scanned, complete, note }` (see
[How OSTI API quirks are handled](#how-osti-api-quirks-are-handled)).

### Resources

| URI template | Content |
|---|---|
| `osti://award/{ostiId}` | Full normalized award record (JSON) |
| `osti://record/{ostiId}` | Full normalized OSTI.GOV record (JSON) |
| `osti://vocabulary/{name}` | One vocabulary: `sites`, `funding-types`, `roles`, `relation-types`, `identifier-types`, `countries` |

## Quick start

Requires Node.js 20 or later.

```bash
git clone https://github.com/tyson-swetnam/osti-award-mcp.git
cd osti-award-mcp
npm install
npm run build
```

### Claude Code

```bash
claude mcp add osti-awards -- node /absolute/path/to/osti-award-mcp/build/index.js
# with the optional key:
claude mcp add osti-awards -e OSTI_API_KEY=your-key -- node /absolute/path/to/osti-award-mcp/build/index.js
```

Or copy `.mcp.json.example` to `.mcp.json` in this checkout.

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or
`%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "osti-awards": {
      "command": "node",
      "args": ["/absolute/path/to/osti-award-mcp/build/index.js"]
    }
  }
}
```

### Streamable HTTP

```bash
MCP_TRANSPORT=http PORT=3000 node build/index.js   # or: node build/index.js --http
# MCP endpoint: http://127.0.0.1:3000/mcp   health: http://127.0.0.1:3000/health
docker compose up -d                                # same, in a container
```

See [INSTALL.md](INSTALL.md) for Docker, remote hosting and the Host/Origin checks.

## Example prompts

- "Find DOE awards about fusion energy at the INCITE program and summarize who leads them."
- "List EMSL awards that started in 2026 and group them by lead investigator's institution."
- "Get award 10.46936/INCITE/60012460 with its investigators' affiliations."
- "Which lead sites register awards with OSTI? Give me their codes."
- "Search OSTI.GOV for 2025 journal articles sponsored by Fusion Energy Sciences about impurity transport."

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `OSTI_API_KEY` | unset | Award DOI Service key; enables the two keyed lookup tools |
| `OSTI_AWARD_API_BASE_URL` | `https://www.osti.gov/award-doi-service/api/v1` | Award DOI Service base URL |
| `OSTI_RECORDS_API_BASE_URL` | `https://www.osti.gov/api/v1` | OSTI.GOV records base URL |
| `OSTI_API_TIMEOUT_MS` | `15000` | Per-attempt timeout |
| `OSTI_API_MAX_RETRIES` | `2` | Retries for network errors, timeouts, 429, 502, 503, 504 |
| `OSTI_API_CACHE_TTL_MS` | `300000` | Cache for date scans and vocabularies (vocabularies keep 24 h); `0` disables |
| `MCP_TRANSPORT` | `stdio` | `http` selects Streamable HTTP (same as `--http`) |
| `HOST` / `PORT` | `127.0.0.1` / `3000` | HTTP bind address |
| `MCP_ALLOWED_HOSTS` | localhost names on loopback | Allowed `Host` headers (comma-separated) |
| `MCP_ALLOWED_ORIGINS` | localhost names | Allowed browser `Origin` hostnames |
| `LOG_LEVEL` | `info` | Logs go to stderr only |

## How OSTI API quirks are handled

Verified against the live APIs on 2026-12-06 (`scripts/probe-osti-api.sh`):

- **`title` is ignored upstream** (it returns every award). The server puts title words into the
  Solr query as `award_title:(word AND word)` instead.
- **Hyphens are deleted from `q`** (`self-assembly` becomes `selfassembly` and matches nothing). The
  server sends hyphens as spaces. Exact filters (`awardNumber`, `awardDoi`, `leadSite`,
  `investigator`) keep hyphens.
- **No date ranges upstream.** The date parameters are exact-match, and range syntax in `q` loses its
  hyphens. The server applies date ranges by scanning results sorted by that date (500 per request,
  up to 3,000 awards) and reports `dateScan.complete`; add other criteria when it is `false`.
- **Search results lack affiliations and related identifiers.** `get_osti_award` returns them.
- **Stable paging.** Every award sort ends with an `osti_id` tiebreak. Solr puts undated awards first in
  ascending order (about 7,300 have no end date), so `oldest`, `endingSoon` and date scans keep only awards
  that have the date.
- **OSTI.GOV** answers XML unless asked for JSON, pages by page number (so `offset` must be a multiple
  of `limit`), honours `sort` only as `publication_date`/`entry_date`, and needs MM/DD/YYYY dates.
  The server handles all of these.
- **No reliable award → publication link.** Award DOIs and numbers don't appear in OSTI.GOV search
  fields, so the server doesn't claim one. `get_osti_award` with `resolveRelated: true` follows an
  award's own related DOIs, when it lists any (few do).

## Development

```bash
npm test               # offline unit, tool and protocol tests (no network)
npm run test:live      # live tests against the real APIs (OSTI_LIVE=1)
npm run validate:live  # quick live smoke test of the built server
npm run lint && npm run type-check && npm run format:check
```

See [DEVELOPMENT.md](DEVELOPMENT.md) and [USAGE.md](USAGE.md).

## Data source and usage

Data comes from the U.S. Department of Energy Office of Scientific and Technical Information
(https://www.osti.gov). The server only reads public data. This project is not affiliated with or
endorsed by DOE or OSTI.

## License

MIT, see [LICENSE](LICENSE).
