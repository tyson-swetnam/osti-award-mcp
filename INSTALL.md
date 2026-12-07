# Installation

## Prerequisites

- Node.js 20 or later (CI uses 22) and npm
- Optional: Docker, for container deployment
- Optional: an OSTI Award DOI Service API key, for the two keyed lookup tools

## Install from source

```bash
git clone https://github.com/tyson-swetnam/osti-award-mcp.git
cd osti-award-mcp
npm install
npm run build
```

`./quickstart.sh` does the same and prints a Claude Desktop configuration snippet.

## Verify

```bash
npm test                # offline suite
npm run validate:live   # handshakes plus one live call per public tool
```

A manual stdio handshake:

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"x","version":"1"}}}' \
  | LOG_LEVEL=error node build/index.js
```

## Transports

- **stdio** (default): `node build/index.js`. MCP clients start the process themselves.
- **Streamable HTTP**: `node build/index.js --http` or `MCP_TRANSPORT=http`. Serves `/mcp` and
  `/health` on `HOST:PORT` (default `127.0.0.1:3000`).

### HTTP security

On a loopback host the server accepts only `localhost`, `127.0.0.1` and `[::1]` in the `Host` header
(DNS-rebinding protection). Binding elsewhere (`HOST=0.0.0.0`) disables the Host check unless you set
`MCP_ALLOWED_HOSTS` to the public host names; put the server behind a TLS proxy. Browser clients are
limited to the origins in `MCP_ALLOWED_ORIGINS` (default: localhost names).

## Docker

```bash
docker build -t osti-award-mcp .
# stdio (for an MCP client that runs docker):
docker run --rm -i osti-award-mcp
# HTTP:
docker run -d -p 3000:3000 -e MCP_TRANSPORT=http osti-award-mcp
# Compose (HTTP on :3000, health check included):
docker compose up -d
```

Pass `-e OSTI_API_KEY=...` (or set it in the shell for Compose) to enable the keyed tools.

## Configuration

All settings are environment variables; see the table in [README.md](README.md#configuration) and
`.env.example`. MCP clients pass them in the server's `env` block. The server does not read `.env`
files.

## Updating

```bash
git pull
npm install
npm run build
```

## Troubleshooting

- **Client shows no tools / handshake fails**: run the manual handshake above. Make sure nothing in
  your wrapper writes to stdout; the server logs only to stderr.
- **Keyed tools missing**: they appear only when `OSTI_API_KEY` is set in the server's environment.
- **`HTTP 401: the API key is missing, invalid or lacks permission`**: the key is wrong or expired.
- **HTTP 403 from `/mcp`**: the `Host` or `Origin` header is not allowed; set `MCP_ALLOWED_HOSTS` /
  `MCP_ALLOWED_ORIGINS`.
- **Slow date-filtered searches**: date ranges are scanned on the client; add a keyword, lead site or
  investigator to shrink the scan.
