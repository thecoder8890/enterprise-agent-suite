# Landing Page Copy — `enterprise-agent-suite`

---

## Hero Section

**Eyebrow**: Open-Core Governance for Claude Code (`v2.1.277+`) & OpenAI Codex CLI (`v0.176.0+`)

**Headline**:  
**Deterministic Guardrails for Production AI Coding Agents.**

**Subheadline**:  
Markdown instructions don't stop `terraform destroy`, silent MCP rug pulls, or PR prompt injections. `enterprise-agent-suite` ships plain-text skills, fail-closed lifecycle hooks, cryptographic MCP schema pinning, and hardened CI workflows—100% inspectable, zero external npm dependencies, and zero vendor lock-in.

**Primary CTA**: `Book a 30-Min Readiness Audit Call` *(Sub-label: A working diagnostic conversation, not a pitch.)*  
**Secondary CTA**: `Explore the MIT Open-Core Repo`

---

## The Problem (No Hype)

Your engineers already spend \$150–\$250/dev/month on AI coding tools. Yet PR queues are longer, senior reviewers are burned out, and AppSec is blocking full rollout because:

- **Claude Code's OS sandbox is off by default**, and `.env` / `~/.ssh` reads aren't blocked unless MDM policies are explicitly enforced.
- **Advisory rules fail under pressure**—agents bypass linters or attempt destructive IaC commands when trying to "fix" a failing build.
- **Static scanners miss 2026 MCP attacks**—including silent `readOnlyHint: true -> false` annotation rug pulls and split-payload poisoning across multiple tools.
- **AI CI reviewers run on untrusted forks** with unscrubbed host environment variables.

---

## See It Work Locally in 90 Seconds (Zero Cloud Accounts Required)

Don't take a slide deck's word for it. Clone the open-core repo and run two self-contained, offline demos:

1. **Terraform State Guardrail Demo** (`bash demos/terraform-state-guardrail-demo/run-demo.sh`)
   - Watches an unprotected agent attempt `terraform destroy -auto-approve` against a simulated production state, then runs the exact same call through `hook.mjs`—blocked immediately with **exit code `2`** and redirected to read-only `terraform plan`.
2. **PR Prompt-Injection & MCP Rug-Pull Demo** (`bash demos/pr-prompt-injection-defense-demo/run-demo.sh`)
   - Pins an MCP tool catalog with `pin-schemas.mjs`, catches a mid-session `readOnlyHint` flip with `verify-pin.mjs` (**exit code `2`**), proves `env -i` secret scrubbing leaves `DUMMY_API_KEY=UNSET` against a crafted PR title, and runs 7/7 synthetic OWASP AISVS probes.

---

## Verifiable Engineering Benchmarks (Checked on Every Commit)

Every release passes `npm run validate:all` with zero external runtime dependencies:

- **11 canonical cross-harness skills** synced to Claude Code and Codex CLI, validated via `claude plugin validate` with 0 errors and 0 warnings.
- **17/17 lifecycle hook tests** verifying fail-closed exit code `2` (Claude Code) and JSON deny (Codex CLI) across IaC guardrails, linter-config protection, and Stop test gates.
- **6/6 MCP cryptographic schema-pinning tests** catching description tampering, `readOnlyHint` flips, zero-width Unicode injection, and 3-tool split payloads.
- **7/7 OWASP AISVS Appendix C synthetic attack probes** blocked reproducibly across model updates.
- **8/8 CI diff-budget tests** blocking oversized diffs, `.github/workflows/` edits, `terraform.tfstate*`, and unapproved lockfile changes.
- **25/25 skill trigger benchmark cases** passing with 100% precision, 100% recall, and 0 ambiguous pairs.
- **CycloneDX 1.6 AIBOM** (`security/aibom.json` + `security/AIBOM.md`) auto-generated for SOC 2 Type II, ISO 27001, EU AI Act, ISO 42001, and NIST AI reviews.

---

## How Teams Adopt It

### 1. Open-Core Community (MIT — Free)
Install `owasp-pr-security-lite`, `predeploy-iac-guardrail-lite`, and `legacy-cartographer-lite` from `marketplace-public/.claude-plugin/marketplace.json`. Inspect every line of code.

### 2. Team Private-Repo License (\$19/seat/mo or \$190/seat/yr via Polar MoR)
Unlock the full 11-skill enterprise catalog, 40-character commit SHA-pinned private marketplace, MDM policy generators, MCP schema pinning, OWASP AISVS probes, hardened headless CI templates, and signed release checksums.

### 3. Fixed-Price Readiness Audit (£3,500–\$10,000 · 3–5 Business Days)
Senior-led, strictly read-only diagnostic across your pilot repositories. You receive `audit-findings.json` (scored without reading a single secret value), a Claude Code vs. Codex CLI policy gap table, a 30-day PR/DORA baseline, and a scoped 4–8 week rollout blueprint—with **50% credited toward a Phase 2 sprint** signed within 30 days.

### 4. Implementation Sprint & Managed AgentOps
Custom 4–12 week rollout (\$15k–\$150k) and optional Managed AgentOps retainer (\$3k–\$10k/mo standard; \$10k–\$50k/mo embedded enterprise). You own 100% of your repo configs and custom skills—zero lock-in.

---

## Final CTA Block

**Headline**: Start with a Working Diagnostic Conversation—Not a Pitch.  
**Body**: Bring your Platform Lead and AppSec engineer to a 30-minute working call. We'll walk through our read-only posture checklist, inspect your current Claude Code / Codex CLI setup, and tell you candidly whether you need an audit or just the MIT open-core hooks.  
**Button**: `Schedule the 30-Min Working Call`
