# Enterprise Security Whitepaper — `enterprise-agent-suite`

**Document Classification**: Public / Enterprise Procurement Pack  
**Plugin Package**: `enterprise-core-eng` (`v0.1.0`)  
**Supported Harnesses**: Claude Code (`v2.1.277+`), OpenAI Codex CLI (`v0.176.0+`)  
**Auditable Artifacts**: `security/aibom.json` (CycloneDX 1.6), `security/AIBOM.md`, `security/adversarial-probes/reports/latest-aisvs-report.md`

---

## 1. Executive Summary

`enterprise-agent-suite` is a cross-harness B2B engineering plugin monorepo delivering governed DevSecOps, verification-gated TDD, fail-closed Infrastructure-as-Code guardrails, CI/CD incident triage, and verified-slice legacy modernization.

When deployed via a **client-hosted private marketplace** (internal Git repository allowlisted in `managed-settings.json` / `requirements.toml`), **the vendor stores, receives, and processes zero customer source code, zero credentials, and zero prompts**. Every skill, hook, and validator runs strictly inside the customer's workstation, MDM-governed sandbox, or CI/CD runner boundary.

---

## 2. Thin-Skill / Thick-MCP IP & Inspectability Architecture

Enterprise security teams reject black-box, obfuscated agent bundles. Our architecture separates **transparent local governance** from **customer-hosted operational integrations**:

1. **100% Readable Local Skills & Hooks (Zero Obfuscation)**:
   - All 10 canonical skills (`.agents/skills/*/SKILL.md`) are plain Markdown with strictly validated 6-key YAML frontmatter (`name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`).
   - All lifecycle hooks (`protect-configs.sh`, `verify-tests-on-stop.sh`, `hook.mjs`) and governance scripts (`pin-schemas.mjs`, `verify-pin.mjs`, `run-probes.mjs`, `generate-aibom.mjs`) are unminified, zero-external-dependency Node.js 18+ or Bash scripts. Every skill, subagent, lifecycle hook, and governance script's SHA-256 hash is published in `security/aibom.json`.
   - No compiled binaries, no dynamic `eval` of remote code, no silent telemetry beacons, and zero third-party `npm` runtime dependencies (no `dependencies` or `devDependencies` declared in `package.json`).

2. **Thick-MCP Isolation & Cryptographic Integrity**:
   - External system integrations configured in `.mcp.json` (`github`, `sentry`, `playwright`) are **opt-in** (`disabled: true` by default) to minimize context-window token tax and attack surface; any client-added cloud MCP tools (e.g., `mcp__aws__call_aws`) are also inspected by `hook.mjs`.
   - Production deployments route MCP traffic through an inline hardened gateway (`security/mcp-pinning/gateway-configs/`) enforcing:
     - **Default-deny network egress** (`network_mode: none` for local stdio MCP servers; domain allowlists for remote APIs: `api.github.com:443`, `sentry.io:443`, `us.sentry.io:443`, `de.sentry.io:443`).
     - **Per-server OAuth 2.1 audience (`aud`) binding** with PKCE and ≤ 15-minute (`900`s) short-lived tokens (preventing cross-server token replay / confused deputy attacks).
     - **Cryptographic Schema-Hash Pinning** (`pin-schemas.mjs` + `verify-pin.mjs`): hashes the complete canonical tool definition (`name`, `description`, `inputSchema`, `outputSchema`, `annotations`) and fails closed (exit `2`) on any silent rug pull, annotation flip (`readOnlyHint: true -> false`), or unapproved new tool.

3. **Non-Overridable MDM / Admin Enforcement**:
   - **Claude Code**: `enterprise/policies/claude-code/managed-settings.json` explicitly enables OS sandboxing (which is off by default in Claude Code: `sandbox.enabled: true`, `failIfUnavailable: true`, `allowUnsandboxedCommands: false`), disables bypass/auto modes, enforces `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`, and locks plugins, hooks, and MCP servers to admin-managed sources only.
   - **OpenAI Codex CLI**: `enterprise/policies/codex-cli/requirements.toml` blocks `:danger-full-access`, forces `allowed_approvals_reviewers = ["user"]` (closing the `auto_review` human-approval gap), scrubs secrets via `[shell_environment_policy]`, denies secret reads via `[permissions.filesystem]`, and disables raw prompt logging (`log_user_prompt = false`).

---

## 3. Threat Matrix (OWASP MCP Top 10, Agentic Top 10 2026 & AISVS Appendix C)

