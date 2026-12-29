---
name: cobol-java-slice-factory
description: Execute an enterprise 6-gate COBOL-to-Java slice modernization workflow covering non-code dependency audits (JCL batch windows, DB2/VSAM locks, EBCDIC/COMP-3, downstream consumers), quantitative slice ranking, PII-redacted golden-master parity fixtures, senior COBOL domain-expert sign-off, parallel shadow execution, and per-phase compression telemetry.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: modernization-platform
  domain: enterprise-mainframe-modernization
  version: "0.1.0"
  poc_tier: "enterprise-50k-150k"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
---

# Enterprise Legacy Modernization Slice Factory (`cobol-java-slice-factory`)

Orchestrate a repeatable, fail-closed **6-gate COBOL-to-Java slice migration** designed for 3–6 month enterprise PoCs (\$50K–\$150K, 2–3 verified production slices). Explicitly eliminates the non-code failure modes behind Gartner's >70% mainframe-exit failure rate before any code translation begins.

> **Hard Policy**: Reject "big-bang" full-system rewrites. Never promote a slice without passing all 6 gates in strict order.

## Gate 1 — Non-Code Dependency Audit (Pre-Slice)

Before ranking or selecting any COBOL module, inventory every non-code coupling in `docs/modernization/non-code-dependency-audit.md`:
1. **Batch Scheduling Windows**: JCL job streams, Control-M/CA-7/cron dependencies, cut-off SLAs, restart/checkpoint semantics, and GDG (Generation Data Group) file chains.
2. **DB2 & VSAM Schema Couplings**: Shared tables, `EXCLUSIVE` vs. `ROW_WRITE` vs. `READ` lock profiles, VSAM KSDS/RRDS/ESDS record layouts, CICS/IMS transaction boundaries, and commit-scope rules.
3. **Encoding & Numeric Semantics**: EBCDIC-to-UTF-8 collation differences, packed-decimal (`COMP-3` / `PIC S9(n)V99 COMP-3`) sign nibbles, fixed-point rounding (`ROUNDED` / `HALF_UP` / `HALF_EVEN`), and `REDEFINES` overlays.
4. **Downstream Interface Contracts**: Upstream/downstream MQ queues, fixed-width flat-file feeds, CICS COMMAREA consumers, and external regulatory/partner file drops.
5. **Regulatory & Domain Sign-Off Owners**: Named business owner, compliance/audit contact, and retiring or senior COBOL SME responsible for Gate 4 sign-off.

## Gate 2 — Bounded Slice Selection (Quantitative Ranking)

1. Build or update the dependency manifest JSON (`callGraph.fanIn`, `callGraph.fanOut`, `sharedCopybooks`, `dbTableLocks`, `batchSlaCriticality`, `maintenanceCostScore`, `ebcdicComp3Fields`, `vsamFiles`, `downstreamConsumers`).
2. Run the deterministic slice scorer:
   ```bash
   node scripts/score-modernization-slices.mjs \
     --manifest <path-to-dependency-graph.json> \
     --out-md docs/modernization/slice-ranking.md \
     --out-json docs/modernization/slice-ranking.json
   ```
3. Select **only** `RECOMMENDED_FIRST_POC_SLICE` modules (lowest external coupling, highest maintenance cost, zero `TABLE_EXCLUSIVE` DB2 locks, non-critical batch SLA).
4. **Reject** any attempt to start with `DEFERRED_HIGH_RISK` core ledger or EOD settlement modules, or to bundle more than one bounded slice per promotion cycle.

## Gate 3 — Golden-Master Characterization & PII Redaction

1. Invoke `parity-test-harness-builder` to capture production-representative input/output traces for the selected slice into `tests/parity/fixtures/<slice-id>/`.
2. Verify **mandatory PII redaction** before committing or feeding fixtures to any model:
   - Zero raw SSNs, PANs/account numbers, customer names, IBANs, or production credentials.
   - Preserve exact field widths, `COMP-3` byte lengths, signed decimals, and boundary dates (month-end, leap year, fiscal close).
3. Record the legacy golden-master baseline pass and SHA-256 fixture checksums.

## Gate 4 — Human Domain Expert Checkpoint

Generate a plain-language business-rule verification sheet at `docs/modernization/slices/<slice-id>/DOMAIN-SIGNOFF.md` containing:
- Plain-English translation of every COBOL paragraph, `EVALUATE`/`IF` branch, and `COMP-3` calculation in the slice.
- Explicit edge-case table (zero/negative balances, holiday/weekend batch rollovers, truncation vs. rounding, missing DB2 rows, `REDEFINES` union variants).
- Mandatory sign-off block requiring full name, role (Senior/Retiring COBOL Specialist + Business Owner), date, and resolution of every open question before Gate 5 cutover.

## Gate 5 — Parallel Shadow Execution (100% Equivalence Gate)

1. Implement the bounded Java target slice using `BigDecimal` (explicit scale and `RoundingMode`) for all currency/packed-decimal math and deterministic UTF-8/EBCDIC adapters.
2. Run `scripts/run-parity-comparator.mjs` over the full batch/transaction trace set:
   ```bash
   node scripts/run-parity-comparator.mjs \
     --legacy-cmd "<legacy-runner-cmd>" \
     --modern-cmd "<java-slice-runner-cmd>" \
     --fixtures-dir "tests/parity/fixtures/<slice-id>" \
     --numeric-tolerance 0
   ```
3. **Fail-Closed Enforcement**: Exit code `2` blocks promotion on any behavioral divergence, rounding discrepancy, encoding mismatch, or SLA latency regression. Fix root cause and re-run until exit `0` across 100% of traces.

## Gate 6 — Per-Phase Telemetry & Cutover Plan

Record actual engineering hours per phase in `docs/modernization/slices/<slice-id>/PHASE-TELEMETRY.md` against the client's historical manual baseline to prove compression per phase:

| Phase | Client Manual Baseline (hrs) | AI-Assisted Actual (hrs) | Compression (%) | Evidence Artifact |
| :--- | ---: | ---: | ---: | :--- |
| 1. Discovery & Non-Code Audit | _Baseline_ | _Actual_ | _Delta_ | `non-code-dependency-audit.md`, `slice-ranking.json` |
| 2. Golden-Master Testing & PII Redaction | _Baseline_ | _Actual_ | _Delta_ | `tests/parity/fixtures/<slice-id>/` |
| 3. Bounded Translation (COBOL → Java) | _Baseline_ | _Actual_ | _Delta_ | Slice PR + `DOMAIN-SIGNOFF.md` |
| 4. Parallel Shadow Verification & Cutover | _Baseline_ | _Actual_ | _Delta_ | Comparator JSON/MD report (Exit 0) + rollback runbook |

Include a reversible cutover plan (shadow traffic → canary percentage → full cutover with instant JCL/routing switchback) and verify compliance with the client's Zero Data Retention (ZDR) and data-residency clauses from `templates/modernization/ENTERPRISE-POC-CHARTER.md`.
