# syntax=docker/dockerfile:1
#
# OSTI Award MCP server. Serves MCP over stdio by default; set
# MCP_TRANSPORT=http (or pass --http) for Streamable HTTP on $PORT.

# Build stage runs natively on the build platform (Node output is portable)
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci && npm cache clean --force
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runtime
WORKDIR /app
RUN addgroup -g 1001 -S osti && adduser -S osti -u 1001 -G osti && \
    apk add --no-cache ca-certificates dumb-init curl
COPY --from=builder /app/build ./build
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
RUN mkdir -p /app/logs && chown -R osti:osti /app
USER osti

EXPOSE 3000
ENV NODE_ENV=production \
    LOG_LEVEL=info \
    HOST=0.0.0.0 \
    PORT=3000

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "build/index.js"]

LABEL org.opencontainers.image.title="osti-award-mcp" \
      org.opencontainers.image.description="MCP server for the DOE OSTI Award DOI Service and OSTI.GOV APIs" \
      org.opencontainers.image.licenses="MIT"
