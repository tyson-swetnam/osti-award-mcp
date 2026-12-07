---
type: Guide
title: "Testing"
description: "The offline Jest suite with captured fixtures, the opt-in live suites, the live smoke check, the API probe script and what CI runs."
tags: [development, testing, jest, ci]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: jest-config
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/jest.config.cjs
    title: "Jest configuration"
  - id: test-setup
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/setup.ts
    title: "Jest setup (offline guard)"
  - id: award-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-award-client.test.ts
    title: "Award client tests"
  - id: records-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-records-client.test.ts
    title: "Records client tests"
  - id: search-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/search-awards.test.ts
    title: "search_osti_awards tests"
  - id: get-award-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/get-award.test.ts
    title: "get_osti_award tests"
  - id: records-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/records.test.ts
    title: "OSTI.GOV records tool tests"
  - id: normalize-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/utils/normalize.test.ts
    title: "Normalization tests"
  - id: server-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/server.test.ts
    title: "MCP protocol tests"
  - id: http-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/server/http.test.ts
    title: "HTTP transport tests"
  - id: http-base-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/http-base.test.ts
    title: "HTTP plumbing tests"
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
  - id: fx-record
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/record-17258222.json
    title: "Live OSTI.GOV GET /records/17258222"
  - id: live-api-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/live/api.live.test.ts
    title: "Live client tests"
  - id: live-mcp-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/live/mcp.live.test.ts
    title: "Live end-to-end tests of the built server"
  - id: validate-live
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/validate-live.mjs
    title: "Live smoke check of the built server"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: ci
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/.github/workflows/ci.yml
    title: "CI workflow"
  - id: live-workflow
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/.github/workflows/live-api.yml
    title: "Weekly live API workflow"
---

# Testing

## Offline suite

`npm test` runs every test under `tests/` except `tests/live/`, with ts-jest.[^jest-config] `tests/setup.ts` points
both base URLs at `http://127.0.0.1:9` and clears `OSTI_API_KEY`, so a test that forgets a mock fails fast instead
of calling OSTI.[^test-setup]

| Area | Files | Approach |
|---|---|---|
| HTTP plumbing | `tests/client/http-base.test.ts` | Retries, errors, redaction, cache, configuration |
| Clients | `tests/client/osti-*-client.test.ts` | axios-mock-adapter with captured responses; checks the exact parameters sent |
| Tools | `tests/tools/*.test.ts` | Schemas and handlers, with the client methods spied on |
| Normalization | `tests/utils/normalize.test.ts` | Captured live records |
| Protocol | `tests/server/server.test.ts` | In-memory MCP client on both protocol eras |
| HTTP | `tests/server/http.test.ts` | Real HTTP server on an ephemeral port |

[^award-client-tests] [^records-client-tests] [^search-tests] [^get-award-tests] [^records-tests]
[^normalize-tests] [^server-tests] [^http-tests] [^http-base-tests]

Fixtures in `tests/fixtures/` are trimmed real responses captured on 2026-12-06, loaded fresh for each test.
[^fx-search] [^fx-award] [^fx-rich] [^fx-records] [^fx-record]

## Live checks

- `npm run test:live` builds and runs `tests/live/` against the real APIs with `OSTI_LIVE=1`: client calls and an
  end-to-end MCP session with the built server. Tests of the keyed tools run only when `OSTI_API_KEY` is set.
  [^live-api-tests] [^live-mcp-tests]
- `npm run validate:live` drives the built server over stdio and HTTP and calls every tool.[^validate-live]
- `scripts/probe-osti-api.sh` re-checks the upstream behaviour the server depends on (hyphen stripping, ignored
  parameters, date formats, sort fields, 401 on keyed endpoints).[^probe]

## CI

The CI workflow runs type checking, lint, format check, the offline tests and the build on every push and pull
request, then builds the Docker image.[^ci] A separate workflow runs the live tests weekly, using an
`OSTI_API_KEY` repository secret if one is configured.[^live-workflow]

[^jest-config]: Jest configuration
[^test-setup]: Jest setup (offline guard)
[^award-client-tests]: Award client tests
[^records-client-tests]: Records client tests
[^search-tests]: search_osti_awards tests
[^get-award-tests]: get_osti_award tests
[^records-tests]: OSTI.GOV records tool tests
[^normalize-tests]: Normalization tests
[^server-tests]: MCP protocol tests
[^http-tests]: HTTP transport tests
[^http-base-tests]: HTTP plumbing tests
[^fx-search]: Live GET /search?q=fusion page (3 awards)
[^fx-award]: Live GET /60012460 record
[^fx-rich]: Live GET /60018216 record (ORCID and ROR IDs)
[^fx-records]: Live OSTI.GOV GET /records?q=fusion page
[^fx-record]: Live OSTI.GOV GET /records/17258222
[^live-api-tests]: Live client tests
[^live-mcp-tests]: Live end-to-end tests of the built server
[^validate-live]: Live smoke check of the built server
[^probe]: Live API probe script (run 2026-12-06)
[^ci]: CI workflow
[^live-workflow]: Weekly live API workflow
