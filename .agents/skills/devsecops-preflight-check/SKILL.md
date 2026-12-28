---
name: devsecops-preflight-check
description: Run pre-commit DevSecOps checks for secrets, policy compliance, and unmodified guardrail configs before finishing engineering changes.
license: Apache-2.0
compatibility: Claude Code v2.1.277+, OpenAI Codex CLI v0.176.0+
metadata:
  owner: platform-engineering
  domain: devsecops
  version: "0.1.0"
allowed-tools: Read Grep Glob Bash
---

# DevSecOps Preflight Check

Use this skill before completing any code, infrastructure, or configuration change to verify security and governance invariants.

## Checklist

1. **Secrets hygiene**: Scan modified files for hardcoded API keys, tokens, passwords, private keys, or connection strings.
2. **Guardrail integrity**: Confirm no linter, formatter, security scanner, or test configuration was weakened or disabled to make checks pass.
3. **Hook compliance**: Ensure git hooks remain enabled and no command uses `--no-verify`.
4. **Validation gate**: Run `npm run sync && npm run validate:all` and confirm exit code `0`.
