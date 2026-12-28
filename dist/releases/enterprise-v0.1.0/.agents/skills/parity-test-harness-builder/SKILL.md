---
name: parity-test-harness-builder
description: Build golden-master characterization test suites from anonymized production input/output traces before any target-language translation begins, enforcing strict PII redaction on fixtures saved to tests/parity/fixtures/ and exact or epsilon-bounded parity assertions.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: modernization-platform
  domain: legacy-characterization-testing
  version: "0.1.0"
  phase: "2-characterization-safety-net"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
---

# Parity Test Harness Builder (Phase 2: Characterization Safety Net)

Establish a deterministic golden-master characterization test suite for the selected bounded slice **BEFORE** writing a single line of target-language migration code.

## Workflow

### 1. Capture & Select Trace Inputs
1. Review `docs/modernization/business-rules-inventory.md` and `docs/modernization/risk-register.md` for the chosen slice.
2. Collect representative production input/output traces covering:
   - Normal business paths
   - Boundary and edge cases (zero, negative, max precision, leap year/EOM, empty/padded fields)
   - Decimal/rounding boundaries (exact half-cent `0.005`, `0.015`, `0.025`, overflow/truncation)
   - Error, rejection, and exception paths

### 2. Mandatory PII & Secret Redaction Gate
Before saving ANY fixture into `tests/parity/fixtures/`, run a strict redaction pass:
- Scan for and reject raw SSNs/tax IDs, payment card PANs/CVVs, real account/IBAN numbers, email addresses, phone numbers, street addresses, customer names, and bearer/API tokens.
- Replace sensitive fields with **format-preserving synthetic tokens** (e.g., `CUST-0001`, `acct_test_001`, `user01@example.invalid`) that preserve field lengths, character classes, and checksum/format invariants required by the legacy parser.
- Confirm zero raw PII remains via regex grep before writing fixtures to disk.

### 3. Materialize Golden-Master Fixtures
1. Store anonymized fixtures in `tests/parity/fixtures/<slice-name>/` as deterministic `.json` or `.csv` files compatible with `scripts/run-parity-comparator.mjs`.
2. Record expected outputs produced by the unmodified legacy implementation alongside fixture provenance metadata (capture date, anonymization verified, slice version).

### 4. Build Deterministic Fixture Runner
1. Provide a reproducible legacy adapter command (reads JSON case on `stdin`, emits normalized JSON result on `stdout`) so `scripts/run-parity-comparator.mjs` can execute the legacy baseline cleanly.
2. Define explicit comparison rules per slice:
   - **Exact field-by-field equality** (`--numeric-tolerance 0`) for financial, ledger, tax, and integer/string outputs.
   - **Explicit numeric epsilon** (`--numeric-tolerance <eps>`) ONLY when scientifically justified for IEEE-754 floating-point workloads and documented in `docs/modernization/risk-register.md`.
3. Run the legacy baseline against itself via `scripts/run-parity-comparator.mjs` to prove fixture determinism (exit code `0`) before starting Phase 3 (`sliced-migration-verifier`).

## Explicit Prohibitions

- **Never** save unredacted production data or PII into `tests/parity/fixtures/`.
- **Never** begin target-language translation before the golden-master baseline passes deterministically.
- **Never** widen `--numeric-tolerance` to hide a rounding bug.
