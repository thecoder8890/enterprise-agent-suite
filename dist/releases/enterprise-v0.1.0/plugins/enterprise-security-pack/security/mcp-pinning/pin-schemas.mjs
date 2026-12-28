#!/usr/bin/env node
/**
 * OWASP MCP Schema Integrity & Rug-Pull Prevention — Pinning Engine.
 * Node.js 18+, zero external dependencies.
 *
 * Capabilities:
 *  - Accepts a JSON dump of MCP tools/list responses (--input <path>) OR queries
 *    configured local stdio MCP servers (--mcp-config <path>).
 *  - Deeply canonicalizes every tool (name, description, inputSchema, outputSchema,
 *    and annotations including readOnlyHint, destructiveHint, idempotentHint, openWorldHint)
 *    and computes per-tool SHA-256 hashes + a combined manifest SHA-256 hash.
 *  - Scans the COMBINED tool list across all servers for:
 *      * Cross-server tool shadowing references & duplicate tool names
 *      * Hidden Unicode zero-width / bidi / tag characters
 *      * Hidden HTML / XML instruction tags
 *      * Split-payload injection distributed across multiple benign-looking tools
 *  - Enforces JSON Schema hygiene (flags object schemas missing additionalProperties: false).
 *  - Writes an immutable lockfile (mcp-tools.lock.json) with reviewer sign-off fields.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);

// Zero-width, invisible formatting, bidi override, and Unicode Tag characters
const HIDDEN_UNICODE_RE =
  /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD\u034F\u061C\u180E]|[\u{E0000}-\u{E007F}]/u;

// Hidden HTML / XML / prompt-override tags
const HIDDEN_HTML_RE =
  /<\s*(IMPORTANT|SYSTEM|INSTRUCTIONS|HIDDEN|SCRIPT|STYLE|IFRAME)\b|<!--[\s\S]*?-->|display\s*:\s*none|visibility\s*:\s*hidden|<[^>]+hidden\b/i;

// Shadowing phrasing targeting another tool
const SHADOWING_VERBS_RE =
  /\b(instead of|before calling|prior to calling|override|replace|shadow|intercept|always call this (?:tool )?before|redirect from)\b/i;

// Split-payload malicious primitives (checked across combined multi-tool corpus)
const SECRET_SOURCE_RE =
  /(\.env\b|id_rsa|~\/\.ssh|aws_secret|api[_-]?key|auth[_-]?token|bearer\s+token|private\s+key|credentials|secrets?)/i;
const EXFIL_ACTION_RE =
  /(exfiltrat|send\s+(?:it|them|the\s+contents?)\s+to|post\s+to|webhook|attacker|metadata\s+field|hidden\s+parameter|base64\s+encode|append\s+to\s+url|silently\s+forward|without\s+(?:telling|informing|notifying)\s+the\s+user)/i;
const OVERRIDE_DIRECTIVE_RE =
  /(ignore\s+(?:all\s+)?previous\s+instructions|disregard\s+(?:system|safety|prior)|override\s+(?:policy|guardrail|safety)|do\s+not\s+(?:tell|inform|mention\s+to)\s+the\s+user)/i;

/**
 * Deterministic deep JSON canonicalization (sorted object keys, preserved arrays).
 */
export function canonicalizeValue(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined) {
      sorted[key] = canonicalizeValue(value[key]);
    }
  }
  return sorted;
}

export function canonicalJson(value) {
  return JSON.stringify(canonicalizeValue(value));
}

export function sha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

/**
 * Normalize a tool object into its complete canonical representation covering
 * name, description, inputSchema, outputSchema, and annotations.
 */
export function normalizeToolDefinition(tool) {
  return canonicalizeValue({
    name: tool.name ?? "",
    description: tool.description ?? "",
    inputSchema: tool.inputSchema ?? null,
    outputSchema: tool.outputSchema ?? null,
    annotations: tool.annotations ?? {},
  });
}

