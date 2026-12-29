# Proposal — Governed Agentic Engineering Sprint & Managed AgentOps

**Prepared For**: `[Client Name]` — VP of Engineering, Platform/DevOps Lead, and CISO  
**Prepared By**: `[Vendor Name]`  
**Date**: `[YYYY-MM-DD]`  
**Reference**: Follow-on to Enterprise Agent Readiness Audit (`[EAS-AUDIT-2026-XXXX]`)

---

## 1. Executive Framing: Solving the AI Productivity Paradox

Most engineering organizations adopting AI coding assistants in 2026 hit the same wall: individual code generation speeds up, yet **overall delivery throughput stalls**. Why?

- **PR Review Queues Swell**: Unconstrained AI-generated diffs flood senior reviewers with larger, noisier PRs lacking deterministic verification.
- **Rework & Incident Risk Rise**: Advisory markdown rules (`AGENTS.md` / `CLAUDE.md`) fail under long-context compaction—leading to broken linter configs, unreviewed Terraform/IaC drift, or unsafe CI changes.
- **Security Blocks Scale**: CISOs understandably stall organization-wide rollouts when Claude Code's OS sandbox is off by default, `.env` files are readable, and developer-installed MCP servers are unpinned.

This proposal does **not** pitch "writing code faster." It encodes deterministic guardrails, read-only review subagents, and verifiable CI gates so your team **reclaims senior PR review wait time and cuts deployment rework/incidents**—while passing CISO security review on day one.

---

## 2. Stakeholder Alignment

### For the VP of Engineering (DORA & Throughput)
- **Target Bottlenecks**: Reduce PR review wait time, eliminate "fix-forward" CI rework loops, and enforce small, verifiable diffs (`ci-templates/scripts/enforce-diff-budget.mjs`).
- **Verification-Gated Delivery**: Ship `verification-gated-tdd` (Stop hook blocks completion until tests pass; `protect-configs.sh` prevents agents from weakening linters or test thresholds) and `owasp-pr-security-review` (pre-screens PRs before human review).
- **Measurable Baseline**: Track 30-day pre-sprint vs. post-sprint Lead Time for Changes, PR Review Wait Time, Change Failure Rate, and MTTR across the pilot cohort.

### For the Platform / DevOps Lead (Sandbox, Hooks & CI/CD)
- **Cross-Harness Parity**: Single canonical `.agents/skills/` source of truth synced to both Claude Code (`v2.1.277+`) and OpenAI Codex CLI (`v0.176.0+`) with zero external npm dependencies.
- **Fail-Closed Lifecycle Hooks**: `hook.mjs` blocks destructive IaC (`terraform destroy`, `terraform apply -auto-approve`, `kubectl delete`) and protected path edits (`terraform.tfstate`, `.github/workflows/**`) with exit code `2` (Claude Code) and JSON deny (Codex CLI).
- **Private Marketplace & Hardened Headless CI**: Mirror `marketplace-enterprise/.claude-plugin/marketplace.json` into GHES or private GitLab with 40-character commit SHA pinning; deploy `codex-headless-review.yml` (`codex exec --cloud --json --output-schema`) and `claude-hardened-security-review.yml` (Semgrep SAST + `env -i` secret scrubbing + fork-PR blocking).

### For the CISO & AppSec Team (OWASP MCP, AISVS & AIBOM)
- **Non-Overridable Endpoint Policies**: Deploy rendered `managed-settings.json` (OS sandbox forced on, `failIfUnavailable: true`, `disableBypassPermissionsMode: "disable"`, `Read(./.env)` / `~/.ssh` / `~/.aws` denied) and Codex `requirements.toml` (explicit human approval, `deny_read`).
- **Cryptographic MCP Schema-Hash Pinning**: `security/mcp-pinning/pin-schemas.mjs` + `verify-pin.mjs` hash full tool definitions (`name`, `description`, `inputSchema`, `outputSchema`, `annotations`) and fail closed (exit `2`) on silent `readOnlyHint` rug pulls, zero-width Unicode, or 3-tool split-payload poisoning.
- **Continuous Auditability**: Automated OWASP AISVS Appendix C adversarial probe suite (`security/adversarial-probes/run-probes.mjs`) and CycloneDX 1.6 AIBOM (`security/aibom.json` + `security/AIBOM.md`) supporting SOC 2 Type II, ISO 27001, EU AI Act, ISO 42001, and NIST AI Agent Standards reviews. Zero customer source code stored by Vendor.

