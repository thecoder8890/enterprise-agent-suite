---
name: provision-licensed-seat
description: Internal operations skill to onboard invoice-billed (wire/PO) enterprise customers outside self-serve checkout—validating signed SOW metadata, provisioning private marketplace read-only credentials, issuing scoped revocable MCP tokens, and generating CLIENT-ACCESS-HANDOFF.md.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: revenue-operations
  domain: license-provisioning
  version: "0.1.0"
  compliance: "SOC2-CC6.2-CC6.3"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Provision Licensed Enterprise Seat (Invoice / Wire / PO Onboarding)

Use this explicit-only internal operations skill when onboarding an enterprise customer billed via signed SOW, Purchase Order (PO), or wire transfer outside Polar self-serve checkout.

## Security Guardrails

- **Never Commit Raw Credentials**: Never write raw license tokens, OAuth secrets, or deploy private keys into Git repositories or `CLIENT-ACCESS-HANDOFF.md`. Reference the out-of-band secret vault link (e.g., 1Password / Vault one-time share) instead.
- **Strictly Read-Only Repo Access**: Always grant `permission: "pull"` (read-only) on `marketplace-enterprise` or the client's dedicated release mirror branch.
- **Mandatory SOC 2 Audit Trail**: Every grant, rotation, or revocation must be recorded via `appendAuditLog()` in `services/license-ops/src/license-validator.ts`.

## Workflow

### Step 1: Validate Signed SOW / PO Metadata
Confirm the following fields from the executed Order Form / SOW before provisioning:
- `clientName` and canonical `orgId` (`^[a-z0-9][a-z0-9_-]{1,62}$`)
- `sowReference` / PO number and `contractEndDate`
- `planId` (`enterprise-site-license` or `team-private-repo`) and `seatLimit`
- Approved GitHub usernames/team slugs or GHES mirror service account

### Step 2: Provision Dedicated Private Marketplace Access
1. Build the exact SHA-pinned enterprise release bundle:
   ```bash
   node scripts/build-release.mjs --tier=enterprise --version=0.1.0
   ```
2. Grant strictly read-only (`pull`) access to the client's dedicated release branch or mirror repository.

### Step 3: Issue Scoped Revocable MCP License Token & Log to SOC 2 Audit Trail
Use `generateLicenseToken()` and `appendAuditLog()` from `services/license-ops/src/license-validator.ts` with:
- `orgId`, `planId`, `seatLimit`, `allowedMarketplaceTier: "private-enterprise"`, and least-privilege `mcpAllowedScopes`
- `ttlSeconds` aligned to the contract renewal window (max 365 days)
- Verify the immutable JSONL audit log chain via `verifyAuditLogChain()`.

### Step 4: Generate `CLIENT-ACCESS-HANDOFF.md`
Produce a clean, ready-to-send `CLIENT-ACCESS-HANDOFF.md` containing:
1. **Entitlement Summary**: Org ID, plan tier, seat limit, license ID (non-secret identifier), expiration date, and pinned release version + 40-char commit SHA.
2. **Private Marketplace Setup**: Exact GHES/GitLab mirror instructions referencing `docs/distribution/PRIVATE-MARKETPLACE-INSTALL-GUIDE.md` and `RELEASE-CHECKSUMS.sha256`.
3. **Licensed MCP Endpoint Connection**: OAuth 2.1 audience, required scopes, and secret-vault retrieval pointer for `X-License-Key` (referencing `.agents/skills/connect-licensed-mcp/SKILL.md`).
4. **Support & Key Rotation Path**: SLA response window and immediate revocation/rotation contact.
