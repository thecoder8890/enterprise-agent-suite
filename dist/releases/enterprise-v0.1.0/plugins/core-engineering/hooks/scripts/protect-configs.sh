#!/usr/bin/env bash
# PreToolUse hook for Edit / Write / apply_patch tools.
# Blocks modifications to linter, formatter, typechecker, and test configs
# unless ALLOW_CONFIG_EDIT=1 is explicitly approved.

set -uo pipefail

if [ "${ALLOW_CONFIG_EDIT:-0}" = "1" ]; then
  exit 0
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "protect-configs: jq is required but not installed." >&2
  exit 2
fi

INPUT="$(cat || true)"
if [ -z "${INPUT// }" ]; then
  exit 0
fi

TOOL_NAME="$(printf '%s' "$INPUT" | jq -r '.tool_name // .tool // empty' 2>/dev/null || true)"
case "$TOOL_NAME" in
  ""|Edit|Write|MultiEdit|apply_patch|edit_file|write_file) ;;
  *) exit 0 ;;
esac

# Collect candidate file paths from standard Edit/Write/apply_patch payload fields.
PATHS=()
PRIMARY_PATH="$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // .tool_input.path // .tool_input.target_file // empty' 2>/dev/null || true)"
if [ -n "$PRIMARY_PATH" ]; then
  PATHS+=("$PRIMARY_PATH")
fi

PATCH_TEXT="$(printf '%s' "$INPUT" | jq -r '.tool_input.patch // .tool_input.input // empty' 2>/dev/null || true)"
if [ -n "$PATCH_TEXT" ]; then
  while IFS= read -r p; do
    [ -n "$p" ] && PATHS+=("$p")
  done < <(printf '%s\n' "$PATCH_TEXT" | sed -nE 's/^\*\*\* (Update|Add|Delete) File: (.+)$/\2/p; s/^\+\+\+ b\/(.+)$/\1/p')
fi

PAYLOAD_CONTENT="$(printf '%s' "$INPUT" | jq -r '[.tool_input.old_string, .tool_input.new_string, .tool_input.content, .tool_input.patch] | map(select(. != null)) | join("\n")' 2>/dev/null || true)"

is_pyproject_lint_or_coverage() {
  local text="$1"
  if [ -z "${text// }" ]; then
    # No diff text supplied: fail closed on pyproject.toml modifications.
    return 0
  fi
  if printf '%s' "$text" | grep -Eiq '(\[tool\.(ruff|pytest|coverage|mypy|flake8|black|isort|pylint|bandit|pyright)\b|fail_under|cov-fail-under|addopts)'; then
    return 0
  fi
  return 1
}

block_edit() {
  local target="$1"
  cat >&2 <<EOF
BLOCKED: Modification to protected config file "${target}" is prohibited.
Fix the production or test code instead of weakening linter, formatter, typechecker, or test/coverage configs.
If a human explicitly approves a config change, re-run with ALLOW_CONFIG_EDIT=1.
EOF
  exit 2
}

for raw_path in "${PATHS[@]}"; do
  base="$(basename "$raw_path")"
  case "$base" in
    .eslintrc|.eslintrc.*|eslint.config.*|tsconfig.json|ruff.toml|.prettierrc|.prettierrc.*|vitest.config.*|jest.config.*|biome.json)
      block_edit "$raw_path"
      ;;
    pyproject.toml)
      if is_pyproject_lint_or_coverage "$PAYLOAD_CONTENT"; then
        block_edit "$raw_path (lint/coverage section)"
      fi
      ;;
  esac
done

exit 0
