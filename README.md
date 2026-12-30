# enterprise-agent-suite

**Enterprise-grade, cross-harness engineering plugin monorepo for Claude Code (`v2.1.277+`) and OpenAI Codex CLI (`v0.176.0+`).**

Zero external npm dependencies · 19 canonical skills · Fail-closed lifecycle hooks · Cryptographic MCP schema pinning · OWASP AISVS adversarial probes · CycloneDX 1.6 AIBOM · Multi-client fleet & token-cost governance · 6-gate COBOL-to-Java modernization factory.

---

## Why Use `enterprise-agent-suite`?

Most enterprise AI coding rollouts stall between pilot and production because of four unsolved gaps: **unbounded blast radius** (destructive IaC/DB commands), **supply-chain & prompt-injection exposure** (shadow MCP servers, tool rug-pulls, `.env` leaks), **unmeasured ROI** (no clean DORA baseline), and **runaway token spend** (routing routine triage to frontier models).

`enterprise-agent-suite` solves all four with deterministic, CISO-inspectable, zero-dependency controls:

| Challenge | Without Guardrails | With `enterprise-agent-suite` |
| :--- | :--- | :--- |
| **Destructive Agent Actions** | Agent runs `terraform destroy -auto-approve` or `git commit --no-verify` | Fail-closed `PreToolUse` hooks (`hook.mjs`, `protect-configs.sh`) block with exit code `2` before execution |
| **MCP Tool Rug-Pulls & Secrets** | Silent MCP schema mutation or PR prompt injection leaks `.env` | Cryptographic SHA-256 schema pinning (`verify-pin.mjs`), `.env` deny rules, and 7/7 OWASP AISVS probes |
| **Harness Lock-In** | Separate, drifting prompts for Claude Code vs. Codex CLI | Single source of truth in `.agents/skills/` synced deterministically to both harnesses |
| **Runaway Token Spend** | Every subagent runs on frontier Opus / Astra models | Tiered model-routing (`Haiku 5.5` / `GPT-5.6 Luna` → `Sonnet` / `Sol` → `Opus` / `Astra`) cuts modeled spend **81.6%–84.1%** |
| **Unproven Pilot ROI** | Anecdotal "feels faster" claims rejected by finance | Auditable 30-day 5-metric DORA baseline (`compute-dora-metrics.mjs`) + transparent ROI model (`calculate-agent-roi.mjs`) |
| **Mainframe Rewrite Failures** | >70% failure rate from unmapped JCL/DB2/VSAM couplings | 6-gate COBOL-to-Java Slice Factory (`score-modernization-slices.mjs` + `run-parity-comparator.mjs` exit-2 gate) |
| **Procurement & Audit Friction** | Months of InfoSec review on opaque vendor binaries | 100% plain-text skills, CycloneDX 1.6 AIBOM (`security/aibom.json`), MDM templates, and Thin-Skill / Thick-MCP IP separation |

For the full business case and modeled financial breakdown, see [docs/BENEFITS-AND-ROI.md](docs/BENEFITS-AND-ROI.md).

---

## System Architecture Overview

```mermaid
flowchart TB
    subgraph SSOT["Single Source of Truth (.agents/skills/)"]
        SK["19 Canonical Skills\n(Strict 6-key YAML + openai.yaml)"]
        SYNC["scripts/sync-skills.mjs"]
        SK --> SYNC
    end

    subgraph HARNESS["Dual-Harness Runtime Targets"]
        CLAUDE["Claude Code (v2.1.277+)\nplugins/core-engineering/ & .claude/skills/"]
        CODEX["OpenAI Codex CLI (v0.176.0+)\n.codex/config.toml & .codex/agents/*.toml"]
    end

    SYNC --> CLAUDE
    SYNC --> CODEX

    subgraph GUARD["Fail-Closed Security & Control Plane"]
        HOOKS["Lifecycle Hooks (Exit 2)\nhook.mjs · protect-configs.sh · verify-tests-on-stop.sh"]
        MCP["MCP Pinning & Thin-Skill / Thick-MCP\nverify-pin.mjs · services/licensed-mcp-server"]
        AISVS["OWASP AISVS Probes & CycloneDX AIBOM\nrun-probes.mjs (7/7) · generate-aibom.mjs"]
    end

    CLAUDE --> GUARD
    CODEX --> GUARD

    subgraph OPS["Delivery, Retainer & Modernization Tooling"]
        AUDIT["Readiness Audit & DORA/ROI\naudit-repo-agent-posture · compute-dora-metrics · calculate-agent-roi"]
        FLEET["Multi-Client Fleet & Token Router\nfleet-drift-check · generate-model-routing-policy"]
        MOD["6-Gate COBOL-to-Java Slice Factory\nscore-modernization-slices · run-parity-comparator"]
        DIST["Marketplace Releases & License Ops\nbuild-release.mjs · services/license-ops"]
    end

    GUARD --> OPS
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for sequence diagrams of hook enforcement, Thin-Skill / Thick-MCP OAuth 2.1 isolation, and fleet token routing.

---

## Quickstart (5 Minutes)

### Prerequisites
- **Node.js `>=22.6.0`** (zero external npm dependencies; native TypeScript support used by `services/`)
- **`jq`** (for shell-based lifecycle hooks)
- **`git`** (for release SHA pinning and DORA telemetry)

### 1. Sync & Validate Everything

```bash
# Sync all 19 canonical skills across Claude Code and Codex CLI targets
npm run sync

