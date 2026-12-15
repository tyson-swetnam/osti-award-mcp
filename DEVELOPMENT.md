# Development

## Setup

```bash
npm install
npm run build
npm test
```

Node.js 20+ (22 in CI).

## Scripts

| Script | Purpose |
|---|---|
| `npm run build` | Compile `src/` to `build/` |
| `npm run dev` | `tsx watch src/index.ts` |
| `npm test` | Offline Jest suite (no network) |
| `npm run test:live` | Build, then live tests with `OSTI_LIVE=1` (serial) |
| `npm run validate:live` | Build, then a fast live smoke test of the built server |
| `npm run lint` / `type-check` / `format` / `format:check` | Code quality |
| `scripts/probe-osti-api.sh [outdir]` | Curl probes of the upstream parameter behaviour |
| `scripts/check-docs.sh [--build\|--serve]` | Validate the `docs/` OKF bundle; `--build` renders it with Zensical into `site/`, `--serve` previews it |

## Project layout

```
src/
  index.ts                 entry: stdio (default) or HTTP
  http.ts                  Streamable HTTP app (/mcp, /health, Host/Origin checks)
  server.ts                createServer(): tools, resources, instructions
  version.ts               package name and version from package.json
  client/
    http-base.ts           axios factory, retry policy, error mapping, TtlCache
    osti-award-client.ts   Award DOI Service (search, date scan, records, vocabularies, keyed lookups)
    osti-records-client.ts OSTI.GOV v1 records
  tools/                   one file per tool, shared.ts, index.ts (allTools)
  types/                   zod tool schemas; raw and normalized API types
  utils/                   normalize.ts, logger.ts
tests/
  client/ tools/ utils/ server/   offline suites
  live/                    OSTI_LIVE=1 suites
  fixtures/                real API responses (2026-12-06)
  support/                 fixture loaders, version stand-in
```

## Architecture

See [CLAUDE.md](CLAUDE.md#architecture) and the [architecture docs](docs/architecture/index.md).

## Testing

- **Offline** (`npm test`): clients are tested with axios-mock-adapter; tools and the protocol with
  `jest.spyOn` on the shared clients. `tests/setup.ts` points the clients at a closed port and clears
  `OSTI_API_KEY`, so nothing reaches the network.
- **Protocol**: `tests/server/server.test.ts` runs every check on MCP 2025-11-25 and 2026-07-28, with
  and without the keyed tools; `tests/server/http.test.ts` covers the HTTP app.
- **Live** (`npm run test:live`): filters must narrow a baseline and every record must satisfy the
  filter; no exact counts. Set `OSTI_API_KEY` to include the keyed lookups.

## Code quality

ESLint 10 (type-aware typescript-eslint), Prettier, and strict TypeScript. Never `console.log` in
`src/` (stdout carries the stdio protocol); use the winston logger, which writes to stderr.

## Adding or changing a tool

1. Verify the upstream behaviour first (`scripts/probe-osti-api.sh` or curl) and record it in
   CLAUDE.md under "Live API behaviour".
2. Add the input and output schemas to `src/types/mcp-tools.types.ts`.
3. Write `src/tools/<tool>.ts` exporting a `ToolDefinition`; set `requiresApiKey` for keyed endpoints.
4. Add it to `allTools` in `src/tools/index.ts`.
5. Add tests (client, tool, protocol, and live when it calls the API).
6. Update the hard-coded tool lists: `tests/server/*.test.ts`, `tests/live/mcp.live.test.ts`,
   `scripts/validate-live.mjs`, `SERVER_INSTRUCTIONS`, README, USAGE, CLAUDE.md, and `docs/tools/`
   plus `docs/log.md`.

## Releasing

1. Bump `version` in `package.json` (the only version source).
2. `npm run type-check && npm run lint && npm test && npm run test:live`.
3. Tag `vX.Y.Z` and push; CI builds and pushes the Docker image to GHCR and creates a GitHub release.
