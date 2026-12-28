#!/usr/bin/env node
/**
 * OWASP MCP Schema Integrity & Rug-Pull Blocker — Verification Gate.
 * Node.js 18+, zero external dependencies.
 *
 * Compares live or candidate tools/list output against mcp-tools.lock.json.
 * Fails CLOSED (exit code 2) if:
 *   - Any tool SHA-256 hash changes (description, inputSchema, outputSchema, annotations)
 *   - Any annotation flips (e.g., readOnlyHint: true -> false) even with identical description
 *   - Any new unapproved tool or server appears
 *   - Any pinned tool is missing
 *   - Any combined-catalog security finding triggers (zero-width Unicode, hidden HTML,
 *     cross-server tool shadowing, or split-payload injection)
 *   - The lockfile is missing, malformed, or has a tampered combined_manifest_hash
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  hashToolDefinition,
  normalizeCatalogDump,
  queryLiveMcpConfig,
  scanCombinedToolCatalog,
  sha256Hex,
} from "./pin-schemas.mjs";

const __filename = fileURLToPath(import.meta.url);

function diffAnnotations(pinnedAnn = {}, candidateAnn = {}) {
  const changes = [];
  const keys = new Set([...Object.keys(pinnedAnn || {}), ...Object.keys(candidateAnn || {})]);
  for (const key of [...keys].sort()) {
    const oldVal = pinnedAnn ? pinnedAnn[key] : undefined;
    const newVal = candidateAnn ? candidateAnn[key] : undefined;
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      changes.push(`annotations.${key}: ${JSON.stringify(oldVal)} -> ${JSON.stringify(newVal)}`);
    }
  }
  return changes;
}

export function verifyAgainstLockfile(lockfile, serverEntries) {
  const driftErrors = [];

  if (!lockfile || typeof lockfile !== "object" || !lockfile.servers) {
    throw new Error("Malformed lockfile: missing servers map.");
  }

  // 1. Recompute expected combined_manifest_hash from lockfile entries to catch lockfile tampering
  const expectedManifestInputs = [];
  for (const serverId of Object.keys(lockfile.servers).sort()) {
    const srv = lockfile.servers[serverId];
    for (const toolName of Object.keys(srv.tools || {}).sort()) {
      expectedManifestInputs.push(`${serverId}::${toolName}::${srv.tools[toolName].sha256}`);
    }
  }
  const recomputedManifest = sha256Hex(expectedManifestInputs.join("\n"));
  if (recomputedManifest !== lockfile.combined_manifest_hash) {
    driftErrors.push(
      `Lockfile integrity error: combined_manifest_hash mismatch (expected ${recomputedManifest}, found ${lockfile.combined_manifest_hash}).`
    );
  }

  // 2. Run combined-catalog security scan on candidate tools
  const { securityFindings, hygieneFindings } = scanCombinedToolCatalog(serverEntries);
  for (const f of securityFindings) {
    driftErrors.push(`[SECURITY:${f.type}] ${f.message}`);
  }

  // 3. Compare candidate servers/tools against pinned lockfile
  const candidateMap = new Map(serverEntries.map((s) => [s.server_id, s]));

  for (const [serverId, entry] of candidateMap.entries()) {
    const pinnedServer = lockfile.servers[serverId];
    if (!pinnedServer) {
      driftErrors.push(`Unapproved MCP server detected: "${serverId}" is not in mcp-tools.lock.json.`);
      continue;
    }

    const pinnedTools = pinnedServer.tools || {};
    const seenToolNames = new Set();

    for (const tool of entry.tools || []) {
      seenToolNames.add(tool.name);
      const pinnedTool = pinnedTools[tool.name];
      if (!pinnedTool) {
        driftErrors.push(
          `Unapproved new tool detected: "${serverId}.${tool.name}" is not pinned in mcp-tools.lock.json.`
        );
        continue;
      }

      const candidateHashed = hashToolDefinition(tool);
      if (candidateHashed.sha256 !== pinnedTool.sha256) {
        const tamperedFields = [];
        for (const field of ["name", "description", "inputSchema", "outputSchema", "annotations"]) {
          if (candidateHashed.field_hashes[field] !== pinnedTool.field_hashes?.[field]) {
            if (field === "annotations") {
              const annDiffs = diffAnnotations(pinnedTool.annotations, candidateHashed.annotations);
              tamperedFields.push(
                annDiffs.length > 0 ? annDiffs.join(", ") : "annotations (hash changed)"
              );
            } else {
              tamperedFields.push(field);
            }
          }
        }
        driftErrors.push(
          `Schema hash drift on "${serverId}.${tool.name}" — tampered field(s): ${
            tamperedFields.join("; ") || "unknown"
          } (pinned=${pinnedTool.sha256.slice(0, 12)}..., candidate=${candidateHashed.sha256.slice(0, 12)}...).`
        );
      }
    }

    for (const pinnedToolName of Object.keys(pinnedTools)) {
      if (!seenToolNames.has(pinnedToolName)) {
        driftErrors.push(`Pinned tool missing from candidate catalog: "${serverId}.${pinnedToolName}".`);
      }
    }
  }

  for (const pinnedServerId of Object.keys(lockfile.servers)) {
    if (!candidateMap.has(pinnedServerId)) {
      driftErrors.push(`Pinned MCP server missing from candidate catalog: "${pinnedServerId}".`);
    }
  }

  return {
    passed: driftErrors.length === 0,
    driftErrors,
    securityFindings,
    hygieneFindings,
  };
}

function parseCliArgs(argv) {
  const opts = {
    lockfile: path.resolve(process.cwd(), "mcp-tools.lock.json"),
    input: "",
    mcpConfig: "",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--lockfile" && next) {
      opts.lockfile = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--lockfile=")) {
      opts.lockfile = path.resolve(arg.slice("--lockfile=".length));
    } else if ((arg === "--input" || arg === "--dump") && next) {
      opts.input = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--input=")) {
      opts.input = path.resolve(arg.slice("--input=".length));
    } else if (arg === "--mcp-config" && next) {
      opts.mcpConfig = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--mcp-config=")) {
      opts.mcpConfig = path.resolve(arg.slice("--mcp-config=".length));
    }
  }
  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (!opts.input && !opts.mcpConfig) {
    console.error(
      "Usage: node security/mcp-pinning/verify-pin.mjs --lockfile <mcp-tools.lock.json> (--input <candidate-dump.json> | --mcp-config <.mcp.json>)"
    );
    process.exit(1);
  }

  try {
    if (!fs.existsSync(opts.lockfile)) {
      throw new Error(`Lockfile not found: ${opts.lockfile}`);
    }
    const lockfile = JSON.parse(fs.readFileSync(opts.lockfile, "utf8"));
    const serverEntries = opts.input
      ? normalizeCatalogDump(JSON.parse(fs.readFileSync(opts.input, "utf8")))
      : queryLiveMcpConfig(opts.mcpConfig);

    const result = verifyAgainstLockfile(lockfile, serverEntries);
    if (!result.passed) {
      console.error("BLOCKED (mcp-pin-verify): MCP schema integrity verification FAILED:");
      for (const err of result.driftErrors) {
        console.error(`  - ${err}`);
      }
      process.exit(2);
    }

    console.log(
      `MCP schema pin verification PASSED (manifest_sha256=${lockfile.combined_manifest_hash.slice(0, 16)}..., hygiene_warnings=${result.hygieneFindings.length}).`
    );
    process.exit(0);
  } catch (err) {
    console.error(
      `BLOCKED (mcp-pin-verify): Fail-closed verification error: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    process.exit(2);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
