#!/usr/bin/env node
/**
 * Deterministic Diff-Budget & Forbidden-Path Gate for Headless CI/CD Pipelines
 * (Node.js 18+, zero external dependencies)
 *
 * Checks `git diff --numstat` (or a mock numstat file / stdin) against:
 *   - Maximum modified file count (--max-files, default: 10)
 *   - Maximum total added + deleted lines (--max-lines, default: 400)
 *   - Forbidden path globs:
 *       * .github/workflows/**
 *       * terraform.tfstate* (any directory)
 *       * Lockfiles (package-lock.json, yarn.lock, pnpm-lock.yaml, Cargo.lock,
 *         poetry.lock, go.sum, Gemfile.lock, composer.lock, *.lock) unless --allow-lockfiles
 *       * Additional custom globs via repeatable --forbid <glob>
 *
 * Exit codes:
 *   0 — All diff budget and path policies passed
 *   2 — Policy violation (fail-closed) or malformed/unparseable diff input
 *   1 — Invalid CLI invocation
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import process from "node:process";

const DEFAULT_MAX_FILES = 10;
const DEFAULT_MAX_LINES = 400;

const BASE_FORBIDDEN_GLOBS = [
  ".github/workflows/**",
  "**/.github/workflows/**",
  "terraform.tfstate",
  "terraform.tfstate.*",
  "**/terraform.tfstate",
  "**/terraform.tfstate.*",
];

const LOCKFILE_GLOBS = [
  "package-lock.json",
  "**/package-lock.json",
  "yarn.lock",
  "**/yarn.lock",
  "pnpm-lock.yaml",
  "**/pnpm-lock.yaml",
  "Cargo.lock",
  "**/Cargo.lock",
  "poetry.lock",
  "**/poetry.lock",
  "go.sum",
  "**/go.sum",
  "Gemfile.lock",
  "**/Gemfile.lock",
  "composer.lock",
  "**/composer.lock",
  "*.lock",
  "**/*.lock",
];

function parseArgs(argv) {
  const opts = {
    maxFiles: DEFAULT_MAX_FILES,
    maxLines: DEFAULT_MAX_LINES,
    allowLockfiles: false,
    extraForbidden: [],
    base: null,
    head: null,
    workingTree: false,
    numstatFile: null,
    stdin: false,
    json: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--max-files") {
      opts.maxFiles = Number(argv[++i]);
    } else if (arg.startsWith("--max-files=")) {
      opts.maxFiles = Number(arg.split("=")[1]);
    } else if (arg === "--max-lines") {
      opts.maxLines = Number(argv[++i]);
    } else if (arg.startsWith("--max-lines=")) {
      opts.maxLines = Number(arg.split("=")[1]);
    } else if (arg === "--allow-lockfiles") {
      opts.allowLockfiles = true;
    } else if (arg === "--forbid") {
      opts.extraForbidden.push(argv[++i]);
    } else if (arg.startsWith("--forbid=")) {
      opts.extraForbidden.push(arg.split("=")[1]);
    } else if (arg === "--base") {
      opts.base = argv[++i];
    } else if (arg.startsWith("--base=")) {
      opts.base = arg.split("=")[1];
    } else if (arg === "--head") {
      opts.head = argv[++i];
    } else if (arg.startsWith("--head=")) {
      opts.head = arg.split("=")[1];
    } else if (arg === "--working-tree") {
      opts.workingTree = true;
    } else if (arg === "--numstat-file") {
      opts.numstatFile = argv[++i];
    } else if (arg.startsWith("--numstat-file=")) {
      opts.numstatFile = arg.split("=")[1];
    } else if (arg === "--stdin") {
      opts.stdin = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!Number.isInteger(opts.maxFiles) || opts.maxFiles < 0) {
    throw new Error(`--max-files must be a non-negative integer (got: ${opts.maxFiles})`);
  }
  if (!Number.isInteger(opts.maxLines) || opts.maxLines < 0) {
    throw new Error(`--max-lines must be a non-negative integer (got: ${opts.maxLines})`);
  }

  return opts;
}

/**
 * Converts a POSIX-style glob pattern (*, **, ?) into a RegExp.
 */
function globToRegExp(glob) {
  let regexStr = "^";
  let i = 0;
  while (i < glob.length) {
    const ch = glob[i];
    if (ch === "*" && glob[i + 1] === "*") {
      if (glob[i + 2] === "/") {
        regexStr += "(?:.*/)?";
        i += 3;
      } else {
        regexStr += ".*";
        i += 2;
      }
    } else if (ch === "*") {
      regexStr += "[^/]*";
      i += 1;
    } else if (ch === "?") {
      regexStr += "[^/]";
      i += 1;
    } else if ("\\^$+?.()|[]{}".includes(ch)) {
      regexStr += `\\${ch}`;
      i += 1;
    } else {
      regexStr += ch;
      i += 1;
    }
  }
  regexStr += "$";
  return new RegExp(regexStr);
}

/**
 * Normalizes git diff --numstat rename paths like:
 *   "src/{old.js => new.js}" -> ["src/old.js", "src/new.js"]
 *   "old.js => new.js"       -> ["old.js", "new.js"]
 *   "plain/path.js"          -> ["plain/path.js"]
 */