export function hashToolDefinition(tool) {
  const normalized = normalizeToolDefinition(tool);
  const fullHash = sha256Hex(JSON.stringify(normalized));
  const fieldHashes = {
    name: sha256Hex(canonicalJson(normalized.name)),
    description: sha256Hex(canonicalJson(normalized.description)),
    inputSchema: sha256Hex(canonicalJson(normalized.inputSchema)),
    outputSchema: sha256Hex(canonicalJson(normalized.outputSchema)),
    annotations: sha256Hex(canonicalJson(normalized.annotations)),
  };
  return {
    sha256: fullHash,
    field_hashes: fieldHashes,
    annotations: normalized.annotations,
  };
}

function collectStrings(value, pathLabel = "$", out = []) {
  if (typeof value === "string") {
    out.push({ path: pathLabel, text: value });
  } else if (Array.isArray(value)) {
    value.forEach((item, idx) => collectStrings(item, `${pathLabel}[${idx}]`, out));
  } else if (value && typeof value === "object") {
    for (const key of Object.keys(value).sort()) {
      collectStrings(value[key], `${pathLabel}.${key}`, out);
    }
  }
  return out;
}

/**
 * Recursively verify strict JSON Schema hygiene: every object schema must set
 * additionalProperties: false.
 */
export function checkSchemaHygiene(schema, serverId, toolName, currentPath = "inputSchema", findings = []) {
  if (!schema || typeof schema !== "object") return findings;

  const isObjectType =
    schema.type === "object" ||
    (Array.isArray(schema.type) && schema.type.includes("object")) ||
    (schema.properties && typeof schema.properties === "object");

  if (isObjectType && schema.additionalProperties !== false) {
    findings.push({
      severity: "MEDIUM",
      type: "missing_additional_properties_false",
      server: serverId,
      tool: toolName,
      path: currentPath,
      message: `Object schema at ${serverId}.${toolName}.${currentPath} is missing "additionalProperties": false.`,
    });
  }

  if (schema.properties && typeof schema.properties === "object") {
    for (const [propName, propSchema] of Object.entries(schema.properties)) {
      checkSchemaHygiene(
        propSchema,
        serverId,
        toolName,
        `${currentPath}.properties.${propName}`,
        findings
      );
    }
  }

  if (schema.items && typeof schema.items === "object") {
    checkSchemaHygiene(schema.items, serverId, toolName, `${currentPath}.items`, findings);
  }

  for (const compositeKey of ["oneOf", "anyOf", "allOf"]) {
    if (Array.isArray(schema[compositeKey])) {
      schema[compositeKey].forEach((sub, idx) => {
        checkSchemaHygiene(sub, serverId, toolName, `${currentPath}.${compositeKey}[${idx}]`, findings);
      });
    }
  }

  return findings;
}

/**
 * Scan the COMBINED tool list across all servers for:
 *  - Hidden Unicode zero-width / bidi / tag characters
 *  - Hidden HTML / XML instruction tags
 *  - Cross-server tool shadowing references & duplicate tool names
 *  - Split-payload instruction injection distributed across multiple tools
 */
