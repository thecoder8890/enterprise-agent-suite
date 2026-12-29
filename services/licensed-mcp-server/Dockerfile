# Hardened Non-Root Self-Hosted Enterprise MCP Server Container
# Requires Node.js 22+ (native erasable TypeScript support, zero external npm dependencies)
FROM node:22-alpine

# Create dedicated unprivileged UID/GID 10001
RUN addgroup -g 10001 -S mcpuser \
  && adduser -u 10001 -S -G mcpuser -h /app -s /sbin/nologin mcpuser

WORKDIR /app

COPY --chown=10001:10001 src/ ./src/

ENV NODE_ENV=production \
    PORT=8443

EXPOSE 8443

USER 10001:10001

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e 'require("node:http").get({host:"127.0.0.1",port:8443,path:"/healthz"},r=>process.exit(r.statusCode===200?0:1)).on("error",()=>process.exit(1))'

CMD ["node", "src/server.ts"]
