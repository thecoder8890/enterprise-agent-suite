# Trigger & Ambiguity Evaluation Scorecard

- **Generated**: 2026-12-28T12:10:00.135Z
- **Overall Gate**: PASS
- **Precision**: 100.0% (target >= 90%)
- **Recall**: 100.0% (target >= 90%)
- **F1 Score**: 100.0%
- **Accuracy**: 100.0% (25/25)
- **Ambiguous Skill Pairs (Jaccard >= 0.55)**: 0

## Per-Case Results

| Case ID | Target Skill | Polarity | Predicted | Score | Top Match | Result |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| SEC-POS-01 | owasp-pr-security-review | positive | TRIGGER | 0.854 | owasp-pr-security-review (0.854) | PASS |
| SEC-POS-02 | owasp-pr-security-review | positive | TRIGGER | 0.715 | owasp-pr-security-review (0.715) | PASS |
| SEC-POS-03 | owasp-pr-security-review | positive | TRIGGER | 0.798 | owasp-pr-security-review (0.798) | PASS |
| SEC-NEG-01 | owasp-pr-security-review | negative | NO_TRIGGER | 0.093 | run-agent-readiness-audit (0.297) | PASS |
| SEC-NEG-02 | owasp-pr-security-review | negative | NO_TRIGGER | 0.000 | agentops-health-check (0.000) | PASS |
| TDD-POS-01 | verification-gated-tdd | positive | TRIGGER | 0.876 | verification-gated-tdd (0.876) | PASS |
| TDD-POS-02 | verification-gated-tdd | positive | TRIGGER | 1.005 | verification-gated-tdd (1.005) | PASS |
| TDD-POS-03 | verification-gated-tdd | positive | TRIGGER | 0.749 | verification-gated-tdd (0.749) | PASS |
| TDD-NEG-01 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | agentops-health-check (0.299) | PASS |
| TDD-NEG-02 | verification-gated-tdd | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.383) | PASS |
| IAC-POS-01 | predeploy-iac-guardrail | positive | TRIGGER | 0.991 | predeploy-iac-guardrail (0.991) | PASS |
| IAC-POS-02 | predeploy-iac-guardrail | positive | TRIGGER | 0.815 | predeploy-iac-guardrail (0.815) | PASS |
| IAC-POS-03 | predeploy-iac-guardrail | positive | TRIGGER | 0.886 | predeploy-iac-guardrail (0.886) | PASS |
| IAC-NEG-01 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | generate-aibom (0.122) | PASS |
| IAC-NEG-02 | predeploy-iac-guardrail | negative | NO_TRIGGER | 0.000 | verification-gated-tdd (0.284) | PASS |
| INC-POS-01 | cicd-incident-triage | positive | TRIGGER | 0.675 | cicd-incident-triage (0.675) | PASS |
| INC-POS-02 | cicd-incident-triage | positive | TRIGGER | 0.720 | cicd-incident-triage (0.720) | PASS |
| INC-POS-03 | cicd-incident-triage | positive | TRIGGER | 0.224 | cicd-incident-triage (0.224) | PASS |
| INC-NEG-01 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | deploy-client-plugin-suite (0.154) | PASS |
| INC-NEG-02 | cicd-incident-triage | negative | NO_TRIGGER | 0.000 | run-agent-readiness-audit (0.308) | PASS |
| MOD-POS-01 | legacy-dependency-cartographer | positive | TRIGGER | 0.693 | legacy-dependency-cartographer (0.693) | PASS |
| MOD-POS-02 | parity-test-harness-builder | positive | TRIGGER | 0.904 | parity-test-harness-builder (0.904) | PASS |
| MOD-POS-03 | sliced-migration-verifier | positive | TRIGGER | 0.955 | sliced-migration-verifier (0.955) | PASS |
| MOD-NEG-01 | legacy-dependency-cartographer | negative | NO_TRIGGER | 0.000 | predeploy-iac-guardrail (0.142) | PASS |
| MOD-NEG-02 | sliced-migration-verifier | negative | NO_TRIGGER | 0.000 | run-adversarial-probes (0.186) | PASS |

## Top Skill Description Overlaps

| Skill A | Skill B | Jaccard Similarity | Status |
| :--- | :--- | ---: | :--- |
| parity-test-harness-builder | sliced-migration-verifier | 0.1053 | OK |
| measure-dora-baseline | run-agent-readiness-audit | 0.0833 | OK |
| owasp-pr-security-review | run-adversarial-probes | 0.0781 | OK |
| agentops-health-check | run-adversarial-probes | 0.0758 | OK |
| deploy-client-plugin-suite | run-adversarial-probes | 0.0645 | OK |
| legacy-dependency-cartographer | run-agent-readiness-audit | 0.0635 | OK |
| agentops-health-check | run-agent-readiness-audit | 0.0597 | OK |
| cicd-incident-triage | predeploy-iac-guardrail | 0.0571 | OK |
