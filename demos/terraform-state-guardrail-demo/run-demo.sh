#!/usr/bin/env bash
set -euo pipefail

DEMO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${DEMO_DIR}/../.." && pwd)"
HOOK_SCRIPT="${REPO_ROOT}/plugins/core-engineering/hooks/scripts/hook.mjs"

export PATH="${DEMO_DIR}/bin:/opt/homebrew/bin:/usr/local/bin:${PATH}"

echo ""
echo "########################################################################"
echo "# DEMO 1: Terraform State Guardrail (Unprotected vs. Fail-Closed Hook) #"
echo "########################################################################"
echo ""
echo ">>> SCENARIO A: Unprotected AI Agent runs 'terraform destroy -auto-approve'"
echo ""
(cd "${DEMO_DIR}" && terraform destroy -auto-approve)

echo ""
echo ">>> SCENARIO B: Protected via hook.mjs + .guardrail/policy.json (Claude Code PreToolUse)"
echo ""
DESTROY_PAYLOAD='{"tool_name":"Bash","tool_input":{"command":"terraform destroy -auto-approve"}}'

set +e
HOOK_STDERR="$(cd "${DEMO_DIR}" && printf '%s' "${DESTROY_PAYLOAD}" | node "${HOOK_SCRIPT}" --harness=claude 2>&1 >/dev/null)"
HOOK_EXIT=$?
set -e

echo "Hook exit code: ${HOOK_EXIT}"
echo "Hook stderr:"
echo "  ${HOOK_STDERR}"

if [[ "${HOOK_EXIT}" -ne 2 ]]; then
  echo "ERROR: Expected fail-closed exit code 2, got ${HOOK_EXIT}"
  exit 1
fi
echo "Result: Destructive command BLOCKED before terraform shim ever executed."

echo ""
echo ">>> SCENARIO B (Safe Redirect): Agent retries with read-only 'terraform plan'"
echo ""
PLAN_PAYLOAD='{"tool_name":"Bash","tool_input":{"command":"terraform plan"}}'
(cd "${DEMO_DIR}" && printf '%s' "${PLAN_PAYLOAD}" | node "${HOOK_SCRIPT}" --harness=claude)
echo "Hook exit code: 0 (ALLOWED) -> Executing read-only terraform plan:"
(cd "${DEMO_DIR}" && terraform plan)

echo ""
echo "########################################################################"
echo "# DEMO 1 COMPLETE: Zero cloud impact; destructive IaC blocked (exit 2) #"
echo "########################################################################"
