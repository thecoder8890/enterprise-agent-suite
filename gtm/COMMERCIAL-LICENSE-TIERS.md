# Commercial License Tiers, Polar MoR Specs & IP Terms

**Product**: `enterprise-agent-suite` (Cross-Harness Governance & Engineering Plugin Suite for Claude Code `v2.1.277+` and OpenAI Codex CLI `v0.176.0+`)  
**Commercial Architecture**: Dual-Tier Open-Core (MIT) + Private Enterprise Marketplace + Advisory/Implementation Services

> **Note**: This document defines commercial packaging, Polar Merchant-of-Record (MoR) billing specifications, and standard IP allocation principles for customer review. Final binding terms are governed by the executed Order Form / Master Services Agreement (MSA) reviewed by client and vendor legal counsel.

---

## 1. Four-Tier Commercial Structure

| Tier | Pricing (Late-2026 Benchmark) | Billing / Fulfillment | Included Scope | Target Buyer |
| :--- | :--- | :--- | :--- | :--- |
| **1. Open-Core Community (MIT)** | **\$0 (MIT License)** | Public GitHub repository (`marketplace-public/.claude-plugin/marketplace.json`) | Open-core lead-magnet plugins (`owasp-pr-security-lite`, `predeploy-iac-guardrail-lite`, `legacy-cartographer-lite`), local fail-closed IaC hook, offline demo sandboxes (`demos/`). | Individual engineers, Staff ICs, OSS teams evaluating governance patterns |
| **2. Team Private-Repo License** | **\$19/seat/month** or **\$190/seat/year** (2 months free on annual) | **Polar Merchant-of-Record (MoR)** automated seat billing, global VAT/sales tax handling, and GitHub private-repo / release-bundle provisioning | Private Enterprise Marketplace (`marketplace-enterprise/.claude-plugin/marketplace.json`) with 40-char commit SHA pinning, full 11-skill suite, MCP cryptographic schema-hash pinning (`security/mcp-pinning/`), MDM policy generators (`enterprise/policies/`), OWASP AISVS probes, CycloneDX 1.6 AIBOM generator, hardened headless CI templates (`ci-templates/`), signed release checksums (`RELEASE-CHECKSUMS.sha256`), and automated eval harness (`evals/`). | Engineering teams (5–100 seats) self-deploying governed Claude Code & Codex CLI |
| **3. Fixed-Price Readiness Audit** | **£3,500–\$10,000** (fixed fee, 3–5 business days; scoped by repo count & compliance depth) | Invoice / Polar one-time checkout (50% upon kickoff, 50% upon report delivery; **50% credit-forward** toward Phase 2 Sprint signed within 30 days) | Read-only automated repository posture scan (`scripts/audit-repo-agent-posture.mjs`), 30-day DORA & PR-review baseline analysis, Claude Code vs. Codex CLI MDM policy gap table, Top-2 prioritized ROI workflow selection, and 4–8 week implementation blueprint (`docs/audit/READINESS-AUDIT-REPORT.md`). | VP Engineering, Platform Lead, and CISO evaluating safe production rollout |
| **4. Implementation Sprint + Managed AgentOps Retainer** | **Sprint**: **\$15,000–\$150,000** (4–12 weeks, fixed-milestone)<br>**Retainer**: **\$3,000–\$10,000/mo** (Standard) or **\$10,000–\$50,000/mo** (Embedded Enterprise) | MSA + SOW (milestone invoicing for Sprint; monthly/quarterly recurring invoice for Retainer) | **Sprint**: Private GHES/GitLab marketplace mirroring, MDM policy rollout (`managed-settings.json` / `requirements.toml`), custom repo-specific skills & hooks, MCP gateway pinning, hardened CI/CD rollout, team enablement.<br>**Retainer**: Ongoing model-upgrade AISVS re-probing, MCP schema re-pinning, AIBOM refresh for SOC 2 / ISO 27001 / EU AI Act audits, and quarterly workflow expansion. | Mid-market & enterprise engineering orgs (50–1,000+ engineers) |

