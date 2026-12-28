# Private Plugin Marketplace & Cross-Harness Installation Guide

Step-by-step operator instructions for deploying `enterprise-agent-suite` into an air-gapped or private enterprise Git server (**GitHub Enterprise Server** or **private GitLab**) for both **Claude Code (v2.1.277+)** and **OpenAI Codex CLI (v0.176.0+)**.

---

## 1. Build & Verify the Release Bundle

Build the immutable enterprise release package and verify its SHA-256 checksums:

```bash
node scripts/build-release.mjs --tier=enterprise --version=0.1.0
cd dist/releases/enterprise-v0.1.0
shasum -a 256 -c RELEASE-CHECKSUMS.sha256
```

Confirm `.claude-plugin/marketplace.json` pins every plugin to both `ref: "v0.1.0"` and an exact 40-character commit `sha`.

---

## 2. Mirror into GitHub Enterprise Server (GHES) or Private GitLab

1. Create a private internal repository (e.g., `https://git.client-corp.internal/platform/enterprise-agent-suite.git`) with branch protection on `main` and protected tags (`v*`).
2. Push the verified release directory and tag it immutably:

```bash
cd dist/releases/enterprise-v0.1.0
git init -b main
git add .
git commit -m "chore(release): enterprise-agent-suite v0.1.0"
git tag -a v0.1.0 -m "Enterprise Agent Suite v0.1.0"

# Capture the exact 40-character commit SHA for marketplace pinning
COMMIT_SHA="$(git rev-parse HEAD)"
echo "Pinning marketplace SHA: ${COMMIT_SHA}"

# Push to GHES or private GitLab
git remote add origin https://git.client-corp.internal/platform/enterprise-agent-suite.git
git push -u origin main --tags
```

3. Update `source.sha` in `.claude-plugin/marketplace.json` to `${COMMIT_SHA}` if rebuilding against the internal mirror commit, and re-verify `shasum -a 256 -c RELEASE-CHECKSUMS.sha256`.

---

## 3. Allowlist the Private Marketplace via Managed MDM Policies

Render client-specific policies using `scripts/render-client-policies.mjs` (see `enterprise/policies/telemetry/otel-setup.md`):

- **Claude Code (`managed-settings.json`)** — deploy to `/Library/Application Support/ClaudeCode/managed-settings.json` (macOS) or `/etc/claude-code/managed-settings.json` (Linux):
  - Set `strictKnownMarketplaces` to your internal Git URL (`https://git.client-corp.internal/platform/enterprise-agent-suite.git`).
  - Keep `strictPluginOnlyCustomization: true`, `allowManagedHooksOnly: true`, and `allowManagedMcpServersOnly: true`.
- **OpenAI Codex CLI (`requirements.toml`)** — deploy to `/etc/codex/requirements.toml`:
  - Set `[marketplaces] restrict_to_allowed_sources = true` and `allowed_sources = ["https://git.client-corp.internal/platform/enterprise-agent-suite.git"]`.

---

## 4. Test Locally Before Org-Wide Rollout

Validate the plugin manifest and test interactively in a sandboxed repo before enabling org-wide:

```bash
claude plugin validate ./plugins/core-engineering
claude --plugin-dir ./plugins/core-engineering
```

Confirm that:
- `AGENTS.md` loads natively (no `CLAUDE.md` present in `plugins/core-engineering/`).
- `PreToolUse` hooks block `terraform destroy` and edits to `.eslintrc.json` with exit code `2`.

---

## 5. Install in Claude Code (Developers)

Once the private marketplace is allowlisted via MDM:

```text
/plugin marketplace add https://git.client-corp.internal/platform/enterprise-agent-suite.git
/plugin install enterprise-core-eng@enterprise-agent-suite-private
/plugin install enterprise-security-pack@enterprise-agent-suite-private
/plugin install enterprise-modernization-pack@enterprise-agent-suite-private
```

Verify installed plugins remain pinned to `v0.1.0` and match the SHA-256 hashes in `security/aibom.json`.

---

## 6. Install the Parallel OpenAI Codex CLI Bundle

Inside each target engineering repository (or via a repo template):

1. Copy `.agents/skills/`, `.codex/config.toml`, `.codex/hooks.json`, and `.codex/agents/*.toml` from the verified release bundle into the repository root.
2. Copy `templates/policy.json` to `.guardrail/policy.json` and commit it (repo policy can only tighten local developer settings).
3. Optionally merge opt-in MCP server templates non-destructively into `.codex/config.toml`:

```bash
node scripts/merge-codex-mcp.mjs
```

4. Confirm Codex CLI loads `.codex/config.toml` with `sandbox_mode = "workspace-write"`, `[features] multi_agent = true`, and `.agents/skills/` kebab-case skill folders cleanly.
