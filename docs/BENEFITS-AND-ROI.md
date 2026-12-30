# Benefits, Competitive Advantage & Quantified ROI

This guide summarizes the engineering, security, and financial benefits of adopting `enterprise-agent-suite`—backed by deterministic scripts and modeled benchmarks built directly into the repository.

---

## 1. Core Benefits by Stakeholder

### For CISOs & Security Engineering
- **Deterministic, Fail-Closed Protection**: Destructive Terraform/OpenTofu/Kubernetes commands, `.github/workflows/` edits, and `git commit --no-verify` are blocked outside the LLM via exit code `2` (`hook.mjs`, `protect-configs.sh`).
- **Supply-Chain & Prompt-Injection Resilience**: Cryptographic SHA-256 MCP tool-schema pinning (`security/mcp-pinning/verify-pin.mjs`) catches silent tool rug-pulls, flipped `readOnlyHint` annotations, zero-width Unicode hidden instructions, and split-payload attacks.
- **Audit-Ready Compliance Artifacts**: Automated CycloneDX 1.6 AIBOM (`security/aibom.json`, `security/AIBOM.md`), 7/7 OWASP AISVS Appendix C adversarial probes (`run-probes.mjs`), and pre-answered InfoSec procurement packs (`docs/security/`).
- **100% Plain-Text Local Footprint**: Every local `SKILL.md` and hook script is human-readable and zero-dependency; proprietary enterprise logic runs server-side behind OAuth 2.1 and source-level read-only guards (`services/licensed-mcp-server/`).

### For VPs of Engineering & Platform Leaders
- **Zero Harness Lock-In**: Author once in `.agents/skills/` and run identically on **Claude Code (`v2.1.277+`)** and **OpenAI Codex CLI (`v0.176.0+`)**—protecting multi-model negotiating leverage.
- **Measurable Delivery Outcomes**: Clean 30-day before-and-after baselines across all **5 DORA metrics** (Deployment Frequency, Lead Time for Changes, Change Failure Rate, Time to Restore, and Deployment Rework Rate) plus PR review wait time, grouped by collaborating product teams rather than distorted org charts.
- **Controlled Token Spend**: Tiered model routing prevents teams from burning frontier Opus/Astra credits on routine log parsing and triage, while alerting when prompts cross Codex's 272K 2x input-pricing threshold.

### For Mainframe Modernization & Enterprise Architecture Leads
- **De-Risks Gartner's >70% Failure Warning**: Explicitly maps non-code blockers (JCL batch windows, DB2 `TABLE_EXCLUSIVE` locks, VSAM files, EBCDIC/`COMP-3` semantics, downstream consumers) *before* writing a line of Java.
- **100% Mathematical & Behavioral Equivalence**: `run-parity-comparator.mjs` enforces zero-tolerance (`--numeric-tolerance 0`) side-by-side shadow equivalence against PII-redacted golden-master fixtures, paired with mandatory senior COBOL SME sign-off (`DOMAIN-SIGNOFF.md`).

---

## 2. Verified Modeled Financial Impact

All financial figures below are generated deterministically by scripts in this repository (clearly labeled as **Modeled Scenarios** until replaced with live client telemetry):

### A. 50-Developer Pilot ROI (`scripts/calculate-agent-roi.mjs`)
*Assumptions (`tests/roi/scenario-50dev.json`): 50 developers, \$150/hr loaded rate, 48 working weeks/yr, 2.0 hrs/week reclaimed per developer.*

| Metric | Modeled Result |
| :--- | ---: |
| **Annualized Engineering Capacity Reclaimed** | **4,800 hours / year** |
| **Annualized Gross Capacity Value** | **\$720,000 / year** |
| **Gross Year-1 ROI Multiple** | **5.5x** |
| **Payback Period** | **2.2 months** |

### B. 50-Developer Tiered Model-Routing Savings (`scripts/generate-model-routing-policy.mjs`)
*Assumptions: 50 developers, 8M input / 2M output tokens per dev/month; 55% low-cost tier, 35% mid tier, 10% frontier tier.*

| Harness | All-Frontier Monthly | Tiered Routing Monthly | Modeled Monthly Savings |
| :--- | ---: | ---: | ---: |
| **Claude Code** | \$3,600.00 | \$661.50 | **\$2,938.50 (81.6%)** |
| **OpenAI Codex CLI** | \$9,000.00 | \$1,430.00 | **\$7,570.00 (84.1%)** |

---

## 3. Commercial Engagement & Adoption Ladder

`enterprise-agent-suite` is structured as an open-core platform that scales smoothly from self-serve adoption to embedded enterprise modernization:

```mermaid
flowchart LR
    L1["1. Open-Core MIT\n(Free Public Repo)\n3 Lite Plugins + Local Hooks"] --> L2["2. Team Private-Repo\n($19/seat/mo via Polar MoR)\n19 Skills + SHA-Pinned Updates"]
    L2 --> L3["3. Readiness Audit\n(£3.5K–$10K · 3–5 Days)\nAutomated Scan + DORA Baseline"]
    L3 --> L4["4. Implementation Sprint\nor COBOL PoC Factory\n($15K–$150K · 4–24 Weeks)"]
    L4 --> L5["5. Managed AgentOps\nRetainer\n($3K–$50K/mo Recurring)\nFleet Sync + AISVS + Pruning"]
```

- **Start Risk-Free**: Run the two offline demos (`demos/`) and `audit-repo-agent-posture.mjs` locally in under 10 minutes.
- **Scale Safely**: Deploy Week 1 in `shadow` mode via `deploy-client-plugin-suite`, flip to `enforce` in Week 2, and measure 30-day DORA compression before expanding org-wide.
- **Stay Governed**: Run `multi-client-fleet-sync` and `agentops-health-check` monthly so CLI upgrades, model swaps, and context-window bloat never degrade security or ROI.
