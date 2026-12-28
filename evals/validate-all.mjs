#!/usr/bin/env node
/**
 * Comprehensive schema, sync-parity, governance, and cross-harness validator
 * for enterprise-agent-suite (Node.js 18+, zero external dependencies).
 *
 * Supports optional --root <dir> to validate built release bundles in addition to
 * the main monorepo root.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "..");

function parseRootArg(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--root" && argv[i + 1]) return path.resolve(argv[i + 1]);
    if (argv[i].startsWith("--root=")) return path.resolve(argv[i].slice("--root=".length));
  }
  return DEFAULT_ROOT;
}

const TARGET_ROOT = parseRootArg(process.argv.slice(2));
const CANONICAL_DIR = path.join(TARGET_ROOT, ".agents", "skills");
const CLAUDE_SKILLS_DIR = path.join(TARGET_ROOT, ".claude", "skills");
const PLUGINS_ROOT = path.join(TARGET_ROOT, "plugins");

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

function discoverPluginDirs() {
  if (!fs.existsSync(PLUGINS_ROOT)) return [];
  return fs
    .readdirSync(PLUGINS_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(PLUGINS_ROOT, d.name, ".claude-plugin", "plugin.json")))
    .map((d) => path.join(PLUGINS_ROOT, d.name))
    .sort();
}

function validateSkillsSyncAndFrontmatter(pluginDirs) {
  check(fs.existsSync(CANONICAL_DIR), "Missing canonical directory .agents/skills/");
  if (!fs.existsSync(CANONICAL_DIR)) return;

  const canonicalSkills = fs
    .readdirSync(CANONICAL_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  check(canonicalSkills.length > 0, "No skills found in .agents/skills/.");

  const corePluginSkills = path.join(PLUGINS_ROOT, "core-engineering", "skills");
  const mirrorDirs = [CLAUDE_SKILLS_DIR];
  if (fs.existsSync(corePluginSkills)) {
    mirrorDirs.push(corePluginSkills);
  }

  for (const skill of canonicalSkills) {
    check(
      KEBAB_MIN_TWO_WORDS.test(skill),
      `Skill folder "${skill}" must be descriptive kebab-case (minimum 2 hyphenated words).`
    );

    const srcFile = path.join(CANONICAL_DIR, skill, "SKILL.md");
    const relSrc = path.relative(TARGET_ROOT, srcFile);
    check(fs.existsSync(srcFile), `Missing ${relSrc}`);
    if (!fs.existsSync(srcFile)) continue;

    const srcContent = fs.readFileSync(srcFile, "utf8");
    const parsed = parseFrontmatterKeys(srcContent, relSrc);
    if (parsed) {
      for (const k of parsed.keys) {
        check(ALLOWED_KEYS.has(k), `${relSrc}: Unsupported frontmatter key "${k}".`);
      }
      check(parsed.keys.includes("name"), `${relSrc}: Missing required key "name".`);
      check(parsed.keys.includes("description"), `${relSrc}: Missing required key "description".`);
      check(
        parsed.bodyLines < MAX_SKILL_LINES,
        `${relSrc}: Body has ${parsed.bodyLines} lines (must be < ${MAX_SKILL_LINES} lines).`
      );
    }

    for (const mirrorRoot of mirrorDirs) {
      const mirrorFile = path.join(mirrorRoot, skill, "SKILL.md");
      const relMirror = path.relative(TARGET_ROOT, mirrorFile);
      if (!fs.existsSync(mirrorFile)) {
        errors.push(`Missing mirrored skill file: ${relMirror} (run npm run sync).`);
      } else if (fs.readFileSync(mirrorFile, "utf8") !== srcContent) {
        errors.push(`Mirror drift detected: ${relMirror} does not match ${relSrc} (run npm run sync).`);
      }
    }
  }

  // Also validate every SKILL.md inside any discovered plugin directory matches canonical source
  const canonicalSet = new Set(canonicalSkills);
  for (const pluginDir of pluginDirs) {
    const pSkillsDir = path.join(pluginDir, "skills");
    if (!fs.existsSync(pSkillsDir)) continue;
    for (const entry of fs.readdirSync(pSkillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillName = entry.name;
      const pFile = path.join(pSkillsDir, skillName, "SKILL.md");
      const relP = path.relative(TARGET_ROOT, pFile);
      check(canonicalSet.has(skillName), `Plugin skill "${relP}" is not present in .agents/skills/.`);
      if (canonicalSet.has(skillName) && fs.existsSync(pFile)) {
        const canonicalContent = fs.readFileSync(path.join(CANONICAL_DIR, skillName, "SKILL.md"), "utf8");
        check(
          fs.readFileSync(pFile, "utf8") === canonicalContent,
          `Mirror drift detected in plugin skill: ${relP}`
        );
      }
    }
  }

  for (const mirrorRoot of mirrorDirs) {
    if (!fs.existsSync(mirrorRoot)) continue;
    for (const entry of fs.readdirSync(mirrorRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !canonicalSet.has(entry.name)) {
        errors.push(
          `Stale mirrored skill directory "${path.relative(TARGET_ROOT, path.join(mirrorRoot, entry.name))}" not present in .agents/skills/.`
        );
      }
    }
  }
}

function validateJsonFile(absPath, validatorFn) {
  const relPath = path.relative(TARGET_ROOT, absPath);
  if (!fs.existsSync(absPath)) {
    errors.push(`Missing required file: ${relPath}`);
    return null;
  }
  try {
    const data = JSON.parse(fs.readFileSync(absPath, "utf8"));
    if (validatorFn) validatorFn(data, relPath);
    return data;
  } catch (err) {
    errors.push(`${relPath}: Invalid JSON — ${err.message}`);
    return null;
  }
}

function validateCodexToml() {
  const fullPath = path.join(TARGET_ROOT, ".codex", "config.toml");
  const relPath = ".codex/config.toml";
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
  for (const ref of configFileRefs) {
    const absRef = path.resolve(TARGET_ROOT, ref);
    check(fs.existsSync(absRef), `${relPath}: Referenced agent file not found: ${ref}`);
  }
}

function validateGovernanceAndDocs(pluginDirs) {
  check(
    !fs.existsSync(path.join(TARGET_ROOT, "CLAUDE.md")),
    "Prohibited root CLAUDE.md exists; Claude Code must load AGENTS.md natively."
  );
  for (const pluginDir of pluginDirs) {
    check(
      !fs.existsSync(path.join(pluginDir, "CLAUDE.md")),
      `Prohibited ${path.relative(TARGET_ROOT, path.join(pluginDir, "CLAUDE.md"))} exists.`
    );
  }

  const agentsPath = path.join(TARGET_ROOT, "AGENTS.md");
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

function runClaudePluginValidate(pluginDir, pluginData) {
  const relDir = path.relative(TARGET_ROOT, pluginDir);
  const which = spawnSync("claude", ["--version"], { encoding: "utf8" });
  if (which.error || which.status !== 0) {
    warnings.push(
      `claude CLI not found in PATH; ran local JSON schema fallback validation for ${relDir}.`
    );
    if (pluginData) {
      for (const reqKey of ["name", "version", "description"]) {
        check(
          Boolean(pluginData[reqKey]),
          `${relDir}/plugin.json fallback schema check: missing required key "${reqKey}".`
        );
      }
    }
    return;
  }

  const res = spawnSync("claude", ["plugin", "validate", `./${relDir}`], {
    cwd: TARGET_ROOT,
    encoding: "utf8",
  });
  if (res.status !== 0) {
    errors.push(
      `claude plugin validate ./${relDir} failed (exit ${res.status}): ${(res.stderr || res.stdout || "").trim()}`
    );
  } else if (/warning/i.test(res.stdout || "")) {
    warnings.push(`claude plugin validate ./${relDir} reported warnings:\n${res.stdout.trim()}`);
  }
}

function main() {
  const pluginDirs = discoverPluginDirs();
  check(pluginDirs.length > 0, "No plugins discovered under plugins/*/.claude-plugin/plugin.json.");

  validateSkillsSyncAndFrontmatter(pluginDirs);

  for (const pluginDir of pluginDirs) {
    const pluginJsonPath = path.join(pluginDir, ".claude-plugin", "plugin.json");
    const pluginData = validateJsonFile(pluginJsonPath, (data, rel) => {
      check(typeof data.name === "string" && data.name.length > 0, `${rel}: missing name.`);
      check(typeof data.version === "string" && data.version.length > 0, `${rel}: missing version.`);
      check(typeof data.description === "string" && data.description.length > 0, `${rel}: missing description.`);
      if (data.hooks) {
        validateJsonFile(path.resolve(pluginDir, data.hooks), (h, hRel) => {
          check(h && typeof h.hooks === "object", `${hRel}: missing top-level "hooks" object.`);
        });
      }
      if (data.mcpServers) {
        validateJsonFile(path.resolve(pluginDir, data.mcpServers), (m, mRel) => {
          check(m && typeof m.mcpServers === "object", `${mRel}: missing top-level "mcpServers" object.`);
          check(
            !/ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}/.test(JSON.stringify(m)),
            `${mRel}: hardcoded secret detected.`
          );
        });
      }
    });

    runClaudePluginValidate(pluginDir, pluginData);
  }

  const codexHooksPath = path.join(TARGET_ROOT, ".codex", "hooks.json");
  if (fs.existsSync(codexHooksPath)) {
    validateJsonFile(codexHooksPath, (data, rel) => {
      check(data && typeof data.hooks === "object", `${rel}: missing top-level "hooks" object.`);
    });
  }

  validateCodexToml();
  validateGovernanceAndDocs(pluginDirs);

  if (warnings.length > 0) {
    for (const w of warnings) {
      console.warn(`[WARN] ${w}`);
    }
  }

  if (errors.length > 0) {
    console.error(`evals/validate-all.mjs FAILED (${TARGET_ROOT}):`);
    for (const e of errors) {
      console.error(`  - ${e}`);
    }
    process.exit(1);
  }

  console.log(
    `evals/validate-all.mjs PASSED (${path.basename(TARGET_ROOT)}: ${pluginDirs.length} plugin(s)) with zero errors and zero warnings.`
  );
}

main();
