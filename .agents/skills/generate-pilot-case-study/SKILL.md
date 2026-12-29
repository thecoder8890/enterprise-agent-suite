---
name: generate-pilot-case-study
description: Ingest dora-comparison.json, before/after audit-findings.json, and roi-summary.json to produce board-ready EXECUTIVE-PILOT-READOUT.md and Select-tier partner PUBLIC-CUSTOMER-STORY.md deliverables with strict separation of Measured 30-Day Telemetry vs. Modeled Scenarios.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: partner-growth
  domain: pilot-case-study
  version: "0.1.0"
  partner_program: "Claude-Partner-Network-Select"
allowed-tools: Read, Write, Grep, Glob, Bash
---

# Pilot ROI Readout & Public Customer Story Generator

Use this explicit-only skill at Day 40 (30 days post-pilot) to convert verified pilot telemetry and security posture improvements into board-ready retainer conversion collateral and Claude Partner Network Select-tier customer proof artifacts.

## Mandatory Grounding & Attribution Guardrails

1. **Strict Separation of Measured vs. Modeled**:
   - Label all DORA, PR-review, and security-finding deltas explicitly as **Measured 30-Day Telemetry**.
   - Label all annualized hours, dollar capacity, ROI multiples, and payback projections explicitly as **Modeled Scenario**—never present modeled projections as guaranteed SLAs.
2. **Zero Fabricated Quotes or Metrics**: Never invent customer quotes, logos, or numbers. Use `[Client Quote Placeholder — Pending Written Approval]` until the client signs off.
3. **No Individual Developer Metrics**: Keep all DORA reporting strictly at collaborating-squad or organization level.

## Workflow

### Step 1: Verify & Compute Inputs
Ensure all three JSON inputs exist:
- `dora-comparison.json` (from `node scripts/compute-dora-metrics.mjs --baseline ... --post-pilot ...`)
- `audit-findings.json` (pre-pilot vs. post-pilot runs of `scripts/audit-repo-agent-posture.mjs`)
- `roi-summary.json` (from `node scripts/calculate-agent-roi.mjs --input <params.json> --dora-comparison <dora-comparison.json>`)

### Step 2: Generate `docs/case-studies/EXECUTIVE-PILOT-READOUT.md`
Create an internal VP Engineering / Board / CISO deck outline structured for annual AgentOps retainer conversion:
1. **Executive Summary**: Pilot cohort scope, rollout timeline, and headline Measured 30-Day Telemetry deltas.
2. **Security Posture Delta (Before vs. After)**: Risk score drop (`audit-findings.json`), OS sandboxing, `.env` deny rules, MCP schema pinning, OWASP AISVS probe pass rate, and CycloneDX AIBOM readiness.
3. **Measured 30-Day DORA & PR-Review Outcomes**: All 5 DORA metrics (including Deployment Rework Rate) + PR review wait time & PR size.
4. **Financial Model (Modeled Scenario)**: Annualized capacity reclaimed, Year-1 gross/net ROI multiple, payback period, and underlying coding-agent TCO comparison (\$150–\$250/dev/mo baseline).
5. **Recommended Next Step**: Phase 3 Managed AgentOps Retainer scope (monthly CLI/model-swap AISVS re-probing, MCP re-pinning, quarterly skill pruning).

### Step 3: Generate `docs/case-studies/PUBLIC-CUSTOMER-STORY.md`
Format an anonymized or named public case study ready for B2B sales and Claude Partner Network Select-tier verification:
1. **Challenge**: Engineering bottleneck, AI Productivity Paradox symptoms, and security blockers.
2. **Security & Architecture Deployed**: Private SHA-pinned marketplace, MDM policies (`managed-settings.json` / `requirements.toml`), fail-closed hooks, MCP schema pinning, and hardened headless CI.
3. **Verified 30-Day DORA & Security Outcomes** (*Measured 30-Day Telemetry*): Exact verified deltas only.
4. **Client Quote**: `[Client Quote Placeholder — Pending Written Approval from VP Engineering / CISO]`.
