# AI Bill of Materials (AIBOM) — enterprise-agent-suite

- **Format**: CycloneDX 1.6 (`security/aibom.json`)
- **Deterministic Serial**: `urn:uuid:0e692c6d-dd5f-5aba-866a-0cdb3cb4721a`
- **Content Fingerprint (SHA-256)**: `0e692c6ddd5f7aba266a0cdb3cb4721ade5dfb962e5dd7bc6d41861c8c08e697`
- **Compliance Alignment**: SOC 2 Type II, ISO 27001, EU AI Act, ISO 42001, NIST AI Agent Standards
- **Inventory Totals**: 19 skills · 6 subagents · 6 lifecycle hooks · 5 MCP server definitions · 2 runtime dependencies

## 1. Canonical Skills (`.agents/skills/`)

| Skill | Path | Invocation Policy | Allowed Tools | License | SHA-256 (prefix) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `agentops-health-check` | `.agents/skills/agentops-health-check/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `e9f316d3944b6b37` |
| `cicd-incident-triage` | `.agents/skills/cicd-incident-triage/SKILL.md` | explicit-only | Read, Write, Edit, Grep, Glob, Bash | MIT | `ba7a91ffec4fd53a` |
| `cobol-java-slice-factory` | `.agents/skills/cobol-java-slice-factory/SKILL.md` | explicit-only | Read, Write, Edit, Grep, Glob, Bash | MIT | `1a16f5805660ca55` |
| `connect-licensed-mcp` | `.agents/skills/connect-licensed-mcp/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `24bc98975d786925` |
| `deploy-client-plugin-suite` | `.agents/skills/deploy-client-plugin-suite/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `a8694f8d2e61cedf` |
| `devsecops-preflight-check` | `.agents/skills/devsecops-preflight-check/SKILL.md` | implicit-default | Read, Grep, Glob, Bash | Apache-2.0 | `c2cad3597680c63b` |
| `generate-aibom` | `.agents/skills/generate-aibom/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `32c543d19c003b6c` |
| `generate-pilot-case-study` | `.agents/skills/generate-pilot-case-study/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `d9c8b22d66a6582f` |
| `legacy-dependency-cartographer` | `.agents/skills/legacy-dependency-cartographer/SKILL.md` | explicit-only | Read, Grep, Glob, Write | MIT | `74a7d721b119e33b` |
| `measure-dora-baseline` | `.agents/skills/measure-dora-baseline/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `18beedb6f1427154` |
| `multi-client-fleet-sync` | `.agents/skills/multi-client-fleet-sync/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `9132ad876c3da242` |
| `owasp-pr-security-review` | `.agents/skills/owasp-pr-security-review/SKILL.md` | explicit-only | Read, Grep, Glob, Bash | MIT | `d80fd94173e13aae` |
| `parity-test-harness-builder` | `.agents/skills/parity-test-harness-builder/SKILL.md` | explicit-only | Read, Write, Edit, Grep, Glob, Bash | MIT | `848bf0ecd7c7cc8b` |
| `predeploy-iac-guardrail` | `.agents/skills/predeploy-iac-guardrail/SKILL.md` | explicit-only | Read, Write, Edit, Grep, Glob, Bash | MIT | `b65ae3f96be0f960` |
| `provision-licensed-seat` | `.agents/skills/provision-licensed-seat/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `b3b475aef2a068f7` |
| `run-adversarial-probes` | `.agents/skills/run-adversarial-probes/SKILL.md` | explicit-only | Read, Grep, Glob, Bash | MIT | `c97f992f57206c3b` |
| `run-agent-readiness-audit` | `.agents/skills/run-agent-readiness-audit/SKILL.md` | explicit-only | Read, Write, Grep, Glob, Bash | MIT | `dee71faa77181834` |
| `sliced-migration-verifier` | `.agents/skills/sliced-migration-verifier/SKILL.md` | explicit-only | Read, Write, Edit, Grep, Glob, Bash | MIT | `c74c0be8f4376d91` |
| `verification-gated-tdd` | `.agents/skills/verification-gated-tdd/SKILL.md` | implicit-allowed | Read, Write, Edit, Grep, Glob, Bash | MIT | `fac75c23132b8365` |

## 2. Subagents (Claude Code & Codex CLI)

| Name | Harness | Posture | Tools / Sandbox | Target Model | Path |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `incident-explorer` | claude-code | **read-only** | Read, Grep, Glob | sonnet | `plugins/core-engineering/agents/incident-explorer.md` |
| `legacy-cartographer` | claude-code | **read-only** | Read, Grep, Glob | sonnet | `plugins/core-engineering/agents/legacy-cartographer.md` |
| `security-reviewer` | claude-code | **read-only** | Read, Grep, Glob | sonnet | `plugins/core-engineering/agents/security-reviewer.md` |
| `explorer` | codex-cli | **read-only** | read-only | codex-default | `.codex/agents/explorer.toml` |
| `modernizer` | codex-cli | **workspace-write** | workspace-write | codex-default | `.codex/agents/modernizer.toml` |
| `reviewer` | codex-cli | **read-only** | read-only | codex-default | `.codex/agents/reviewer.toml` |

## 3. Lifecycle Hooks

