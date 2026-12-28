import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateTomlSyntax } from "../../scripts/render-client-policies.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const RENDER_SCRIPT = path.join(REPO_ROOT, "scripts", "render-client-policies.mjs");
const ACME_CONFIG = path.join(
  REPO_ROOT,
  "enterprise",
  "policies",
  "examples",
  "acme-corp.config.json"
);

test("render-client-policies.mjs generates valid Claude Code (macOS + Linux), Codex CLI, and OTel policies for Acme Corp", () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "eas-acme-policies-"));
  try {
    const res = spawnSync(
      process.execPath,
      [RENDER_SCRIPT, "--config", ACME_CONFIG, "--out-dir", outDir],
      { encoding: "utf8" }
    );
    assert.equal(res.status, 0, `Expected exit 0, got ${res.status}: ${res.stderr}`);

    const macSettingsPath = path.join(
      outDir,
      "macos",
      "Library",
      "Application Support",
      "ClaudeCode",
      "managed-settings.json"
    );
    const linuxSettingsPath = path.join(outDir, "linux", "etc", "claude-code", "managed-settings.json");
    const macMcpPath = path.join(
      outDir,
      "macos",
      "Library",
      "Application Support",
      "ClaudeCode",
      "managed-mcp.json"
    );
    const codexReqPath = path.join(outDir, "codex", "etc", "codex", "requirements.toml");
    const otelEnvPath = path.join(outDir, "telemetry", "otel.env");

    // 1. Validate Claude Code managed-settings.json (macOS & Linux identical)
    const macSettingsRaw = fs.readFileSync(macSettingsPath, "utf8");
    const linuxSettingsRaw = fs.readFileSync(linuxSettingsPath, "utf8");
    assert.equal(macSettingsRaw, linuxSettingsRaw);
    assert.doesNotMatch(macSettingsRaw, /<[A-Z0-9_]+>/, "No unresolved placeholders in managed-settings.json");

    const settings = JSON.parse(macSettingsRaw);
    assert.equal(settings.forceLoginMethod, "claudeai");
    assert.equal(settings.forceLoginOrgUUID, "org_01J9ACME7X8Y9Z0123456789AB");
    assert.equal(settings.cleanupPeriodDays, 14);
    assert.equal(settings.permissions.disableBypassPermissionsMode, "disable");
    assert.equal(settings.permissions.disableAutoMode, "disable");
    assert.equal(settings.sandbox.enabled, true);
    assert.equal(settings.sandbox.failIfUnavailable, true);
    assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
    assert.ok(settings.sandbox.credentials.files.includes("./.env"));
    assert.ok(settings.sandbox.credentials.envVars.includes("AWS_*"));
    assert.equal(settings.env.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB, "1");
    assert.equal(settings.env.CLAUDE_CODE_ENABLE_TELEMETRY, "1");
    assert.equal(settings.env.OTEL_LOGS_EXPORTER, "otlp");
    assert.equal(settings.env.OTEL_LOG_TOOL_DETAILS, "1");
    assert.equal(settings.env.OTEL_EXPORTER_OTLP_ENDPOINT, "https://otel.acme-corp.internal:4318");
    assert.ok(settings.permissions.deny.includes("Read(./.env)"));
    assert.ok(settings.permissions.deny.includes("Read(~/.ssh/**)"));
    assert.ok(settings.permissions.ask.includes("Bash(git push *)"));
    assert.ok(settings.permissions.ask.includes("Bash(gh pr merge *)"));
    assert.equal(settings.strictPluginOnlyCustomization, true);
    assert.equal(settings.allowManagedHooksOnly, true);
    assert.equal(settings.allowManagedMcpServersOnly, true);
    assert.equal(
      settings.strictKnownMarketplaces[0].url,
      "https://git.acme-corp.internal/platform/enterprise-agent-suite.git"
    );

    // 2. Validate Claude Code managed-mcp.json
    const mcpRaw = fs.readFileSync(macMcpPath, "utf8");
    assert.doesNotMatch(mcpRaw, /<[A-Z0-9_]+>/);
    const mcp = JSON.parse(mcpRaw);
    assert.equal(mcp.mcpServers["github-gateway"].url, "https://mcp-gateway.acme-corp.internal/mcp/github");
    assert.match(mcp._documentation, /empty allowlist/i);

    // 3. Validate Codex CLI requirements.toml
    const codexRaw = fs.readFileSync(codexReqPath, "utf8");
    assert.doesNotMatch(codexRaw, /<[A-Z0-9_]+>/);
    validateTomlSyntax(codexRaw, "acme-requirements.toml");
    assert.match(codexRaw, /allowed_login_methods = \["chatgpt"\]/);
    assert.match(codexRaw, /allowed_chatgpt_workspaces = \["ws_01J9ACMECODEX9876543210ZY"\]/);
    assert.match(codexRaw, /":danger-full-access" = false/);
    assert.match(codexRaw, /allowed_approvals_reviewers = \["user"\]/);
    assert.match(codexRaw, /allow_managed_hooks_only = true/);
    assert.match(codexRaw, /restrict_to_allowed_sources = true/);
    assert.match(codexRaw, /log_user_prompt = false/);
    assert.match(codexRaw, /decision = "forbidden"/);
    assert.match(codexRaw, /inherit = "core"/);
    assert.match(codexRaw, /identity = \{ url = "https:\/\/mcp-gateway\.acme-corp\.internal\/mcp\/github" \}/);

    // 4. Validate telemetry/otel.env
    const otelEnv = fs.readFileSync(otelEnvPath, "utf8");
    assert.match(otelEnv, /CLAUDE_CODE_ENABLE_TELEMETRY=1/);
    assert.match(otelEnv, /OTEL_LOGS_EXPORTER=otlp/);
    assert.match(otelEnv, /OTEL_LOG_TOOL_DETAILS=1/);
    assert.match(otelEnv, /CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1/);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});
