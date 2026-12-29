---
name: measure-dora-baseline
description: Establish an auditable 30-day before-and-after DORA and PR-review wait-time baseline grouped by collaborating product squads using scripts/compute-dora-metrics.mjs, and synthesize an executive report in docs/metrics/DORA-BASELINE.md.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: delivery-analytics
  domain: dora-telemetry
  version: "0.1.0"
  framework: "DORA-5-Metrics"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# 30-Day DORA & PR-Review Baseline Automation

Use this explicit-only skill at the start and end of every client pilot to record an auditable 30-day baseline across all **five official DORA metrics** (including **Deployment Rework Rate**) plus secondary AI-impact telemetry.

## Mandatory Governance Guardrail

> **CRITICAL**: DORA and PR-review metrics are **team- and system-level flow diagnostics ONLY**. They must **NEVER** be used for individual developer performance reviews, stack ranking, PIPs, or compensation decisions. `scripts/compute-dora-metrics.mjs` intentionally aggregates strictly by collaborating product squad and never emits per-individual scorecards.

## Workflow

### Step 1: Export 30 Days of Historical Telemetry

Export read-only JSON covering the preceding 30 calendar days (`pull_requests`, `deployments`, `incidents`):
- **Production Deployments Only**: Tag actual production release events (`environment: "production"`, `status: "success"`). Exclude staging deploys and plain merges to `main` (`is_merge_only: true`).
- **PR Stage Timestamps**: Include `first_commit_at`, `opened_at`, `first_review_at`, `approved_at`, `merged_at`, `deployed_at`, `additions`, and `deletions`.
- **Incidents & Rework**: Mark production incidents (`opened_at`, `resolved_at`, `deployment_id`) and unplanned defect-driven deploys (`is_unplanned_rework: true` or `trigger: "production_defect"` / `"hotfix"` / `"rollback"`).

### Step 2: Map Real Collaborating Product Squads (`teams.json`)

Create a `teams.json` mapping repositories and collaborating contributors to **actual product squads** (the people who review each other's PRs and share on-call)—never distorted administrative HR departments.

### Step 3: Run `scripts/compute-dora-metrics.mjs`

**Pre-Pilot Baseline**:
```bash
node scripts/compute-dora-metrics.mjs \
  --input "<pre-pilot-30d.json>" \
  --team-map "<teams.json>" \
  --rollout-date "YYYY-MM-DD" \
  --out "docs/metrics/dora-baseline.json"
```

**Post-Pilot Comparison**:
```bash
node scripts/compute-dora-metrics.mjs \
  --baseline "<pre-pilot-30d.json>" \
  --post-pilot "<post-pilot-30d.json>" \
  --team-map "<teams.json>" \
  --rollout-date "YYYY-MM-DD" \
  --out "docs/metrics/dora-comparison.json"
```

### Step 4: Annotate Rollout Dates & Generate `docs/metrics/DORA-BASELINE.md`

Write `docs/metrics/DORA-BASELINE.md` containing:
1. **Governance Notice**: Prominent reminder that metrics are squad-level only and prohibited for individual performance evaluation.
2. **Rollout Timeline Annotations**: Exact dates for Claude Code / Codex CLI plugin enablement, fail-closed hook enforcement, and hardened CI review activation.
3. **All 5 DORA Metrics Table** (overall and per collaborating squad):
   - Deployment Frequency (actual production deploys/day & deploys/week)
   - Change Lead Time broken down by stage (`Coding` → `PR Review Wait` → `Approval` → `Merge/Deploy`)
   - Change Fail Rate (%)
   - Failed Deployment Recovery Time (median & mean hours)
   - Deployment Rework Rate (%)
4. **Secondary AI-Impact Metrics**: Median PR Review Wait Time, Median/Mean PR Size (lines changed), and Incidents per 100 Merged PRs.
5. **Before vs. After Delta Summary** (when post-pilot data is available), calling out bottlenecks reclaimed and any stability regressions.
