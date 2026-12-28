#!/usr/bin/env node
/**
 * Cross-harness skill validator and mirror for enterprise-agent-suite.
 * Node.js 18+, zero external dependencies.
 *
 * Canonical source: .agents/skills/<skill-name>/SKILL.md
 * Mirror targets:
 *   - plugins/core-engineering/skills/<skill-name>/SKILL.md
 *   - .claude/skills/<skill-name>/SKILL.md
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const CANONICAL_SKILLS_DIR = path.join(REPO_ROOT, ".agents", "skills");
const MIRROR_TARGETS = [
  path.join(REPO_ROOT, "plugins", "core-engineering", "skills"),
  path.join(REPO_ROOT, ".claude", "skills"),
];

const ALLOWED_FRONTMATTER_KEYS = new Set([
  "name",
  "description",
  "license",
  "compatibility",
  "metadata",
  "allowed-tools",
]);

// Descriptive kebab-case: lowercase alphanumeric segments, minimum 2 hyphenated words.
const KEBAB_MIN_TWO_WORDS = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;

const validateOnly = process.argv.includes("--validate-only");

/**
 * Parse top-level YAML frontmatter keys and scalar string values (zero deps).
 */
function parseFrontmatter(content, filePath) {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    throw new Error(`${filePath}: Missing opening YAML frontmatter delimiter '---'.`);
  }

  const endIndex = normalized.indexOf("\n---", 4);
  if (endIndex === -1) {
    throw new Error(`${filePath}: Missing closing YAML frontmatter delimiter '---'.`);
  }

  const frontmatterRaw = normalized.slice(4, endIndex);
  const lines = frontmatterRaw.split("\n");

  const keys = [];
  const scalars = new Map();
  let inBlockScalar = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // Skip blank lines and full-line comments
    if (line.trim() === "" || /^\s*#/.test(line)) {
      continue;
    }

    // Indented lines belong to nested maps, lists, or block scalars
    if (/^[ \t]/.test(line)) {
      continue;
    }

    inBlockScalar = false;
    const match = line.match(/^([A-Za-z0-9_-]+)\s*:(.*)$/);
    if (!match) {
      throw new Error(
        `${filePath}: Malformed top-level YAML frontmatter line ${i + 2}: "${line}"`
      );
    }

    const key = match[1];
    const rawValue = match[2].trim();
    keys.push(key);

    if (rawValue === "|" || rawValue === ">" || rawValue === "|-" || rawValue === ">-") {
      inBlockScalar = true;
      scalars.set(key, rawValue);
    } else if (rawValue !== "") {
      const unquoted = rawValue.replace(/^["'](.*)["']$/, "$1");
      scalars.set(key, unquoted);
    }
  }

  void inBlockScalar;
  return { keys, scalars };
}

function validateSkill(skillDirName, skillFilePath) {
  const errors = [];

  if (!KEBAB_MIN_TWO_WORDS.test(skillDirName)) {
    errors.push(
      `Invalid skill folder name "${skillDirName}": must be descriptive kebab-case with at least 2 hyphenated words (regex: ${KEBAB_MIN_TWO_WORDS}).`
    );
  }

  if (!fs.existsSync(skillFilePath)) {
    errors.push(`Missing SKILL.md in .agents/skills/${skillDirName}/`);
    return errors;
  }

  const content = fs.readFileSync(skillFilePath, "utf8");
  let parsed;
  try {
    parsed = parseFrontmatter(content, path.relative(REPO_ROOT, skillFilePath));
  } catch (err) {
    errors.push(err.message);
    return errors;
  }

  const seenKeys = new Set();
  for (const key of parsed.keys) {
    if (!ALLOWED_FRONTMATTER_KEYS.has(key)) {
      errors.push(
        `${path.relative(REPO_ROOT, skillFilePath)}: Unsupported frontmatter key "${key}". Allowed keys: ${[
          ...ALLOWED_FRONTMATTER_KEYS,
        ].join(", ")}.`
      );
    }
    if (seenKeys.has(key)) {
      errors.push(
        `${path.relative(REPO_ROOT, skillFilePath)}: Duplicate frontmatter key "${key}".`
      );
    }
    seenKeys.add(key);
  }

  if (!seenKeys.has("name") || !parsed.scalars.get("name")) {
    errors.push(`${path.relative(REPO_ROOT, skillFilePath)}: Missing required frontmatter key "name".`);
  } else if (parsed.scalars.get("name") !== skillDirName) {
    errors.push(
      `${path.relative(REPO_ROOT, skillFilePath)}: Frontmatter name "${parsed.scalars.get(
        "name"
      )}" must match folder name "${skillDirName}".`
    );
  }

  if (!seenKeys.has("description")) {
    errors.push(
      `${path.relative(REPO_ROOT, skillFilePath)}: Missing required frontmatter key "description".`
    );
  }

  return errors;
}

function mirrorSkills(skillNames) {
  const validSet = new Set(skillNames);

  for (const targetRoot of MIRROR_TARGETS) {
    fs.mkdirSync(targetRoot, { recursive: true });

    // Remove stale mirrored skill folders no longer in canonical source
    for (const entry of fs.readdirSync(targetRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !validSet.has(entry.name)) {
        fs.rmSync(path.join(targetRoot, entry.name), { recursive: true, force: true });
      }
    }

    for (const skillName of skillNames) {
      const srcFile = path.join(CANONICAL_SKILLS_DIR, skillName, "SKILL.md");
      const dstDir = path.join(targetRoot, skillName);
      const dstFile = path.join(dstDir, "SKILL.md");

      fs.mkdirSync(dstDir, { recursive: true });
      fs.copyFileSync(srcFile, dstFile);
    }
  }
}

function main() {
  if (!fs.existsSync(CANONICAL_SKILLS_DIR)) {
    fs.mkdirSync(CANONICAL_SKILLS_DIR, { recursive: true });
  }

  const entries = fs
    .readdirSync(CANONICAL_SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const allErrors = [];
  for (const skillName of entries) {
    const skillFile = path.join(CANONICAL_SKILLS_DIR, skillName, "SKILL.md");
    const errors = validateSkill(skillName, skillFile);
    allErrors.push(...errors);
  }

  if (allErrors.length > 0) {
    console.error("Skill validation failed:");
    for (const error of allErrors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }

  if (validateOnly) {
    console.log(`Validated ${entries.length} skill(s) in .agents/skills/ with zero errors.`);
    return;
  }

  mirrorSkills(entries);
  console.log(
    `Validated and synced ${entries.length} skill(s) to:\n` +
      MIRROR_TARGETS.map((t) => `  - ${path.relative(REPO_ROOT, t)}`).join("\n")
  );
}

main();
