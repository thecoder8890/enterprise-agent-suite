# enterprise-agent-suite

Cross-harness B2B engineering plugin monorepo supporting **Claude Code (`v2.1.277+`)** and **OpenAI Codex CLI (`v0.176.0+`)** with zero external npm dependencies.

## What's Inside

- **19 Canonical Cross-Harness Skills** (`.agents/skills/`, synced to `plugins/core-engineering/skills/` and `.claude/skills/`):
  - **Security & Guardrails**: `devsecops-preflight-check`, `owasp-pr-security-review`, `predeploy-iac-guardrail`, `run-adversarial-probes`, `generate-aibom`.
  - **Engineering & Reliability**: `verification-gated-tdd`, `cicd-incident-triage`.
  - **Legacy Modernization**: `legacy-dependency-cartographer`, `parity-test-harness-builder`, `sliced-migration-verifier`, `cobol-java-slice-factory`.
  - **Consulting, Pilot Delivery & Retainer Ops**: `run-agent-readiness-audit`, `measure-dora-baseline`, `deploy-client-plugin-suite`, `agentops-health-check`, `generate-pilot-case-study`, `multi-client-fleet-sync`.
  - **Commercial Licensing & Thin-Skill / Thick-MCP**: `connect-licensed-mcp`, `provision-licensed-seat`.
- **Fail-Closed Lifecycle Hooks**: `protect-configs.sh`, `verify-tests-on-stop.sh`, and `hook.mjs` (blocks destructive Terraform/K8s/CI mutations, `--no-verify`, and corrupted policy files with exit code `2`).
- **Enterprise Security & Procurement**: Cryptographic MCP schema-hash pinning (`security/mcp-pinning/`), 7/7 OWASP AISVS Appendix C adversarial probes (`security/adversarial-probes/`), CycloneDX 1.6 AIBOM (`security/aibom.json`, `security/AIBOM.md`), and MDM policy templates (`enterprise/policies/`).
- **Commercial Services**: Authenticated multi-tenant Thin-Skill / Thick-MCP backend (`services/licensed-mcp-server/`) and Merchant-of-Record seat provisioning (`services/license-ops/`).
- **Offline Reproducible Demos & GTM Pack**: Self-contained Terraform guardrail and PR prompt-injection demos (`demos/`), plus pricing tiers, SOWs, and Enterprise PoC Charter (`gtm/`, `templates/modernization/`).

## Quickstart

Requires **Node.js `>=22.6.0`** (zero external npm dependencies) and `jq` for shell hooks.

```bash
# Sync canonical skills across Claude Code and Codex CLI targets
npm run sync

# Run the complete validation, security, probe, service, fleet, modernization, AIBOM, and trigger-eval suite
npm run validate:all
```

### Run Offline Demos

```bash
bash demos/terraform-state-guardrail-demo/run-demo.sh
bash demos/pr-prompt-injection-defense-demo/run-demo.sh
```

### Build Open-Core or Enterprise Marketplace Releases

```bash
npm run release:public
npm run release:enterprise
```

## Licensing & Commercial Tiers

- **Open-Core Community (MIT)**: Public repository, core skills, and local fail-closed hooks (`LICENSE`, `marketplace-public/`).
- **Commercial Enterprise**: Private SHA-pinned marketplace, licensed MCP backend, Readiness Audits, Implementation Sprints, COBOL-to-Java PoC Slice Factory, and Managed AgentOps Retainers — see `gtm/COMMERCIAL-LICENSE-TIERS.md`.
