# Multi-Client Fleet Status & Action Queue (2026-12-29)

- **Clients Audited**: 3
- **Compliant**: 1 · **Action Required**: 2
- **Alerts by Priority**: P0 (Mandatory AISVS Re-Test): **1** · P1 (Release/CLI Drift): **3** · P2 (Token Cost Optimization): **3**

## Prioritized Action Queue

| Priority | Client | Category | Finding | Recommended Action |
| :--- | :--- | :--- | :--- | :--- |
| **P0** | `northstar-health` | `model-swap-aisvs-retest` | Active models (claude-haiku-5-5,claude-sonnet-5-5,gpt-6.2-astra) differ from lastModelTested (claude-haiku-5-5,claude-sonnet-5-5,gpt-6.2-sol). Mandatory OWASP AISVS Appendix C adversarial re-verification required. | Run: node security/adversarial-probes/run-probes.mjs --model-version "claude-haiku-5-5,claude-sonnet-5-5,gpt-6.2-astra" |
| **P1** | `acme-fintech` | `plugin-version-drift` | Outdated plugin version 0.0.9 (target: 0.1.0). | Run build-release.mjs --tier=enterprise --version=0.1.0 and open SHA-pinned PR. |
| **P1** | `acme-fintech` | `plugin-sha-drift` | Pinned commit SHA 111111111111 differs from target 07055771d187. | Update .claude-plugin/marketplace.json 40-char sha pin and verify RELEASE-CHECKSUMS.sha256. |
| **P1** | `acme-fintech` | `deprecated-cli-pattern` | Deprecated CI CLI patterns detected: codex cloud, codex apply. | Migrate CI workflow to single-invocation `codex exec --cloud --json --output-schema`. |
| **P2** | `acme-fintech` | `token-routing-inefficiency` | High-volume read-only subagent "incident-explorer" is routed to frontier model "claude-opus-5-5" instead of Haiku 5.5 / GPT-5.6 Luna. | Apply optimized overrides from scripts/generate-model-routing-policy.mjs. |
| **P2** | `northstar-health` | `token-routing-inefficiency` | High-volume read-only subagent "explorer" is routed to frontier model "gpt-6.2-astra" instead of Haiku 5.5 / GPT-5.6 Luna. | Apply optimized overrides from scripts/generate-model-routing-policy.mjs. |
| **P2** | `northstar-health` | `codex-272k-pricing-threshold` | Average prompt size (310,000 tokens) exceeds Codex's 272,000-token 2x input-pricing threshold. | Prune unused skills, enforce defaultEnabled: false, and trim AGENTS.md under 150 lines. |

## Client Compliance Summary

| Client | Status | Alerts |
| :--- | :--- | ---: |
| `acme-fintech` | **DRIFT_DETECTED** | 4 |
| `northstar-health` | **CRITICAL_ACTION** | 3 |
| `kestrel-logistics` | **COMPLIANT** | 0 |
