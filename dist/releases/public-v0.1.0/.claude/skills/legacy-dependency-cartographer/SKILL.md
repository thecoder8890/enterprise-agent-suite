---
name: legacy-dependency-cartographer
description: Perform strictly read-only dependency cartography on COBOL, Java monolith, Fortran, or legacy SQL/DB2 codebases to identify bounded, low-coupling modernization slices and generate version-controlled dependency graphs, business-rule inventories, and risk registers under docs/modernization/.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: modernization-platform
  domain: legacy-cartography
  version: "0.1.0"
  phase: "1-understanding"
allowed-tools: Read, Grep, Glob, Write
---

# Legacy Dependency Cartographer (Phase 1: Understanding)

Execute a **strictly read-only** discovery pass over the legacy codebase before any characterization test or migration code is written. Never modify legacy source files, build scripts, or JCL/SQL schemas in this phase.

## Discovery Scope

Analyze COBOL (`*.cbl`, `*.cob`, `*.cpy`, JCL), Java monoliths (EJB/Spring/DAO/XML), Fortran (`*.f`, `*.f90`, `COMMON` blocks), and legacy SQL/DB2 stored procedures, triggers, and views:

1. **Program Call Chains**: Trace static and dynamic invocations (`CALL`, `PERFORM`, `LINK`, `XCTL`, JCL `EXEC PGM=`, Java service/DAO graphs, Fortran `CALL`/`SUBROUTINE`, SQL `CALL`/triggers).
2. **Copybooks & Data Structures**: Map shared `COPY` members, `REDEFINES`, `COMP-3` packed decimals, Fortran `COMMON`/`EQUIVALENCE` blocks, and shared ORM entities.
3. **Shared Mutable State**: Identify global working-storage areas, singleton caches, temporary scratch tables, shared flat files, and implicit transaction boundaries.
4. **Batch Job Windows & Scheduling**: Document nightly/EOD batch dependencies, upstream file feeds, checkpoint/restart logic, and SLA windows.
5. **External System Interfaces**: Inventory MQ/CICS/IMS queues, SFTP/flat-file drops, mainframes-to-distributed gateways, and third-party APIs.

## Required Version-Controlled Artifacts (`docs/modernization/`)

Generate and save all three artifacts under `docs/modernization/`:

### 1. `docs/modernization/dependency-graph.mmd`
- Valid Mermaid flowchart (`flowchart TD` or `graph LR`) showing modules, call edges, shared data stores, and external interfaces.
- Group **bounded, low-coupling candidate slices** into labeled Mermaid `subgraph` blocks (quoting labels containing parentheses, brackets, or colons) ranked by migration readiness (lowest fan-in/fan-out first).

### 2. `docs/modernization/business-rules-inventory.md`
- Plain-language catalog of every domain calculation, validation, branching rule, and exception path inside the target slice.
- Every rule MUST cite exact `file:line` references.
- Explicitly flag ambiguous, undocumented, or dead-looking branches under an **Open Questions for Human Domain Experts** section—never guess domain intent.

### 3. `docs/modernization/risk-register.md`
- Structured table documenting:
  - **Data-migration hazards** (schema drift, nullable keys, dual-write cutover windows)
  - **Floating-point & decimal rounding rules** (`COMP-3` / `PIC S9(n)V99`, `ROUNDED`, banker's vs. half-up rounding, truncation)
  - **EBCDIC & encoding traps** (collation order differences vs. UTF-8/ASCII, zoned/packed decimals, fixed-width padding)
  - **Regulatory & audit checkpoints** (PCI/SOX/FINRA/GDPR retention, immutable audit trails, dual-control sign-off)

## Explicit Prohibitions

- **Never** perform big-bang full-repository translation.
- **Never** modify legacy source code during cartography.
- **Never** proceed to Phase 3 migration before Phase 2 (`parity-test-harness-builder`) establishes a golden-master safety net.
