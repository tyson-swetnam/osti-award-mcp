---
name: verify
description: Verify the OSTI Award MCP server end-to-end by driving the built server (stdio and Streamable HTTP) with the v2 MCP client against the live OSTI Award DOI Service and OSTI.GOV APIs.
---

# Verifying osti-award-mcp

The surface is the built MCP server (`build/index.js`) over stdio and Streamable HTTP. Drive it with a real MCP client, not by importing `src/`.

## Build and baseline

```bash
npm run build
npm run test:live       # builds, then the live Jest tests against the real APIs (OSTI_LIVE=1)
npm run validate:live   # quick smoke: legacy (2025-11-25) + modern (2026-07-28) handshakes, one live call per public tool
```

## Result shape

- `res.structuredContent` is the data.
  - `search_osti_awards`: `{ awards, totalResults, offset, limit, returned, hasMore, nextOffset?, hint, dateScan? }`.
  - `search_osti_records`: `{ records, totalResults, offset, limit, returned, hasMore, nextOffset?, hint }`.
  - `get_osti_award` / `lookup_award_by_number`: `{ award, relatedRecords?, notes? }`. `get_osti_record`: `{ record }`.
  - `list_osti_vocabularies`: `{ vocabulary, count, entries }`. `lookup_organization`: `{ query, by, count, organizations }`.
- `res.content[0].text` is the same object as JSON; `res.content[1].text` (search tools) repeats `hint`.
- Errors: `res.isError === true`, message in `res.content[0].text`. Invalid arguments come back the same way (`Input validation error: ...`).

## Ad-hoc stdio driver

Put a client script in the scratchpad and import the client by absolute path:

```js
import { Client } from '<repo>/node_modules/@modelcontextprotocol/client/dist/index.mjs';
import { StdioClientTransport } from '<repo>/node_modules/@modelcontextprotocol/client/dist/stdio.mjs';
const c = new Client({ name: 'verify', version: '1' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } });
await c.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ['<repo>/build/index.js'],
    env: { ...process.env, LOG_LEVEL: 'error' },
    stderr: 'inherit'
  })
);
const res = await c.callTool({ name: 'search_osti_awards', arguments: { keyword: 'fusion', leadSite: 'ASCRINCITE' } });
console.log(res.structuredContent.totalResults, res.content[1].text);
const d = await c.callTool({ name: 'get_osti_award', arguments: { ostiId: 60012460 } });
console.log(d.structuredContent.award.investigators);
const s = await c.callTool({ name: 'search_osti_awards', arguments: { leadSite: 'EMSL', startDateFrom: '2026-01-01' } });
console.log(s.structuredContent.dateScan);
await c.close();
```

## HTTP

```bash
MCP_TRANSPORT=http PORT=3917 node build/index.js &
SERVER_PID=$!; sleep 1
curl -s http://127.0.0.1:3917/health        # {"status":"ok","version":"0.1.0"}
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'Host: evil.example' http://127.0.0.1:3917/mcp  # 403
kill $SERVER_PID
```

Kill by PID: `pkill -f "node build/index.js"` would also kill a stdio server a client started.

Compare against the raw API to tell server bugs from upstream behaviour:
`curl -s -G https://www.osti.gov/award-doi-service/api/v1/search --data-urlencode q=... --data-urlencode rows=0`
and `curl -s -H 'Accept: application/json' -G https://www.osti.gov/api/v1/records --data-urlencode q=...`.

## Gotchas

- The upstream `title` parameter is ignored (returns every award); the tool builds `award_title:(...)` into `q` instead. Check `responseHeader.params` in a raw response to see what the API actually applied.
- Hyphens in `q` are deleted upstream; the client sends them as spaces. `awardNumber`, `awardDoi`, `leadSite` and `investigator` keep hyphens.
- `leadSite` is case-sensitive (`EMSL`, not `emsl`).
- Date filters are a client-side scan: check `dateScan.complete` before trusting a total.
- Search records have no affiliations; `get_osti_award` has them. Funders differ between the two shapes (search includes the sponsoring office, the full record only `additional_fund_org`).
- The keyed tools appear only with `OSTI_API_KEY`; without a key they are covered by mocks only.
- OSTI.GOV `offset` must be a multiple of `limit`.
