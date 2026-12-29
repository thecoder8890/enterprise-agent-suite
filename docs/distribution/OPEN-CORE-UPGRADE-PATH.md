# Open-Core vs. Paid Team & Enterprise Upgrade Path

`enterprise-agent-suite` follows a transparent **Open-Core (MIT) + Private Enterprise Marketplace** model. Every local `SKILL.md` and hook script you install is 100% plain-text and CISO-inspectable—zero obfuscation and zero runtime lock-in.

---

## What Stays Free Forever (MIT Open-Core)

Published in `marketplace-public/.claude-plugin/marketplace.json` (`enterprise-agent-suite-oss`):

- **Core Lead-Magnet Plugins**:
  - `owasp-pr-security-lite` — Read-only OWASP PR security review skill & `security-reviewer` subagent.
  - `predeploy-iac-guardrail-lite` — Local fail-closed `PreToolUse` IaC guardrail hook (`hook.mjs` + `.guardrail/policy.json`) blocking `terraform destroy`, `terraform apply -auto-approve`, and protected workflow/state edits across Claude Code and Codex CLI.
  - `legacy-cartographer-lite` — Read-only legacy dependency cartography skill & subagent.
- **Reproducible Offline Demos**: Both local sandboxes (`demos/terraform-state-guardrail-demo/` and `demos/pr-prompt-injection-defense-demo/`).
- **Local Hook & Schema Inspection**: Full MIT source code for local hooks with zero external npm dependencies.

---

## What Unlocks in Paid Team & Enterprise Tiers

| Capability | Open-Core (MIT — Free) | Team Private-Repo (\$19/seat/mo or \$190/seat/yr via Polar MoR) | Enterprise Site License + Managed AgentOps |
| :--- | :---: | :---: | :---: |
| Core Lite Plugins & Local Fail-Closed IaC Hook | Included | Included | Included |
| Full 17-Skill Enterprise Catalog (TDD, Incident Triage, Legacy Parity, DORA, Readiness Audit, AgentOps) | — | Included | Included |
| Private Git Marketplace (`marketplace-enterprise`) with 40-Char Commit SHA Pinning & Signed Checksums | — | Included | Included + Dedicated GHES/GitLab Mirror |
| Enterprise MDM Policy Generators (`managed-settings.json` + `requirements.toml`) | — | Included | Included + Rollout Support |
| MCP Cryptographic Schema-Hash Pinning & Rug-Pull Blocker (`security/mcp-pinning/`) | — | Included | Included |
| OWASP AISVS Appendix C Adversarial Probe Suite & Automated Eval Updates | — | Included | Included + Monthly Model-Swap Re-Probing |
| CycloneDX 1.6 AIBOM Generator (`security/aibom.json` / `AIBOM.md`) | — | Included | Included + Audit Packet Support |
| Authenticated Thin-Skill / Thick-MCP Rules Engine (`services/licensed-mcp-server/`) | — | Scoped Read-Only License | Dedicated VPC/On-Prem Docker Deployment + Approval Workflows |
| Support & Response SLA | Community GitHub Issues | Email / Ticket Support | Next-Business-Day / Embedded Enterprise SLA |

---

## How Provisioning & Cancellation Work

1. **Self-Serve Team Checkout (Polar Merchant of Record)**:
   - Polar handles global VAT/GST/sales tax and B2B invoicing.
   - Upon `subscription.created`, `services/license-ops/src/webhook-handler.ts` automatically grants strictly read-only (`pull`) GitHub collaborator access to `marketplace-enterprise` and issues a signed, revocable license key for `services/licensed-mcp-server/`.
   - On `subscription.revoked` or `order.refunded`, GitHub access and MCP license keys are revoked immediately and logged to a tamper-evident JSONL SOC 2 audit trail.
2. **Invoice / Wire / PO Enterprise Onboarding**:
   - Executed via SOW (`gtm/templates/READINESS-AUDIT-SOW.md` or Implementation Sprint SOW) and provisioned using `.agents/skills/provision-licensed-seat/SKILL.md`.
3. **Zero Lock-In Guarantee**:
   - If you ever cancel a paid subscription, you keep perpetual internal-use rights to your own repository configurations, `.guardrail/policy.json`, rendered MDM policies, and custom skills.
