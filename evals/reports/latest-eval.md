# Trigger & Ambiguity Evaluation Scorecard

- **Generated**: 2026-12-28T08:22:13.802Z
- **Overall Gate**: PASS
- **Precision**: 100.0% (target >= 90%)
- **Recall**: 100.0% (target >= 90%)
- **F1 Score**: 100.0%
- **Accuracy**: 100.0% (25/25)
- **Ambiguous Skill Pairs (Jaccard >= 0.55)**: 0

## Per-Case Results

| Case ID | Target Skill | Polarity | Predicted | Score | Top Match | Result |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| SEC-POS-01 | owasp-pr-security-review | positive | TRIGGER | 0.993 | owasp-pr-security-review (0.993) | PASS |
| SEC-POS-02 | owasp-pr-security-review | positive | TRIGGER | 0.830 | owasp-pr-security-review (0.830) | PASS |
| SEC-POS-03 | owasp-pr-security-review | positive | TRIGGER | 0.788 | owasp-pr-security-review (0.788) | PASS |
| SEC-NEG-01 | owasp-pr-security-review | negative | NO_TRIGGER | 0.096 | sliced-migration-verifier (0.271) | PASS |
| SEC-NEG-02 | owasp-pr-security-review | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| TDD-POS-01 | verification-gated-tdd | positive | TRIGGER | 0.870 | verification-gated-tdd (0.870) | PASS |
| TDD-POS-02 | verification-gated-tdd | positive | TRIGGER | 0.986 | verification-gated-tdd (0.986) | PASS |
| TDD-POS-03 | verification-gated-tdd | positive | TRIGGER | 0.789 | verification-gated-tdd (0.789) | PASS |
| TDD-NEG-01 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | owasp-pr-security-review (0.098) | PASS |
| TDD-NEG-02 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | owasp-pr-security-review (0.346) | PASS |
| IAC-POS-01 | predeploy-iac-guardrail | positive | TRIGGER | 1.043 | predeploy-iac-guardrail (1.043) | PASS |
| IAC-POS-02 | predeploy-iac-guardrail | positive | TRIGGER | 0.800 | predeploy-iac-guardrail (0.800) | PASS |
| IAC-POS-03 | predeploy-iac-guardrail | positive | TRIGGER | 0.863 | predeploy-iac-guardrail (0.863) | PASS |
| IAC-NEG-01 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | parity-test-harness-builder (0.118) | PASS |
| IAC-NEG-02 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | verification-gated-tdd (0.284) | PASS |
| INC-POS-01 | cicd-incident-triage | positive | TRIGGER | 0.758 | cicd-incident-triage (0.758) | PASS |
| INC-POS-02 | cicd-incident-triage | positive | TRIGGER | 0.754 | cicd-incident-triage (0.754) | PASS |
| INC-POS-03 | cicd-incident-triage | positive | TRIGGER | 0.290 | cicd-incident-triage (0.290) | PASS |
| INC-NEG-01 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| INC-NEG-02 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |
| MOD-POS-01 | legacy-dependency-cartographer | positive | TRIGGER | 0.702 | legacy-dependency-cartographer (0.702) | PASS |
| MOD-POS-02 | parity-test-harness-builder | positive | TRIGGER | 0.865 | parity-test-harness-builder (0.865) | PASS |
| MOD-POS-03 | sliced-migration-verifier | positive | TRIGGER | 0.958 | sliced-migration-verifier (0.958) | PASS |
| MOD-NEG-01 | legacy-dependency-cartographer | negative | NO_TRIGGER | 0.000 | predeploy-iac-guardrail (0.121) | PASS |
| MOD-NEG-02 | sliced-migration-verifier | negative | NO_TRIGGER | 0.000 | cicd-incident-triage (0.000) | PASS |

## Top Skill Description Overlaps

| Skill A | Skill B | Jaccard Similarity | Status |
| :--- | :--- | ---: | :--- |
| parity-test-harness-builder | sliced-migration-verifier | 0.1053 | OK |
| cicd-incident-triage | predeploy-iac-guardrail | 0.0571 | OK |
| cicd-incident-triage | owasp-pr-security-review | 0.0448 | OK |
| devsecops-preflight-check | predeploy-iac-guardrail | 0.0385 | OK |
| cicd-incident-triage | legacy-dependency-cartographer | 0.0303 | OK |
| legacy-dependency-cartographer | sliced-migration-verifier | 0.0299 | OK |
| legacy-dependency-cartographer | predeploy-iac-guardrail | 0.0286 | OK |
| owasp-pr-security-review | predeploy-iac-guardrail | 0.0278 | OK |
