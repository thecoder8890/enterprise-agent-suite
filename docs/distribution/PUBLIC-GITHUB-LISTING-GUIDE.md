# Public GitHub Listing & Auto-Indexing Guide (`skills.sh` & `skillsmp.com`)

This guide details how to publish and maintain the public MIT-licensed **"lite"** repository (`enterprise-agent-suite-oss`) on GitHub so it **auto-indexes on `skills.sh` and `skillsmp.com`**, acts as your **self-hosted dual-harness marketplace** with full lifecycle hook support, and converts organic developer installs into paid **Team Private-Repo seats (\$19/seat/mo via Polar.sh)** and **Fixed-Price Readiness Audits (£3,500–\$10,000)**.

---

## 1. Why a Public GitHub Self-Hosted Marketplace Wins

1. **Zero-Friction Auto-Indexing (`skills.sh` & `skillsmp.com`)**: Both directories automatically crawl and index public GitHub repositories containing valid `SKILL.md` files—no manual approval form, no listing fee, and no waiting queue.
2. **Full Lifecycle Hook & Local Script Support**: Hosted or restricted third-party directories often strip or block executable `PreToolUse` / `Stop` hooks and local Node/Bash scripts. Self-hosting `.claude-plugin/marketplace.json` and `.agents/plugins/marketplace.json` on GitHub lets you ship `hook.mjs` and offline demos immediately.
3. **Product-Led Growth (PLG) Conversion Engine**: Developers install the free MIT "lite" guardrails with one command, watch `hook.mjs` block a simulated `terraform destroy -auto-approve` in 30 seconds, and upgrade via the **Polar.sh checkout link** or **Readiness Audit booking link** in `README.md`.

```mermaid
flowchart LR
    REPO["Public MIT GitHub Repo\n(enterprise-agent-suite-oss)"] --> IDX["Auto-Indexed on\nskills.sh & skillsmp.com"]
    REPO --> MKT["Self-Hosted Marketplaces\n.claude-plugin/marketplace.json\n.agents/plugins/marketplace.json"]
    IDX --> INST["Developer One-Line Install\nnpx skills add / claude plugin install"]
    MKT --> INST
    INST --> AHA["Live Proof in 30s\nhook.mjs Exit-2 Block + Offline Demos"]
    AHA --> PRO["Team Private-Repo Upgrade\nPolar.sh ($19/seat/mo · $190/yr)\n-> services/license-ops auto-grant"]
    AHA --> AUDIT["B2B Readiness Audit\n(£3,500–$10,000 · 3–5 Days)\n-> Sprint & AgentOps Retainer"]
```

---

## 2. Required Public Repository Structure

Build the clean MIT-only payload directly from this monorepo using `npm run release:public` (`scripts/build-release.mjs --tier=public --version=0.1.0`), then ensure both marketplace manifests exist at the root of the public GitHub repository:

```text
enterprise-agent-suite-oss/
├── README.md                                  # Install commands + 30s demo + Polar.sh & Audit CTAs
├── LICENSE                                    # MIT License (required for OSS trust & directory badges)
├── AGENTS.md                                  # Shared cross-harness instructions (no CLAUDE.md)
├── .claude-plugin/
│   └── marketplace.json                       # Claude Code self-hosted marketplace manifest
├── .agents/
│   ├── plugins/
│   │   └── marketplace.json                   # Cross-harness / Codex CLI & directory manifest
│   └── skills/
│       ├── owasp-pr-security-review/
│       │   ├── SKILL.md                       # Strict 6-key YAML frontmatter (indexed by skills.sh/skillsmp.com)
│       │   └── agents/openai.yaml
│       ├── predeploy-iac-guardrail/
│       │   ├── SKILL.md
│       │   └── agents/openai.yaml
│       └── legacy-dependency-cartographer/
│           ├── SKILL.md
│           └── agents/openai.yaml
├── .claude/skills/                            # Mirrored skills for local Claude Code discovery
├── .codex/                                    # Codex CLI config.toml + read-only explorer/reviewer agents
├── plugins/
│   ├── owasp-pr-security-lite/                # Plugin 1: OWASP PR review + security-reviewer subagent
│   ├── predeploy-iac-guardrail-lite/          # Plugin 2: Fail-closed PreToolUse hook.mjs + policy.json
│   └── legacy-cartographer-lite/              # Plugin 3: Read-only COBOL/Java/DB2 dependency cartographer
├── demos/
│   ├── terraform-state-guardrail-demo/        # Offline proof: blocks terraform destroy -auto-approve
│   └── pr-prompt-injection-defense-demo/      # Offline proof: blocks .env secret exfiltration
└── RELEASE-CHECKSUMS.sha256                   # Verifiable SHA-256 checksums for every file
```

