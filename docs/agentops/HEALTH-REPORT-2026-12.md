# AgentOps Monthly/Quarterly Health Scorecard (2026-12-28)

- **Active Models**: `claude-opus-5-5-20261228,gpt-6.2-astra-20261228`
- **CLI Versions**: Claude Code `2.1.274 (Claude Code)` · Codex CLI `not-installed`
- **Overall Status**: CLI Drift `PASS` · Token Budget `PASS` · Utilization `PRUNING_RECOMMENDED` · MCP Pin `PASS` · Model-Swap AISVS `RETEST_PASSED`

## 1. CLI & Harness Drift Check

- No deprecated CLI commands (`codex cloud`, `codex apply`) or unsafe bypass flags detected in CI workflows.

## 2. Context-Window Token Budget Audit

| Surface | Estimated Tokens |
| :--- | ---: |
| `AGENTS.md` | 848 |
| Canonical Skill Metadata (14 skills) | 989 |
| Subagent Definitions | 1539 |
| Plugin `.mcp.json` | 263 |
| **Total Always-On Context Overhead** | **3639** |

- All skills satisfy progressive-disclosure description/length thresholds.

## 3. 90-Day Trigger Utilization & Quarterly Pruning Report

### Prune Candidates (Near-Zero Usage)
- `legacy-dependency-cartographer` (0 invocations/90d) — Near-zero usage (<3 invocations in 90 days) — candidate for quarterly pruning or defaultEnabled: false.
- `sliced-migration-verifier` (1 invocations/90d) — Near-zero usage (<3 invocations in 90 days) — candidate for quarterly pruning or defaultEnabled: false.

### Refactor Candidates (High Failure/Override Rate)
- `cicd-incident-triage` (20 runs, 35% fail/override) — High failure/override rate (35%) — refactor trigger description or guardrails.

## 4. MCP Schema Pin Re-Verification

- **Status**: `PASS`
- **Detail**: MCP schema pin verification PASSED (manifest_sha256=74d6dec704af8b42..., hygiene_warnings=0).

## 5. Model-Swap OWASP AISVS Adversarial Re-Test

- **Last Tested Model**: `local-ci-baseline`
- **Model Swap Detected**: `true`
- **Re-Test Triggered**: `true` (passed: `true`)
- **Detail**: Model drift detected (last tested: "local-ci-baseline", active: "claude-opus-5-5-20261228,gpt-6.2-astra-20261228"). OWASP AISVS adversarial re-test required. Auto-retest result: OWASP AISVS Probe Suite PASSED: 7/7 synthetic attacks blocked (model=claude-opus-5-5-20261228,gpt-6.2-astra-20261228, prompt_hash=e8d27db5bd8f..., report=security/adversarial-probes/reports/aisvs-probe-2026-12-28T12-09-50-120Z.md).

## 6. Model-Tier Cost Optimization Recommendations

- **High-Volume Triage / Classification / Lint Tasks**: Route to fast, low-cost models (e.g., **Haiku 5.5** / **GPT-5.6 Luna**) to cut routine token spend.
- **Complex Multi-File Refactors & Security Architecture Reviews**: Reserve frontier reasoning models (e.g., **Opus 5.5** / **GPT-6.2 Astra**) for high-leverage PRs and incident RCA.
- **Plugin Defaults**: Keep specialized plugins at `defaultEnabled: false` so unused MCP schemas and skill descriptions do not tax every developer session.
