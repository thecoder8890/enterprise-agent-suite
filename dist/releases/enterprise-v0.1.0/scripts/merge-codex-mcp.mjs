#!/usr/bin/env node
/**
 * Add-only TOML merger for Codex CLI MCP server configuration.
 * Node.js 18+, zero external dependencies.
 *
 * Appends [mcp_servers.github] and [mcp_servers.sentry] from
 * templates/codex-mcp-snippet.toml into .codex/config.toml (or --target <path>)
 * WITHOUT overwriting any user-defined servers, credentials, or existing sections.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  let targetPath = path.join(REPO_ROOT, ".codex", "config.toml");
  let snippetPath = path.join(REPO_ROOT, "templates", "codex-mcp-snippet.toml");
  let dryRun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--target" && argv[i + 1]) {
      targetPath = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--target=")) {
      targetPath = path.resolve(arg.slice("--target=".length));
    } else if (arg === "--snippet" && argv[i + 1]) {
      snippetPath = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--snippet=")) {
      snippetPath = path.resolve(arg.slice("--snippet=".length));
    } else if (arg === "--dry-run") {
      dryRun = true;
    }
  }

  return { targetPath, snippetPath, dryRun };
}

/**
 * Split a TOML snippet into named table blocks starting at [table.header].
 */
export function extractTomlSections(tomlText) {
  const normalized = tomlText.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const sections = [];

  let current = null;
  for (const line of lines) {
    const headerMatch = line.match(/^\s*\[([^\]]+)\]\s*(?:#.*)?$/);
    if (headerMatch) {
      if (current) {
        sections.push({
          header: current.header,
          body: current.lines.join("\n").trimEnd(),
        });
      }
      current = { header: headerMatch[1].trim(), lines: [line] };
    } else if (current) {
      current.lines.push(line);
    }
  }

  if (current) {
    sections.push({
      header: current.header,
      body: current.lines.join("\n").trimEnd(),
    });
  }

  return sections;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function mergeCodexMcpToml(existingToml, snippetToml) {
  const sections = extractTomlSections(snippetToml);
  const added = [];
  const skipped = [];
  const blocksToAppend = [];

  for (const section of sections) {
    const headerRe = new RegExp(`^\\s*\\[${escapeRegex(section.header)}\\]\\s*(?:#.*)?$`, "m");
    if (headerRe.test(existingToml)) {
      skipped.push(section.header);
    } else {
      added.push(section.header);
      blocksToAppend.push(section.body);
    }
  }

  if (blocksToAppend.length === 0) {
    return { merged: existingToml, added, skipped };
  }

  const base = existingToml.replace(/\r\n/g, "\n").trimEnd();
  const separator = base.length > 0 ? "\n\n" : "";
  const merged = `${base}${separator}${blocksToAppend.join("\n\n")}\n`;
  return { merged, added, skipped };
}

function main() {
  const { targetPath, snippetPath, dryRun } = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(snippetPath)) {
    console.error(`Snippet file not found: ${snippetPath}`);
    process.exit(1);
  }

  const snippetToml = fs.readFileSync(snippetPath, "utf8");
  const existingToml = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, "utf8") : "";

  const { merged, added, skipped } = mergeCodexMcpToml(existingToml, snippetToml);

  if (!dryRun && added.length > 0) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, merged, "utf8");
  }

  console.log(
    JSON.stringify({
      target: targetPath,
      dryRun,
      added,
      skipped,
    })
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
