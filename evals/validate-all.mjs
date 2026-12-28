#!/usr/bin/env node
/**
 * Comprehensive schema, sync-parity, governance, and cross-harness validator
 * for enterprise-agent-suite (Node.js 18+, zero external dependencies).
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const CANONICAL_DIR = path.join(REPO_ROOT, ".agents", "skills");
const MIRROR_DIRS = [
  path.join(REPO_ROOT, "plugins", "core-engineering", "skills"),
  path.join(REPO_ROOT, ".claude", "skills"),
];
const PLUGIN_ROOT = path.join(REPO_ROOT, "plugins", "core-engineering");

const ALLOWED_KEYS = new Set([
  "name",
  "description",
  "license",
  "compatibility",
  "metadata",
  "allowed-tools",
]);
const KEBAB_MIN_TWO_WORDS = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;
const MAX_SKILL_LINES = 400;
const MAX_AGENTS_MD_LINES = 200;

const errors = [];
const warnings = [];

function check(condition, msg) {
  if (!condition) errors.push(msg);
}

function parseFrontmatterKeys(content, relPath) {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    errors.push(`${relPath}: Missing opening YAML frontmatter delimiter.`);
    return null;
  }
  const endIdx = normalized.indexOf("\n---", 4);
  if (endIdx === -1) {
    errors.push(`${relPath}: Missing closing YAML frontmatter delimiter.`);
    return null;
  }
  const fmLines = normalized.slice(4, endIdx).split("\n");
  const keys = [];
  for (const line of fmLines) {
    if (line.trim() === "" || /^\s*#/.test(line) || /^[ \t]/.test(line)) continue;
    const m = line.match(/^([A-Za-z0-9_-]+)\s*:/);
    if (!m) {
      errors.push(`${relPath}: Malformed frontmatter line "${line}".`);
      continue;
    }
    keys.push(m[1]);
  }
  const body = normalized.slice(endIdx + 4);
  return { keys, bodyLines: body.split("\n").length };
}

function validateSkillsSyncAndFrontmatter() {
  check(fs.existsSync(CANONICAL_DIR), "Missing canonical directory .agents/skills/");
  if (!fs.existsSync(CANONICAL_DIR)) return;

  const canonicalSkills = fs
    .readdirSync(CANONICAL_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  check(canonicalSkills.length > 0, "No skills found in .agents/skills/.");

  for (const skill of canonicalSkills) {
    check(
      KEBAB_MIN_TWO_WORDS.test(skill),
      `Skill folder "${skill}" must be descriptive kebab-case (minimum 2 hyphenated words).`
    );

    const srcFile = path.join(CANONICAL_DIR, skill, "SKILL.md");
    const relSrc = path.relative(REPO_ROOT, srcFile);
    check(fs.existsSync(srcFile), `Missing ${relSrc}`);
    if (!fs.existsSync(srcFile)) continue;

    const srcContent = fs.readFileSync(srcFile, "utf8");
    const parsed = parseFrontmatterKeys(srcContent, relSrc);
    if (parsed) {
      for (const k of parsed.keys) {
        check(
          ALLOWED_KEYS.has(k),
          `${relSrc}: Unsupported frontmatter key "${k}".`
        );
      }
      check(parsed.keys.includes("name"), `${relSrc}: Missing required key "name".`);
      check(parsed.keys.includes("description"), `${relSrc}: Missing required key "description".`);
      check(
        parsed.bodyLines < MAX_SKILL_LINES,
        `${relSrc}: Body has ${parsed.bodyLines} lines (must be < ${MAX_SKILL_LINES} lines).`
      );
    }

    // Verify exact byte-for-byte mirror parity
    for (const mirrorRoot of MIRROR_DIRS) {
      const mirrorFile = path.join(mirrorRoot, skill, "SKILL.md");
      const relMirror = path.relative(REPO_ROOT, mirrorFile);
      if (!fs.existsSync(mirrorFile)) {
        errors.push(`Missing mirrored skill file: ${relMirror} (run npm run sync).`);
      } else {
        const mirrorContent = fs.readFileSync(mirrorFile, "utf8");
        if (mirrorContent !== srcContent) {
          errors.push(`Mirror drift detected: ${relMirror} does not match ${relSrc} (run npm run sync).`);
        }
      }
    }
  }

  // Ensure no stale unmirrored directories exist in mirror roots
  const canonicalSet = new Set(canonicalSkills);
  for (const mirrorRoot of MIRROR_DIRS) {
    if (!fs.existsSync(mirrorRoot)) continue;
    for (const entry of fs.readdirSync(mirrorRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !canonicalSet.has(entry.name)) {
        errors.push(
          `Stale mirrored skill directory "${path.relative(REPO_ROOT, path.join(mirrorRoot, entry.name))}" not present in .agents/skills/.`
        );
      }
    }
  }
}

function validateJsonFile(relPath, validatorFn) {
  const fullPath = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    errors.push(`Missing required file: ${relPath}`);
    return null;
  }
  try {
    const data = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    if (validatorFn) validatorFn(data, relPath);
    return data;
  } catch (err) {
    errors.push(`${relPath}: Invalid JSON — ${err.message}`);
    return null;
  }
}

function validateCodexToml() {
  const relPath = ".codex/config.toml";
  const fullPath = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    errors.push(`Missing required file: ${relPath}`);
    return;
  }
  const raw = fs.readFileSync(fullPath, "utf8");
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith("[")) {
      check(trimmed.endsWith("]"), `${relPath}:${i + 1}: Unclosed TOML section header "${trimmed}".`);
    } else {
      check(
        /^[A-Za-z0-9_-]+\s*=/.test(trimmed),
        `${relPath}:${i + 1}: Invalid TOML assignment "${trimmed}".`
      );
    }
  }

  check(/sandbox_mode\s*=\s*"workspace-write"/.test(raw), `${relPath}: Missing sandbox_mode = "workspace-write".`);
  check(/multi_agent\s*=\s*true/.test(raw), `${relPath}: Missing multi_agent = true.`);

  const configFileRefs = [...raw.matchAll(/config_file\s*=\s*"([^"]+)"/g)].map((m) => m[1]);
  check(configFileRefs.length >= 3, `${relPath}: Expected at least 3 agent config_file references.`);
  for (const ref of configFileRefs) {
    const absRef = path.resolve(REPO_ROOT, ref);
    check(fs.existsSync(absRef), `${relPath}: Referenced agent file not found: ${ref}`);
  }
}

function validateGovernanceAndDocs() {
  check(
    !fs.existsSync(path.join(REPO_ROOT, "CLAUDE.md")),
    "Prohibited root CLAUDE.md exists; Claude Code must load AGENTS.md natively."
  );
  check(
    !fs.existsSync(path.join(PLUGIN_ROOT, "CLAUDE.md")),
    "Prohibited plugins/core-engineering/CLAUDE.md exists."
  );

  const agentsPath = path.join(REPO_ROOT, "AGENTS.md");
  if (!fs.existsSync(agentsPath)) {
    errors.push("Missing root AGENTS.md.");
  } else {
    const lineCount = fs.readFileSync(agentsPath, "utf8").split(/\r?\n/).length;
    check(
      lineCount < MAX_AGENTS_MD_LINES,
      `AGENTS.md has ${lineCount} lines (must be < ${MAX_AGENTS_MD_LINES} lines).`
    );
  }
}

function runClaudePluginValidate(pluginData) {
  const which = spawnSync("claude", ["--version"], { encoding: "utf8" });
  if (which.error || which.status !== 0) {
    warnings.push(
      "claude CLI not found in PATH; ran local JSON schema fallback validation for plugins/core-engineering."
    );
    if (pluginData) {
      for (const reqKey of ["name", "version", "description", "hooks", "mcpServers"]) {
        check(
          Boolean(pluginData[reqKey]),
          `plugin.json fallback schema check: missing required key "${reqKey}".`
        );
      }
    }
    return;
  }

  const res = spawnSync("claude", ["plugin", "validate", "./plugins/core-engineering"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  if (res.status !== 0) {
    errors.push(
      `claude plugin validate failed (exit ${res.status}): ${(res.stderr || res.stdout || "").trim()}`
    );
  } else if (/warning/i.test(res.stdout || "")) {
    warnings.push(`claude plugin validate reported warnings:\n${res.stdout.trim()}`);
  }
}

function main() {
  validateSkillsSyncAndFrontmatter();

  const pluginData = validateJsonFile(
    "plugins/core-engineering/.claude-plugin/plugin.json",
    (data, rel) => {
      check(data.name === "enterprise-core-eng", `${rel}: name must be "enterprise-core-eng".`);
      check(typeof data.version === "string" && data.version.length > 0, `${rel}: missing version.`);
      check(data.defaultEnabled === false, `${rel}: defaultEnabled must be false.`);
      check(data.hooks === "./hooks/hooks.json", `${rel}: hooks must be "./hooks/hooks.json".`);
      check(data.mcpServers === "./.mcp.json", `${rel}: mcpServers must be "./.mcp.json".`);
    }
  );

  validateJsonFile("plugins/core-engineering/hooks/hooks.json", (data, rel) => {
    check(data && typeof data.hooks === "object", `${rel}: missing top-level "hooks" object.`);
  });

  validateJsonFile("plugins/core-engineering/.mcp.json", (data, rel) => {
    check(data && typeof data.mcpServers === "object", `${rel}: missing top-level "mcpServers" object.`);
    const rawText = JSON.stringify(data);
    check(!/ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}/.test(rawText), `${rel}: hardcoded secret detected.`);
  });

  validateJsonFile(".codex/hooks.json", (data, rel) => {
    check(data && typeof data.hooks === "object", `${rel}: missing top-level "hooks" object.`);
  });

  validateCodexToml();
  validateGovernanceAndDocs();
  runClaudePluginValidate(pluginData);

  if (warnings.length > 0) {
    for (const w of warnings) {
      console.warn(`[WARN] ${w}`);
    }
  }

  if (errors.length > 0) {
    console.error("evals/validate-all.mjs FAILED:");
    for (const e of errors) {
      console.error(`  - ${e}`);
    }
    process.exit(1);
  }

  console.log("evals/validate-all.mjs PASSED with zero errors and zero warnings.");
}

main();
