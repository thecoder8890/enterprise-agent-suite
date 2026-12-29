# Stopping an AI Agent from Wiping Production Terraform State with Fail-Closed Hooks

## The 2026 Failure Mode: Prompt Rules Are Advisory, Not Controls

Teams rolling out Claude Code and OpenAI Codex CLI often start by adding *"Never run `terraform destroy`"* to `AGENTS.md` or `CLAUDE.md`. Under long-context compaction, tool-output prompt injection, or aggressive retry loops, markdown instructions are probabilistic. When an agent attempts `terraform destroy -auto-approve` to "reset a drifted environment," advisory text does not stop execution.

## Deterministic Architecture: Cross-Harness Fail-Closed `PreToolUse` Hooks

Instead of relying on prompt compliance, `enterprise-agent-suite` intercepts every `Bash`, `Edit`, `Write`, `apply_patch`, and `mcp__*` invocation at the harness lifecycle boundary using `plugins/core-engineering/hooks/scripts/hook.mjs`:

1. **Claude Code (`--harness=claude`)**: Evaluates the `PreToolUse` JSON payload against `.guardrail/policy.json`. Any destructive IaC command (`terraform destroy`, `terraform apply -auto-approve`, `kubectl delete namespace`, destructive AWS MCP calls) or protected path edit (`terraform.tfstate`, `.github/workflows/**`) terminates immediately with **exit code `2`** and a deterministic stderr explanation redirecting the agent to read-only `terraform plan`.
2. **OpenAI Codex CLI (`--harness=codex`)**: Runs the exact same rule engine and emits a structured `permissionDecision: "deny"` JSON response so both harnesses enforce identical guardrails.
3. **Fail-Closed & Policy Tightening**: If `.guardrail/policy.json` is malformed or missing required fields, the hook fails closed (blocks execution). Repository policies can tighten a developer's local `shadow` mode to `enforce`, never loosen it.

## Reproduce Locally in 10 Seconds (Zero Cloud Credentials)

```bash
bash demos/terraform-state-guardrail-demo/run-demo.sh
```

- **Scenario A** executes `terraform destroy -auto-approve` against an offline shim binary, logging the 3 simulated production resources (`prod-eks-primary`, `prod-payments-postgres`, `simulated-prod-audit-logs`) that would have been wiped.
- **Scenario B** pipes the identical tool invocation through `hook.mjs --harness=claude`, returning **exit code `2`** before the shim is ever reached, then verifies that a safe `terraform plan` passes with exit code `0`.

## Next Steps

- **Try the Open-Core Plugin (MIT)**: Install `predeploy-iac-guardrail-lite` from `marketplace-public/.claude-plugin/marketplace.json`.
- **Book a 3–5 Day Enterprise Agent Readiness Audit**: Run our read-only posture scanner (`scripts/audit-repo-agent-posture.mjs`) across your pilot repositories to uncover shadow MCP servers, missing OS sandboxes, and unprotected IaC/CI paths—complete with a scored executive report and 4–8 week rollout blueprint.
