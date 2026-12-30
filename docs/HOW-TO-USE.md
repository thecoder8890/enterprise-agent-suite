# How-To-Use Operator & Developer Playbook

This playbook provides exact, copy-pasteable commands for every role using `enterprise-agent-suite`—from individual developers running daily guardrails to consulting architects delivering 10-day pilots, multi-client AgentOps retainers, and COBOL-to-Java modernization PoCs.

---

## Workflow 1 — Daily Engineering Loop (Claude Code & Codex CLI)

### Setup
```bash
# 1. Verify Node.js >=22.6.0 and jq
node -v && jq --version

# 2. Sync canonical skills to .claude/skills/ and plugins/core-engineering/skills/
npm run sync

# 3. Verify all 16 validation gates pass locally
npm run validate:all
```

### Everyday Skills (Implicitly Triggered)
- **OWASP PR Security Review**: Ask Claude Code or Codex CLI to *"Run an OWASP PR security review on this diff"*. Delegates read-only inspection to `security-reviewer` and emits a Suppression Audit Log.
- **Verification-Gated TDD**: Ask to *"Implement this fix using Red-Green-Refactor TDD with >=90% coverage"*. `verify-tests-on-stop.sh` blocks completion (exit `2`) if tests fail.
- **Pre-Deploy IaC Guardrail**: Ask to *"Draft a Terraform VPC module and run read-only terraform plan"*. `hook.mjs` allows `plan`/`validate` and deterministically blocks `destroy`, `apply -auto-approve`, and `.github/workflows/` edits.
- **CI/CD Incident Triage**: Ask to *"Triage this failing CI run and Sentry stack trace within a 5-file diff budget"*. Uses read-only `incident-explorer` first and enforces diff budgets via `ci-templates/scripts/enforce-diff-budget.mjs`.

---

## Workflow 2 — Outbound Demos & 3–5 Day Readiness Audit (£3.5K–\$10K)

### Run Offline Sales & Security Demos
```bash
# Proves exit-code-2 blocking of `terraform destroy -auto-approve`
bash demos/terraform-state-guardrail-demo/run-demo.sh

# Proves blocking of PR prompt-injection `.env` exfiltration
bash demos/pr-prompt-injection-defense-demo/run-demo.sh
```

### Execute the Read-Only Client Repository Audit
Never reads secret *values*—only inspects file existence and unsafe configuration patterns:
```bash
# Test against the bundled insecure fixture first
node scripts/audit-repo-agent-posture.mjs --repo tests/fixtures/insecure-repo

# Run against a target client repository
node scripts/audit-repo-agent-posture.mjs \
  --repo /path/to/client-repo \
  --out-md /tmp/client-readiness-report.md \
  --out-json /tmp/client-readiness-report.json
```
Pair the automated report with `templates/audit/CLIENT-DISCOVERY-CHECKLIST.md` and `gtm/templates/READINESS-AUDIT-SOW.md`.

---

## Workflow 3 — 10-Day Client Pilot, 30-Day DORA Baseline & ROI Proof

### Step 1: Pre-Flight & MDM Policy Generation
```bash
# Validate client config, CLI versions, and secret hygiene
node scripts/pilot-preflight-check.mjs --help

# Render client-specific managed-settings.json (macOS/Linux), requirements.toml, and OTel configs
node scripts/render-client-policies.mjs --client "Acme Corp" --out-dir /tmp/acme-policies
```
Follow the day-by-day schedule in `templates/pilot/10-DAY-PILOT-PLAYBOOK.md` (Week 1 in `shadow` mode → Week 2 flipped to `enforce`).

### Step 2: Measure 30-Day Before-and-After DORA Metrics
```bash
# Compute baseline across all 5 DORA metrics (including Deployment Rework Rate) + PR review wait time
node scripts/compute-dora-metrics.mjs --help
```

### Step 3: Generate Board-Ready ROI Model & Case Study
```bash
# Run on the bundled 50-developer pilot scenario
node scripts/calculate-agent-roi.mjs \
  --input tests/roi/scenario-50dev.json \
  --out-md /tmp/roi-50dev.md \
  --out-json /tmp/roi-50dev.json
```
Use `docs/partner-ops/SELECT-TIER-READINESS-CHECKLIST.md` to package verified pilot telemetry for Claude Partner Network Select-tier submission.

---

