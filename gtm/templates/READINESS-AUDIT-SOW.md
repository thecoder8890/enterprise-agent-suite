# Statement of Work (SOW) — Enterprise Agent Readiness Audit

**SOW Reference**: `EAS-AUDIT-2026-[XXXX]`  
**Date**: `[YYYY-MM-DD]`  
**Client**: `[Client Legal Entity Name]` ("Client")  
**Vendor**: `[Vendor Legal Entity Name]` ("Vendor")  
**Engagement Type**: Fixed-Price, Fixed-Timeline Diagnostic (3–5 Business Days)

---

## 1. Objective & Fixed Scope

Vendor will conduct a strictly **read-only** Enterprise Agent Readiness Audit across up to **`[1–3]`** designated pilot repositories to identify AI coding-agent security exposures (shadow MCP servers, missing OS sandboxes, `.env`/secret-read gaps, unsafe CI fork-PR triggers), establish a 30-day PR/DORA delivery baseline, and deliver an actionable 4–8 week governed rollout blueprint for **Claude Code** and/or **OpenAI Codex CLI**.

**Explicitly Out of Scope**:
- Production code modifications, live infrastructure changes, or MDM policy push to employee laptops (covered in Phase 2 Implementation Sprint).
- Reading, copying, or storing raw secret values from `.env`, credential stores, or production databases. Vendor's automated scanner (`scripts/audit-repo-agent-posture.mjs`) checks file existence and configuration patterns only.

---

## 2. Client Prerequisites (Required Before Day 1 Kickoff)

To maintain the 5-business-day delivery commitment, Client will provide prior to Day 1:
1. **Read-Only Repository Access**: Read-only Git access (or an air-gapped snapshot archive) for the `[1–3]` pilot repositories.
2. **30-Day Delivery Metadata Export**: Anonymized or read-only PR/CI metadata export for the preceding 30 days (PR open-to-merge time, review wait time, CI failure/rework rate, and deployment frequency) — or access to read-only GitHub/GitLab API metrics.
3. **Stakeholder Availability**: One 30-minute working discovery call on Day 1 with Engineering Leadership, Platform/DevOps, and AppSec/CISO delegate (guided by `templates/audit/CLIENT-DISCOVERY-CHECKLIST.md`), plus one 45-minute executive readout on Day 5.
4. **Current Harness Inventory**: Confirmation of active Claude Code / Codex CLI seat count and approximate monthly seat + token spend.

---

## 3. Exact Deliverables

All deliverables are handed over as version-controlled, plain-text files owned by Client upon final payment:

1. **Automated Posture Scan (`docs/audit/audit-findings.json`)**: Scored JSON risk summary (`0–100`) ranked `Critical` / `High` / `Medium` / `Low` covering shadow/unpinned MCP configs, dangerous execution flags, secret-exposure posture, instruction-file conflicts/bloat, unvetted hooks, untrusted-PR AI CI workflows, and SAST/coverage gates.
2. **Executive Readiness & Risk Report (`docs/audit/READINESS-AUDIT-REPORT.md`)**:
   - Executive Risk Score & Shadow AI Inventory.
   - Claude Code (`managed-settings.json`) vs. Codex CLI (`requirements.toml`) Managed Policy Gap Table.
   - 30-Day DORA & PR-Review Bottleneck Baseline.
   - Top 2 Prioritized High-ROI Workflows to Encode First (selected from OWASP PR Security Review, Verification-Gated TDD, Pre-Deploy IaC Guardrails, CI/CD Incident Triage, or Legacy Modernization Verified-Slice).
   - Scoped 4–8 Week Implementation Sprint Blueprint & Illustrative DORA Impact Model.
3. **Executive Readout & Q&A Session (45 minutes)**: Live walkthrough with VP Engineering, Platform Lead, and CISO/AppSec covering findings, quick wins, and Phase 2 go/no-go decision criteria.

---

## 4. Five-Business-Day Timeline

| Day | Milestone | Owner |
| :--- | :--- | :--- |
| **Day 1** | 30-minute discovery call (`CLIENT-DISCOVERY-CHECKLIST.md`); confirm read-only repo access & 30-day PR/CI log export. | Client + Vendor |
| **Day 2** | Execute read-only `scripts/audit-repo-agent-posture.mjs` across pilot repos; verify shadow MCP, hook, CI, and sandbox posture. | Vendor |
| **Day 3** | Analyze 30-day PR review wait-time & rework baseline; map Claude Code / Codex CLI MDM policy gaps against OWASP MCP & AISVS controls. | Vendor |
| **Day 4** | Draft `READINESS-AUDIT-REPORT.md`, select Top 2 ROI workflows, and scope 4–8 week Phase 2 sprint plan; internal quality review. | Vendor |
| **Day 5** | Deliver final `audit-findings.json` and `READINESS-AUDIT-REPORT.md`; conduct 45-minute executive readout and handoff. | Client + Vendor |

---

## 5. Fees, Payment Terms & Credit-Forward Clause

- **Fixed Audit Fee**: **`[£3,500 / $5,000 / $7,500 / $10,000]`** (exclusive of applicable VAT/sales tax).
- **Payment Schedule**: 50% due upon SOW execution (prior to Day 1 kickoff); 50% due within 15 days of Day 5 deliverable handoff.
- **50% Credit-Forward Clause**: If Client executes a Phase 2 Custom Implementation Sprint SOW (minimum fee \$15,000) within **30 calendar days** of Day 5 deliverable handoff, **50% of the paid Readiness Audit fee** will be credited directly against the first Phase 2 Sprint milestone invoice.

---

## 6. Confidentiality, IP & Contractual Acceptance

- **Zero Customer Source Retention**: Vendor processes repository snapshots strictly for the audit and deletes all local copies within 5 business days of final acceptance.
- **IP Ownership**: Client owns the delivered `audit-findings.json`, `READINESS-AUDIT-REPORT.md`, and any Client-specific configuration recommendations. Vendor retains IP in `scripts/audit-repo-agent-posture.mjs` and its underlying audit methodology.
- **Acceptance**: Deliverables are deemed accepted upon delivery of all three items in Section 3 (or 5 business days after delivery if no material scope discrepancy is raised in writing). Any DORA or productivity projections in the report are illustrative planning models, not contractual performance guarantees.

| **For Client** | **For Vendor** |
| :--- | :--- |
| Signature: ___________________________ | Signature: ___________________________ |
| Name / Title: ________________________ | Name / Title: ________________________ |
| Date: _______________________________ | Date: _______________________________ |
