#!/usr/bin/env node
/**
 * Automated CycloneDX-compatible AI Bill of Materials (AIBOM) Generator
 * for enterprise-agent-suite (Node.js 18+, zero external dependencies).
 *
 * Outputs:
 *   - security/aibom.json (CycloneDX 1.6-compatible JSON)
 *   - security/AIBOM.md   (Auditor-readable Markdown inventory)
 *
 * Supports --check to verify zero drift against committed security/aibom.json and security/AIBOM.md.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const OUT_JSON = path.join(REPO_ROOT, "security", "aibom.json");
const OUT_MD = path.join(REPO_ROOT, "security", "AIBOM.md");
const checkOnly = process.argv.includes("--check");

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function sha256String(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function rel(p) {
  return path.relative(REPO_ROOT, p).replace(/\\/g, "/");
}

function deterministicUuidFromHex(hex) {
  return `urn:uuid:${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function collectSkills() {
  const skillsDir = path.join(REPO_ROOT, ".agents", "skills");
  if (!fs.existsSync(skillsDir)) return [];

  const dirs = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  return dirs.map((name) => {
    const skillPath = path.join(skillsDir, name, "SKILL.md");
    const raw = fs.readFileSync(skillPath, "utf8").replace(/\r\n/g, "\n");
    const endIdx = raw.indexOf("\n---", 4);
    const fm = endIdx !== -1 ? raw.slice(4, endIdx) : "";

    const license = (fm.match(/^license:\s*(.+)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, "") || "UNSPECIFIED";
    const allowedToolsRaw = (fm.match(/^allowed-tools:\s*(.+)$/m) || [])[1]?.trim() || "";
    const allowedTools = allowedToolsRaw
      ? allowedToolsRaw.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean)
      : [];

    const openaiYamlPath = path.join(skillsDir, name, "agents", "openai.yaml");
    let invocationMode = "implicit-default";
    if (fs.existsSync(openaiYamlPath)) {
      const yamlRaw = fs.readFileSync(openaiYamlPath, "utf8");
      const m = yamlRaw.match(/allow_implicit_invocation:\s*(true|false)/i);
      if (m) {
        invocationMode = m[1].toLowerCase() === "false" ? "explicit-only" : "implicit-allowed";
      }
    }

    return {
      name,
      path: rel(skillPath),
      sha256: sha256File(skillPath),
      license,
      allowed_tools: allowedTools,
      invocation_policy: invocationMode,
    };
  });
}

function collectSubagents() {
  const subagents = [];

  // 1. Claude Code subagents
  const claudeAgentsDir = path.join(REPO_ROOT, "plugins", "core-engineering", "agents");
  if (fs.existsSync(claudeAgentsDir)) {
    const files = fs.readdirSync(claudeAgentsDir).filter((f) => f.endsWith(".md")).sort();
    for (const file of files) {
      const fullPath = path.join(claudeAgentsDir, file);
      const raw = fs.readFileSync(fullPath, "utf8").replace(/\r\n/g, "\n");
      const endIdx = raw.indexOf("\n---", 4);
      const fm = endIdx !== -1 ? raw.slice(4, endIdx) : "";

      const name = (fm.match(/^name:\s*(.+)$/m) || [])[1]?.trim() || file.replace(/\.md$/, "");
      const toolsRaw = (fm.match(/^tools:\s*(.+)$/m) || [])[1]?.trim() || "";
      const tools = toolsRaw.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
      const model = (fm.match(/^model:\s*(.+)$/m) || [])[1]?.trim() || "default";
      const hasWrite = tools.some((t) => /^(Write|Edit|MultiEdit|Bash|apply_patch)$/i.test(t));

      subagents.push({
        name,
        harness: "claude-code",
        path: rel(fullPath),
        sha256: sha256File(fullPath),
        tools,
        posture: hasWrite ? "write-enabled" : "read-only",
        target_model: model,
      });
    }
  }

  // 2. Codex CLI subagents
  const codexAgentsDir = path.join(REPO_ROOT, ".codex", "agents");
  if (fs.existsSync(codexAgentsDir)) {
    const files = fs.readdirSync(codexAgentsDir).filter((f) => f.endsWith(".toml")).sort();
    for (const file of files) {
      const fullPath = path.join(codexAgentsDir, file);
      const raw = fs.readFileSync(fullPath, "utf8");
      const sandboxMode = (raw.match(/sandbox_mode\s*=\s*"([^"]+)"/) || [])[1] || "workspace-write";
      const model = (raw.match(/model\s*=\s*"([^"]+)"/) || [])[1] || "codex-default";

      subagents.push({
        name: file.replace(/\.toml$/, ""),
        harness: "codex-cli",
        path: rel(fullPath),
        sha256: sha256File(fullPath),
        tools: [sandboxMode],
        posture: sandboxMode === "read-only" ? "read-only" : "workspace-write",
        target_model: model,
      });
    }
  }

  return subagents;
}

function resolveHookScriptPath(command) {
  const normalized = command.replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, "plugins/core-engineering");
  const match = normalized.match(/(?:^|\s)((?:\.\/)?[^\s]+\.(?:sh|mjs|js))/);
  if (!match) return null;
  const candidate = path.resolve(REPO_ROOT, match[1]);
  return fs.existsSync(candidate) ? candidate : null;
}

function collectHooks() {
  const hookConfigs = [
    { harness: "claude-code", file: path.join(REPO_ROOT, "plugins", "core-engineering", "hooks", "hooks.json") },
    { harness: "codex-cli", file: path.join(REPO_ROOT, ".codex", "hooks.json") },
  ];

  const hooks = [];
  for (const cfg of hookConfigs) {
    if (!fs.existsSync(cfg.file)) continue;
    const parsed = JSON.parse(fs.readFileSync(cfg.file, "utf8"));
    const events = parsed.hooks || {};

    for (const eventName of Object.keys(events).sort()) {
      for (const entry of events[eventName]) {
        const matcher = entry.matcher || "*";
        for (const h of entry.hooks || []) {
          const cmd = h.command || "";
          const scriptAbs = resolveHookScriptPath(cmd);
          let failClosed = false;
          if (scriptAbs) {
            const scriptBody = fs.readFileSync(scriptAbs, "utf8");
            failClosed = /exit\s+2|process\.exit\(2\)|permissionDecision.*deny/i.test(scriptBody);
          }

          hooks.push({
            harness: cfg.harness,
            event: eventName,
            matcher,
            command: cmd,
            script_path: scriptAbs ? rel(scriptAbs) : "inline",
            sha256: scriptAbs ? sha256File(scriptAbs) : sha256String(cmd),
            fail_closed: failClosed,
          });
        }
      }
    }
  }

  return hooks;
}

function collectMcpServers() {
  const servers = [];
  const gatewayPolicyPath = path.join(
    REPO_ROOT,
    "security",
    "mcp-pinning",
    "gateway-configs",
    "mcp-reverse-proxy.json"
  );
  const gatewayPolicy = fs.existsSync(gatewayPolicyPath)
    ? JSON.parse(fs.readFileSync(gatewayPolicyPath, "utf8"))
    : {};
  const oauthServers = gatewayPolicy.oauth2_1?.servers || {};

  const DATA_CLASSIFICATION = {
    github: "confidential-source-and-ci",
    "github-gateway": "confidential-source-and-ci",
    sentry: "confidential-telemetry-and-pii",
    "sentry-gateway": "confidential-telemetry-and-pii",
    playwright: "internal-local-ui-verification",
  };

  // 1. Plugin .mcp.json
  const pluginMcpPath = path.join(REPO_ROOT, "plugins", "core-engineering", ".mcp.json");
  if (fs.existsSync(pluginMcpPath)) {
    const parsed = JSON.parse(fs.readFileSync(pluginMcpPath, "utf8"));
    for (const name of Object.keys(parsed.mcpServers || {}).sort()) {
      const s = parsed.mcpServers[name];
      const envVars = Object.values(s.env || {})
        .flatMap((v) => [...String(v).matchAll(/\$\{([A-Z0-9_]+)\}/g)].map((m) => m[1]));
      servers.push({
        name,
        source: rel(pluginMcpPath),
        transport: s.type || "stdio",
        opt_in_disabled: Boolean(s.disabled),
        pinned_lockfile_ref: "mcp-tools.lock.json (via security/mcp-pinning/verify-pin.mjs)",
        oauth_scopes: oauthServers[name]?.required_scopes || [],
        env_vars: envVars,
        data_classification: DATA_CLASSIFICATION[name] || "internal-restricted",
      });
    }
  }

  // 2. Enterprise managed-mcp.json
  const managedMcpPath = path.join(REPO_ROOT, "enterprise", "policies", "claude-code", "managed-mcp.json");
  if (fs.existsSync(managedMcpPath)) {
    const parsed = JSON.parse(fs.readFileSync(managedMcpPath, "utf8"));
    for (const name of Object.keys(parsed.mcpServers || {}).sort()) {
      const s = parsed.mcpServers[name];
      const baseKey = name.replace(/-gateway$/, "");
      const envVars = Object.values(s.headers || {})
        .flatMap((v) => [...String(v).matchAll(/\$\{([A-Z0-9_]+)\}/g)].map((m) => m[1]));
      servers.push({
        name,
        source: rel(managedMcpPath),
        transport: s.type || "http",
        opt_in_disabled: Boolean(s.disabled),
        pinned_lockfile_ref: "/etc/mcp-gateway/mcp-tools.lock.json",
        oauth_scopes: oauthServers[baseKey]?.required_scopes || [],
        env_vars: envVars,
        data_classification: DATA_CLASSIFICATION[name] || "internal-restricted",
      });
    }
  }

  return servers;
}

function collectRuntimeDependencies() {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const deps = [];

  deps.push({
    name: "node",
    version: pkg.engines?.node || ">=18.0.0",
    type: "runtime-engine",
    license: "MIT",
    scope: "required",
  });

  deps.push({
    name: "jq",
    version: "system-cli",
    type: "runtime-binary",
    license: "MIT",
    scope: "required-for-shell-hooks",
  });

  for (const [depType, map] of [
    ["dependency", pkg.dependencies || {}],
    ["devDependency", pkg.devDependencies || {}],
  ]) {
    for (const [name, version] of Object.entries(map).sort(([a], [b]) => a.localeCompare(b))) {
      deps.push({ name, version, type: depType, license: "SEE_LOCKFILE", scope: "npm" });
    }
  }

  // Track internal executable governance scripts as first-party components
  const scriptPaths = [
    "scripts/sync-skills.mjs",
    "scripts/test-hooks.mjs",
    "scripts/merge-codex-mcp.mjs",
    "scripts/run-parity-comparator.mjs",
    "scripts/render-client-policies.mjs",
    "scripts/generate-aibom.mjs",
    "scripts/build-release.mjs",
    "scripts/audit-repo-agent-posture.mjs",
    "scripts/compute-dora-metrics.mjs",
    "scripts/pilot-preflight-check.mjs",
    "scripts/agentops-audit.mjs",
    "scripts/calculate-agent-roi.mjs",
    "scripts/fleet-drift-check.mjs",
    "scripts/generate-model-routing-policy.mjs",
    "scripts/score-modernization-slices.mjs",
    "ci-templates/scripts/enforce-diff-budget.mjs",
    "security/mcp-pinning/pin-schemas.mjs",
    "security/mcp-pinning/verify-pin.mjs",
    "security/adversarial-probes/run-probes.mjs",
    "evals/validate-all.mjs",
    "evals/run-trigger-evals.mjs",
  ];

  const internalScripts = scriptPaths
    .filter((p) => fs.existsSync(path.join(REPO_ROOT, p)))
    .map((p) => ({
      path: p,
      sha256: sha256File(path.join(REPO_ROOT, p)),
      license: "MIT",
    }));

  return { pkg, runtime_dependencies: deps, internal_scripts: internalScripts };
}

function buildCycloneDxAibom() {
  const skills = collectSkills();
  const subagents = collectSubagents();
  const hooks = collectHooks();
  const mcpServers = collectMcpServers();
  const { pkg, runtime_dependencies: runtimeDeps, internal_scripts: internalScripts } =
    collectRuntimeDependencies();

  const components = [
    ...skills.map((s) => ({
      type: "data",
      "bom-ref": `skill:${s.name}`,
      name: s.name,
      version: pkg.version,
      licenses: [{ license: { id: s.license } }],
      hashes: [{ alg: "SHA-256", content: s.sha256 }],
      properties: [
        { name: "aibom:category", value: "agent-skill" },
        { name: "aibom:path", value: s.path },
        { name: "aibom:allowed-tools", value: s.allowed_tools.join(",") },
        { name: "aibom:invocation-policy", value: s.invocation_policy },
      ],
    })),
    ...subagents.map((a) => ({
      type: "application",
      "bom-ref": `subagent:${a.harness}:${a.name}`,
      name: `${a.harness}/${a.name}`,
      version: pkg.version,
      hashes: [{ alg: "SHA-256", content: a.sha256 }],
      properties: [
        { name: "aibom:category", value: "subagent" },
        { name: "aibom:path", value: a.path },
        { name: "aibom:posture", value: a.posture },
        { name: "aibom:tools", value: a.tools.join(",") },
        { name: "aibom:target-model", value: a.target_model },
      ],
    })),
    ...hooks.map((h, idx) => ({
      type: "application",
      "bom-ref": `hook:${h.harness}:${h.event}:${idx + 1}`,
      name: `${h.harness}/${h.event}/${path.basename(h.script_path)}`,
      version: pkg.version,
      hashes: [{ alg: "SHA-256", content: h.sha256 }],
      properties: [
        { name: "aibom:category", value: "lifecycle-hook" },
        { name: "aibom:matcher", value: h.matcher },
        { name: "aibom:script-path", value: h.script_path },
        { name: "aibom:fail-closed", value: String(h.fail_closed) },
      ],
    })),
    ...mcpServers.map((m) => ({
      type: "service",
      "bom-ref": `mcp:${m.source}:${m.name}`,
      name: m.name,
      version: pkg.version,
      properties: [
        { name: "aibom:category", value: "mcp-server" },
        { name: "aibom:source", value: m.source },
        { name: "aibom:transport", value: m.transport },
        { name: "aibom:opt-in-disabled", value: String(m.opt_in_disabled) },
        { name: "aibom:pinned-lockfile", value: m.pinned_lockfile_ref },
        { name: "aibom:oauth-scopes", value: m.oauth_scopes.join(",") },
        { name: "aibom:env-vars", value: m.env_vars.join(",") },
        { name: "aibom:data-classification", value: m.data_classification },
      ],
    })),
    ...runtimeDeps.map((d) => ({
      type: "library",
      "bom-ref": `runtime:${d.name}`,
      name: d.name,
      version: d.version,
      licenses: [{ license: { id: d.license } }],
      properties: [
        { name: "aibom:category", value: "runtime-dependency" },
        { name: "aibom:scope", value: d.scope },
      ],
    })),
  ];

  const fingerprint = sha256String(
    JSON.stringify({ skills, subagents, hooks, mcpServers, runtimeDeps, internalScripts })
  );

  return {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    serialNumber: deterministicUuidFromHex(fingerprint),
    version: 1,
    metadata: {
      component: {
        type: "application",
        name: pkg.name,
        version: pkg.version,
        description: pkg.description,
      },
      properties: [
        { name: "aibom:generator", value: "scripts/generate-aibom.mjs" },
        { name: "aibom:content-sha256", value: fingerprint },
        {
          name: "aibom:compliance-frameworks",
          value: "SOC2-Type-II, ISO-27001, EU-AI-Act, ISO-42001, NIST-AI-Agent-Standards",
        },
        { name: "aibom:zero-external-npm-deps", value: String(Object.keys(pkg.dependencies || {}).length === 0) },
      ],
    },
    components,
    "x-aibom": {
      skills,
      subagents,
      hooks,
      mcp_servers: mcpServers,
      runtime_dependencies: runtimeDeps,
      internal_scripts: internalScripts,
    },
  };
}

function renderMarkdown(bom) {
  const x = bom["x-aibom"];
  const lines = [
    "# AI Bill of Materials (AIBOM) — enterprise-agent-suite",
    "",
    `- **Format**: CycloneDX ${bom.specVersion} (\`security/aibom.json\`)`,
    `- **Deterministic Serial**: \`${bom.serialNumber}\``,
    `- **Content Fingerprint (SHA-256)**: \`${bom.metadata.properties.find((p) => p.name === "aibom:content-sha256")?.value}\``,
    "- **Compliance Alignment**: SOC 2 Type II, ISO 27001, EU AI Act, ISO 42001, NIST AI Agent Standards",
    `- **Inventory Totals**: ${x.skills.length} skills · ${x.subagents.length} subagents · ${x.hooks.length} lifecycle hooks · ${x.mcp_servers.length} MCP server definitions · ${x.runtime_dependencies.length} runtime dependencies`,
    "",
    "## 1. Canonical Skills (`.agents/skills/`)",
    "",
    "| Skill | Path | Invocation Policy | Allowed Tools | License | SHA-256 (prefix) |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |",
  ];

  for (const s of x.skills) {
    lines.push(
      `| \`${s.name}\` | \`${s.path}\` | ${s.invocation_policy} | ${s.allowed_tools.join(", ")} | ${s.license} | \`${s.sha256.slice(0, 16)}\` |`
    );
  }

  lines.push(
    "",
    "## 2. Subagents (Claude Code & Codex CLI)",
    "",
    "| Name | Harness | Posture | Tools / Sandbox | Target Model | Path |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |"
  );
  for (const a of x.subagents) {
    lines.push(
      `| \`${a.name}\` | ${a.harness} | **${a.posture}** | ${a.tools.join(", ")} | ${a.target_model} | \`${a.path}\` |`
    );
  }

  lines.push(
    "",
    "## 3. Lifecycle Hooks",
    "",
    "| Harness | Event | Matcher | Script Path | Fail-Closed | SHA-256 (prefix) |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |"
  );
  for (const h of x.hooks) {
    lines.push(
      `| ${h.harness} | \`${h.event}\` | \`${h.matcher}\` | \`${h.script_path}\` | ${h.fail_closed ? "YES" : "NO"} | \`${h.sha256.slice(0, 16)}\` |`
    );
  }

  lines.push(
    "",
    "## 4. MCP Servers (Opt-In & Gateway-Routed)",
    "",
    "| Server | Source | Transport | Opt-In Disabled | Lockfile Ref | OAuth Scopes / Env Vars | Data Classification |",
    "| :--- | :--- | :--- | :--- | :--- | :--- | :--- |"
  );
  for (const m of x.mcp_servers) {
    const auth = [
      m.oauth_scopes.length ? `scopes: ${m.oauth_scopes.join(", ")}` : null,
      m.env_vars.length ? `env: ${m.env_vars.join(", ")}` : null,
    ]
      .filter(Boolean)
      .join("; ") || "none";
    lines.push(
      `| \`${m.name}\` | \`${m.source}\` | ${m.transport} | ${m.opt_in_disabled ? "true" : "false"} | \`${m.pinned_lockfile_ref}\` | ${auth} | ${m.data_classification} |`
    );
  }

  lines.push(
    "",
    "## 5. Runtime Dependencies & Governance Scripts",
    "",
    "| Component | Version / Path | Scope | License |",
    "| :--- | :--- | :--- | :--- |"
  );
  for (const d of x.runtime_dependencies) {
    lines.push(`| \`${d.name}\` | \`${d.version}\` | ${d.scope} | ${d.license} |`);
  }
  for (const s of x.internal_scripts) {
    lines.push(`| \`${path.basename(s.path)}\` | \`${s.path}\` (\`${s.sha256.slice(0, 12)}\`) | first-party-script | ${s.license} |`);
  }

  return lines.join("\n") + "\n";
}

function main() {
  const bom = buildCycloneDxAibom();
  const jsonText = JSON.stringify(bom, null, 2) + "\n";
  const mdText = renderMarkdown(bom);

  if (checkOnly) {
    const jsonExists = fs.existsSync(OUT_JSON);
    const mdExists = fs.existsSync(OUT_MD);
    const jsonMatch = jsonExists && fs.readFileSync(OUT_JSON, "utf8") === jsonText;
    const mdMatch = mdExists && fs.readFileSync(OUT_MD, "utf8") === mdText;

    if (!jsonMatch || !mdMatch) {
      console.error(
        "AIBOM drift detected! Run `node scripts/generate-aibom.mjs` and commit updated security/aibom.json and security/AIBOM.md."
      );
      process.exit(1);
    }
    console.log("AIBOM check PASSED: security/aibom.json and security/AIBOM.md are up to date.");
    return;
  }

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JSON, jsonText, "utf8");
  fs.writeFileSync(OUT_MD, mdText, "utf8");

  const x = bom["x-aibom"];
  console.log(
    `Generated security/aibom.json and security/AIBOM.md (${x.skills.length} skills, ${x.subagents.length} subagents, ${x.hooks.length} hooks, ${x.mcp_servers.length} MCP servers).`
  );
}

main();
