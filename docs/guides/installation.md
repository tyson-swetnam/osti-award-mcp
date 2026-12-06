---
type: Guide
title: "Installation"
description: "How to install the OSTI Award MCP server from source or as a Docker image, check that it runs, and update it."
tags: [installation, setup, node, docker]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: package-json
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/package.json
    title: "package.json"
  - id: ci
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/.github/workflows/ci.yml
    title: "CI workflow"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: quickstart
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/quickstart.sh
    title: "Quickstart script"
  - id: validate-live
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/validate-live.mjs
    title: "Live smoke check of the built server"
  - id: entry
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/index.ts
    title: "Server entry point (src/index.ts)"
  - id: logger
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/utils/logger.ts
    title: "Logger configuration (src/utils/logger.ts)"
  - id: dockerfile
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/Dockerfile
    title: "Dockerfile"
  - id: compose
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/docker-compose.yml
    title: "Docker Compose file"
---

# Installation

## Requirements

Node.js 20 or newer and npm.[^package-json] The development tooling (ESLint 10, Jest 30) is tested on Node 22,
which CI uses.[^ci] No credentials are needed for the public tools.[^server]

## From source

```bash
git clone https://github.com/tyson-swetnam/osti-award-mcp.git
cd osti-award-mcp
npm install
npm run build
```

`npm run build` compiles `src/` to `build/`; `build/index.js` is the server entry point and the package `bin`.
[^package-json] `quickstart.sh` runs the same steps after checking the Node version, and prints a Claude Desktop
configuration snippet.[^quickstart]

## Check that it runs

```bash
npm run validate:live
```

This builds, starts the server over stdio, completes a handshake on both MCP protocol eras, checks the tool list and
makes one live call per public tool, printing `ok` or `FAIL` per check.[^validate-live] For a quick manual check,
`npm start` starts the stdio server; it logs to stderr and waits for a client on stdin.[^entry] [^logger]

## Docker

```bash
docker build -t osti-award-mcp .
docker run --rm -i osti-award-mcp                                  # stdio
docker run --rm -p 3000:3000 -e MCP_TRANSPORT=http osti-award-mcp  # HTTP on :3000/mcp
```

The image runs `node build/index.js` as a non-root user under `dumb-init`, with `HOST=0.0.0.0` and `PORT=3000`
set.[^dockerfile] `docker compose up -d` runs the HTTP server with a `/health` health check; it passes
`OSTI_API_KEY` and `MCP_ALLOWED_HOSTS` from the environment.[^compose]

## Updating

Pull, then `npm install && npm run build`, and restart the MCP client so it starts the new build.

Next: [Connecting clients](connecting-clients.md).

[^package-json]: package.json
[^ci]: CI workflow
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^quickstart]: Quickstart script
[^validate-live]: Live smoke check of the built server
[^entry]: Server entry point (src/index.ts)
[^logger]: Logger configuration (src/utils/logger.ts)
[^dockerfile]: Dockerfile
[^compose]: Docker Compose file
