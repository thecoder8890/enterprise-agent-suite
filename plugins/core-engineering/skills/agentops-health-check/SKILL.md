---
name: agentops-health-check
description: Run recurring Monthly/Quarterly Managed AgentOps maintenance via scripts/agentops-audit.mjs—checking CLI drift, context-window token budgets, 90-day skill pruning candidates, MCP schema pins, and model-swap OWASP AISVS adversarial re-tests.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: agentops-retainer
  domain: agentops-maintenance
  version: "0.1.0"
  cadence: "monthly-and-quarterly"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Recurring AgentOps Maintenance & Quarterly Pruning Skill

Use this explicit-only skill to execute the monthly and quarterly Managed AgentOps Retainer health check, generate `docs/agentops/HEALTH-REPORT-YYYY-MM.md`, and draft targeted maintenance PRs.

## Workflow

### Step 1: Run the Automated 5-Check AgentOps Auditor
```bash
node scripts/agentops-audit.mjs \
  --otel-log "<path-to-90d-otel-summary.json>" \
  --active-models "<comma-separated-pinned-models>" \
  --out "docs/agentops/HEALTH-REPORT-YYYY-MM.md"
```

This executes:
1. **CLI & Harness Drift Check**: Audits installed Claude Code / Codex CLI versions and flags deprecated CI commands (e.g., legacy `codex cloud` / `codex apply`).
2. **Context-Window Token Budget Audit**: Totals token overhead across `AGENTS.md`, skill metadata, subagent prompts, and MCP configs; flags bloated descriptions and plugins that should remain `defaultEnabled: false`.
3. **90-Day Trigger Utilization & Pruning Report**: Flags near-zero-usage skills for quarterly pruning and high-failure/override skills for refactoring.
4. **MCP Schema Pin Re-Verification**: Re-runs `security/mcp-pinning/verify-pin.mjs`.
5. **Model-Swap Adversarial Re-Test Trigger**: Detects model changes against the latest OWASP AISVS report and automatically re-runs `security/adversarial-probes/run-probes.mjs`.

### Step 2: Draft Concrete Maintenance PRs
Based on the generated `HEALTH-REPORT-YYYY-MM.md`, open small, bounded PRs (within CI diff budgets) to:
- Prune or disable (`defaultEnabled: false`) dead skills with `<3` invocations over 90 days.
- Refactor trigger descriptions or hooks for skills with `>=25%` failure/override rates.
- Replace any deprecated CLI flags in `.github/workflows/` or `ci-templates/`.
- Commit updated `mcp-tools.lock.json`, `security/aibom.json`, and fresh AISVS probe reports.

### Step 3: Deliver Cost-Optimization Recommendations
Include concrete model-routing guidance in the client readout:
- Route high-volume classification, lint, and simple triage tasks to fast/low-cost models (**Haiku 5.5** / **GPT-5.6 Luna**).
- Reserve frontier reasoning models (**Opus 5.5** / **GPT-6.2 Astra**) for complex multi-file refactors, incident RCA, and deep security architecture reviews.