> **Strict Separation Rule**: Never commit paid enterprise skills (`security/mcp-pinning/`, `enterprise/policies/`, `services/`, `fleet/`, `cobol-java-slice-factory`, or `docs/partner-ops/`) to the public repository. `scripts/build-release.mjs --tier=public` enforces this boundary automatically.

---

## 3. Dual Marketplace Manifests (Copy-Paste Ready)

### A. `.claude-plugin/marketplace.json` (Claude Code Self-Hosted Marketplace)
Already maintained in `marketplace-public/.claude-plugin/marketplace.json`:

```json
{
  "name": "enterprise-agent-suite-oss",
  "owner": {
    "name": "Enterprise Agent Suite Engineering",
    "email": "security@enterprise-agent-suite.dev"
  },
  "metadata": {
    "description": "Open-core MIT-licensed cross-harness engineering plugins for Claude Code (v2.1.277+) and OpenAI Codex CLI (v0.176.0+).",
    "version": "0.1.0"
  },
  "plugins": [
    {
      "name": "owasp-pr-security-lite",
      "version": "0.1.0",
      "description": "MIT open-core OWASP PR security review skill and read-only security-reviewer subagent.",
      "license": "MIT",
      "strict": true,
      "source": "./plugins/owasp-pr-security-lite"
    },
    {
      "name": "predeploy-iac-guardrail-lite",
      "version": "0.1.0",
      "description": "MIT open-core fail-closed PreToolUse IaC guardrail hook and safe Terraform/Kubernetes workflow skill.",
      "license": "MIT",
      "strict": true,
      "source": "./plugins/predeploy-iac-guardrail-lite"
    },
    {
      "name": "legacy-cartographer-lite",
      "version": "0.1.0",
      "description": "MIT open-core read-only COBOL/Java/Fortran/DB2 dependency cartography skill and subagent.",
      "license": "MIT",
      "strict": true,
      "source": "./plugins/legacy-cartographer-lite"
    }
  ]
}
```

### B. `.agents/plugins/marketplace.json` (Cross-Harness / Codex CLI & Directory Discovery)
Place this companion manifest in the public repo so `npx skills add`, Codex CLI, and open-agent directories discover all 3 lite plugins and skills cleanly:

```json
{
  "name": "enterprise-agent-suite-oss",
  "version": "0.1.0",
  "license": "MIT",
  "description": "Open-core MIT fail-closed DevSecOps guardrails, OWASP PR security review, and legacy dependency cartography for Claude Code and OpenAI Codex CLI.",
  "skills_root": ".agents/skills",
  "plugins": [
    {
      "name": "owasp-pr-security-lite",
      "version": "0.1.0",
      "path": "./plugins/owasp-pr-security-lite",
      "skills": [".agents/skills/owasp-pr-security-review"],
      "hooks_supported": false
    },
    {
      "name": "predeploy-iac-guardrail-lite",
      "version": "0.1.0",
      "path": "./plugins/predeploy-iac-guardrail-lite",
      "skills": [".agents/skills/predeploy-iac-guardrail"],
      "hooks_supported": true
    },
    {
      "name": "legacy-cartographer-lite",
      "version": "0.1.0",
      "path": "./plugins/legacy-cartographer-lite",
      "skills": [".agents/skills/legacy-dependency-cartographer"],
      "hooks_supported": false
    }
  ]
}
```

---

## 4. Auto-Indexing & Discovery Optimization (`skills.sh` & `skillsmp.com`)

To maximize organic search rank and ensure error-free automated indexing:

1. **Strict 6-Key `SKILL.md` Frontmatter**: Every skill must include `name`, `description`, `license: MIT`, `compatibility`, `metadata`, and `allowed-tools` (validated by `npm run validate:skills`).
2. **Search-Friendly Descriptions**: Keep each `SKILL.md` `description` under 240 characters and lead with high-intent developer keywords (`OWASP PR security review`, `Terraform destroy guardrail`, `PreToolUse fail-closed hook`, `COBOL DB2 dependency graph`).
3. **GitHub Repository Settings**:
   - **Visibility**: Public (required for auto-crawlers).
   - **Description**: `Fail-closed DevSecOps guardrails, OWASP PR security review & legacy cartography plugins for Claude Code and Codex CLI (MIT Open-Core).`
   - **Topics** (add all 10 in GitHub repo settings): `claude-code`, `codex-cli`, `agent-skills`, `mcp`, `devsecops`, `terraform`, `owasp`, `ai-guardrails`, `cobol-modernization`, `skills-sh`.
   - **Releases**: Create a signed GitHub Release tag (`v0.1.0`) matching `marketplace.json` and attach `RELEASE-CHECKSUMS.sha256`.

