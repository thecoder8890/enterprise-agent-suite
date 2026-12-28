---
name: verification-gated-tdd
description: Enforce closed-loop Red-Green-Refactor TDD with >=90% line/branch coverage on new and modified code, Playwright MCP / kane-cli NDJSON UI verification, ephemeral DB integration tests (Encore or Dockerized Postgres), and strict config-protection guardrails.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: platform-engineering
  domain: tdd-verification
  version: "0.1.0"
  coverage_floor: "90%"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
---

# Verification-Gated Test Suite Generator (TDD)

Execute a strict closed-loop **Red → Green → Refactor** workflow backed by deterministic `PreToolUse` and `Stop` hooks. Never report completion until automated tests, typechecks, and coverage gates pass.

## Workflow

### 1. Red — Write a Failing Test First
1. Before writing or modifying production code, create or update a focused unit or integration test that reproduces the exact requirement or bug.
2. Run the project's test runner scoped to the new test and **capture the failing assertion output as evidence** (exact assertion diff or stack trace).
3. Verify the test fails for the intended behavioral reason—not a syntax, import, or setup error.

### 2. Green — Implement Minimal Production Code
1. Write the smallest, cleanest production change required to make the failing test pass.
2. Re-run the targeted test and then the full fast test + typecheck suite (`npm test`, `pytest`, `go test ./...`, or `cargo test`).

### 3. Refactor & Enforce >= 90% Coverage
1. Refactor for clarity while keeping all tests green.
2. Run coverage scoped to modified and newly added files (e.g., `vitest --coverage`, `jest --coverage`, `pytest --cov`, `go test -coverprofile`, or `cargo llvm-cov`).
3. Confirm **>= 90% line and branch coverage** on every modified or new source file. Add missing edge-case, error-path, and boundary tests until the threshold is met.

### 4. UI & End-to-End Web Flow Verification
When changes affect browser UI, routing, forms, or visual state:
- Use **Playwright MCP** for interactive browser verification, or invoke **`kane-cli run --agent`** to execute headless verification and emit structured NDJSON events.
- Parse the NDJSON stream for step-level pass/fail evidence and honor exit codes strictly:
  - `0` — Pass (all assertions and flows succeeded)
  - `1` — Fail (functional or assertion failure; repair production code and re-run)
  - `2` — Setup error (environment, fixture, or selector/bootstrap issue; fix test harness setup before retrying)
  - `3` — Timeout (slow render, deadlock, or hung network call; diagnose and fix root cause)

### 5. Ephemeral Database Integration Tests
For backend repositories using **Encore** or **Dockerized Postgres**:
- Run tests against isolated ephemeral database instances (e.g., `encore test ./...` or a disposable Testcontainers / `docker compose` Postgres instance with migrations applied per test run).
- Do **not** replace SQL queries, transactions, constraints, or migrations with hand-rolled in-memory mocks. Verify real schema constraints, rollback behavior, and query plans against the ephemeral DB.

## Explicit Prohibitions (Non-Negotiable)

- **Never weaken assertions** (e.g., replacing exact equality with `toBeTruthy()` or deleting failing `expect` calls) to force a green build.
- **Never skip or quarantine tests** (`it.skip`, `test.skip`, `xit`, `@pytest.mark.skip`, `t.Skip`, `#[ignore]`).
- **Never lower coverage thresholds** in test or CI configs.
- **Never edit linter, formatter, typechecker, or test runner configs** (`.eslintrc*`, `eslint.config.*`, `tsconfig.json`, `ruff.toml`, `pyproject.toml` lint/coverage sections, `.prettierrc*`, `vitest.config.*`, `jest.config.*`, `biome.json`). The `protect-configs.sh` hook blocks these edits; fix the underlying code instead.
