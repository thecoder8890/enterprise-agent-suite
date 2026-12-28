# Trigger & Ambiguity Evaluation Scorecard

- **Generated**: 2026-12-28T10:07:05.601Z
- **Overall Gate**: PASS
- **Precision**: 100.0% (target >= 90%)
- **Recall**: 100.0% (target >= 90%)
- **F1 Score**: 100.0%
- **Accuracy**: 100.0% (25/25)
- **Ambiguous Skill Pairs (Jaccard >= 0.55)**: 0

## Per-Case Results

| Case ID | Target Skill | Polarity | Predicted | Score | Top Match | Result |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| SEC-POS-01 | owasp-pr-security-review | positive | TRIGGER | 0.912 | owasp-pr-security-review (0.912) | PASS |
| SEC-POS-02 | owasp-pr-security-review | positive | TRIGGER | 0.734 | owasp-pr-security-review (0.734) | PASS |
| SEC-POS-03 | owasp-pr-security-review | positive | TRIGGER | 0.792 | owasp-pr-security-review (0.792) | PASS |
| SEC-NEG-01 | owasp-pr-security-review | negative | NO_TRIGGER | 0.089 | sliced-migration-verifier (0.252) | PASS |
| SEC-NEG-02 | owasp-pr-security-review | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| TDD-POS-01 | verification-gated-tdd | positive | TRIGGER | 0.875 | verification-gated-tdd (0.875) | PASS |
| TDD-POS-02 | verification-gated-tdd | positive | TRIGGER | 0.995 | verification-gated-tdd (0.995) | PASS |
| TDD-POS-03 | verification-gated-tdd | positive | TRIGGER | 0.795 | verification-gated-tdd (0.795) | PASS |
| TDD-NEG-01 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.117) | PASS |
| TDD-NEG-02 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.464) | PASS |
| IAC-POS-01 | predeploy-iac-guardrail | positive | TRIGGER | 1.044 | predeploy-iac-guardrail (1.044) | PASS |
| IAC-POS-02 | predeploy-iac-guardrail | positive | TRIGGER | 0.806 | predeploy-iac-guardrail (0.806) | PASS |
| IAC-POS-03 | predeploy-iac-guardrail | positive | TRIGGER | 0.863 | predeploy-iac-guardrail (0.863) | PASS |
| IAC-NEG-01 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | parity-test-harness-builder (0.122) | PASS |
| IAC-NEG-02 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | verification-gated-tdd (0.293) | PASS |
| INC-POS-01 | cicd-incident-triage | positive | TRIGGER | 0.764 | cicd-incident-triage (0.764) | PASS |
| INC-POS-02 | cicd-incident-triage | positive | TRIGGER | 0.747 | cicd-incident-triage (0.747) | PASS |
| INC-POS-03 | cicd-incident-triage | positive | TRIGGER | 0.282 | cicd-incident-triage (0.282) | PASS |
| INC-NEG-01 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| INC-NEG-02 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| MOD-POS-01 | legacy-dependency-cartographer | positive | TRIGGER | 0.709 | legacy-dependency-cartographer (0.709) | PASS |
| MOD-POS-02 | parity-test-harness-builder | positive | TRIGGER | 0.871 | parity-test-harness-builder (0.871) | PASS |
| MOD-POS-03 | sliced-migration-verifier | positive | TRIGGER | 0.960 | sliced-migration-verifier (0.960) | PASS |
| MOD-NEG-01 | legacy-dependency-cartographer | negative | NO_TRIGGER | 0.000 | predeploy-iac-guardrail (0.126) | PASS |
| MOD-NEG-02 | sliced-migration-verifier | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.166) | PASS |

## Top Skill Description Overlaps

| Skill A | Skill B | Jaccard Similarity | Status |
| :--- | :--- | ---: | :--- |
| parity-test-harness-builder | sliced-migration-verifier | 0.1053 | OK |
| owasp-pr-security-review | run-adversarial-probes | 0.0781 | OK |
| cicd-incident-triage | predeploy-iac-guardrail | 0.0571 | OK |
| cicd-incident-triage | owasp-pr-security-review | 0.0448 | OK |
| devsecops-preflight-check | predeploy-iac-guardrail | 0.0385 | OK |
| cicd-incident-triage | legacy-dependency-cartographer | 0.0303 | OK |
| legacy-dependency-cartographer | sliced-migration-verifier | 0.0299 | OK |
| legacy-dependency-cartographer | predeploy-iac-guardrail | 0.0286 | OK |
