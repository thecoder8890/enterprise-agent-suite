---
name: connect-licensed-mcp
description: Wire the authenticated Thin-Skill / Thick-MCP enterprise server into Claude Code (.mcp.json) and Codex CLI (.codex/config.toml), pin its SHA-256 tool lockfile via pin-schemas.mjs, and verify least-privilege OAuth 2.1 scopes and per-server audience claims.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: platform-security
  domain: licensed-mcp-onboarding
  version: "0.1.0"
  standards: "OWASP-MCP-Top-10, OAuth-2.1"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Connect Authenticated Licensed MCP Server

Use this explicit-only skill to onboard a client platform team onto the self-hosted or VPC-deployed `services/licensed-mcp-server/` ("Thin-Skill / Thick-MCP") backend while keeping all local skills and hooks 100% plain-text and inspectable.

## Security Prerequisites

- **No Static PATs**: Never configure long-lived personal access tokens (`ghp_*`, `glpat-*`, `sk-*`). Use short-lived OAuth 2.1 bearer tokens (`<=3600s` TTL) scoped to the exact server `aud` claim plus a revocable tenant-bound `X-License-Key`.
- **Source-Level Read-Only**: Confirm `services/licensed-mcp-server/src/readonly-guard.ts` startup self-test passed before exposing `/mcp`.

## Workflow

### Step 1: Wire Claude Code (`.mcp.json` / `managed-mcp.json`)
Add the authenticated HTTP MCP server entry using environment variable interpolation (never hardcode tokens):

```json
{
  "mcpServers": {
    "licensed-enterprise-mcp": {
      "type": "http",
      "url": "${MCP_GATEWAY_URL}/mcp",
      "headers": {
        "Authorization": "Bearer ${MCP_OAUTH_ACCESS_TOKEN}",
        "X-License-Key": "${EAS_LICENSE_KEY}"
      }
    }
  }
}
```

### Step 2: Wire OpenAI Codex CLI (`.codex/config.toml`)
Append the matching server block (or merge safely via `scripts/merge-codex-mcp.mjs`):

```toml
[mcp_servers.licensed-enterprise-mcp]
url = "${MCP_GATEWAY_URL}/mcp"
bearer_token_env_var = "MCP_OAUTH_ACCESS_TOKEN"
http_headers = { "X-License-Key" = "${EAS_LICENSE_KEY}" }
```

### Step 3: Pin the SHA-256 Tool Lockfile
Export the server's deterministic `tools/list` manifest and pin it with zero hygiene warnings:

```bash
node security/mcp-pinning/pin-schemas.mjs \
  --input <licensed-mcp-tools-dump.json> \
  --out mcp-tools.lock.json

node security/mcp-pinning/verify-pin.mjs \
  --lockfile mcp-tools.lock.json \
  --input <licensed-mcp-tools-dump.json>
```

### Step 4: Verify Least-Privilege OAuth 2.1 Scopes
Confirm token scopes match the minimal required set for the developer role:
- Read-only reviewers: `mcp:security:read mcp:iac:read mcp:modernization:read`
- Release approvers (only when required): add `mcp:approvals:write`

Confirm `npm run validate:all` and `node --test tests/services/licensed-mcp.test.mjs` pass before enabling in production.
