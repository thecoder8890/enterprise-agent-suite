---
name: run-agent-readiness-audit
description: Execute a strictly read-only Enterprise Agent Readiness Audit on a client repository using scripts/audit-repo-agent-posture.mjs, then synthesize findings into docs/audit/READINESS-AUDIT-REPORT.md with risk scores, managed policy gap tables, top 2 ROI workflows, and a 4-8 week implementation blueprint.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: advisory-practice
  domain: readiness-audit
  version: "0.1.0"
  engagement: "3-5 day fixed-price diagnostic"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Enterprise Agent Readiness Audit Skill

Use this explicit-only consulting accelerator to execute the automated discovery phase (~70% of data collection) for the fixed-price 3–5 day Enterprise Agent Readiness Audit.

## Guardrails

- **Strictly Read-Only Target Scan**: Never modify the client's source code, CI workflows, or configuration files during the audit.
- **Zero Secret Reads**: Never open, `cat`, or log `.env`, `.pem`, `.key`, `id_rsa`, or `terraform.tfstate` files. Rely strictly on `scripts/audit-repo-agent-posture.mjs`, which detects existence only.
- **Evidence-Grounded Output**: Every finding in the final report must map directly to an entry in `audit-findings.json` or verified notes from `templates/audit/CLIENT-DISCOVERY-CHECKLIST.md`.

## Workflow

### Step 1: Run the Automated Posture Scanner

Run the read-only auditor against the target client repository:

```bash
node scripts/audit-repo-agent-posture.mjs \
  --target "<path-to-client-repo>" \
  --out "docs/audit/audit-findings.json"
```

Review the scored JSON output (`risk_score`, `summary_counts`, `inventory`, and ranked `findings`).

### Step 2: Gather Stakeholder Context

Collect or attach completed notes from `templates/audit/CLIENT-DISCOVERY-CHECKLIST.md` (stack, repo count, seat/token spend vs. \$150–\$250/dev/mo baseline, PR bottlenecks, and CISO sign-off criteria).

### Step 3: Synthesize `docs/audit/READINESS-AUDIT-REPORT.md`

Generate an executive-ready report containing all four mandatory sections:

1. **Executive Risk Score & Shadow AI Inventory**
   - Overall score (`0–100`), readiness tier, and finding counts (`Critical` / `High` / `Medium` / `Low`).
   - Full inventory of detected shadow/unpinned MCP configs, `.claude/settings.json`, `.codex/config.toml`, repo-level hooks, instruction file bloat/conflicts, and secret-bearing file existence counts.
2. **Claude Code vs. Codex CLI Managed Policy Gap Table**
   - Compare current client state against target MDM baseline (`managed-settings.json` / `requirements.toml`) across: OS sandboxing, `deny_read` / `Read(./.env)`, `bypassPermissions` / `danger-full-access`, MCP schema-hash pinning, fork-PR CI gating, and AIBOM coverage.
3. **Top 2 Prioritized High-ROI Workflows to Encode First**
   - Select the top 2 highest-impact workflows from:
     - **OWASP PR Security Review** (`owasp-pr-security-review`)
     - **Verification-Gated TDD** (`verification-gated-tdd`)
     - **Pre-Deploy IaC Guardrails** (`predeploy-iac-guardrail`)
     - **CI/CD Incident Triage** (`cicd-incident-triage`)
     - **Legacy Modernization Verified-Slice** (`legacy-dependency-cartographer` suite)
   - Tie each selection directly to audit findings and client discovery bottlenecks.
4. **Scoped 4–8 Week Implementation Sprint Blueprint & Expected DORA Impact**
   - Week-by-week rollout covering: Week 1–2 policy lockdown & MCP pinning, Week 3–4 pilot workflow encoding & CI gates, Week 5–6 team enablement & adversarial probe validation, Week 7–8 procurement AIBOM & scale handoff.
   - Expected directional impact across Lead Time for Changes, Deployment Frequency, Change Failure Rate, and MTTR.

### Step 4: Final Quality Check

Confirm no secret values or raw credentials appear anywhere in `docs/audit/audit-findings.json` or `docs/audit/READINESS-AUDIT-REPORT.md` before delivering to the client.