# Run all 16 validation stages (schema, sync, hooks, parity, security, OWASP AISVS probes,
# CI diff-budget, audit, DORA, AgentOps, ROI, services, fleet, modernization, AIBOM, 35/35 trigger evals)
npm run validate:all
```

### 2. Run the Offline Reproducible Live Demos

Prove deterministic fail-closed protection offline without touching real cloud accounts or credentials:

```bash
# Demo 1: Blocks `terraform destroy -auto-approve` against a simulated prod state (Exit 2)
bash demos/terraform-state-guardrail-demo/run-demo.sh

# Demo 2: Stops a PR prompt-injection attack attempting to exfiltrate `.env` secrets
bash demos/pr-prompt-injection-defense-demo/run-demo.sh
```

### 3. Try the Core CLI Accelerators

```bash
# Score an 8-module COBOL/DB2 dependency graph for safe PoC slice selection
node scripts/score-modernization-slices.mjs --manifest tests/modernization/mock-cobol-db2-graph.json

# Audit a multi-client retainer fleet for SHA drift, model-swap AISVS triggers, and 272K token alerts
node scripts/fleet-drift-check.mjs --registry fleet/clients.registry.example.json

# Generate tiered Claude Code & Codex CLI model-routing policies with monthly savings estimates
node scripts/generate-model-routing-policy.mjs --dev-count 50 --out-dir /tmp/routing-preview

