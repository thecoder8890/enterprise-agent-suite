# Trigger & Ambiguity Evaluation Scorecard

- **Generated**: 2026-12-30T07:59:51.358Z
- **Overall Gate**: PASS
- **Precision**: 100.0% (target >= 90%)
- **Recall**: 100.0% (target >= 90%)
- **F1 Score**: 100.0%
- **Accuracy**: 100.0% (35/35)
- **Ambiguous Skill Pairs (Jaccard >= 0.55)**: 0

## Per-Case Results

| Case ID | Target Skill | Polarity | Predicted | Score | Top Match | Result |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| SEC-POS-01 | owasp-pr-security-review | positive | TRIGGER | 0.851 | owasp-pr-security-review (0.851) | PASS |
| SEC-POS-02 | owasp-pr-security-review | positive | TRIGGER | 0.720 | owasp-pr-security-review (0.720) | PASS |
| SEC-POS-03 | owasp-pr-security-review | positive | TRIGGER | 0.808 | owasp-pr-security-review (0.808) | PASS |
| SEC-NEG-01 | owasp-pr-security-review | negative | NO_TRIGGER | 0.102 | run-agent-readiness-audit (0.310) | PASS |
| SEC-NEG-02 | owasp-pr-security-review | negative | NO_TRIGGER | 0.000 | agentops-health-check (0.000) | PASS |
| TDD-POS-01 | verification-gated-tdd | positive | TRIGGER | 0.890 | verification-gated-tdd (0.890) | PASS |
| TDD-POS-02 | verification-gated-tdd | positive | TRIGGER | 0.927 | verification-gated-tdd (0.927) | PASS |
| TDD-POS-03 | verification-gated-tdd | positive | TRIGGER | 0.765 | verification-gated-tdd (0.765) | PASS |
| TDD-NEG-01 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | agentops-health-check (0.316) | PASS |
| TDD-NEG-02 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.380) | PASS |
| IAC-POS-01 | predeploy-iac-guardrail | positive | TRIGGER | 0.989 | predeploy-iac-guardrail (0.989) | PASS |
| IAC-POS-02 | predeploy-iac-guardrail | positive | TRIGGER | 0.827 | predeploy-iac-guardrail (0.827) | PASS |
| IAC-POS-03 | predeploy-iac-guardrail | positive | TRIGGER | 0.877 | predeploy-iac-guardrail (0.877) | PASS |
| IAC-NEG-01 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | cobol-java-slice-factory (0.198) | PASS |
| IAC-NEG-02 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | verification-gated-tdd (0.310) | PASS |
| INC-POS-01 | cicd-incident-triage | positive | TRIGGER | 0.654 | cicd-incident-triage (0.654) | PASS |
| INC-POS-02 | cicd-incident-triage | positive | TRIGGER | 0.734 | cicd-incident-triage (0.734) | PASS |
| INC-POS-03 | cicd-incident-triage | positive | TRIGGER | 0.247 | cicd-incident-triage (0.247) | PASS |
| INC-NEG-01 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | generate-pilot-case-study (0.316) | PASS |
| INC-NEG-02 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | provision-licensed-seat (0.398) | PASS |
| MOD-POS-01 | legacy-dependency-cartographer | positive | TRIGGER | 0.684 | legacy-dependency-cartographer (0.684) | PASS |
| MOD-POS-02 | parity-test-harness-builder | positive | TRIGGER | 0.895 | parity-test-harness-builder (0.895) | PASS |
| MOD-POS-03 | sliced-migration-verifier | positive | TRIGGER | 0.954 | sliced-migration-verifier (0.954) | PASS |
| MOD-NEG-01 | legacy-dependency-cartographer | negative | NO_TRIGGER | 0.000 | multi-client-fleet-sync (0.132) | PASS |
| MOD-NEG-02 | sliced-migration-verifier | negative | NO_TRIGGER | 0.000 | connect-licensed-mcp (0.141) | PASS |
| OPS-POS-01 | run-agent-readiness-audit | positive | TRIGGER | 0.593 | run-agent-readiness-audit (0.593) | PASS |
| OPS-POS-02 | measure-dora-baseline | positive | TRIGGER | 0.871 | measure-dora-baseline (0.871) | PASS |
| OPS-POS-03 | deploy-client-plugin-suite | positive | TRIGGER | 0.558 | deploy-client-plugin-suite (0.558) | PASS |
| OPS-POS-04 | agentops-health-check | positive | TRIGGER | 1.019 | agentops-health-check (1.019) | PASS |
| OPS-POS-05 | generate-pilot-case-study | positive | TRIGGER | 0.942 | generate-pilot-case-study (0.942) | PASS |
| OPS-POS-06 | multi-client-fleet-sync | positive | TRIGGER | 0.885 | multi-client-fleet-sync (0.885) | PASS |
| OPS-POS-07 | cobol-java-slice-factory | positive | TRIGGER | 1.076 | cobol-java-slice-factory (1.076) | PASS |
| OPS-NEG-01 | multi-client-fleet-sync | negative | NO_TRIGGER | 0.000 | measure-dora-baseline (0.142) | PASS |
| OPS-NEG-02 | cobol-java-slice-factory | negative | NO_TRIGGER | 0.159 | cobol-java-slice-factory (0.159) | PASS |
| OPS-NEG-03 | run-agent-readiness-audit | negative | NO_TRIGGER | 0.000 | measure-dora-baseline (0.292) | PASS |

## Top Skill Description Overlaps

| Skill A | Skill B | Jaccard Similarity | Status |
| :--- | :--- | ---: | :--- |
| agentops-health-check | multi-client-fleet-sync | 0.1774 | OK |
| cobol-java-slice-factory | sliced-migration-verifier | 0.1127 | OK |
| generate-pilot-case-study | measure-dora-baseline | 0.1061 | OK |
| parity-test-harness-builder | sliced-migration-verifier | 0.1053 | OK |
| multi-client-fleet-sync | run-adversarial-probes | 0.0938 | OK |
| cobol-java-slice-factory | legacy-dependency-cartographer | 0.0857 | OK |
| measure-dora-baseline | run-agent-readiness-audit | 0.0833 | OK |
| owasp-pr-security-review | run-adversarial-probes | 0.0781 | OK |
