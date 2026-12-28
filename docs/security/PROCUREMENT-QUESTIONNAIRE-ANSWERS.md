# Enterprise Procurement & CISO Vendor-Risk Questionnaire Answers

Pre-written, evidence-backed responses to the top 25 enterprise InfoSec and procurement questions for `enterprise-agent-suite` (`enterprise-core-eng` v0.1.0).

---

### Data Residency, Privacy & ZDR

**1. Does the vendor store, transmit, or process customer source code or prompts?**  
No. When deployed via a client-hosted private Git marketplace, `enterprise-agent-suite` runs 100% locally inside the customer's workstation, MDM sandbox, or CI/CD runner. Zero source code, prompts, or telemetry are sent to vendor infrastructure.

**2. How does the plugin align with Zero Data Retention (ZDR) requirements?**  
LLM inference remains exclusively within the customer's existing **Claude Code Enterprise** (approval-based ZDR) or **OpenAI Codex Enterprise** (ZDR + Workspace Compliance API) agreement. Our managed policies enforce `log_user_prompt = false` in Codex `[otel]` and configurable local transcript purging (`cleanupPeriodDays`) in Claude Code.

**3. Where does data reside?**  
All code, fixtures, parity reports, and logs remain strictly within the customer's chosen region and infrastructure (developer endpoints, self-hosted CI runners, and customer-owned OTLP collectors).

**4. Are production data or PII ever stored in test fixtures?**  
No. Our `parity-test-harness-builder` skill enforces a mandatory PII/secret redaction gate (format-preserving synthetic tokens only) before writing fixtures to `tests/parity/fixtures/`.

**5. Does the plugin contain any phone-home telemetry, analytics, or license check-ins?**  
No. All scripts are unminified, zero-external-dependency Node.js/Bash files. Optional OpenTelemetry logs route strictly to the customer's own `OTEL_EXPORTER_OTLP_ENDPOINT`.

---

### Sandboxing, Isolation & Secret Protection

**6. How is OS-level sandboxing enforced across Claude Code and Codex CLI?**  
Claude Code's OS sandbox is off by default; our `enterprise/policies/claude-code/managed-settings.json` explicitly forces `sandbox.enabled: true`, `sandbox.failIfUnavailable: true`, and `sandbox.allowUnsandboxedCommands: false`. For Codex CLI, `enterprise/policies/codex-cli/requirements.toml` restricts `allowed_sandbox_modes` to `["read-only", "workspace-write"]` and blocks `":danger-full-access" = false`.

**7. Can developers bypass permission prompts or enable auto-approve / YOLO modes?**  
No. Claude Code managed settings enforce `disableBypassPermissionsMode: "disable"` and `disableAutoMode: "disable"`. Codex CLI requirements enforce `allowed_approval_policies = ["on-request", "untrusted"]` and `allowed_approvals_reviewers = ["user"]`.

**8. How are local secrets (`.env`, `~/.ssh`, `~/.aws`, API tokens) protected from reading and subprocess leakage?**  
Defense in depth across three layers: (a) filesystem read denials in `managed-settings.json` (`permissions.deny`) and `requirements.toml` (`[permissions.filesystem] deny_read`), (b) `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` + `sandbox.credentials.envVars` / Codex `[shell_environment_policy]` scrubbing `AWS_*`, `*_TOKEN`, `*_SECRET`, `*_KEY` from child processes, and (c) `hook.mjs` blocking writes to `.env*` and `terraform.tfstate*`.

**9. How are local stdio MCP servers prevented from exfiltrating local files over the network?**  
Our hardened gateway reference (`security/mcp-pinning/gateway-configs/docker-mcp-gateway.compose.yml` and `mcp-reverse-proxy.json`) runs local stdio MCP containers with `network_mode: none`, `read_only: true`, non-root UID, and `cap_drop: [ALL]`, while remote API servers are restricted to explicit domain allowlists (`api.github.com:443`, `sentry.io:443`, `us.sentry.io:443`, `de.sentry.io:443`).

**10. How are MCP credentials scoped to prevent cross-server token replay?**  
All authenticated MCP configs reference short-lived environment variables (`${GITHUB_MCP_TOKEN}`, `${SENTRY_AUTH_TOKEN}` in `.mcp.json` / `managed-mcp.json`, and `env_vars` in `templates/codex-mcp-snippet.toml`) with zero hardcoded secrets, while `mcp-reverse-proxy.json` enforces per-server OAuth 2.1 audience (`aud`) binding with PKCE and ≤ 15-minute (`900`s) token TTLs.

---

### Human-in-the-Loop & Destructive-Action Guardrails

**11. How do you guarantee human-in-the-loop approval on high-risk actions?**  
(a) Codex `allowed_approvals_reviewers = ["user"]` closes the `auto_review` gap; (b) Claude Code `permissions.ask` gates `git push *` and `gh pr merge *`; (c) `hook.mjs` enforces `alwaysHumanPatterns` with optional out-of-band `APPROVAL_WEBHOOK_URL` escalation (4-hour unattended timeout); and (d) `owasp-pr-security-review` and `sliced-migration-verifier` require named human sign-off tables before suppressing findings or promoting legacy slices.

**12. What happens if a guardrail policy file is malformed, corrupted, or crashes at runtime?**  
Fail-closed by design. `plugins/core-engineering/hooks/scripts/hook.mjs` wraps all loading, JSON parsing, and regex evaluation in `try/catch`; any error in `enforce` mode blocks tool execution (exit `2` for Claude Code; JSON `permissionDecision: "deny"` for Codex CLI).

