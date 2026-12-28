---
name: sliced-migration-verifier
description: Migrate one bounded legacy module at a time and verify 100% behavioral equivalence against golden-master fixtures using scripts/run-parity-comparator.mjs, blocking slice promotion on any output divergence, latency regression, or missing human domain-expert sign-off.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: modernization-platform
  domain: legacy-sliced-migration
  version: "0.1.0"
  phase: "3-parallel-run-verified-slice"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
---

# Sliced Migration Verifier (Phase 3: Parallel-Run Verified Slice)

Migrate **ONE bounded module/slice at a time** (e.g., COBOL → Java/Python/Rust, or legacy framework upgrade) under continuous parallel-run equivalence verification. Never attempt big-bang full-repository translation.

## Prerequisites (Fail Closed If Missing)

1. `docs/modernization/dependency-graph.mmd`, `business-rules-inventory.md`, and `risk-register.md` exist for the target slice (Phase 1).
2. PII-redacted golden-master fixtures exist in `tests/parity/fixtures/<slice-name>/` with a passing legacy baseline (Phase 2).

## Workflow

### 1. Implement the Modernized Slice
1. Implement ONLY the single bounded slice in the target language/framework, preserving exact business rules, decimal/rounding semantics (`BigDecimal` / `Decimal` / fixed-point rather than binary float for money), and encoding/collation rules documented in `docs/modernization/risk-register.md`.
2. Expose a thin CLI adapter matching the legacy adapter's JSON stdin/stdout contract for parallel-run comparison.

### 2. Run Side-by-Side Parity Verification
Invoke `scripts/run-parity-comparator.mjs` against all golden-master fixtures:

```bash
node scripts/run-parity-comparator.mjs \
  --legacy-cmd "<legacy-runner-cmd>" \
  --modern-cmd "<modern-runner-cmd>" \
  --fixtures-dir "tests/parity/fixtures/<slice-name>" \
  --numeric-tolerance 0
```

- **Exit `0`**: 100% behavioral parity across all fixtures and within latency thresholds.
- **Exit `2`**: Parity divergence, runtime error, or latency violation—inspect the JSON + Markdown diff report, diagnose root cause, fix the modernized slice, and re-run until exit `0`.

### 3. Promotion Blockers (Non-Negotiable)
Block slice promotion if ANY of the following holds:
- Any output field diverges from the legacy golden master.
- Execution latency exceeds the slice's SLA threshold (`--max-latency-ms`).
- Edge-case or error-path coverage from `business-rules-inventory.md` is incomplete.
- Open questions in `business-rules-inventory.md` remain unresolved.

### 4. Mandatory Human Domain-Expert Sign-Off Checklist
Include and require completion of this checklist before merging or routing shadow/production traffic to the modernized slice:

| Gate | Status | Verifier (Full Name) | Date (YYYY-MM-DD) | Evidence / Notes |
| :--- | :--- | :--- | :--- | :--- |
| 100% Parity Comparator Pass (Exit 0) | _Pending_ | _Required_ | _YYYY-MM-DD_ | _Attach JSON/MD diff report_ |
| Rounding & Encoding Semantics Verified | _Pending_ | _Required_ | _YYYY-MM-DD_ | _Confirmed against risk-register.md_ |
| Latency & Memory SLA Met | _Pending_ | _Required_ | _YYYY-MM-DD_ | _p95/max latency vs legacy_ |
| Shadow / Dual-Run Rollback Tested | _Pending_ | _Required_ | _YYYY-MM-DD_ | _Feature flag / traffic switchback_ |