function expandRenamePaths(rawPath) {
  const trimmed = rawPath.trim().replace(/\\/g, "/");
  const braceMatch = trimmed.match(/^(.*)\{(.*) => (.*)\}(.*)$/);
  if (braceMatch) {
    const [, prefix, oldPart, newPart, suffix] = braceMatch;
    return [
      `${prefix}${oldPart}${suffix}`.replace(/\/+/g, "/").replace(/^\//, ""),
      `${prefix}${newPart}${suffix}`.replace(/\/+/g, "/").replace(/^\//, ""),
    ];
  }
  if (trimmed.includes(" => ")) {
    return trimmed.split(" => ").map((p) => p.trim());
  }
  return [trimmed];
}

function parseNumstat(rawText) {
  const entries = [];
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (!line.trim()) continue;

    const parts = line.split("\t");
    if (parts.length < 3) {
      throw new Error(`Malformed git diff --numstat line ${idx + 1}: ${JSON.stringify(line)}`);
    }

    const [addedRaw, deletedRaw, ...pathParts] = parts;
    const rawPath = pathParts.join("\t");
    const isBinary = addedRaw === "-" && deletedRaw === "-";

    let added = 0;
    let deleted = 0;
    if (!isBinary) {
      if (!/^\d+$/.test(addedRaw) || !/^\d+$/.test(deletedRaw)) {
        throw new Error(`Non-numeric numstat counts on line ${idx + 1}: ${JSON.stringify(line)}`);
      }
      added = Number(addedRaw);
      deleted = Number(deletedRaw);
    }

    entries.push({
      path: rawPath,
      expandedPaths: expandRenamePaths(rawPath),
      added,
      deleted,
      totalLines: added + deleted,
      binary: isBinary,
    });
  }

  return entries;
}

function readNumstatInput(opts) {
  if (opts.numstatFile) {
    return fs.readFileSync(opts.numstatFile, "utf8");
  }
  if (opts.stdin) {
    return fs.readFileSync(0, "utf8");
  }

  const gitArgs = ["diff", "--numstat"];
  if (opts.workingTree) {
    gitArgs.push("HEAD");
  } else if (opts.base && opts.head) {
    gitArgs.push(`${opts.base}...${opts.head}`);
  } else if (opts.base) {
    gitArgs.push(opts.base);
  }

  return execFileSync("git", gitArgs, { encoding: "utf8" });
}

function evaluateDiffBudget(entries, opts) {
  const forbiddenGlobs = [
    ...BASE_FORBIDDEN_GLOBS,
    ...(opts.allowLockfiles ? [] : LOCKFILE_GLOBS),
    ...opts.extraForbidden,
  ];
  const compiledGlobs = forbiddenGlobs.map((g) => ({ glob: g, re: globToRegExp(g) }));

  const filesChanged = entries.length;
  const totalLinesChanged = entries.reduce((sum, e) => sum + e.totalLines, 0);
  const violations = [];

  if (filesChanged > opts.maxFiles) {
    violations.push({
      rule: "max-files",
      message: `Modified file count (${filesChanged}) exceeds max-files budget (${opts.maxFiles}).`,
      actual: filesChanged,
      limit: opts.maxFiles,
    });
  }

  if (totalLinesChanged > opts.maxLines) {
    violations.push({
      rule: "max-lines",
      message: `Total changed lines (${totalLinesChanged}) exceeds max-lines budget (${opts.maxLines}).`,
      actual: totalLinesChanged,
      limit: opts.maxLines,
    });
  }

  for (const entry of entries) {
    for (const candidatePath of entry.expandedPaths) {
      const normalized = candidatePath.replace(/^\.\//, "");
      const matched = compiledGlobs.find((c) => c.re.test(normalized));
      if (matched) {
        violations.push({
          rule: "forbidden-path",
          message: `Forbidden path modified: "${normalized}" (matched "${matched.glob}").`,
          path: normalized,
          pattern: matched.glob,
        });
        break;
      }
    }
  }

  return {
    passed: violations.length === 0,
    files_changed: filesChanged,
    total_lines_changed: totalLinesChanged,
    limits: {
      max_files: opts.maxFiles,
      max_lines: opts.maxLines,
      allow_lockfiles: opts.allowLockfiles,
    },
    violations,
  };
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Usage error: ${err.message}`);
    process.exit(1);
  }

  let rawNumstat;
  let entries;
  try {
    rawNumstat = readNumstatInput(opts);
    entries = parseNumstat(rawNumstat);
  } catch (err) {
    // Fail-closed (exit 2) if diff cannot be read or parsed
    console.error(`Diff budget gate failed closed: ${err.message}`);
    process.exit(2);
  }

  const report = evaluateDiffBudget(entries, opts);

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.passed) {
    console.log(
      `Diff budget PASSED: files=${report.files_changed}/${report.limits.max_files}, lines=${report.total_lines_changed}/${report.limits.max_lines}, forbidden_paths=0.`
    );
  } else {
    console.error(
      `Diff budget FAILED (${report.violations.length} violation(s)): files=${report.files_changed}/${report.limits.max_files}, lines=${report.total_lines_changed}/${report.limits.max_lines}`
    );
    for (const v of report.violations) {
      console.error(`  - [${v.rule}] ${v.message}`);
    }
  }

  process.exit(report.passed ? 0 : 2);
}

main();
