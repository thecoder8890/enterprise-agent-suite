# Claude Partner Network Certification & Commercialization Tracker

Structured readiness tracker for boutique engineering consultancies (**10+ employees**) targeting **Claude Partner Network (CPN)** Certified and Select tiers—plus an alternative **Solo / Micro-Studio Path** (<10 employees).

---

## 1. Partner Tier Requirements Overview

| Milestone / Gate | Certified Tier | Select Tier | Current Status |
| :--- | :--- | :--- | :--- |
| **Company Headcount Floor** | 10+ employees | 10+ employees | `[ ]` Verify legal entity headcount |
| **Active Certified Staff** | **3+** active certified staff | **10+** active certified staff | `[ ]` `0 / 3` (Certified) · `0 / 10` (Select) |
| **Production Deployments** | Recommended | **2+** verified production deployments | `[ ]` `0 / 2` |
| **Public Customer Story** | Optional | **1+** approved public customer case study | `[ ]` `0 / 1` |
| **90-Day Active Usage Tracking** | Active Claude Enterprise/Team/API usage within trailing 90 days | Active Claude Enterprise/Team/API usage within trailing 90 days | `[ ]` Log monthly seat/API telemetry |
| **12-Month Open-Book Renewal** | Annual open-book recertification per credential | Annual open-book recertification per credential | `[ ]` Calendar reminders at T-60d & T-30d |

---

## 2. Certification Exam Catalog & Budget Tracker

| Exam Code | Credential Focus | Exam Fee (USD) | Target Roles | Renewal Cadence |
| :--- | :--- | ---: | :--- | :--- |
| **CCDV-F** | Claude Code Developer — Foundations | \$125 | Delivery Engineers, Staff DX, DevSecOps | 12-month open-book renewal |
| **CCAR-F** | Claude Architect — Foundations | \$125 | Solutions Architects, Tech Leads | 12-month open-book renewal |
| **CCAR-P** | Claude Architect — Professional | \$175 | Principal Architects, Practice Leads | 12-month open-book renewal |

### Minimum Exam Budget Estimates
- **Certified Tier (3 staff — e.g., 2× CCDV-F + 1× CCAR-F)**: \$375 total exam fees.
- **Select Tier (10 staff — e.g., 5× CCDV-F + 3× CCAR-F + 2× CCAR-P)**: \$1,350 total exam fees.

---

## 3. Staff Certification & 12-Month Renewal Roster

| Staff Member | Role | Exam (`CCDV-F` / `CCAR-F` / `CCAR-P`) | Fee | Status | Pass Date | 90-Day Usage Verified | 12-Month Renewal Due |
| :--- | :--- | :--- | ---: | :--- | :--- | :--- | :--- |
| _Engineer 1_ | _Staff DX / Lead_ | `CCDV-F` | \$125 | `[ ]` Planned | _YYYY-MM-DD_ | `[ ]` | _YYYY-MM-DD_ |
| _Engineer 2_ | _AppSec Engineer_ | `CCAR-F` | \$125 | `[ ]` Planned | _YYYY-MM-DD_ | `[ ]` | _YYYY-MM-DD_ |
| _Engineer 3_ | _Principal Architect_ | `CCAR-P` | \$175 | `[ ]` Planned | _YYYY-MM-DD_ | `[ ]` | _YYYY-MM-DD_ |
| _Engineers 4–10_ | _Delivery / SRE_ | `CCDV-F` / `CCAR-F` | \$125–\$175 | `[ ]` Planned | _YYYY-MM-DD_ | `[ ]` | _YYYY-MM-DD_ |

---

## 4. Production Deployment & Public Customer Story Checklist (Select Tier)

- [ ] **Production Deployment #1**: Enterprise rollout of `enterprise-agent-suite` (private Git marketplace + `managed-settings.json` + OTel audit logs + AIBOM sign-off) with documented KPI delta (e.g., PR security catch rate, CI MTTR reduction, or legacy slice parity pass).
- [ ] **Production Deployment #2**: Second distinct production client deployment (e.g., Verification-Gated TDD + IaC Guardrails or Legacy Modernization Verified-Slice Pack) in active use for ≥ 90 days.
- [ ] **Public Customer Story #1**: Jointly approved architectural case study or reference quote cleared by client Legal/PR covering measurable ROI and security governance posture.

---

## 5. 90-Day Active-Usage & Audit Hygiene Cadence

Run this check on the 1st business day of every month:

- [ ] Confirm ≥ 3 (Certified) or ≥ 10 (Select) certified staff have logged active Claude usage within the trailing 90 days.
- [ ] Confirm zero certified staff are within 30 days of their 12-month open-book renewal deadline without a scheduled renewal session.
- [ ] Re-run `npm run validate:all` and `node security/adversarial-probes/run-probes.mjs --model-version <current-model>` to keep procurement artifacts current.
- [ ] Refresh `security/aibom.json` and `security/AIBOM.md` (`npm run aibom:generate`) on every tagged plugin release.

---

## 6. Alternative Solo / Micro-Studio Path (< 10 Employees)

If operating as a solo founder or micro-studio below the 10-employee CPN threshold, commercialize `enterprise-agent-suite` immediately without waiting for formal partner tier eligibility:

1. **Open-Core GitHub Distribution**:
   - Publish the core MIT-licensed starter pack (`sync-skills.mjs`, `owasp-pr-security-review`, `verification-gated-tdd`, basic `hook.mjs`) publicly on GitHub to build technical credibility and inbound enterprise pipeline.
   - Gate the **Enterprise Governance & Modernization Pack** (MDM policy generator, MCP cryptographic pinning + gateway configs, OWASP AISVS probe suite, CycloneDX AIBOM generator, and Legacy Modernization Verified-Slice Pack) in a private Git repository.
2. **Polar Merchant of Record (MoR) Licensing**:
   - Use **Polar** as Merchant of Record to handle global B2B invoicing, VAT/GST/sales tax compliance, annual team seat licenses, and automated private Git repository access provisioning upon purchase.
3. **Subcontracting with Certified / Select Partners**:
   - Pass **CCDV-F (\$125)** and **CCAR-P (\$175)** individually to establish verified credentials.
   - Partner as a specialized **Agentic Security & Legacy Modernization subcontractor** under established 10+ employee CPN Certified/Select consultancies—supplying the audited `enterprise-agent-suite` accelerator and `docs/security/` procurement pack so prime partners accelerate their own Select-tier production deployments.
