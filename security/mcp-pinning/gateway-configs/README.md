# Hardened Inline MCP Gateway Configuration

Route `plugins/core-engineering/.mcp.json` traffic through an inline MCP gateway to enforce cryptographic schema pinning, default-deny egress, and OAuth 2.1 audience scoping.

## Security Controls

1. **Cryptographic Pinning Gate**: Mount `mcp-tools.lock.json` read-only and run `security/mcp-pinning/verify-pin.mjs` before exposing any server's `tools/list` to Claude Code or Codex CLI. Any hash drift, annotation flip (`readOnlyHint`, `destructiveHint`), or unapproved tool fails closed (exit `2`).
2. **Default-Deny Network Egress**: Local `stdio` MCP servers run with `network_mode: none` (`mcp-internal` isolated bridge), preventing silent exfiltration of local files or environment variables. Remote API servers are allowlisted strictly to their API endpoints (`api.github.com:443`, `sentry.io:443`, `us.sentry.io:443`, `de.sentry.io:443`).
3. **Per-Server OAuth 2.1 Audience (`aud`) Scoping**: Each MCP server receives a distinct, short-lived (≤ 15 min) OAuth 2.1 token bound to its `urn:enterprise-agent-suite:mcp:<server>` audience with PKCE enforced—preventing cross-server token replay and confused-deputy attacks.

## Quick Verification

```bash
# Pin approved tools/list snapshot
node security/mcp-pinning/pin-schemas.mjs --input tools-dump.json --out mcp-tools.lock.json

# Verify live or candidate snapshot against lockfile (exits 2 on any drift)
node security/mcp-pinning/verify-pin.mjs --lockfile mcp-tools.lock.json --input candidate-dump.json
```
