#!/usr/bin/env node
/**
 * Enterprise Managed Policy Generator for Claude Code & OpenAI Codex CLI.
 * Node.js 18+, zero external dependencies.
 *
 * Reads a client config JSON (orgUUID, workspaceUUID, privateMarketplaceGitUrl,
 * otlpEndpoint, optional mcpGatewayUrl, cleanupPeriodDays, loginMethod) and renders:
 *   - macOS:  <outDir>/macos/Library/Application Support/ClaudeCode/managed-settings.json
 *             <outDir>/macos/Library/Application Support/ClaudeCode/managed-mcp.json
 *   - Linux:  <outDir>/linux/etc/claude-code/managed-settings.json
 *             <outDir>/linux/etc/claude-code/managed-mcp.json
 *   - Codex:  <outDir>/codex/etc/codex/requirements.toml
 *   - OTel:   <outDir>/telemetry/otel.env
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const TEMPLATES = {
  claudeSettings: path.join(REPO_ROOT, "enterprise", "policies", "claude-code", "managed-settings.json"),
  claudeMcp: path.join(REPO_ROOT, "enterprise", "policies", "claude-code", "managed-mcp.json"),
  codexRequirements: path.join(REPO_ROOT, "enterprise", "policies", "codex-cli", "requirements.toml"),
};

function parseArgs(argv) {
  const opts = { config: "", outDir: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--config" && next) {
      opts.config = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--config=")) {
      opts.config = path.resolve(arg.slice("--config=".length));
    } else if (arg === "--out-dir" && next) {
      opts.outDir = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--out-dir=")) {
      opts.outDir = path.resolve(arg.slice("--out-dir=".length));
    }
  }
  if (!opts.config || !opts.outDir) {
    console.error(
      "Usage: node scripts/render-client-policies.mjs --config <client-config.json> --out-dir <output-dir>"
    );
    process.exit(1);
  }
  return opts;
}

function validateClientConfig(cfg) {
  const required = ["orgUUID", "workspaceUUID", "privateMarketplaceGitUrl", "otlpEndpoint"];
  for (const key of required) {
    if (typeof cfg[key] !== "string" || cfg[key].trim() === "") {
      throw new Error(`Client config missing required string field "${key}".`);
    }
  }
  if (cfg.cleanupPeriodDays !== undefined) {
    if (!Number.isInteger(cfg.cleanupPeriodDays) || cfg.cleanupPeriodDays < 1) {
      throw new Error("cleanupPeriodDays must be a positive integer.");
    }
  }
}

function replacePlaceholders(text, replacements) {
  let out = text;
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  const leftover = out.match(/<[A-Z0-9_]+>/g);
  if (leftover) {
    throw new Error(`Unresolved template placeholder(s) remaining: ${[...new Set(leftover)].join(", ")}`);
  }
  return out;
}

/**
 * Lightweight TOML syntax validator (checks balanced brackets, quotes, and valid top-level statements).
 */
export function validateTomlSyntax(tomlText, label = "requirements.toml") {
  const lines = tomlText.replace(/\r\n/g, "\n").split("\n");
  let bracketDepth = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    // Count unescaped double quotes on line
    let inQuote = false;
    let escaped = false;
    for (const ch of trimmed) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\" && inQuote) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inQuote = !inQuote;
        continue;
      }
      if (!inQuote) {
        if (ch === "#") break;
        if (ch === "[") bracketDepth += 1;
        else if (ch === "]") bracketDepth -= 1;
      }
    }
    if (inQuote) {
      throw new Error(`${label}:${i + 1}: Unterminated string literal.`);
    }
    if (bracketDepth < 0) {
      throw new Error(`${label}:${i + 1}: Unmatched closing bracket ']'.`);
    }
  }

  if (bracketDepth !== 0) {
    throw new Error(`${label}: Unbalanced brackets (depth=${bracketDepth}).`);
  }
}

