# enterprise-agent-suite

Cross-harness B2B engineering plugin monorepo supporting **Claude Code (v2.1.277+)** and **OpenAI Codex CLI (v0.176.0+)**.

## Single Source of Truth

- **Canonical skills**: `.agents/skills/<skill-name>/SKILL.md`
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
| Run legacy parity comparator tests | `npm run test:parity` |
| Run MCP pinning & managed-policy security tests | `npm run test:security` |
| Run OWASP AISVS adversarial probes | `npm run test:probes` |
| Regenerate / check CycloneDX AIBOM | `npm run aibom:generate` / `npm run aibom:check` |
| Run trigger precision/recall evals | `npm run eval:triggers` |
| Run full validation suite | `npm run validate:all` |
| Validate Claude plugin manifest (when CLI installed) | `claude plugin validate ./plugins/core-engineering` |

## Repository Layout

- `.agents/skills/` — Canonical cross-harness skill definitions (10 skills).
- `.claude/skills/` — Mirrored skills for local Claude Code discovery.
- `.codex/` — Codex CLI `config.toml`, `hooks.json`, and subagent profiles (`explorer`, `reviewer`, `modernizer`).
- `plugins/core-engineering/` — Distributable Claude Code plugin (`enterprise-core-eng`).
- `security/` — MCP schema-hash pinning, OWASP AISVS adversarial probes, and CycloneDX AIBOM.
- `enterprise/policies/` — Non-overridable MDM templates (`managed-settings.json`, `requirements.toml`, OTel guide).
- `evals/` & `tests/` — Schema, trigger, hook, parity, and security test suites.
- `scripts/` — Zero-dependency Node.js 18+ sync, parity, policy-rendering, and AIBOM tooling.

## Strict Engineering Rules

1. **Never modify linter, validator, or test configs to pass checks.** Fix the underlying code, skill metadata, or manifest instead.
2. **Never hardcode secrets, tokens, API keys, or credentials** anywhere in source files, configs, hooks, or tests. Use environment variables or secret managers.
3. **Never bypass git hooks** (e.g., `--no-verify`, `HUSKY=0`, or disabling pre-commit checks).
4. **Always run validation scripts before completion.** Run `npm run sync && npm run validate:all` after any skill, hook, or manifest change and confirm zero errors before reporting work complete.
5. **Keep scripts zero-dependency.** Tooling under `scripts/` must run on Node.js 18+ built-ins only.
6. **Never edit mirrored skill files.** Make all skill edits in `.agents/skills/` and regenerate mirrors with `npm run sync`.
