# Enterprise Legacy Modernization PoC Charter (COBOL → Java Slice Factory)

> **Commercial Scope**: 3–6 Month Fixed-Milestone Enterprise PoC (\$50,000–\$150,000) · **Target Outcome**: 2–3 Production-Verified Bounded Slices with 100% Behavioral Parity & Audited Per-Phase Compression Telemetry.

## 1. Executive Summary & Anti-Failure Mandate

Industry benchmarks (including Gartner's >70% mainframe-exit failure warning) show that legacy modernization programs fail primarily from **non-code dependencies and untested big-bang rewrites**, not syntax translation. This charter binds both parties to a **6-gate bounded slice factory** (`cobol-java-slice-factory`) that proves production equivalence on 2–3 low-coupling, high-maintenance-cost slices before scaling into a multi-year modernization factory.

- **Client Organization**: `[Client Legal Name]`
- **Target Mainframe / Legacy Estate**: `[e.g., IBM z/OS COBOL + DB2 + VSAM + JCL/CICS]`
- **Target Modern Runtime**: `[e.g., Java 21 LTS / Spring Boot / PostgreSQL or DB2-compatible DAL]`
- **Engagement Window**: `[Start Date]` to `[End Date]` (12–24 weeks)
- **Commercial Fee Structure**: `[e.g., $95,000 fixed-milestone across 3 gates: 30% Gate 1–2 Audit, 40% Slice 1–2 Parity, 30% Slice 3 Cutover & Telemetry]`

## 2. In-Scope Slices & Explicit Exclusions

### In-Scope (2–3 Bounded Production Slices)
Candidate modules are selected strictly via `scripts/score-modernization-slices.mjs` (Gate 2) after completing the Non-Code Dependency Audit (Gate 1):
1. **Slice 1 (PoC Anchor — Weeks 1–6)**: `[Module ID — must classify as RECOMMENDED_FIRST_POC_SLICE]`
2. **Slice 2 (Validation Repeatability — Weeks 7–12)**: `[Module ID — RECOMMENDED_FIRST_POC_SLICE or low-risk Wave 2]`
3. **Slice 3 (Optional Scale Proof — Weeks 13–18/24)**: `[Module ID — bounded business-rule or batch-formatting module]`

### Explicit Out-of-Scope (Rejected by Gate 2)
- Big-bang full-system or full-repository rewrites.
- Any core ledger or EOD settlement module holding `TABLE_EXCLUSIVE` DB2 locks or `CRITICAL` batch SLA windows (`DEFERRED_HIGH_RISK`) during the initial PoC phase.
- Unredacted production PII/PCI/PHI data ingestion into any AI model or non-production environment.

## 3. Six-Gate Delivery Governance & Acceptance Criteria

| Gate | Deliverable | Mandatory Exit Criterion | Sign-Off Owner |
| :--- | :--- | :--- | :--- |
| **Gate 1: Non-Code Dependency Audit** | `non-code-dependency-audit.md` | All JCL batch windows, DB2/VSAM locks, `COMP-3`/EBCDIC rules, downstream consumers, and regulatory owners mapped. | Client Mainframe Architect |
| **Gate 2: Bounded Slice Selection** | `slice-ranking.md` & `.json` | `score-modernization-slices.mjs` executed; 2–3 `RECOMMENDED_FIRST_POC_SLICE` targets approved. | Steering Committee |
| **Gate 3: Golden-Master Characterization** | `tests/parity/fixtures/<slice-id>/` | Anonymized production I/O fixtures built; PII redaction audit passed; legacy baseline green. | Client Security & QA Lead |
| **Gate 4: Human Domain Expert Checkpoint** | `DOMAIN-SIGNOFF.md` | Senior/retiring COBOL SME signs off on plain-language business rules and every edge case. | Senior COBOL SME + Business Owner |
| **Gate 5: Parallel Shadow Execution** | Comparator JSON/MD report | `scripts/run-parity-comparator.mjs` exits `0` with 100% numerical/behavioral equivalence (`--numeric-tolerance 0`) and SLA latency compliance. | Engineering & Ops Lead |
| **Gate 6: Per-Phase Telemetry & Cutover** | `PHASE-TELEMETRY.md` + Rollback Runbook | Exact hours logged across Discovery, Testing, Translation, Verification vs. manual baseline; instant switchback verified. | Executive Sponsor |

## 4. Data Residency, Zero Data Retention (ZDR) & No-Training Clauses

To satisfy banking, insurance, healthcare, and EU/UK regulatory procurement requirements:
1. **Data Residency & Hosting Boundary**: All model inference and CI/CD execution MUST remain within `[Client Approved Region: e.g., EU-Central / UK-London / US-East VPC / On-Premises Private Endpoint]`. Cross-border transfer of source code or fixtures outside approved regions is prohibited.
2. **Zero Data Retention (ZDR)**: Enterprise API endpoints (Anthropic Enterprise / Amazon Bedrock / Google Cloud Vertex AI / Azure OpenAI) MUST operate under signed Zero Data Retention agreements so prompts, COBOL copybooks, and Java outputs are never persisted post-inference.
3. **Contractual No-Training Guarantee**: Vendor and model providers contractually warrant that zero client source code, copybooks, schemas, or anonymized test fixtures are used for foundation-model training, fine-tuning, or evaluation datasets.
4. **PII Redaction Gate**: Production datasets are tokenized/masked inside the client's secure enclave prior to Gate 3 fixture export. Fail-closed hooks (`protect-configs.sh`, `hook.mjs`) and `.env`/secret deny rules remain active throughout the PoC.

## 5. Anthropic Partner Network — Code Modernization Starter Kit Integration Layer

This slice factory is architected to layer cleanly with **Anthropic's Code Modernization Starter Kit** once enrolled in the Claude Partner Network (CPN), without rewriting client governance or parity harnesses:

| Integration Slot | Current Standalone Component | CPN Starter Kit Accelerator Placeholder |
| :--- | :--- | :--- |
| **Static Graph & Copybook Parsing** | `legacy-dependency-cartographer` + `score-modernization-slices.mjs` | `[PLACEHOLDER: CPN Starter Kit COBOL AST / Copybook Graph Extractor -> exports directly to slice-ranking manifest schema]` |
| **Business-Rule Extraction** | Gate 4 `DOMAIN-SIGNOFF.md` template | `[PLACEHOLDER: CPN Starter Kit Business-Logic Summarizer prompt pack -> populates DOMAIN-SIGNOFF.md for SME review]` |
| **Bounded Code Translation** | `sliced-migration-verifier` + Java `BigDecimal` guardrails | `[PLACEHOLDER: CPN Starter Kit COBOL-to-Java Translation Agents -> scoped strictly to Gate-2-approved slice boundary]` |
| **Equivalence & Audit Evidence** | `scripts/run-parity-comparator.mjs` + CycloneDX AIBOM | Retained as independent, deterministic, vendor-neutral verification layer (Exit `0` required regardless of translation accelerator) |

## 6. Per-Phase Telemetry & Expansion Path

At PoC close (Gate 6), both parties review audited hours across **Discovery**, **Testing**, **Translation**, and **Verification** against the client's pre-PoC baseline. Upon verifying ≥2x phase compression and zero production regressions across the 2–3 PoC slices, the engagement transitions into a multi-quarter **Modernization Factory Retainer** (\$10,000–\$50,000/month) tackling Wave 2 modules while continuing to isolate core ledger systems until surrounding consumers are decoupled.

## 7. Charter Sign-Off

| Role | Name | Signature | Date |
| :--- | :--- | :--- | :--- |
| Client Executive Sponsor | `[Name]` | ____________________ | `YYYY-MM-DD` |
| Client Chief Information Security Officer (CISO) | `[Name]` | ____________________ | `YYYY-MM-DD` |
| Client Principal Mainframe / COBOL SME | `[Name]` | ____________________ | `YYYY-MM-DD` |
| Modernization Delivery Partner Lead | `[Name]` | ____________________ | `YYYY-MM-DD` |