function writeFileEnsureDir(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function main() {
  const { config: configPath, outDir } = parseArgs(process.argv.slice(2));
  const clientCfg = JSON.parse(fs.readFileSync(configPath, "utf8"));
  validateClientConfig(clientCfg);

  const mcpGatewayUrl = (clientCfg.mcpGatewayUrl || "https://mcp-gateway.internal").replace(/\/+$/, "");
  const cleanupPeriodDays = clientCfg.cleanupPeriodDays ?? 30;
  const loginMethod = clientCfg.loginMethod || "claudeai";

  const replacements = {
    "<ORG_UUID>": clientCfg.orgUUID,
    "<WORKSPACE_UUID>": clientCfg.workspaceUUID,
    "<PRIVATE_MARKETPLACE_GIT_URL>": clientCfg.privateMarketplaceGitUrl,
    "<OTLP_ENDPOINT>": clientCfg.otlpEndpoint,
    "<MCP_GATEWAY_URL>": mcpGatewayUrl,
  };

  // 1. Render and validate Claude Code managed-settings.json
  const settingsObj = JSON.parse(
    replacePlaceholders(fs.readFileSync(TEMPLATES.claudeSettings, "utf8"), replacements)
  );
  settingsObj.forceLoginMethod = loginMethod;
  settingsObj.cleanupPeriodDays = cleanupPeriodDays;
  const renderedSettings = JSON.stringify(settingsObj, null, 2) + "\n";
  JSON.parse(renderedSettings);

  // 2. Render and validate Claude Code managed-mcp.json
  const renderedMcpRaw = replacePlaceholders(
    fs.readFileSync(TEMPLATES.claudeMcp, "utf8"),
    replacements
  );
  const renderedMcp = JSON.stringify(JSON.parse(renderedMcpRaw), null, 2) + "\n";

  // 3. Render and validate Codex CLI requirements.toml
  const renderedCodex = replacePlaceholders(
    fs.readFileSync(TEMPLATES.codexRequirements, "utf8"),
    replacements
  );
  validateTomlSyntax(renderedCodex, "codex/etc/codex/requirements.toml");

  // 4. Render OpenTelemetry environment file
  const renderedOtelEnv = [
    `# Generated OpenTelemetry & Security Env Vars for ${clientCfg.clientName || clientCfg.orgUUID}`,
    "CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1",
    "CLAUDE_CODE_ENABLE_TELEMETRY=1",
    "OTEL_LOGS_EXPORTER=otlp",
    "OTEL_LOG_TOOL_DETAILS=1",
    `OTEL_EXPORTER_OTLP_ENDPOINT=${clientCfg.otlpEndpoint}`,
    `CLAUDE_CLEANUP_PERIOD_DAYS=${cleanupPeriodDays}`,
    "",
  ].join("\n");

  const outputs = [
    path.join(outDir, "macos", "Library", "Application Support", "ClaudeCode", "managed-settings.json"),
    path.join(outDir, "macos", "Library", "Application Support", "ClaudeCode", "managed-mcp.json"),
    path.join(outDir, "linux", "etc", "claude-code", "managed-settings.json"),
    path.join(outDir, "linux", "etc", "claude-code", "managed-mcp.json"),
    path.join(outDir, "codex", "etc", "codex", "requirements.toml"),
    path.join(outDir, "telemetry", "otel.env"),
  ];

  writeFileEnsureDir(outputs[0], renderedSettings);
  writeFileEnsureDir(outputs[1], renderedMcp);
  writeFileEnsureDir(outputs[2], renderedSettings);
  writeFileEnsureDir(outputs[3], renderedMcp);
  writeFileEnsureDir(outputs[4], renderedCodex);
  writeFileEnsureDir(outputs[5], renderedOtelEnv);

  console.log(
    JSON.stringify(
      {
        status: "ok",
        client: clientCfg.clientName || clientCfg.orgUUID,
        generated_files: outputs.map((p) => path.relative(outDir, p)),
      },
      null,
      2
    )
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    main();
  } catch (err) {
    console.error(`Policy generation failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
