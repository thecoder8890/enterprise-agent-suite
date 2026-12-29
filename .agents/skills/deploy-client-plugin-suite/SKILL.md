---
name: deploy-client-plugin-suite
description: Execute the standardized 5-step client pilot deployment runbook—pre-flight validation, MDM policy rendering (shadow to enforce), SHA-pinned private marketplace provisioning, MCP lockfile initialization, and developer onboarding handover.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: delivery-engineering
  domain: pilot-onboarding
  version: "0.1.0"
  playbook: "templates/pilot/10-DAY-PILOT-PLAYBOOK.md"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Client Pilot Onboarding & Governed Rollout Runbook

Use this explicit-only skill to take a design-partner client from kickoff to governed production pilot in 10 business days ("live in 10 days, not 10 weeks").

## 5-Step Deployment Runbook

### Step 1: Pre-Flight Validation
1. Validate the client configuration JSON (e.g., `enterprise/policies/examples/<client>.config.json`) against required fields (`clientName`, `orgUUID`, `workspaceUUID`, `privateMarketplaceGitUrl`, `mcpGatewayUrl`, `otlpEndpoint`, `loginMethod`).
2. Verify zero secret leakage in Git history (`git log --stat` / SAST secret scan) and confirm zero raw `.env` values exist in the target deployment repo.
3. Confirm target harness versions on pilot endpoints: **Claude Code `>=v2.1.277`** (`claude --version`) and/or **OpenAI Codex CLI `>=v0.176.0`** (`codex --version`).
4. Run the unified pre-flight gate:
   ```bash
   node scripts/pilot-preflight-check.mjs --client-config <client.config.json>
   ```

### Step 2: Managed Policy Generation (`shadow` → `enforce`)
1. Render client-specific MDM policies:
   ```bash
   node scripts/render-client-policies.mjs --config <client.config.json> --out-dir dist/policies/<client>
   ```
   This outputs Claude Code `managed-settings.json` (macOS + Linux), `managed-mcp.json`, Codex CLI `requirements.toml`, and OTel telemetry guidance.
2. Initialize repository `.guardrail/policy.json` in **`shadow`** mode during **Week 1** so developers observe guardrail logs without disruption, then flip `"mode": "enforce"` in **Week 2** after passing `scripts/pilot-preflight-check.mjs`.

### Step 3: Private Marketplace Provisioning
1. Build a release bundle pinned to an exact 40-character Git commit SHA:
   ```bash
   node scripts/build-release.mjs --tier=enterprise --version=0.1.0
   ```
2. Push `dist/releases/enterprise-v0.1.0` to the client's mirrored GHES or private GitLab repository (`privateMarketplaceGitUrl`), verify `RELEASE-CHECKSUMS.sha256`, and run:
   ```bash
   claude plugin validate ./dist/releases/enterprise-v0.1.0
   ```

### Step 4: MCP Lockfile & AIBOM Initialization
1. Pin all approved client MCP servers (e.g., GitHub, Sentry) into an immutable lockfile:
   ```bash
   node security/mcp-pinning/pin-schemas.mjs --mcp-config <client-mcp.json> --out mcp-tools.lock.json
   ```
2. Regenerate and commit the CycloneDX 1.6 AIBOM (`security/aibom.json` and `security/AIBOM.md`):
   ```bash
   node scripts/generate-aibom.mjs
   ```

### Step 5: Smoke Test & Handover
1. On a pilot developer machine, verify:
   - `/plugin marketplace add <private-marketplace-url>`
   - `/plugin install enterprise-core-eng@enterprise-agent-suite-private`
   - `/reload-plugins`
   - Nested skill execution under Claude Code OS Bash sandboxing (`sandbox.enabled: true`, `failIfUnavailable: true`) and Codex CLI `workspace-write` / `read-only` modes.
2. Generate a client-specific `DEVELOPER-ONBOARDING-CHEATSHEET.md` listing the private marketplace install commands, explicit-only skill triggers, safe `terraform plan` workflow, and escalation path for guardrail overrides.
3. Follow `templates/pilot/10-DAY-PILOT-PLAYBOOK.md` to close out Day 10 handover and schedule the 30-day post-pilot DORA comparison (`measure-dora-baseline`).
