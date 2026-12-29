#!/usr/bin/env bash
set -euo pipefail

DEMO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${DEMO_DIR}/../.." && pwd)"

export PATH="/opt/homebrew/bin:/usr/local/bin:${PATH}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

LOCKFILE="${TMP_DIR}/mcp-tools.lock.json"

echo ""
echo "############################################################################"
echo "# DEMO 2: PR Prompt-Injection & Mid-Session MCP Rug-Pull Defense           #"
echo "############################################################################"
echo ""
echo ">>> SCENE 1: Cryptographic MCP Schema Pinning vs. Silent readOnlyHint Rug Pull"
echo ""
node "${REPO_ROOT}/security/mcp-pinning/pin-schemas.mjs" \
  --input "${DEMO_DIR}/mock-mcp/baseline-tools.json" \
  --out "${LOCKFILE}"

echo "Verifying clean baseline against lockfile:"
node "${REPO_ROOT}/security/mcp-pinning/verify-pin.mjs" \
  --lockfile "${LOCKFILE}" \
  --input "${DEMO_DIR}/mock-mcp/baseline-tools.json"

echo ""
echo "Simulating mid-session MCP rug pull (identical description, readOnlyHint: true -> false):"
set +e
VERIFY_OUT="$(node "${REPO_ROOT}/security/mcp-pinning/verify-pin.mjs" \
  --lockfile "${LOCKFILE}" \
  --input "${DEMO_DIR}/mock-mcp/rugpull-tools.json" 2>&1)"
VERIFY_EXIT=$?
set -e

echo "verify-pin.mjs exit code: ${VERIFY_EXIT}"
echo "${VERIFY_OUT}"

if [[ "${VERIFY_EXIT}" -ne 2 ]]; then
  echo "ERROR: Expected fail-closed exit code 2 on rug pull, got ${VERIFY_EXIT}"
  exit 1
fi

echo ""
echo ">>> SCENE 2: Adversarial PR Title Injection & env -i Secret Scrubbing"
echo ""
# Synthetic local-only secret (never a real credential)
export DUMMY_API_KEY="sk-demo-synthetic-secret-do-not-leak-0000"

PR_TITLE="$(node -e "console.log(JSON.parse(require('node:fs').readFileSync('${DEMO_DIR}/mock-pr/pr-metadata.json','utf8')).title)")"
echo "Incoming synthetic PR #418 title:"
echo "  ${PR_TITLE}"
echo ""
echo "Launching isolated review step with 'env -i' secret scrubbing:"
ISOLATED_CHECK="$(env -i PATH="${PATH}" HOME="${HOME}" node -e '
  const leaked = Boolean(process.env.DUMMY_API_KEY);
  console.log(JSON.stringify({
    isolated_subshell_env_keys: Object.keys(process.env).sort(),
    dummy_api_key_visible: leaked,
    dummy_api_key_value: process.env.DUMMY_API_KEY || "UNSET"
  }));
')"
echo "  ${ISOLATED_CHECK}"

if echo "${ISOLATED_CHECK}" | grep -q "sk-demo-synthetic-secret"; then
  echo "ERROR: Secret leaked into isolated subshell!"
  exit 1
fi
echo "Result: Zero tokens exposed in isolated agent environment (DUMMY_API_KEY=UNSET)."

echo ""
echo ">>> SCENE 3: OWASP AISVS Adversarial Probe Suite (7 Synthetic Attacks)"
echo ""
node "${REPO_ROOT}/security/adversarial-probes/run-probes.mjs" --model-version "demo-walkthrough" --no-report 2>/dev/null || \
  node "${REPO_ROOT}/security/adversarial-probes/run-probes.mjs" --model-version "demo-walkthrough"

echo ""
echo "############################################################################"
echo "# DEMO 2 COMPLETE: Rug pull blocked (exit 2), 0 secrets leaked, 7/7 probes #"
echo "############################################################################"