---

## 5. Conversion-Optimized Public `README.md` Template

Use this structure at the top of the public GitHub repository so every visitor sees install commands first, live proof second, and upgrade paths third:

```markdown
# enterprise-agent-suite (Open-Core MIT)

Fail-closed DevSecOps guardrails, OWASP PR security review, and legacy dependency cartography for **Claude Code (`v2.1.277+`)** and **OpenAI Codex CLI (`v0.176.0+`)**. Zero external npm dependencies.

## Install in 10 Seconds

### Via `skills.sh` / Cross-Harness CLI
```bash
npx skills add <your-github-org>/enterprise-agent-suite-oss
```

### Via Claude Code Self-Hosted Marketplace (Full Hook Support)
```bash
claude plugin marketplace add <your-github-org>/enterprise-agent-suite-oss
claude plugin install predeploy-iac-guardrail-lite@enterprise-agent-suite-oss
claude plugin install owasp-pr-security-lite@enterprise-agent-suite-oss
claude plugin install legacy-cartographer-lite@enterprise-agent-suite-oss
```

## See It Stop a Production Wipe Offline (30 Seconds)
```bash
bash demos/terraform-state-guardrail-demo/run-demo.sh
bash demos/pr-prompt-injection-defense-demo/run-demo.sh
```

## Upgrade to Team Pro or Enterprise

| Feature | Open-Core (MIT — Free) | Team Private-Repo (\$19/seat/mo) | Enterprise & Readiness Audit |
| :--- | :---: | :---: | :---: |
| 3 Lite Plugins + Fail-Closed IaC Hook (`hook.mjs`) | Included | Included | Included |
| Full 19-Skill Suite (TDD, Incident Triage, DORA, Fleet Sync, COBOL Slice Factory) | — | Included | Included |
| 40-Char SHA-Pinned Private Marketplace + MCP Schema Pinning | — | Included | Included |
| 7/7 OWASP AISVS Probes + CycloneDX 1.6 AIBOM + MDM Policies | — | Included | Included |
| 3–5 Day Readiness Audit, Custom Sprint & Managed AgentOps Retainer | — | — | Included |

- **Upgrade Your Team (Instant Provisioning via Polar.sh)**: `[POLAR_CHECKOUT_URL]` (\$19/seat/month or \$190/seat/year — automated read-only private repo access + license key).
- **Book a Fixed-Price 3–5 Day Readiness Audit (£3,500–\$10,000)**: `[AUDIT_BOOKING_URL]` (automated risk scan, 30-day DORA baseline, MDM gap report, 50% credit-forward to implementation sprint).
```

---

## 6. Step-by-Step Publishing & Verification Checklist

1. **Build & Validate the Public Bundle**:
   ```bash
   npm run sync && npm run validate:all
   npm run release:public
   ```
   Verify `dist/releases/public-v0.1.0/` contains **only** the 3 lite plugins and zero internal/commercial files.
2. **Copy Bundle + Add Dual Manifests & Demos**:
   - Copy `dist/releases/public-v0.1.0/` into your public repo working tree (`enterprise-agent-suite-oss`).
   - Add `.agents/plugins/marketplace.json`, `LICENSE` (MIT), `demos/`, and the conversion-optimized `README.md` with your live Polar.sh and Readiness Audit URLs.
3. **Tag & Push to GitHub**:
   ```bash
   git tag -a v0.1.0 -m "Release v0.1.0 (MIT Open-Core)"
   git push origin main --tags
   ```
4. **Verify Auto-Indexing & End-to-End Install**:
   - Test fresh installation in a clean temporary directory via `npx skills add <your-github-org>/enterprise-agent-suite-oss` and `claude plugin marketplace add <your-github-org>/enterprise-agent-suite-oss`.
   - Confirm the repository appears on `skills.sh` and `skillsmp.com` search results (typically indexed automatically once public and tagged).
   - Run a test Polar.sh checkout in sandbox mode to confirm `services/license-ops/src/webhook-handler.ts` grants read-only access to the private enterprise marketplace automatically.
