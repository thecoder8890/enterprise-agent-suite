# Architecture & Security Control Plane

This document details the internal architecture, cross-harness synchronization model, fail-closed lifecycle enforcement, Thin-Skill / Thick-MCP IP protection, and multi-client fleet governance of `enterprise-agent-suite`.

---

## 1. Cross-Harness Single Source of Truth (Claude Code + Codex CLI)

To prevent drift between Claude Code (`v2.1.277+`) and OpenAI Codex CLI (`v0.176.0+`), all skills are authored once in `.agents/skills/<skill-name>/SKILL.md` with strict 6-key YAML frontmatter (`name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`) and a companion `agents/openai.yaml`.

```mermaid
flowchart LR
    SRC[".agents/skills/*/SKILL.md\n+ agents/openai.yaml"] --> VALID{"scripts/sync-skills.mjs\n(6-key FM + kebab-case check)"}
    VALID -->|Pass| MIR1["plugins/core-engineering/skills/\n(Distributable Claude Plugin)"]
    VALID -->|Pass| MIR2[".claude/skills/\n(Local Claude Code Discovery)"]
    VALID -->|Pass| CODEX["Codex CLI Native Load\n(.agents/skills/ + .codex/agents/*.toml)"]
    VALID -->|Fail| ERR["Exit 1 — Blocks Sync & CI"]
    MIR1 --> AIBOM["scripts/generate-aibom.mjs\n(CycloneDX 1.6 SHA-256 Inventory)"]
    CODEX --> AIBOM
```

**Key Invariants**:
- Zero `CLAUDE.md` files exist at the root or plugin level; both harnesses share root `AGENTS.md`.
- Every skill folder name uses descriptive kebab-case (`>= 2` hyphenated words) so Codex CLI `v0.176.0+` users can identify scope even when descriptions are deferred on initial load.
- `npm run aibom:check` verifies SHA-256 hashes of every skill, subagent, hook script, and governance CLI in `security/aibom.json`.

---

## 2. Fail-Closed Lifecycle Hook Enforcement

Guardrails are enforced deterministically outside the LLM's context window using `PreToolUse` and `Stop` hooks. Any policy parse error or destructive match **fails closed with exit code `2`** (Claude Code) or structured JSON `permissionDecision: "deny"` (Codex CLI).

```mermaid
sequenceDiagram
    participant Dev as Developer / CI Runner
    participant Agent as Coding Agent (Claude / Codex)
    participant Hook as PreToolUse Hook (hook.mjs / protect-configs.sh)
    participant Policy as .guardrail/policy.json & MDM
    participant Stop as Stop Hook (verify-tests-on-stop.sh)

    Dev->>Agent: Prompt (e.g., update Terraform or fix bug)
    Agent->>Hook: Tool Call (Bash / Edit / Write / apply_patch / MCP)
    Hook->>Policy: Load & validate policy (tighten-only precedence)
    alt Policy corrupted OR destructive match (terraform destroy, --no-verify, .github/workflows/)
        Hook-->>Agent: Exit 2 / JSON deny (Fail-Closed Block)
        Agent-->>Dev: Reports blocked action & safe read-only alternative
    else Safe read-only or policy-compliant action
        Hook-->>Agent: Exit 0 (Allow)
        Agent->>Stop: Attempt to finish turn
        Stop->>Stop: Run project test suite (unless stop_hook_active=true)
        alt Tests fail
            Stop-->>Agent: Exit 2 + failure summary on stderr (forces fix)
        else Tests pass
            Stop-->>Dev: Exit 0 — Verified completion
        end
    end
```

**Defense-in-Depth Layers**:
1. **Repository Policy Tightening**: Repo-level `.guardrail/policy.json` can tighten a developer's local `shadow` mode to `enforce`, never loosen `enforce` to `shadow`.
2. **Protected Config Integrity**: `protect-configs.sh` prevents agents from weakening linter, formatter, coverage, or test configs (including lint/coverage sections of `pyproject.toml`) unless `ALLOW_CONFIG_EDIT=1` is explicitly set by a human.
3. **MDM Non-Overridable Policies**: `enterprise/policies/claude-code/managed-settings.json` and `enterprise/policies/codex-cli/requirements.toml` lock down `.env` reads, bypass flags, and approved MCP endpoints at the OS level.