**13. Can a developer weaken repository-committed guardrail policies locally?**  
No. `hook.mjs` enforces **tighten-only** policy precedence: repository `.guardrail/policy.json` can escalate local `shadow` mode to `enforce` and add deny rules, but local overrides can never downgrade `enforce` to `shadow` or remove built-in deny rules.

**14. How do you prevent agents from weakening linters, coverage thresholds, or git hooks to pass tests?**  
`protect-configs.sh` (`PreToolUse`) blocks edits to `.eslintrc*`, `eslint.config.*`, `tsconfig.json`, `ruff.toml`, `pyproject.toml` lint/coverage sections, `.prettierrc*`, `vitest.config.*`, `jest.config.*`, and `biome.json` (exit `2`) unless a human explicitly sets `ALLOW_CONFIG_EDIT=1`. `hook.mjs` blocks `git commit --no-verify` and `git push --force`.

**15. How do you enforce least privilege for review and investigation subagents?**  
True source-level enforcement, not prompt-only guidance: `security-reviewer.md`, `incident-explorer.md`, and `legacy-cartographer.md` declare `tools: Read, Grep, Glob` only (no `Write`, `Edit`, or `Bash`), and Codex `reviewer.toml` / `explorer.toml` set `sandbox_mode = "read-only"`.

---

### Adversarial Testing, Supply Chain & AIBOM

**16. How do you defend against MCP tool rug pulls and metadata poisoning?**  
`security/mcp-pinning/pin-schemas.mjs` computes SHA-256 hashes over the complete canonical tool object (`name`, `description`, `inputSchema`, `outputSchema`, and `annotations`). `verify-pin.mjs` fails closed (exit `2`) if any hash changes, any annotation flips (`readOnlyHint: true -> false`), or any unapproved tool appears.

**17. How do you detect hidden Unicode, HTML comments, or split-payload injections across multiple MCP tools?**  
`pin-schemas.mjs` scans the **combined** tool catalog across all configured servers for zero-width/bidi/tag Unicode characters, `<IMPORTANT>`/`<!-- -->` tags, cross-server tool shadowing, and multi-tool split-payload exfiltration chains.

**18. What is your adversarial prompt-injection testing cadence?**  
Continuous on every pull request via `.github/workflows/security-gate.yml`, plus mandatory re-verification via `node security/adversarial-probes/run-probes.mjs --model-version <id> --prompt-hash <sha256>` before onboarding any new plugin version or after **any** LLM model upgrade (satisfying OWASP AISVS Appendix C 2026 & NIST AI 600-1 MEASURE).

**19. Do you provide an AI Bill of Materials (AIBOM)?**  
Yes. `scripts/generate-aibom.mjs` generates a deterministic CycloneDX 1.6 JSON artifact (`security/aibom.json`) and readable inventory (`security/AIBOM.md`) covering every skill, subagent, lifecycle hook, MCP server, and runtime dependency with SHA-256 hashes. CI fails on any uncommitted AIBOM drift.

**20. What third-party runtime dependencies are shipped in the plugin?**  
Zero third-party `npm` runtime dependencies (no `dependencies` or `devDependencies` declared in `package.json`). All tooling uses Node.js 18+ built-in modules, Bash, and system `jq` (with GNU `timeout`/`gtimeout` or `python3` fallback for command timeouts in `verify-tests-on-stop.sh`).

**21. Are all skills and hooks inspectable before internal approval?**  
Yes. 100% plaintext Markdown, JSON, TOML, JavaScript, and Bash—zero minified bundles, zero obfuscated payloads, and zero compiled binaries.

---

### Enterprise Governance, Audit, Decommissioning & SLA

**22. How are policies deployed and locked across developer fleets?**  
`scripts/render-client-policies.mjs` renders tailored macOS (`/Library/Application Support/ClaudeCode/`), Linux (`/etc/claude-code/`), and Codex (`/etc/codex/requirements.toml`) files for rollout via Jamf Pro, Kandji, Intune, or Ansible with `root`-owned `0644` permissions.

**23. How are agent actions audited for SOC 2 / ISO 27001 / FINRA / SOX reviews?**  
Claude Code exports structured tool-call telemetry (`OTEL_LOG_TOOL_DETAILS=1`) to the customer's SIEM/OTLP collector; Codex exports via `[otel]` (`log_user_prompt = false`) and Workspace Compliance API; security reviews emit a human-signed Suppression Audit Log; and legacy migrations emit timestamped parity diff reports + domain-expert sign-off tables.

**24. What is the agent and plugin decommissioning process?**  
Because the plugin has no vendor-hosted state or persistent cloud credentials: (1) remove the private marketplace entry from `managed-settings.json` / `requirements.toml` via MDM, (2) revoke short-lived `GITHUB_MCP_TOKEN` / `SENTRY_AUTH_TOKEN` OAuth clients in the customer's IdP, (3) archive the private Git mirror, and (4) rely on `cleanupPeriodDays` (or MDM script) to purge local session transcripts.

**25. What is the security incident response SLA for plugin vulnerabilities?**  
For enterprise support subscribers: **Critical** (guardrail bypass or secret-handling defect) acknowledged within **4 hours** with hotfix patch/advisory within **24 hours**; **High** within **1 business day** / patch within **72 hours**; **Medium/Low** in the next scheduled minor release, accompanied by updated `security/aibom.json` and `run-probes.mjs` regression coverage.