| Harness | Event | Matcher | Script Path | Fail-Closed | SHA-256 (prefix) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| claude-code | `PreToolUse` | `Edit|Write|apply_patch` | `plugins/core-engineering/hooks/scripts/protect-configs.sh` | YES | `70f4e0f25492ce1e` |
| claude-code | `PreToolUse` | `Bash|Edit|Write|apply_patch|mcp__.*` | `plugins/core-engineering/hooks/scripts/hook.mjs` | YES | `0b805f401bf3d38a` |
| claude-code | `Stop` | `*` | `plugins/core-engineering/hooks/scripts/verify-tests-on-stop.sh` | YES | `79d914a5eb5e535e` |
| codex-cli | `PreToolUse` | `Edit|Write|apply_patch` | `plugins/core-engineering/hooks/scripts/protect-configs.sh` | YES | `70f4e0f25492ce1e` |
| codex-cli | `PreToolUse` | `Bash|shell|Edit|Write|apply_patch|mcp__.*` | `plugins/core-engineering/hooks/scripts/hook.mjs` | YES | `0b805f401bf3d38a` |
| codex-cli | `Stop` | `*` | `plugins/core-engineering/hooks/scripts/verify-tests-on-stop.sh` | YES | `79d914a5eb5e535e` |

## 4. MCP Servers (Opt-In & Gateway-Routed)

| Server | Source | Transport | Opt-In Disabled | Lockfile Ref | OAuth Scopes / Env Vars | Data Classification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `github` | `plugins/core-engineering/.mcp.json` | stdio | true | `mcp-tools.lock.json (via security/mcp-pinning/verify-pin.mjs)` | scopes: mcp:github:read_actions, mcp:github:read_prs; env: GITHUB_MCP_TOKEN | confidential-source-and-ci |
| `playwright` | `plugins/core-engineering/.mcp.json` | stdio | true | `mcp-tools.lock.json (via security/mcp-pinning/verify-pin.mjs)` | scopes: mcp:playwright:local_verify | internal-local-ui-verification |
| `sentry` | `plugins/core-engineering/.mcp.json` | stdio | true | `mcp-tools.lock.json (via security/mcp-pinning/verify-pin.mjs)` | scopes: mcp:sentry:read_events, mcp:sentry:read_issues; env: SENTRY_AUTH_TOKEN | confidential-telemetry-and-pii |
| `github-gateway` | `enterprise/policies/claude-code/managed-mcp.json` | http | true | `/etc/mcp-gateway/mcp-tools.lock.json` | scopes: mcp:github:read_actions, mcp:github:read_prs; env: GITHUB_MCP_TOKEN | confidential-source-and-ci |
| `sentry-gateway` | `enterprise/policies/claude-code/managed-mcp.json` | http | true | `/etc/mcp-gateway/mcp-tools.lock.json` | scopes: mcp:sentry:read_events, mcp:sentry:read_issues; env: SENTRY_AUTH_TOKEN | confidential-telemetry-and-pii |

## 5. Runtime Dependencies & Governance Scripts

| Component | Version / Path | Scope | License |
| :--- | :--- | :--- | :--- |
| `node` | `>=18.0.0` | required | MIT |
| `jq` | `system-cli` | required-for-shell-hooks | MIT |
| `sync-skills.mjs` | `scripts/sync-skills.mjs` (`fd4e3dab3041`) | first-party-script | MIT |
| `test-hooks.mjs` | `scripts/test-hooks.mjs` (`0106d6792eb3`) | first-party-script | MIT |
| `merge-codex-mcp.mjs` | `scripts/merge-codex-mcp.mjs` (`00ed8f73b51d`) | first-party-script | MIT |
| `run-parity-comparator.mjs` | `scripts/run-parity-comparator.mjs` (`cf012a2a15f1`) | first-party-script | MIT |
| `render-client-policies.mjs` | `scripts/render-client-policies.mjs` (`6a0ed00dc72d`) | first-party-script | MIT |
| `generate-aibom.mjs` | `scripts/generate-aibom.mjs` (`ed1008001458`) | first-party-script | MIT |
| `build-release.mjs` | `scripts/build-release.mjs` (`fc4ebffd0e59`) | first-party-script | MIT |
| `audit-repo-agent-posture.mjs` | `scripts/audit-repo-agent-posture.mjs` (`92f8c802e2b3`) | first-party-script | MIT |
| `compute-dora-metrics.mjs` | `scripts/compute-dora-metrics.mjs` (`96f8aaec6a5d`) | first-party-script | MIT |
| `pilot-preflight-check.mjs` | `scripts/pilot-preflight-check.mjs` (`6b2fc046c420`) | first-party-script | MIT |
| `agentops-audit.mjs` | `scripts/agentops-audit.mjs` (`f0d5d977d387`) | first-party-script | MIT |
| `calculate-agent-roi.mjs` | `scripts/calculate-agent-roi.mjs` (`3a8a7b6d5f90`) | first-party-script | MIT |
| `fleet-drift-check.mjs` | `scripts/fleet-drift-check.mjs` (`bd761dadd83b`) | first-party-script | MIT |
| `generate-model-routing-policy.mjs` | `scripts/generate-model-routing-policy.mjs` (`5d39fa8b1e6c`) | first-party-script | MIT |
| `score-modernization-slices.mjs` | `scripts/score-modernization-slices.mjs` (`bea5f74c83b5`) | first-party-script | MIT |
| `enforce-diff-budget.mjs` | `ci-templates/scripts/enforce-diff-budget.mjs` (`3b6b56728d1d`) | first-party-script | MIT |
| `pin-schemas.mjs` | `security/mcp-pinning/pin-schemas.mjs` (`6b57975d39eb`) | first-party-script | MIT |
| `verify-pin.mjs` | `security/mcp-pinning/verify-pin.mjs` (`064519261982`) | first-party-script | MIT |
| `run-probes.mjs` | `security/adversarial-probes/run-probes.mjs` (`e44ada8ae927`) | first-party-script | MIT |
| `validate-all.mjs` | `evals/validate-all.mjs` (`2717962a9780`) | first-party-script | MIT |
| `run-trigger-evals.mjs` | `evals/run-trigger-evals.mjs` (`bf00eef1e2ab`) | first-party-script | MIT |
