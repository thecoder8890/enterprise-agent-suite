# Claude Partner Network — Day-90 Select-Tier Readiness Checklist

**Purpose**: Final Day-90 operational gate verifying all engineering, customer-proof, and commercial milestones required to progress from **Certified** standing to **Select-tier** directory eligibility in the Claude Partner Network.

> **Companion Tracker**: Maintain individual engineer certification records and portal submission timestamps in [PARTNER-CERTIFICATION-TRACKER.md](PARTNER-CERTIFICATION-TRACKER.md).

---

## 1. Engineering Certification Milestones

- [ ] **Certified Tier Milestone (`3+` active certified engineers)** achieved and verified in partner portal.
- [ ] **Select Tier Milestone (`10+` active certified engineers)** completed across Architecture, Security/Governance, and Production Deployment tracks.
- [ ] Zero expired certifications; renewal dates tracked 60 days ahead in `PARTNER-CERTIFICATION-TRACKER.md`.

## 2. Production Customer Deployments (`2+` Documented)

- [ ] **Deployment #1**: Production private marketplace (`marketplace-enterprise/.claude-plugin/marketplace.json` with 40-char SHA pins) + MDM policies (`managed-settings.json` / `requirements.toml`) + `scripts/pilot-preflight-check.mjs` passed + 30-day DORA comparison archived.
- [ ] **Deployment #2**: Second independent production customer deployment documented with signed pre-flight check, CycloneDX 1.6 AIBOM (`security/aibom.json`), and OWASP AISVS probe sign-off.
- [ ] Zero customer source code retained on Vendor infrastructure post-engagement.

## 3. Approved Public Customer Story (`1+` Published)

- [ ] At least **1 approved public customer story** generated via `generate-pilot-case-study` (`docs/case-studies/PUBLIC-CUSTOMER-STORY.md`) with written client approval for external publication (named or approved-anonymized industry profile).
- [ ] Story clearly separates **Measured 30-Day Telemetry** (5 DORA metrics + security posture delta) from **Modeled Scenario** financial projections.
- [ ] Verified client executive quote approved in writing (no placeholder text remaining).

## 4. Public Open-Core Repository & CI Hygiene

- [ ] Public open-core repository (`marketplace-public/.claude-plugin/marketplace.json`) published under MIT License with green CI badge (`npm run validate:all` passing: `claude plugin validate` 0 errors/0 warnings, hook tests, MCP pinning tests, OWASP AISVS probes, CI diff-budget tests, DORA tests, AgentOps tests, AIBOM check, and 100% trigger evals).
- [ ] Both offline live demos (`demos/terraform-state-guardrail-demo/run-demo.sh` and `demos/pr-prompt-injection-defense-demo/run-demo.sh`) verified green and linked from public README.

## 5. Recurring Managed AgentOps Retainer Pipeline

- [ ] Active recurring Managed AgentOps Retainer pipeline (\$3,000–\$10,000/mo Standard or \$10,000–\$50,000/mo Embedded Enterprise) with at least 1 converted pilot client on recurring monthly/quarterly cadence.
- [ ] Automated monthly/quarterly health check (`scripts/agentops-audit.mjs` → `docs/agentops/HEALTH-REPORT-YYYY-MM.md`) operational across retainer clients.
- [ ] Polar Merchant-of-Record seat storefront live for Team Private-Repo Licenses (\$19/seat/mo or \$190/seat/yr).

---

## Final Day-90 Sign-Off

| Gate Owner | Status | Date |
| :--- | :--- | :--- |
| Principal Delivery Lead (Deployments & DORA Telemetry) | `[ ] Pending` | `[YYYY-MM-DD]` |
| Principal AppSec Lead (OWASP MCP/AISVS & AIBOM Audit) | `[ ] Pending` | `[YYYY-MM-DD]` |
| Partner Alliance Lead (Portal Submission & Public Story Approval) | `[ ] Pending` | `[YYYY-MM-DD]` |