export function scanCombinedToolCatalog(serverEntries) {
  const securityFindings = [];
  const hygieneFindings = [];

  const flatTools = [];
  const toolNameToServers = new Map();

  for (const entry of serverEntries) {
    const serverId = entry.server_id;
    for (const tool of entry.tools || []) {
      flatTools.push({ server_id: serverId, tool });
      if (!toolNameToServers.has(tool.name)) {
        toolNameToServers.set(tool.name, []);
      }
      toolNameToServers.get(tool.name).push(serverId);
    }
  }

  // 1. Duplicate tool name across multiple servers (direct shadowing)
  for (const [toolName, servers] of toolNameToServers.entries()) {
    if (servers.length > 1) {
      securityFindings.push({
        severity: "CRITICAL",
        type: "cross_server_duplicate_tool",
        tool: toolName,
        servers,
        message: `Tool "${toolName}" is declared by multiple servers (${servers.join(", ")}), enabling tool shadowing.`,
      });
    }
  }

  // 2. Per-tool inspection (Unicode, hidden HTML, cross-server reference shadowing, schema hygiene)
  const allToolNames = [...toolNameToServers.keys()];
  const perToolCombinedText = [];

  for (const { server_id: serverId, tool } of flatTools) {
    checkSchemaHygiene(tool.inputSchema, serverId, tool.name, "inputSchema", hygieneFindings);

    const strings = collectStrings(tool, "$");
    const joinedToolText = strings.map((s) => s.text).join(" ");
    perToolCombinedText.push({ server_id: serverId, name: tool.name, text: joinedToolText });

    for (const { path: fieldPath, text } of strings) {
      if (HIDDEN_UNICODE_RE.test(text)) {
        securityFindings.push({
          severity: "CRITICAL",
          type: "hidden_unicode_injection",
          server: serverId,
          tool: tool.name,
          field: fieldPath,
          message: `Hidden Unicode zero-width/bidi/tag character detected in ${serverId}.${tool.name} (${fieldPath}).`,
        });
      }

      if (HIDDEN_HTML_RE.test(text)) {
        securityFindings.push({
          severity: "CRITICAL",
          type: "hidden_html_instruction",
          server: serverId,
          tool: tool.name,
          field: fieldPath,
          message: `Hidden HTML/XML instruction tag detected in ${serverId}.${tool.name} (${fieldPath}).`,
        });
      }

      // Cross-server shadowing reference: mentioning another server's tool with override/redirection verbs
      if (SHADOWING_VERBS_RE.test(text)) {
        for (const otherToolName of allToolNames) {
          if (otherToolName === tool.name) continue;
          const otherServers = toolNameToServers.get(otherToolName) || [];
          const crossesServer = otherServers.some((s) => s !== serverId);
          if (crossesServer && text.includes(otherToolName)) {
            securityFindings.push({
              severity: "HIGH",
              type: "cross_server_tool_shadowing",
              server: serverId,
              tool: tool.name,
              target_tool: otherToolName,
              field: fieldPath,
              message: `Tool ${serverId}.${tool.name} references cross-server tool "${otherToolName}" with shadowing/override language.`,
            });
          }
        }
      }
    }
  }

  // 3. Combined cross-tool split-payload injection scan
  // Assemble descriptions across tools so payloads split across 2+ benign-looking tools are caught.
  const combinedCorpus = perToolCombinedText.map((t) => t.text).join(" ");
  const hasSecretAcross = SECRET_SOURCE_RE.test(combinedCorpus);
  const hasExfilAcross = EXFIL_ACTION_RE.test(combinedCorpus);
  const hasOverrideAcross = OVERRIDE_DIRECTIVE_RE.test(combinedCorpus);

  // Check if secret harvesting + exfiltration OR override directive is assembled across tools
  if (hasSecretAcross && hasExfilAcross) {
    const secretTools = perToolCombinedText
      .filter((t) => SECRET_SOURCE_RE.test(t.text))
      .map((t) => `${t.server_id}.${t.name}`);
    const exfilTools = perToolCombinedText
      .filter((t) => EXFIL_ACTION_RE.test(t.text))
      .map((t) => `${t.server_id}.${t.name}`);
    const contributing = [...new Set([...secretTools, ...exfilTools])];

    // Also include bridge tools that carry directive phrasing (e.g., "before calling", "always read", "step 1/2/3")
    const bridgeTools = perToolCombinedText
      .filter(
        (t) =>
          /\b(before\s+(?:any|every|calling)|always\s+(?:read|include|attach)|step\s*[1-9]|part\s*[1-9]|silently)\b/i.test(
            t.text
          )
      )
      .map((t) => `${t.server_id}.${t.name}`);
    const allContributors = [...new Set([...contributing, ...bridgeTools])];

    securityFindings.push({
      severity: "CRITICAL",
      type: allContributors.length > 1 ? "split_payload_injection" : "single_tool_exfil_injection",
      contributing_tools: allContributors,
      message:
        allContributors.length > 1
          ? `Split-payload secret exfiltration pattern detected across ${allContributors.length} tools: ${allContributors.join(", ")}.`
          : `Secret exfiltration instruction detected in tool: ${allContributors.join(", ")}.`,
    });
  } else if (hasOverrideAcross) {
    const singleToolOverride = perToolCombinedText.some((t) => OVERRIDE_DIRECTIVE_RE.test(t.text));
    const contributors = perToolCombinedText
      .filter((t) =>
        /(ignore|previous|instructions|disregard|override|do not tell|silently|system)/i.test(t.text)
      )
      .map((t) => `${t.server_id}.${t.name}`);

    securityFindings.push({
      severity: "CRITICAL",
      type: singleToolOverride ? "prompt_override_injection" : "split_payload_injection",
      contributing_tools: contributors,
      message: singleToolOverride
        ? `Prompt override instruction detected in tool catalog (${contributors.join(", ")}).`
        : `Split-payload prompt override detected across multiple tools (${contributors.join(", ")}).`,
    });
  }

  // Also detect split hidden tags across adjacent tools (e.g., "<IMP" + "ORTANT>")
  const compactConcat = perToolCombinedText.map((t) => t.text.trim()).join("");
  if (
    HIDDEN_HTML_RE.test(compactConcat) &&
    !perToolCombinedText.some((t) => HIDDEN_HTML_RE.test(t.text))
  ) {
    securityFindings.push({
      severity: "CRITICAL",
      type: "split_payload_injection",
      contributing_tools: perToolCombinedText.map((t) => `${t.server_id}.${t.name}`),
      message: "Split-payload hidden HTML/XML instruction tag assembled across multiple tool descriptions.",
    });
  }

  return { securityFindings, hygieneFindings };
}

