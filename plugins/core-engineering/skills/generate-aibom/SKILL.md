---
name: generate-aibom
description: Generate a CycloneDX-compatible AI Bill of Materials (security/aibom.json and security/AIBOM.md), diff it against the previous committed AIBOM, and flag any new external network endpoints, shell hooks, or elevated tool permissions for CISO procurement review.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: governance-risk-compliance
  domain: aibom-compliance
  version: "0.1.0"
  standards: "CycloneDX-1.6, SOC2-Type-II, ISO-27001, EU-AI-Act, ISO-42001, NIST-AI"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Automated AIBOM Generator & CISO Drift Reviewer

Run this skill before cutting a plugin release, onboarding a new MCP server, modifying hooks/subagents, or preparing SOC 2 Type II, ISO 27001, EU AI Act, ISO 42001, or NIST AI Agent Standards procurement packets.

## Workflow

### 1. Regenerate the CycloneDX AIBOM
Run:

```bash
node scripts/generate-aibom.mjs
```

This updates `security/aibom.json` (CycloneDX 1.6 JSON) and `security/AIBOM.md` with cryptographic SHA-256 hashes for every canonical skill, subagent, lifecycle hook, MCP server, and runtime dependency.

### 2. Diff Against Previous Committed Baseline
Inspect changes with:

```bash
git diff security/aibom.json
```

### 3. Mandatory CISO Review Escalation Triggers
Explicitly flag and highlight in the PR description / review summary if ANY of the following changed since the last committed `security/aibom.json`:

1. **New External Network Endpoint / MCP Server**: Any new `mcp_servers` entry, changed transport (`stdio` → `http`), new OAuth scope, or new egress domain.
2. **New or Modified Lifecycle Hook**: Any added `PreToolUse` / `Stop` hook, changed script SHA-256 hash, or any hook whose `fail_closed` status changed from `true` to `false`.
3. **Elevated Tool or Invocation Permissions**:
   - Any read-only subagent gaining `Write`, `Edit`, `Bash`, or `workspace-write` access.
   - Any skill adding `Bash` or `Write` to `allowed-tools`.
   - Any controlled gate skill flipping `allow_implicit_invocation` from `false` to `true`.
4. **New Third-Party Runtime Dependency**: Any non-zero entry added to `package.json` `dependencies` or `devDependencies`.

### 4. Verify Zero Drift Before Merge
Run `node scripts/generate-aibom.mjs --check` and confirm exit code `0`.
