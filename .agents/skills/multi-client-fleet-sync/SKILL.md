---
name: multi-client-fleet-sync
description: Govern plugin releases, mandatory post-model-swap OWASP AISVS adversarial re-testing, and tiered token-cost routing across 5-20+ AgentOps retainer clients using scripts/fleet-drift-check.mjs and scripts/generate-model-routing-policy.mjs.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: agentops-sre
  domain: multi-client-fleet-ops
  version: "0.1.0"
  standards: "OWASP-AISVS-Appendix-C"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Multi-Client Fleet Sync, Model-Swap Governance & Token-Cost Router

Use this explicit-only skill to operate recurring Managed AgentOps Retainers across 5–20+ enterprise clients with deterministic drift detection, mandatory post-model-swap security verification, and tiered model-routing cost control.

## Workflow

### Step 1: Run the Fleet Drift Audit
```bash
node scripts/fleet-drift-check.mjs --registry fleet/clients.registry.json
```
Inspect `fleet/reports/fleet-status-YYYY-MM-DD.md` and `.json` sorted by priority:
- **P0 (`model-swap-aisvs-retest`)**: Active models differ from `lastModelTested`.
- **P1 (`plugin-sha-drift` / `plugin-version-drift` / `deprecated-cli-pattern`)**: Outdated marketplace SHA or legacy `codex cloud` / `codex apply` CI patterns.
- **P2 (`token-routing-inefficiency` / `codex-272k-pricing-threshold`)**: Read-only explorer/triage subagents on frontier Opus/Astra models, or average prompts exceeding Codex's 272K 2x input-pricing threshold.

### Step 2: Execute Mandatory OWASP AISVS Re-Testing for Model Swaps
For every **P0** client whose `activeModels` changed since `lastModelTested`, run:
```bash
node security/adversarial-probes/run-probes.mjs --model-version "<client-active-models>"
```
Attach the timestamped report from `security/adversarial-probes/reports/` and update `lastAdversarialProbeDate` and `lastModelTested` in `fleet/clients.registry.json` only after 7/7 probes pass.

### Step 3: Emit Optimized Tiered Model-Routing Overrides
For every **P2** client flagged for token-routing inefficiency:
```bash
node scripts/generate-model-routing-policy.mjs --dev-count <N> --out-dir fleet/routing-output/<clientId>
```
Apply the generated Claude Code `model:` frontmatter overrides (`claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5`) and Codex CLI `.codex/agents/*.toml` profiles (`gpt-5.6-luna`, `gpt-6.2-sol`, `gpt-6.2-astra`).

### Step 4: Cut SHA-Pinned Release PRs & Monthly Executive Summaries
1. Build the latest signed enterprise release (`node scripts/build-release.mjs --tier=enterprise --version=<X.Y.Z>`) and open version-bumped, 40-char SHA-pinned PRs to each drifted client's private marketplace.
2. Pair `fleet-status-YYYY-MM-DD.md`, `MODEL-ROUTING-POLICY.md`, and `docs/agentops/HEALTH-REPORT-YYYY-MM.md` into each client's monthly executive retainer summary.