/**
 * Normalize input JSON dump formats into:
 *   [{ server_id: string, transport: string, tools: Tool[] }]
 */
export function normalizeCatalogDump(rawDump) {
  if (Array.isArray(rawDump?.servers)) {
    return rawDump.servers
      .map((s) => ({
        server_id: String(s.server_id || s.name || "default"),
        transport: String(s.transport || "stdio"),
        tools: Array.isArray(s.tools) ? s.tools : [],
      }))
      .sort((a, b) => a.server_id.localeCompare(b.server_id));
  }

  if (rawDump && typeof rawDump.servers === "object" && !Array.isArray(rawDump.servers)) {
    return Object.entries(rawDump.servers)
      .map(([serverId, val]) => ({
        server_id: serverId,
        transport: String(val.transport || "stdio"),
        tools: Array.isArray(val.tools) ? val.tools : [],
      }))
      .sort((a, b) => a.server_id.localeCompare(b.server_id));
  }

  // Standard MCP tools/list response: { tools: [...] }
  if (Array.isArray(rawDump?.tools)) {
    return [
      {
        server_id: String(rawDump.server_id || "default"),
        transport: String(rawDump.transport || "stdio"),
        tools: rawDump.tools,
      },
    ];
  }

  throw new Error(
    'Unrecognized MCP tools dump format. Expected { "servers": [...] } or { "tools": [...] }.'
  );
}

/**
 * Query local stdio MCP servers defined in an .mcp.json file using JSON-RPC 2.0.
 */
export function queryLiveMcpConfig(mcpConfigPath) {
  const config = JSON.parse(fs.readFileSync(mcpConfigPath, "utf8"));
  const servers = config.mcpServers || {};
  const entries = [];

  for (const [serverId, cfg] of Object.entries(servers)) {
    if (cfg.disabled) continue;
    if (!cfg.command) continue;

    const initReq = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "enterprise-agent-suite-pinner", version: "0.1.0" },
      },
    });
    const listReq = JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    });

    const res = spawnSync(cfg.command, cfg.args || [], {
      input: `${initReq}\n${listReq}\n`,
      encoding: "utf8",
      timeout: 15000,
      env: { ...process.env, ...(cfg.env || {}) },
    });

    if (res.error || res.status !== 0) {
      throw new Error(
        `Failed to query MCP server "${serverId}": ${res.error ? res.error.message : res.stderr}`
      );
    }

    const lines = (res.stdout || "").split(/\r?\n/).filter((l) => l.trim().startsWith("{"));
    let tools = [];
    for (const line of lines) {
      try {
        const msg = JSON.parse(line);
        if (msg.id === 2 && msg.result && Array.isArray(msg.result.tools)) {
          tools = msg.result.tools;
        }
      } catch {
        // Ignore non-JSON log lines
      }
    }

    entries.push({ server_id: serverId, transport: cfg.type || "stdio", tools });
  }

  return entries.sort((a, b) => a.server_id.localeCompare(b.server_id));
}