---

## 3. Proposed Engagement Structure & Pricing

### Phase 2: Custom Implementation Sprint (4–12 Weeks)
- **Investment**: **\$15,000–\$150,000** (fixed-milestone, scoped by team size, number of custom workflows, and legacy modernization depth).
- **Credit Applied**: If signed within 30 days of Readiness Audit handoff, 50% of the paid Audit fee is credited toward Milestone 1.
- **Typical 6-Week Pilot Sprint Milestones**:
  1. **Weeks 1–2 (Foundation & CISO Sign-Off)**: Render & deploy MDM policies, mirror private plugin marketplace with 40-char SHA pins, pin approved MCP servers, generate baseline CycloneDX AIBOM.
  2. **Weeks 3–4 (Top 2 Workflows & Hardened CI)**: Roll out the 2 highest-ROI workflows from the Readiness Audit, enable fail-closed IaC/config hooks, deploy trusted-PR headless CI review with diff-budget enforcement.
  3. **Weeks 5–6 (Validation, Enablement & Handoff)**: Run OWASP AISVS adversarial probes, execute pilot cohort training, measure post-sprint DORA delta, hand over 100% client-owned repo configs and runbooks.

### Phase 3: Managed AgentOps Retainer (Optional Ongoing Operations)
- **Standard Retainer**: **\$3,000–\$10,000/month** — Model-upgrade OWASP AISVS re-probing, MCP schema re-pinning on server updates, quarterly AIBOM refresh for compliance audits, trigger-eval tuning, and Slack/ticket engineering support (next-business-day SLA).
- **Embedded Enterprise Retainer**: **\$10,000–\$50,000/month** — Dedicated senior engineering capacity for multi-business-unit rollout, custom verified-slice legacy modernization (`legacy-dependency-cartographer` + `run-parity-comparator.mjs`), and continuous security governance.

---

## 4. Illustrative ROI Scenario vs. Contractual SLAs

> **Important Distinction**: The table below is an **illustrative planning scenario** to help Finance and Engineering Leadership model payback—it is **not** a contractual guarantee. Contractual commitments are limited strictly to the Milestone Acceptance Criteria and Retainer SLAs specified in the executed SOW.

### Illustrative Planning Model (50-Engineer Organization)
- **Assumed Baseline**: 50 engineers · \$150–\$250/dev/mo existing AI seat/token spend · ~4 hours/engineer/week spent in PR review wait/rework loops.
- **Conservative Modeled Impact (Illustrative)**: Reclaiming 1.5–2.5 hours/engineer/week in review wait time and CI rework (~75–125 engineering hours/week across 50 engineers) plus avoiding even a single production IaC misconfiguration or secret-leak incident typically offsets a \$35,000–\$50,000 pilot sprint within 1–2 quarters.

### Contractual Acceptance Criteria (Binding in SOW)
- 100% pass rate on `npm run validate:all` (including `claude plugin validate`, hook tests, MCP pinning tests, diff-budget tests, and OWASP AISVS probes) in Client's target CI environment.
- Zero plaintext secrets in repo configs or audit artifacts; verified `managed-settings.json` and `requirements.toml` policy enforcement on pilot endpoints.
- Complete handover of version-controlled configs, custom skills, CycloneDX AIBOM, and operator runbooks with zero vendor lock-in.
