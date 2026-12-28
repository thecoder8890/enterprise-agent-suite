#!/usr/bin/env node
/**
 * Validates plugin manifest, hooks, MCP config, Codex agent definitions,
 * AGENTS.md line budget, and absence of prohibited CLAUDE.md files.
 * Node.js 18+, zero external dependencies.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const PLUGIN_ROOT = path.join(REPO_ROOT, "plugins", "core-engineering");
const PLUGIN_JSON_PATH = path.join(PLUGIN_ROOT, ".claude-plugin", "plugin.json");

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

function main() {
  // 1. Ensure CLAUDE.md is absent at root and plugin root
  assert.equal(
    fs.existsSync(path.join(REPO_ROOT, "CLAUDE.md")),
    false,
    "Root CLAUDE.md must not exist so Claude Code loads AGENTS.md natively."
  );
  assert.equal(
    fs.existsSync(path.join(PLUGIN_ROOT, "CLAUDE.md")),
    false,
    "plugins/core-engineering/CLAUDE.md must not exist."
  );

  // 2. Validate root AGENTS.md line count (< 150 lines)
  const agentsMdPath = path.join(REPO_ROOT, "AGENTS.md");
  assert.equal(fs.existsSync(agentsMdPath), true, "Root AGENTS.md must exist.");
  const agentsLines = fs.readFileSync(agentsMdPath, "utf8").split(/\r?\n/).length;
  assert.ok(
    agentsLines < 150,
    `Root AGENTS.md must be strictly under 150 lines (found ${agentsLines}).`
  );

  // 3. Validate plugin.json contract
  assert.equal(fs.existsSync(PLUGIN_JSON_PATH), true, "plugin.json must exist.");
  const plugin = readJson(PLUGIN_JSON_PATH);
  assert.equal(plugin.name, "enterprise-core-eng");
  assert.equal(plugin.version, "0.1.0");
  assert.equal(plugin.defaultEnabled, false);
  assert.equal(plugin.hooks, "./hooks/hooks.json");
  assert.equal(plugin.mcpServers, "./.mcp.json");

  // 4. Validate referenced hooks.json and .mcp.json
  const hooksPath = path.resolve(PLUGIN_ROOT, plugin.hooks);
  assert.equal(fs.existsSync(hooksPath), true, "hooks/hooks.json must exist.");
  const hooksJson = readJson(hooksPath);
  assert.equal(typeof hooksJson.hooks, "object", "hooks.json must contain a hooks object.");

  const mcpPath = path.resolve(PLUGIN_ROOT, plugin.mcpServers);
  assert.equal(fs.existsSync(mcpPath), true, ".mcp.json must exist.");
  const mcpJson = readJson(mcpPath);
  assert.equal(typeof mcpJson.mcpServers, "object", ".mcp.json must contain an mcpServers object.");

  // 5. Validate Codex config & agent files
  const codexConfigPath = path.join(REPO_ROOT, ".codex", "config.toml");
  assert.equal(fs.existsSync(codexConfigPath), true, ".codex/config.toml must exist.");
  const codexToml = fs.readFileSync(codexConfigPath, "utf8");
  assert.match(codexToml, /sandbox_mode\s*=\s*"workspace-write"/);
  assert.match(codexToml, /multi_agent\s*=\s*true/);
  for (const agent of ["explorer", "reviewer", "modernizer"]) {
    const agentPath = path.join(REPO_ROOT, ".codex", "agents", `${agent}.toml`);
    assert.equal(fs.existsSync(agentPath), true, `.codex/agents/${agent}.toml must exist.`);
  }

  console.log("All hook, plugin manifest, and governance checks passed.");
}

try {
  main();
} catch (err) {
  console.error(`Hook/governance test failed: ${err.message}`);
  process.exit(1);
}