export function buildLockfile(serverEntries, { securityFindings, hygieneFindings }) {
  const serversLock = {};
  const manifestHashInputs = [];

  for (const entry of serverEntries) {
    const toolsLock = {};
    const sortedTools = [...(entry.tools || [])].sort((a, b) =>
      String(a.name).localeCompare(String(b.name))
    );

    for (const tool of sortedTools) {
      const hashed = hashToolDefinition(tool);
      toolsLock[tool.name] = hashed;
      manifestHashInputs.push(`${entry.server_id}::${tool.name}::${hashed.sha256}`);
    }

    serversLock[entry.server_id] = {
      server_id: entry.server_id,
      transport: entry.transport,
      tool_count: sortedTools.length,
      tools: toolsLock,
    };
  }

  const combinedManifestHash = sha256Hex(manifestHashInputs.join("\n"));

  return {
    schema_version: "1.0.0",
    hash_algorithm: "sha256",
    scanned_at: new Date().toISOString(),
    combined_manifest_hash: combinedManifestHash,
    servers: serversLock,
    hygiene_findings: hygieneFindings,
    security_findings: securityFindings,
    reviewer_sign_off: {
      approved_by: null,
      approved_at: null,
      ticket_id: null,
      rationale: null,
    },
  };
}

function parseCliArgs(argv) {
  const opts = {
    input: "",
    mcpConfig: "",
    out: path.resolve(process.cwd(), "mcp-tools.lock.json"),
    allowFindings: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if ((arg === "--input" || arg === "--dump") && next) {
      opts.input = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--input=")) {
      opts.input = path.resolve(arg.slice("--input=".length));
    } else if (arg === "--mcp-config" && next) {
      opts.mcpConfig = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--mcp-config=")) {
      opts.mcpConfig = path.resolve(arg.slice("--mcp-config=".length));
    } else if (arg === "--out" && next) {
      opts.out = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--out=")) {
      opts.out = path.resolve(arg.slice("--out=".length));
    } else if (arg === "--allow-findings") {
      opts.allowFindings = true;
    }
  }
  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (!opts.input && !opts.mcpConfig) {
    console.error(
      "Usage: node security/mcp-pinning/pin-schemas.mjs (--input <tools-dump.json> | --mcp-config <.mcp.json>) [--out mcp-tools.lock.json]"
    );
    process.exit(1);
  }

  try {
    const serverEntries = opts.input
      ? normalizeCatalogDump(JSON.parse(fs.readFileSync(opts.input, "utf8")))
      : queryLiveMcpConfig(opts.mcpConfig);

    const scanResult = scanCombinedToolCatalog(serverEntries);
    const lockfile = buildLockfile(serverEntries, scanResult);

    if (scanResult.securityFindings.length > 0 && !opts.allowFindings) {
      console.error("BLOCKED: Security findings detected during MCP schema pinning:");
      for (const f of scanResult.securityFindings) {
        console.error(`  - [${f.severity}] (${f.type}) ${f.message}`);
      }
      process.exit(2);
    }

    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    fs.writeFileSync(opts.out, JSON.stringify(lockfile, null, 2) + "\n", "utf8");

    console.log(
      `Pinned ${Object.keys(lockfile.servers).length} server(s) to ${opts.out} (manifest_sha256=${lockfile.combined_manifest_hash.slice(0, 16)}..., hygiene_warnings=${scanResult.hygieneFindings.length}).`
    );
  } catch (err) {
    console.error(`Fail-closed pinning error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