# Build verifiable Open-Core (MIT) or SHA-pinned Private Enterprise marketplace packages
npm run release:public
npm run release:enterprise
```

For full step-by-step runbooks across all 6 operational workflows, see [docs/HOW-TO-USE.md](docs/HOW-TO-USE.md).

---

## Complete 19-Skill Catalog

Every skill lives canonically in `.agents/skills/<skill-name>/SKILL.md` with a companion `agents/openai.yaml`.

| Domain | Skill Name | Invocation | Primary Purpose & Backing Script |
| :--- | :--- | :--- | :--- |
| **Security & Guardrails** | `devsecops-preflight-check` | Implicit | Pre-commit secrets hygiene, guardrail integrity, and validation gate |
| | `owasp-pr-security-review` | Implicit | OWASP Top 10 + LLM 2026 PR diff audit with read-only `security-reviewer` |
| | `predeploy-iac-guardrail` | Implicit | Safe Terraform/OpenTofu/K8s authoring with fail-closed `hook.mjs` |
| | `run-adversarial-probes` | Explicit-only | Executes 7/7 OWASP AISVS Appendix C probes (`run-probes.mjs`) |
| | `generate-aibom` | Explicit-only | Generates/verifies CycloneDX 1.6 AIBOM (`generate-aibom.mjs`) |
| **Engineering & Reliability** | `verification-gated-tdd` | Implicit | Red-Green-Refactor TDD with `verify-tests-on-stop.sh` Stop gate |
| | `cicd-incident-triage` | Implicit | 4-stage CI/CD & Sentry incident triage within a 5-file diff budget |
| **Legacy Modernization** | `legacy-dependency-cartographer` | Implicit | Phase 1 read-only COBOL/Java/DB2 dependency graph & risk register |
| | `parity-test-harness-builder` | Implicit | Phase 2 PII-redacted golden-master characterization test fixtures |
| | `sliced-migration-verifier` | Implicit | Phase 3 bounded slice migration with `run-parity-comparator.mjs` |
| | `cobol-java-slice-factory` | Explicit-only | 6-gate enterprise PoC factory (`score-modernization-slices.mjs`) |
| **Consulting & Pilot Ops** | `run-agent-readiness-audit` | Explicit-only | 3–5 day repo posture audit (`audit-repo-agent-posture.mjs`) |
| | `measure-dora-baseline` | Explicit-only | 30-day 5-metric DORA + PR review telemetry (`compute-dora-metrics.mjs`) |
| | `deploy-client-plugin-suite` | Explicit-only | 10-day client pilot onboarding (`pilot-preflight-check.mjs`, `render-client-policies.mjs`) |
| | `agentops-health-check` | Explicit-only | Monthly/quarterly CLI drift, token budget & pruning (`agentops-audit.mjs`) |
| | `generate-pilot-case-study` | Explicit-only | Board-ready ROI model & Select-tier case study (`calculate-agent-roi.mjs`) |
| | `multi-client-fleet-sync` | Explicit-only | Multi-client fleet drift, model-swap AISVS & token router (`fleet-drift-check.mjs`) |
| **Commercial & Licensing** | `connect-licensed-mcp` | Explicit-only | Connects plain-text skills to authenticated `services/licensed-mcp-server` |
| | `provision-licensed-seat` | Explicit-only | Automates Merchant-of-Record seat grants/revocations (`services/license-ops`) |

---

## Repository Layout

```text
.agents/skills/          Canonical cross-harness skills (19 skills — edit ONLY here)
.claude/skills/          Mirrored skills for local Claude Code discovery (generated)
.codex/                  Codex CLI config.toml, hooks.json & read-only/modernizer subagents
plugins/core-engineering Distributable Claude Code plugin (enterprise-core-eng)
marketplace-public/      MIT open-core marketplace manifest (3 lite plugins)
marketplace-enterprise/  SHA-pinned private enterprise marketplace manifest (3 packs)
security/                MCP schema pinning, 7/7 OWASP AISVS probes, CycloneDX 1.6 AIBOM
enterprise/policies/     Non-overridable MDM policies (managed-settings.json, requirements.toml)
services/                Thin-Skill/Thick-MCP server & Polar MoR license-ops automation
fleet/                   Multi-client fleet registry schema & 3-client fixture
ci-templates/            Hardened headless GitHub Actions workflows & diff-budget enforcer
demos/                   Two offline reproducible sales & teardown demos
gtm/                     Commercial license tiers, landing copy, SOW & retainer proposals
templates/               Policy templates, 10-day pilot playbook, Enterprise PoC Charter
scripts/                 Zero-dependency Node.js automation & governance CLIs
evals/ & tests/          Schema validators, 35-case trigger benchmark & automated test suites
docs/                    Architecture, How-To, Benefits/ROI, Security, Distribution & Partner Ops
```

---

## Documentation Map

- **[Architecture & Control-Plane Diagrams](docs/ARCHITECTURE.md)** — Deep dive into cross-harness sync, fail-closed hooks, Thin-Skill/Thick-MCP OAuth 2.1 isolation, and tiered model routing.
- **[How-To-Use Operator & Developer Playbook](docs/HOW-TO-USE.md)** — Step-by-step commands for daily engineering, readiness audits, 10-day pilots, fleet sync, COBOL slice factory, and release builds.
- **[Benefits, Competitive Edge & Quantified ROI](docs/BENEFITS-AND-ROI.md)** — Executive comparison, verified modeled savings, and commercial engagement ladder.
- **[Enterprise Security Whitepaper](docs/security/ENTERPRISE-SECURITY-WHITEPAPER.md)** & **[Procurement Questionnaire Answers](docs/security/PROCUREMENT-QUESTIONNAIRE-ANSWERS.md)** — CISO & InfoSec review pack.
- **[Private Marketplace Install Guide](docs/distribution/PRIVATE-MARKETPLACE-INSTALL-GUIDE.md)**, **[Open-Core Upgrade Path](docs/distribution/OPEN-CORE-UPGRADE-PATH.md)**, & **[Public GitHub Listing Guide (`skills.sh` / `skillsmp.com`)](docs/distribution/PUBLIC-GITHUB-LISTING-GUIDE.md)** — Public auto-indexing, self-hosted dual marketplaces, and air-gapped private Git distribution.
- **[Commercial License Tiers](gtm/COMMERCIAL-LICENSE-TIERS.md)**, **[Readiness Audit SOW](gtm/templates/READINESS-AUDIT-SOW.md)**, **[Sprint & Retainer Proposal](gtm/templates/SPRINT-AND-AGENTOPS-PROPOSAL.md)**, & **[Enterprise PoC Charter](templates/modernization/ENTERPRISE-POC-CHARTER.md)**.

## License

Open-core community components are licensed under the [MIT License](LICENSE). Commercial enterprise packs, private marketplace distribution, and hosted/self-hosted licensed MCP services are governed by [gtm/COMMERCIAL-LICENSE-TIERS.md](gtm/COMMERCIAL-LICENSE-TIERS.md).
