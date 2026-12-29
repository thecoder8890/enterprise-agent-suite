# 10-Day Enterprise Pilot Delivery Playbook

**Goal**: Take a design-partner client from kickoff to a governed, CISO-approved Claude Code & OpenAI Codex CLI pilot in **10 business days**—with an auditable 30-day DORA baseline already captured.

---

## Days 1–2: Baseline Capture & Shadow Mode

| Day | Key Activities | Artifacts / Exit Criteria |
| :--- | :--- | :--- |
| **Day 1** | 30-minute kickoff with VP Eng, Platform Lead, and AppSec; validate `<client>.config.json`; export 30-day pre-pilot PR/deploy/incident telemetry + collaborating-squad `teams.json`. | `docs/metrics/dora-baseline.json`, `docs/metrics/DORA-BASELINE.md` |
| **Day 2** | Run `scripts/render-client-policies.mjs` to stage `managed-settings.json` and `requirements.toml` in pilot MDM group; initialize `.guardrail/policy.json` in **`shadow`** mode; run `scripts/audit-repo-agent-posture.mjs`. | Rendered MDM bundle in `dist/policies/<client>/`, `shadow` policy active |

---

## Days 3–5: Custom Skill/Hook Wiring & Private Marketplace

| Day | Key Activities | Artifacts / Exit Criteria |
| :--- | :--- | :--- |
| **Day 3** | Mirror `dist/releases/enterprise-vX.Y.Z` into client's GHES or private GitLab with 40-char commit SHA pins; verify `claude plugin validate` (0 errors, 0 warnings) and `RELEASE-CHECKSUMS.sha256`. | Private marketplace live and allowlisted in `strictKnownMarketplaces` |
| **Day 4** | Encode Top 2 prioritized workflows from Readiness Audit (e.g., `owasp-pr-security-review`, `predeploy-iac-guardrail`, or `verification-gated-tdd`); wire hardened CI workflows (`ci-templates/github-actions/`) and `enforce-diff-budget.mjs`. | Custom skills synced, CI diff-budget gate passing |
| **Day 5** | Pin approved client MCP servers (GitHub, Sentry, internal gateways) using `security/mcp-pinning/pin-schemas.mjs`; generate CycloneDX 1.6 AIBOM (`scripts/generate-aibom.mjs`). | Committed `mcp-tools.lock.json`, `security/aibom.json`, `security/AIBOM.md` |

---

## Days 6–7: Security Probe Sign-Off & `shadow` → `enforce` Flip

| Day | Key Activities | Artifacts / Exit Criteria |
| :--- | :--- | :--- |
| **Day 6** | Execute `security/adversarial-probes/run-probes.mjs` (7/7 OWASP AISVS probes blocked) and review `shadow` hook logs with Platform & AppSec to eliminate false positives. | Signed OWASP AISVS probe report in `security/adversarial-probes/reports/` |
| **Day 7** | Run `node scripts/pilot-preflight-check.mjs --client-config <client>.config.json` (must exit `0`); obtain CISO/AppSec sign-off; flip `.guardrail/policy.json` from `shadow` to **`enforce`**. | Preflight green (exit `0`), `enforce` mode active on pilot repos |

---

## Days 8–10: Team Workshop, Smoke Tests & Handover

| Day | Key Activities | Artifacts / Exit Criteria |
| :--- | :--- | :--- |
| **Day 8** | Smoke-test `/plugin install`, `/reload-plugins`, nested-skill invocation under OS Bash sandboxing, and Codex CLI `.codex/config.toml` parity on pilot laptops (macOS + Linux). | Zero smoke-test defects across both harnesses |
| **Day 9** | Run 60-minute hands-on developer workshop covering safe workflows, explicit-only skill invocations, and troubleshooting fail-closed hook messages. | Pilot cohort active; `DEVELOPER-ONBOARDING-CHEATSHEET.md` published |
| **Day 10** | Executive handover of all client-owned repo configs, AIBOM, and operator runbooks; schedule Day-40 (30-day post-pilot) DORA comparison readout (`measure-dora-baseline`). | Pilot accepted; Phase 3 Managed AgentOps cadence agreed |