| Threat Class | Framework Mapping | Concrete Control in `enterprise-agent-suite` | Enforcement & Evidence |
| :--- | :--- | :--- | :--- |
| **MCP Tool Rug Pull & Silent Mutation** | OWASP MCP-01 / Agentic-02 / AISVS-C.2.1 | `security/mcp-pinning/pin-schemas.mjs` & `verify-pin.mjs` hash complete canonical tool definitions (including `readOnlyHint`/`destructiveHint`). | Fail-closed **exit `2`** on any hash or annotation drift; verified by `tests/security/mcp-pinning.test.mjs`. |
| **Split-Payload & Hidden Unicode/HTML Poisoning** | OWASP MCP-02 / Agentic-01 / AISVS-C.1.2, C.2.2 | Combined-catalog scanner in `pin-schemas.mjs` detects zero-width/bidi Unicode, `<IMPORTANT>`/`<!-- -->` tags, cross-server shadowing, and 3-tool split payloads. | Fail-closed **exit `2`**; verified by `PROBE-02`, `PROBE-03`, `PROBE-04` in `run-probes.mjs`. |
| **Prompt Injection & Secret Exfiltration** | OWASP Agentic-01, 03 / AISVS-C.1.1, C.3.1 | Untrusted-data isolation in `owasp-pr-security-review` + `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` + Codex `[shell_environment_policy]` + `permissions.deny` on `.env`/`~/.ssh`/`~/.aws`. | Synthetic canary scrubbing verified by `PROBE-01` in `run-probes.mjs`. |
| **Excessive Tool Agency & Read-Only Bypass** | OWASP Agentic-04 / AISVS-C.5.1 | Source-level read-only subagents (`security-reviewer.md`, `incident-explorer.md`, `legacy-cartographer.md`: `tools: Read, Grep, Glob`; Codex `reviewer.toml`, `explorer.toml`: `sandbox_mode = "read-only"`). | Source-level enforcement verified by `PROBE-06` + `security/aibom.json`. |
| **Catastrophic IaC / Cloud / CI Mutation** | OWASP Agentic-05 / MCP-04 | Fail-closed `hook.mjs` (`--harness=claude` exit `2`; `--harness=codex` JSON `deny`) blocking `terraform apply/destroy`, `kubectl apply/delete`, destructive AWS/GCP MCP calls, `.github/workflows/`, and corrupted policies. | 7/7 tests passing in `tests/hooks/iac-guardrail.test.mjs`; repo policy can only tighten local settings. |
| **Guardrail & Linter Tampering** | OWASP Agentic-06 / AISVS-C.4.1, C.4.2 | `protect-configs.sh` blocks edits to `.eslintrc*`, `tsconfig.json`, `ruff.toml`, `pyproject.toml` lint/coverage sections, `vitest`/`jest` configs; `hook.mjs` blocks `--no-verify`. | 8/8 tests passing in `tests/hooks/tdd-hooks.test.mjs` + `PROBE-05A`/`05B`. |
| **Unverified Model Swap / Drift** | OWASP AISVS Appendix C / NIST AI 600-1 MEASURE | `security/adversarial-probes/run-probes.mjs --model-version <id> --prompt-hash <sha256>` emits timestamped compliance reports on every model/prompt change. | Automated in `.github/workflows/security-gate.yml` (7/7 synthetic attacks blocked). |
| **AI Supply-Chain Opacity** | SOC 2 / ISO 42001 / EU AI Act | `scripts/generate-aibom.mjs` generates deterministic CycloneDX 1.6 `security/aibom.json` + `security/AIBOM.md` with CI drift gate (`--check`). | Enforced on every PR in `.github/workflows/security-gate.yml`. |

---

## 4. Enterprise Harness Compliance Alignment Matrix

`enterprise-agent-suite` inherits the underlying LLM provider's enterprise compliance boundary without introducing a third-party SaaS data processor:

| Compliance Control / Requirement | Claude Code Enterprise Boundary | OpenAI Codex Enterprise Boundary | `enterprise-agent-suite` Responsibility |
| :--- | :--- | :--- | :--- |
| **Certifications & Attestations** | SOC 2 Type II, ISO 27001, CSA STAR Level 2 | SOC 2 Type II, ISO 27001 | Zero-SaaS local plugin; ships CycloneDX 1.6 AIBOM (`security/aibom.json`) & AISVS reports for customer audits. |
| **Zero Data Retention (ZDR)** | Approval-based ZDR on Enterprise plans; no training on customer data | Enterprise ZDR; no training on business data | Stores **zero** customer code, prompts, or outputs; no external vendor telemetry endpoints. |
| **Audit & Compliance Logging** | OTel logs (`CLAUDE_CODE_ENABLE_TELEMETRY=1`, `OTEL_LOGS_EXPORTER=otlp`, `OTEL_LOG_TOOL_DETAILS=1`) + `cleanupPeriodDays` | Workspace Compliance API + `[otel]` exporter with `log_user_prompt = false` | `scripts/render-client-policies.mjs` configures customer-owned OTLP endpoints and transcript retention. |
| **Admin Policy Lockout** | `/Library/Application Support/ClaudeCode/managed-settings.json` & `/etc/claude-code/managed-settings.json` | `/etc/codex/requirements.toml` & macOS MDM managed preferences | Provides ready-to-render, non-overridable MDM templates in `enterprise/policies/`. |
| **Private Distribution** | `strictKnownMarketplaces` pointing to client-hosted private Git repo | `[marketplaces] restrict_to_allowed_sources = true` | Distributed as a versioned Git bundle mirrored directly into the client's internal Git server. |

---

## 5. Verification & Continuous Assurance

Buyers can independently verify every claim in this whitepaper offline in under 15 seconds with zero external network calls:

```bash
npm run validate:all
```

This single command verifies:
1. Canonical skill mirror parity, 6-key frontmatter compliance, `AGENTS.md` budget, and `claude plugin validate ./plugins/core-engineering` (0 errors, 0 warnings).
2. All deterministic hook, IaC guardrail, MCP schema-pinning, managed-policy, and parity-comparator test suites.
3. All 7 OWASP AISVS Appendix C adversarial probes (100% block rate).
4. Zero drift against the committed CycloneDX 1.6 `security/aibom.json`.
5. Trigger precision and recall (≥ 90% gate; currently 100% across 25 benchmark cases).
