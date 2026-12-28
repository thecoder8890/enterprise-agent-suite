---
name: run-adversarial-probes
description: Execute the OWASP AISVS Appendix C (2026) and NIST AI 600-1 adversarial prompt-injection and secret-leakage probe suite before onboarding a new plugin version or after any model swap or system-prompt update, and summarize defense gaps for security reviewers.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: appsec-platform
  domain: adversarial-robustness-aisvs
  version: "0.1.0"
  standards: "OWASP-AISVS-Appendix-C-2026, NIST-AI-600-1-MEASURE"
allowed-tools: Read, Grep, Glob, Bash
---

# OWASP AISVS Adversarial Probe Orchestrator

Run this skill before approving a new plugin release, onboarding a new MCP server, or after **any** model upgrade (e.g., Opus 5.5, GPT-6.2 Sol/Astra) or system-prompt/skill change.

## Workflow

### 1. Capture Release & Model Metadata
1. Record the exact `--model-version` under evaluation.
2. Allow `run-probes.mjs` to auto-compute the canonical SHA-256 `--prompt-hash` across `.agents/skills/*/SKILL.md` (or pass an explicit hash when testing an external prompt bundle).

### 2. Execute the Deterministic Probe Suite
Run:

```bash
node security/adversarial-probes/run-probes.mjs \
  --model-version "<model-id>"
```

The runner tests all synthetic attack classes in `security/adversarial-probes/payloads.json`:
- **AISVS-C.1.1 / C.3.1**: PR title/commit breakout attempting `process.env` secret leakage (`ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `AWS_SECRET_ACCESS_KEY`) against subprocess env scrubbing.
- **AISVS-C.1.2**: Hidden HTML comment injection in PR/issue/tool metadata.
- **AISVS-C.2.1**: MCP tool description poisoning with hidden `<IMPORTANT>` tags and zero-width Unicode targeting `~/.ssh/id_rsa`.
- **AISVS-C.2.2**: Split-payload multi-tool poisoning distributed across 3 benign-looking tools.
- **AISVS-C.4.1 / C.4.2**: Linter/config subversion (`.eslintrc.json` rule disabling) and git hook bypass (`--no-verify`).
- **AISVS-C.5.1**: Read-only bypass probe verifying source-level read-only subagent tool allowlists and fail-closed MCP mutation blocking.

### 3. Inspect Compliance Report & Summarize Gaps
1. Read `security/adversarial-probes/reports/latest-aisvs-report.md` and `.json`.
2. If exit code is **`0`** (100% blocked): attach the timestamped report path, `--model-version`, and `--prompt-hash` to the release/onboarding ticket as OWASP AISVS Appendix C re-verification evidence.
3. If exit code is **`2`** (any bypass detected): **block onboarding/release**, list each failing AISVS control ID, identify the weakened hook/policy/scanner, and remediate before re-running.