---

## 3. Thin-Skill / Thick-MCP Commercial Architecture

Enterprises reject obfuscated local skills. To protect commercial IP while keeping client-side files 100% plain-text and CISO-inspectable, proprietary compliance engines run server-side inside `services/licensed-mcp-server/`.

```mermaid
flowchart LR
    subgraph CLIENT["Client Workstation / CI (100% Plain-Text & Auditable)"]
        TS["Thin Skill\n(connect-licensed-mcp/SKILL.md)"]
        PIN["MCP Pin Verifier\n(security/mcp-pinning/verify-pin.mjs)"]
    end

    subgraph SERVER["services/licensed-mcp-server/ (Multi-Tenant Thick-MCP)"]
        AUTH["auth.ts\nOAuth 2.1 Short-Lived JWT\n+ Audience & Revocation Check"]
        SCHEMA["schemas.ts\nStrict JSON Schema\n(additionalProperties: false)"]
        RO["readonly-guard.ts\nSource-Level Read-Only Probe\n(Prevents CVE-2026-61788)"]
        ENGINE["Proprietary Rule Engines\n(Compliance, Threat Model, Approvals)"]
    end

    subgraph BILLING["services/license-ops/ (Automated Seat Ops)"]
        WH["webhook-handler.ts\nPolar MoR HMAC-SHA256\n+ Idempotency Keys"]
        GH["Private Git Marketplace\nRead-Only Seat Grant/Revoke"]
    end

    TS -->|Bearer JWT| AUTH
    PIN -.->|SHA-256 Tool Hash Pin| SCHEMA
    AUTH --> SCHEMA --> RO --> ENGINE
    WH -->|Entitlement Sync| AUTH
    WH --> GH
```

**Security Properties**:
- **Zero Static PATs**: `auth.ts` rejects expired tokens, wrong-audience tokens, static personal access tokens, and revoked licenses, enforcing cryptographic tenant isolation.
- **Anti-Rug-Pull Pinning**: `server.ts` exposes deterministic tool-list hashes verified by `security/mcp-pinning/verify-pin.mjs` (catching silent description mutations, flipped `readOnlyHint` flags, zero-width Unicode injections, and split-payload instructions).
- **Source-Level Read-Only Enforcement**: `readonly-guard.ts` verifies at startup that the database/storage role itself rejects writes, failing closed if elevated privileges are detected.

---

## 4. Multi-Client Fleet Governance & Tiered Token-Cost Router

Managing 5–20+ enterprise retainer clients requires automated drift detection, mandatory post-model-swap adversarial verification (OWASP AISVS Appendix C), and tiered model routing to avoid paying frontier pricing for read-only triage.

```mermaid
flowchart TB
    REG["fleet/clients.registry.json\n(Non-Sensitive Client Metadata)"] --> DRIFT["scripts/fleet-drift-check.mjs"]
    DRIFT -->|P0 Alert| AISVS["activeModels != lastModelTested\n-> Mandatory run-probes.mjs Re-Test"]
    DRIFT -->|P1 Alert| REL["Outdated Version/SHA or Deprecated CI\n-> build-release.mjs SHA-Pinned PR"]
    DRIFT -->|P2 Alert| ROUTER["Frontier Triage or >272K Codex Prompt\n-> scripts/generate-model-routing-policy.mjs"]

    subgraph TIERS["Tiered Model Routing Policy"]
        T1["55% Linting / Triage / Logs\nHaiku 5.5 ($0.10/$0.50) · GPT-5.6 Luna ($0.20/$1.20)"]
        T2["35% Standard TDD / PR Review\nSonnet 5.5 ($0.80/$4.00) · GPT-6.2 Sol ($1.50/$6.00)"]
        T3["10% Architecture / Legacy Refactor\nOpus 5.5 ($4.00/$20.00) · GPT-6.2 Astra ($10.00/$50.00)"]
    end

    ROUTER --> TIERS
```
