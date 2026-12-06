---
type: Guide
title: "Development setup"
description: "Prerequisites, npm scripts, project layout and code style for working on the server."
tags: [development, setup, npm]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: package-json
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/package.json
    title: "package.json"
  - id: ci
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/.github/workflows/ci.yml
    title: "CI workflow"
  - id: entry
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/index.ts
    title: "Server entry point (src/index.ts)"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: tools-index
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/index.ts
    title: "Tool registry (src/tools/index.ts)"
  - id: tsconfig
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tsconfig.json
    title: "TypeScript configuration"
  - id: eslint
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/eslint.config.js
    title: "ESLint configuration"
  - id: logger
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/logger.ts
    title: "Logger configuration (src/utils/logger.ts)"
  - id: check-docs
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/check-docs.sh
    title: "Docs bundle check script"
  - id: pages-workflow
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/.github/workflows/pages.yml
    title: "Docs site workflow"
---

# Development setup

Node.js 20 or newer is required; CI uses Node.js 22.[^package-json] [^ci]

```bash
npm install
npm run build        # tsc -> build/
npm test             # offline Jest suite
npm run dev          # tsx watch src/index.ts
```

## npm scripts

| Script | Runs |
|---|---|
| `build` | `tsc` |
| `dev` | `tsx watch src/index.ts` |
| `start` | `node build/index.js` |
| `test`, `test:watch` | Jest, offline |
| `test:live` | Build, then the live Jest suites with `OSTI_LIVE=1` |
| `validate:live` | Build, then `scripts/validate-live.mjs` |
| `lint` | ESLint over `src` and `tests` |
| `format`, `format:check` | Prettier |
| `type-check` | `tsc --noEmit` for the source and the tests |

[^package-json]

## Layout

| Path | Contents |
|---|---|
| `src/index.ts` | Entry point: chooses stdio or HTTP |
| `src/http.ts` | Streamable HTTP transport |
| `src/server.ts` | `createServer`, instructions, tool registration, resources |
| `src/tools/` | One file per tool, plus `shared.ts` and the registry `index.ts` |
| `src/client/` | `http-base.ts` and the two API clients |
| `src/types/` | Zod tool schemas and upstream and normalized types |
| `src/utils/` | `normalize.ts` and the logger |
| `tests/` | Unit, protocol and live tests, fixtures and helpers |
| `scripts/` | Live probe, live smoke check, docs check |
| `docs/` | This documentation (OKF bundle and Jekyll site) |

[^entry] [^server] [^tools-index]

## Style

TypeScript in strict mode, ES modules with `.js` import suffixes, Prettier formatting and ESLint.[^tsconfig]
[^eslint] Log only to stderr: on stdio, stdout carries the protocol.[^logger]

## Docs

`scripts/check-docs.sh` validates this bundle and checks that no page contains Liquid syntax; `--build` also
builds the site with Jekyll in Docker and checks rendered links.[^check-docs] The site is published by the Pages
workflow.[^pages-workflow]

[^package-json]: package.json
[^ci]: CI workflow
[^entry]: Server entry point (src/index.ts)
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^tools-index]: Tool registry (src/tools/index.ts)
[^tsconfig]: TypeScript configuration
[^eslint]: ESLint configuration
[^logger]: Logger configuration (src/utils/logger.ts)
[^check-docs]: Docs bundle check script
[^pages-workflow]: Docs site workflow
