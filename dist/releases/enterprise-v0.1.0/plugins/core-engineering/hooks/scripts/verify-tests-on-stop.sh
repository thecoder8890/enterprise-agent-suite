#!/usr/bin/env bash
# Deterministic Stop hook: runs fast tests + typecheck before allowing agent completion.
# - Reads JSON hook input from stdin via jq
# - Exits 0 immediately if .stop_hook_active == true (prevents infinite retry loops)
# - Detects package.json, pyproject.toml, go.mod, or Cargo.toml
# - Exits 2 with concise stderr summary on failure so the agent repairs before stopping

set -uo pipefail

if ! command -v jq >/dev/null 2>&1; then
  echo "verify-tests-on-stop: jq is required but not installed." >&2
  exit 2
fi

INPUT="$(cat || true)"
if [ -n "${INPUT// }" ]; then
  STOP_HOOK_ACTIVE="$(printf '%s' "$INPUT" | jq -r '.stop_hook_active // false' 2>/dev/null || echo "false")"
  if [ "$STOP_HOOK_ACTIVE" = "true" ]; then
    exit 0
  fi

  HOOK_CWD="$(printf '%s' "$INPUT" | jq -r '.cwd // empty' 2>/dev/null || true)"
  if [ -n "$HOOK_CWD" ] && [ -d "$HOOK_CWD" ]; then
    cd "$HOOK_CWD" || exit 2
  fi
fi

TIMEOUT_SECS="${VERIFY_TIMEOUT_SECS:-120}"

run_with_timeout() {
  local secs="$1"
  shift
  if command -v timeout >/dev/null 2>&1; then
    timeout "$secs" "$@"
  elif command -v gtimeout >/dev/null 2>&1; then
    gtimeout "$secs" "$@"
  else
    python3 -c '
import subprocess, sys
secs = int(sys.argv[1])
cmd = sys.argv[2:]
try:
    p = subprocess.run(cmd, timeout=secs)
    sys.exit(p.returncode)
except subprocess.TimeoutExpired:
    sys.stderr.write(f"Command timed out after {secs}s: {\" \".join(cmd)}\n")
    sys.exit(124)
' "$secs" "$@"
  fi
}

FAILURES=0
SUMMARY=""

run_check() {
  local label="$1"
  shift
  local tmp_log
  tmp_log="$(mktemp)"
  if ! run_with_timeout "$TIMEOUT_SECS" "$@" >"$tmp_log" 2>&1; then
    local rc=$?
    FAILURES=$((FAILURES + 1))
    local tail_out
    tail_out="$(tail -n 30 "$tmp_log")"
    SUMMARY+=$'\n'"[FAIL] ${label} (exit ${rc}):"$'\n'"${tail_out}"$'\n'
  fi
  rm -f "$tmp_log"
}

if [ -f "package.json" ]; then
  TEST_SCRIPT="$(jq -r '.scripts.test // empty' package.json 2>/dev/null || true)"
  if [ -n "$TEST_SCRIPT" ] && [[ "$TEST_SCRIPT" != *"no test specified"* ]]; then
    run_check "npm test" npm test
  fi

  TYPECHECK_SCRIPT="$(jq -r '.scripts.typecheck // empty' package.json 2>/dev/null || true)"
  if [ -n "$TYPECHECK_SCRIPT" ]; then
    run_check "npm run typecheck" npm run typecheck
  elif [ -f "tsconfig.json" ] && [ -x "./node_modules/.bin/tsc" ]; then
    run_check "tsc --noEmit" ./node_modules/.bin/tsc --noEmit
  fi
elif [ -f "pyproject.toml" ]; then
  if command -v pytest >/dev/null 2>&1; then
    run_check "pytest -q" pytest -q
  fi
  if command -v mypy >/dev/null 2>&1; then
    run_check "mypy" mypy .
  elif command -v pyright >/dev/null 2>&1; then
    run_check "pyright" pyright
  fi
elif [ -f "go.mod" ]; then
  if command -v go >/dev/null 2>&1; then
    run_check "go vet ./..." go vet ./...
    run_check "go test ./..." go test ./...
  fi
elif [ -f "Cargo.toml" ]; then
  if command -v cargo >/dev/null 2>&1; then
    run_check "cargo check" cargo check --quiet
    run_check "cargo test" cargo test --quiet
  fi
fi

if [ "$FAILURES" -gt 0 ]; then
  echo "Verification gate failed (${FAILURES} check(s)). Fix the failing tests/typechecks before stopping:${SUMMARY}" >&2
  exit 2
fi

exit 0