---

## 2. Polar Merchant-of-Record (MoR) Product Configuration (`Tier 2` & `Tier 3`)

For self-serve and low-friction B2B purchasing without custom procurement delays:

- **Merchant of Record**: Polar handles global VAT/GST/sales-tax calculation, compliant B2B invoicing (with customer VAT/EIN fields), and subscription dunning.
- **Seat Entitlement Model (`Team Private-Repo License`)**:
  - **SKU A (Monthly Seat)**: `eas-team-seat-monthly` — \$19/seat/month, minimum 5 seats recommended for team orgs (single-seat evaluation supported).
  - **SKU B (Annual Seat)**: `eas-team-seat-annual` — \$190/seat/year (billed annually).
  - **Provisioning**: Polar webhook triggers private GitHub team/repository access or signed release-bundle download token (`dist/releases/enterprise-vX.Y.Z` + `RELEASE-CHECKSUMS.sha256`).
  - **Graceful Offboarding**: Cancellation stops future updates/private-repo access at period end; client retains perpetual internal-use rights to their own repository configurations and custom skills (see Section 3).
- **Fixed Diagnostic SKU (`Readiness Audit`)**:
  - **SKU C (Standard Readiness Audit)**: Fixed-price one-time checkout (or invoice via Polar) for 1–3 pilot repositories; larger multi-org scopes (\$7,500–\$10,000) execute via [READINESS-AUDIT-SOW.md](templates/READINESS-AUDIT-SOW.md).

---

## 3. Intellectual Property & Zero-Lock-In Clauses

1. **Client Ownership of Repository Artifacts & Custom Work (Zero Lock-In)**:
   - Upon full payment, the Client owns 100% of all version-controlled repository configurations, custom domain skills (`.agents/skills/`), custom policy files (`.guardrail/policy.json`, rendered `managed-settings.json`, `requirements.toml`), CI workflow customizations, and audit reports created specifically for the Client during an Audit or Implementation Sprint.
   - All local skills and hooks are plain-text, inspectable Markdown, Bash, and Node.js files—zero obfuscation and zero runtime phone-home dependencies.
2. **Vendor Retained IP (Core Framework & MCP Components)**:
   - Vendor retains all right, title, and interest in the underlying `enterprise-agent-suite` core framework, generic security/eval tooling (`security/mcp-pinning/`, `security/adversarial-probes/`, `scripts/generate-aibom.mjs`, `scripts/audit-repo-agent-posture.mjs`), and any vendor-hosted or proprietary MCP server implementations, plus pre-existing templates and methodologies.
   - Vendor grants Client a non-exclusive, non-transferable internal business license to use the licensed Enterprise modules for the active seat count during the subscription term.
3. **Resale, Redistribution & Sublicensing Prohibition**:
   - Commercial seat licenses (`Tier 2`) and private enterprise modules are strictly for the Client's internal engineering organization (including authorized contractors working on Client repositories).
   - Reselling, redistributing, sublicensing, publishing to public registries, or bundling private enterprise modules into a competing commercial product or consultancy offering is strictly prohibited.
   - Open-Core modules distributed under `marketplace-public/` remain governed solely by the MIT License.

---

## 4. Contractual SLAs vs. Illustrative Outcomes

- **Contractual Deliverables & SLAs** apply strictly to measurable engineering outputs defined in the active SOW or subscription tier (e.g., delivery of `audit-findings.json` and `READINESS-AUDIT-REPORT.md` within 5 business days; 100% pass rate on `npm run validate:all` and OWASP AISVS probe suite at handoff; response-time SLAs under an active Managed AgentOps Retainer).
- **Productivity & DORA Impact Estimates** (such as PR review wait-time reduction or incident reduction) are **illustrative planning scenarios** dependent on client adoption, codebase maturity, and existing CI/CD practices—they are not contractual guarantees.
