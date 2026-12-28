import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const MERGER_SCRIPT = path.join(REPO_ROOT, "scripts", "merge-codex-mcp.mjs");

test("merge-codex-mcp.mjs appends missing servers without overwriting user-defined servers or credentials", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eas-codex-mcp-"));
  const fixturePath = path.join(dir, "config.toml");

  const initialConfig = `sandbox_mode = "workspace-write"

[features]
multi_agent = true

[mcp_servers.github]
enabled = true
command = "custom-github-mcp"
args = ["--enterprise-host", "git.corp.internal"]
env_vars = ["CORP_GH_TOKEN"]

[mcp_servers.custom_internal]
enabled = true
command = "/opt/corp/mcp-server"
`;

  fs.writeFileSync(fixturePath, initialConfig, "utf8");

  try {
    // First merge: should skip existing [mcp_servers.github] and append [mcp_servers.sentry]
    const first = spawnSync(process.execPath, [MERGER_SCRIPT, `--target=${fixturePath}`], {
      encoding: "utf8",
    });
    assert.equal(first.status, 0, `Expected exit 0, got ${first.status}: ${first.stderr}`);
    const firstOut = JSON.parse(first.stdout);
    assert.deepEqual(firstOut.added, ["mcp_servers.sentry"]);
    assert.deepEqual(firstOut.skipped, ["mcp_servers.github"]);

    const afterFirst = fs.readFileSync(fixturePath, "utf8");
    // Existing user-defined github and custom_internal servers must remain intact
    assert.match(afterFirst, /command = "custom-github-mcp"/);
    assert.match(afterFirst, /CORP_GH_TOKEN/);
    assert.match(afterFirst, /\[mcp_servers\.custom_internal\]/);
    // New sentry server must be appended
    assert.match(afterFirst, /\[mcp_servers\.sentry\]/);
    assert.match(afterFirst, /SENTRY_AUTH_TOKEN/);

    // Second merge: must be idempotent (no duplicate sections)
    const second = spawnSync(process.execPath, [MERGER_SCRIPT, `--target=${fixturePath}`], {
      encoding: "utf8",
    });
    assert.equal(second.status, 0);
    const secondOut = JSON.parse(second.stdout);
    assert.deepEqual(secondOut.added, []);
    assert.deepEqual(secondOut.skipped, ["mcp_servers.github", "mcp_servers.sentry"]);

    const afterSecond = fs.readFileSync(fixturePath, "utf8");
    assert.equal(afterSecond, afterFirst, "Second merge should be strictly idempotent");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("merge-codex-mcp.mjs appends both github and sentry into a clean config.toml", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eas-codex-mcp-clean-"));
  const fixturePath = path.join(dir, "config.toml");
  fs.writeFileSync(fixturePath, 'sandbox_mode = "workspace-write"\n', "utf8");

  try {
    const res = spawnSync(process.execPath, [MERGER_SCRIPT, `--target=${fixturePath}`], {
      encoding: "utf8",
    });
    assert.equal(res.status, 0, `Expected exit 0, got ${res.status}: ${res.stderr}`);
    const out = JSON.parse(res.stdout);
    assert.deepEqual(out.added, ["mcp_servers.github", "mcp_servers.sentry"]);
    assert.deepEqual(out.skipped, []);

    const content = fs.readFileSync(fixturePath, "utf8");
    assert.match(content, /\[mcp_servers\.github\]/);
    assert.match(content, /GITHUB_MCP_TOKEN/);
    assert.match(content, /\[mcp_servers\.sentry\]/);
    assert.match(content, /SENTRY_AUTH_TOKEN/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
