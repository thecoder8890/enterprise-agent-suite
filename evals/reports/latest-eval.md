# Trigger & Ambiguity Evaluation Scorecard

- **Generated**: 2026-12-28T10:51:58.738Z
- **Overall Gate**: PASS
- **Precision**: 100.0% (target >= 90%)
- **Recall**: 100.0% (target >= 90%)
- **F1 Score**: 100.0%
- **Accuracy**: 100.0% (25/25)
- **Ambiguous Skill Pairs (Jaccard >= 0.55)**: 0

## Per-Case Results

| Case ID | Target Skill | Polarity | Predicted | Score | Top Match | Result |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| SEC-POS-01 | owasp-pr-security-review | positive | TRIGGER | 0.893 | owasp-pr-security-review (0.893) | PASS |
| SEC-POS-02 | owasp-pr-security-review | positive | TRIGGER | 0.735 | owasp-pr-security-review (0.735) | PASS |
| SEC-POS-03 | owasp-pr-security-review | positive | TRIGGER | 0.794 | owasp-pr-security-review (0.794) | PASS |
| SEC-NEG-01 | owasp-pr-security-review | negative | NO_TRIGGER | 0.091 | sliced-migration-verifier (0.259) | PASS |
| SEC-NEG-02 | owasp-pr-security-review | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| TDD-POS-01 | verification-gated-tdd | positive | TRIGGER | 0.878 | verification-gated-tdd (0.878) | PASS |
| TDD-POS-02 | verification-gated-tdd | positive | TRIGGER | 1.004 | verification-gated-tdd (1.004) | PASS |
| TDD-POS-03 | verification-gated-tdd | positive | TRIGGER | 0.803 | verification-gated-tdd (0.803) | PASS |
| TDD-NEG-01 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.120) | PASS |
| TDD-NEG-02 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.422) | PASS |
| IAC-POS-01 | predeploy-iac-guardrail | positive | TRIGGER | 1.045 | predeploy-iac-guardrail (1.045) | PASS |
| IAC-POS-02 | predeploy-iac-guardrail | positive | TRIGGER | 0.808 | predeploy-iac-guardrail (0.808) | PASS |
| IAC-POS-03 | predeploy-iac-guardrail | positive | TRIGGER | 0.880 | predeploy-iac-guardrail (0.880) | PASS |
| IAC-NEG-01 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | generate-aibom (0.112) | PASS |
| IAC-NEG-02 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | verification-gated-tdd (0.302) | PASS |
| INC-POS-01 | cicd-incident-triage | positive | TRIGGER | 0.770 | cicd-incident-triage (0.770) | PASS |
| INC-POS-02 | cicd-incident-triage | positive | TRIGGER | 0.749 | cicd-incident-triage (0.749) | PASS |
| INC-POS-03 | cicd-incident-triage | positive | TRIGGER | 0.282 | cicd-incident-triage (0.282) | PASS |
| INC-NEG-01 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| INC-NEG-02 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| MOD-POS-01 | legacy-dependency-cartographer | positive | TRIGGER | 0.709 | legacy-dependency-cartographer (0.709) | PASS |
| MOD-POS-02 | parity-test-harness-builder | positive | TRIGGER | 0.876 | parity-test-harness-builder (0.876) | PASS |
| MOD-POS-03 | sliced-migration-verifier | positive | TRIGGER | 0.958 | sliced-migration-verifier (0.958) | PASS |
| MOD-NEG-01 | legacy-dependency-cartographer | negative | NO_TRIGGER | 0.000 | predeploy-iac-guardrail (0.130) | PASS |
| MOD-NEG-02 | sliced-migration-verifier | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.171) | PASS |

## Top Skill Description Overlaps

| Skill A | Skill B | Jaccard Similarity | Status |
| :--- | :--- | ---: | :--- |
| parity-test-harness-builder | sliced-migration-verifier | 0.1053 | OK |
| owasp-pr-security-review | run-adversarial-probes | 0.0781 | OK |
| cicd-incident-triage | predeploy-iac-guardrail | 0.0571 | OK |
| generate-aibom | owasp-pr-security-review | 0.0508 | OK |
| cicd-incident-triage | owasp-pr-security-review | 0.0448 | OK |
| devsecops-preflight-check | predeploy-iac-guardrail | 0.0385 | OK |
| generate-aibom | run-adversarial-probes | 0.0339 | OK |
| cicd-incident-triage | generate-aibom | 0.0333 | OK |
