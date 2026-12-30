# enterprise-agent-suite

Cross-harness B2B engineering plugin monorepo supporting **Claude Code (v2.1.277+)** and **OpenAI Codex CLI (v0.176.0+)**.

## Single Source of Truth

- **Canonical skills**: `.agents/skills/<skill-name>/SKILL.md` (with `agents/openai.yaml`).
- **Mirrored targets** (generated, never edit directly):
  - `plugins/core-engineering/skills/<skill-name>/SKILL.md`
  - `.claude/skills/<skill-name>/SKILL.md`
- **No `CLAUDE.md` files**: Do not create `CLAUDE.md` at the repository root or inside `plugins/core-engineering/`. Claude Code loads this root `AGENTS.md` natively.
- **Skill naming**: Every skill folder must use descriptive kebab-case with at least 2 hyphenated words (e.g., `devsecops-preflight-check`). Codex CLI 0.176.0+ hides descriptions on initial load, so the folder name must clearly convey scope.
- **Cross-tool frontmatter**: `SKILL.md` YAML frontmatter may contain ONLY these 6 top-level keys: `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`.

## Commands

| Purpose | Command |
| :--- | :--- |
| Sync canonical skills to plugin & Claude targets | `npm run sync` |
| Validate skill names & frontmatter (no writes) | `npm run validate:skills` |
| Run hook, manifest, and MCP merger tests | `npm run test:hooks` |
| Run legacy parity & slice-scoring tests | `npm run test:parity` / `npm run test:modernization` |
| Run MCP pinning, managed-policy & AISVS probes | `npm run test:security` / `npm run test:probes` |
| Run CI diff-budget, audit, DORA, AgentOps & ROI tests | `npm run test:ci` / `test:audit` / `test:metrics` / `test:agentops` / `test:roi` |
| Run commercial MCP/license-ops & fleet sync tests | `npm run test:services` / `npm run test:fleet` |
| Regenerate / check CycloneDX AIBOM | `npm run aibom:generate` / `npm run aibom:check` |
| Run trigger precision/recall evals | `npm run eval:triggers` |
| Run full validation suite | `npm run validate:all` |
| Build public or enterprise marketplace releases | `npm run release:public` / `npm run release:enterprise` |

## Repository Layout

- `.agents/skills/` — Canonical cross-harness skill definitions (19 skills).
- `.claude/skills/` & `.codex/` — Mirrored Claude Code skills and Codex CLI `config.toml`, `hooks.json`, and subagent profiles (`explorer`, `reviewer`, `modernizer`).
- `plugins/core-engineering/` — Distributable Claude Code plugin (`enterprise-core-eng`).
- `marketplace-public/` & `marketplace-enterprise/` — MIT open-core and SHA-pinned private enterprise marketplace manifests.
- `security/` & `enterprise/policies/` — MCP schema-hash pinning, OWASP AISVS adversarial probes, CycloneDX AIBOM, and non-overridable MDM templates.
- `services/` — Thin-Skill/Thick-MCP commercial server (`licensed-mcp-server`) and Merchant-of-Record seat provisioning (`license-ops`).
- `fleet/`, `ci-templates/`, `demos/`, `gtm/`, `templates/` — Multi-client fleet governance, hardened headless CI workflows, offline demos, SOW/licensing collateral, and Enterprise PoC charters.
- `scripts/`, `evals/`, `tests/` — Zero-dependency Node.js `>=22.6.0` automation, schema/trigger evals, and automated test suites.

## Strict Engineering Rules

1. **Never modify linter, validator, or test configs to pass checks.** Fix the underlying code, skill metadata, or manifest instead.
2. **Never hardcode secrets, tokens, API keys, or credentials** anywhere in source files, configs, hooks, or tests. Use environment variables or secret managers.
3. **Never bypass git hooks** (e.g., `--no-verify`, `HUSKY=0`, or disabling pre-commit checks).
4. **Always run validation scripts before completion.** Run `npm run sync && npm run validate:all` after any skill, hook, or manifest change and confirm zero errors before reporting work complete.
5. **Keep scripts zero-dependency.** Tooling under `scripts/` and `services/` must run on Node.js built-ins only.
6. **Never edit mirrored skill files.** Make all skill edits in `.agents/skills/` and regenerate mirrors with `npm run sync`.