## Workflow 4 — Multi-Client Fleet Sync & Managed AgentOps Retainer

```bash
# 1. Audit all retainer clients for SHA drift, deprecated CI patterns, model-swap AISVS triggers, and 272K prompts
node scripts/fleet-drift-check.mjs \
  --registry fleet/clients.registry.example.json \
  --date 2026-12-30

# 2. If any P0 model-swap alert fires, run mandatory OWASP AISVS Appendix C re-testing
node security/adversarial-probes/run-probes.mjs --model-version "claude-sonnet-5-5,gpt-6.2-astra"

# 3. Generate tiered Claude Code + Codex CLI model-routing overrides & monthly savings table
node scripts/generate-model-routing-policy.mjs \
  --dev-count 50 \
  --out-dir /tmp/client-routing

# 4. Run single-repo recurring AgentOps health check (CLI drift, token budget, quarterly skill pruning)
node scripts/agentops-audit.mjs --help
```

---

## Workflow 5 — 6-Gate Enterprise COBOL-to-Java Modernization Slice Factory

Designed for 3–6 month (\$50K–\$150K) enterprise PoCs delivering 2–3 production-verified slices while preventing Gartner's >70% mainframe-exit failure rate.

```mermaid
flowchart LR
    G1["Gate 1: Non-Code Audit\n(JCL, DB2/VSAM, COMP-3)"] --> G2["Gate 2: Slice Ranking\n(score-modernization-slices.mjs)"]
    G2 -->|Reject Big-Bang\nSelect Leaf Slice| G3["Gate 3: Golden-Master\n(PII-Redacted Fixtures)"]
    G3 --> G4["Gate 4: COBOL SME Sign-Off\n(DOMAIN-SIGNOFF.md)"]
    G4 --> G5["Gate 5: Shadow Execution\n(run-parity-comparator.mjs Exit 0)"]
    G5 -->|Exit 2 Blocks Promotion| G5
    G5 -->|100% Equivalence| G6["Gate 6: Phase Telemetry\n& Reversible Cutover"]
```

### Run Gate 2 Quantitative Slice Scoring
```bash
node scripts/score-modernization-slices.mjs \
  --manifest tests/modernization/mock-cobol-db2-graph.json \
  --out-md /tmp/slice-ranking.md \
  --out-json /tmp/slice-ranking.json
```
- Selects `RECOMMENDED_FIRST_POC_SLICE` leaf modules first (e.g., `FEE-CALC-UTIL`, `RPT-STMT-FMT`, `TAX-RATE-LOOKUP`).
- Automatically flags tightly coupled core ledger modules (`CORE-LEDGER-POST`, `EOD-SETTLEMENT-MGR`) holding `TABLE_EXCLUSIVE` DB2 locks or `CRITICAL` batch SLAs as `DEFERRED_HIGH_RISK`.

### Run Gate 5 Parallel-Run Parity Comparator
```bash
node scripts/run-parity-comparator.mjs \
  --legacy-cmd "<legacy-runner-cmd>" \
  --modern-cmd "<java-slice-runner-cmd>" \
  --fixtures-dir "tests/parity/fixtures/<slice-id>" \
  --numeric-tolerance 0
```
Scope the client engagement using `templates/modernization/ENTERPRISE-POC-CHARTER.md` (includes EU/VPC/on-prem data residency, Zero Data Retention, no-training clauses, and Claude Partner Network Code Modernization Starter Kit integration slots).

---

## Workflow 6 — Marketplace Release Builds & Commercial Licensing

### Build Verifiable Marketplace Releases
```bash
# MIT Open-Core release (3 lite plugins, strips internal tests/evals/partner-ops)
npm run release:public

# Private Enterprise release (3 enterprise packs, 40-char non-zero SHA pin, RELEASE-CHECKSUMS.sha256)
npm run release:enterprise
```
Both commands automatically run `evals/validate-all.mjs --root <releaseDir>` and fail closed if any manifest version mismatches or if an all-zero placeholder SHA is supplied.

### Verify Commercial Backend & License Provisioning Services
```bash
# Runs OAuth 2.1, strict JSON Schema, read-only startup guard, MCP pin hashing,
# Polar MoR HMAC-SHA256 webhook verification, and idempotent seat grant/revoke tests
npm run test:services
```
See `services/licensed-mcp-server/docker-compose.enterprise.yml` for self-hosted enterprise deployment.
