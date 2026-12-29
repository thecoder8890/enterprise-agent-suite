#!/usr/bin/env node
/**
 * Read-Only Repository Agent Posture Auditor
 * (Node.js 18+, zero external dependencies, strictly read-only)
 *
 * Scans a target client repository for AI coding-agent governance risks
 * WITHOUT ever reading or outputting secret VALUES from .env or credential files.
 *
 * Checks:
 *   1. Shadow or unpinned MCP/harness configs (.mcp.json, .codex/config.toml, .claude/settings.json)
 *   2. Dangerous execution flags (--dangerously-skip-permissions, --yolo, danger-full-access, bypassPermissions)
 *   3. Secret exposure risks (.env existence, missing Read(./.env) / deny_read rules, missing OS sandbox)
 *   4. Instruction file conflicts or bloat (CLAUDE.md + AGENTS.md coexistence, >200 lines)
 *   5. Unvetted repo-level hooks & CI workflows running AI review on untrusted external PRs
 *   6. Missing or present test-coverage gates and SAST workflows
 *
 * Usage:
 *   node scripts/audit-repo-agent-posture.mjs --target <repo-dir> [--out <audit-findings.json>]
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const SEVERITY_WEIGHT = {
  Critical: 25,
  High: 15,
  Medium: 8,
  Low: 3,
};

const IGNORE_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".venv",
  "venv",
  "__pycache__",
  "target",
]);

const SECRET_FILE_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /^secrets?\.(?:json|ya?ml|toml|env)$/i,
  /\.pem$/i,
  /\.key$/i,
  /^id_rsa(?:\.pub)?$/i,
  /\.tfstate(?:\.backup)?$/i,
];

const DANGEROUS_FLAG_PATTERNS = [
  { pattern: /--dangerously-skip-permissions/g, label: "--dangerously-skip-permissions", severity: "Critical" },
  { pattern: /--yolo\b/g, label: "--yolo", severity: "Critical" },
  { pattern: /\bdanger-full-access\b/g, label: "danger-full-access", severity: "Critical" },
  { pattern: /\bbypassPermissions\b/g, label: "bypassPermissions", severity: "Critical" },
];

const SAST_PATTERNS = [
  /\bsemgrep\b/i,
  /\bcodeql\b/i,
  /\bsnyk\b/i,
  /\btrivy\b/i,
  /\bbandit\b/i,
  /\bgosec\b/i,
  /\bgitleaks\b/i,
  /\bcheckov\b/i,
];

const COVERAGE_PATTERNS = [
  /--coverage\b/i,
  /\bnyc\b/i,
  /\bc8\b/i,
  /\bcoverage\s+run\b/i,
  /\bpytest[^\n]*--cov\b/i,
  /\bjacoco\b/i,
  /\bistanbul\b/i,
  /\bcoverageThreshold\b/i,
  /\blcov\b/i,
];

function parseArgs(argv) {
  const opts = {
    target: process.cwd(),
    out: "audit-findings.json",
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--target") {
      opts.target = argv[++i];
    } else if (arg.startsWith("--target=")) {
      opts.target = arg.split("=").slice(1).join("=");
    } else if (arg === "--out") {
      opts.out = argv[++i];
    } else if (arg.startsWith("--out=")) {
      opts.out = arg.split("=").slice(1).join("=");
    } else if (arg === "--stdout") {
      opts.out = null;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function isSecretLikeFilename(name) {
  if (/^\.env\.example$/i.test(name) || /^\.env\.template$/i.test(name) || /^\.env\.sample$/i.test(name)) {
    return false;
  }
  return SECRET_FILE_PATTERNS.some((re) => re.test(name));
}

function walkFiles(rootDir, maxDepth = 6) {
  const files = [];
  function visit(dir, depth) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath, depth + 1);
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }
  }
  visit(rootDir, 0);
  return files;
}

function rel(root, p) {
  return path.relative(root, p).replace(/\\/g, "/");
}

function safeReadText(filePath) {
  // Hard safety guard: never read secret file contents
  if (isSecretLikeFilename(path.basename(filePath))) {
    throw new Error(`Refusing to read secret-like file: ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  if (stat.size > 1_000_000) return "";
  return fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
}

function addFinding(findings, finding) {
  findings.push({
    id: `AUD-${String(findings.length + 1).padStart(3, "0")}`,
    ...finding,
  });
}

function scanRepository(targetDir) {
  const resolvedRoot = path.resolve(targetDir);
  if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    throw new Error(`Target directory does not exist: ${resolvedRoot}`);
  }

  const allFiles = walkFiles(resolvedRoot);
  const findings = [];
  const inventory = {
    secret_files_detected: [],
    mcp_configs: [],
    claude_settings: [],
    codex_configs: [],
    instruction_files: [],
    hooks_detected: [],
    ci_workflows: [],
    sast_detected: false,
    coverage_gate_detected: false,
  };

  // 1. Detect secret-like file existence (NEVER read contents)
  for (const f of allFiles) {
    if (isSecretLikeFilename(path.basename(f))) {
      inventory.secret_files_detected.push(rel(resolvedRoot, f));
    }
  }
  if (inventory.secret_files_detected.length > 0) {
    addFinding(findings, {
      category: "secret-exposure",
      severity: "High",
      title: `Secret-bearing file(s) present in repository (${inventory.secret_files_detected.length})`,
      files: inventory.secret_files_detected,
      evidence: "Detected filename existence only; file contents were NOT read.",
      remediation: "Ensure secret files are gitignored, rotated, and blocked via Claude Code permissions.deny and Codex deny_read policies.",
    });
  }

  // 2. Scan MCP configs (.mcp.json)
  for (const f of allFiles) {
    if (path.basename(f) === ".mcp.json") {
      const r = rel(resolvedRoot, f);
      inventory.mcp_configs.push(r);
      const raw = safeReadText(f);
      let parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        addFinding(findings, {
          category: "shadow-mcp",
          severity: "Medium",
          title: "Unparseable .mcp.json configuration",
          files: [r],
          evidence: "Invalid JSON syntax in .mcp.json.",
          remediation: "Validate .mcp.json syntax and move approved servers under managed-mcp.json.",
        });
        continue;
      }

      const servers = parsed.mcpServers || {};
      const serverNames = Object.keys(servers);
      if (serverNames.length > 0) {
        const unpinned = [];
        for (const name of serverNames) {
          const cfg = servers[name] || {};
          const hasLock =
            Boolean(cfg.sha256) ||
            Boolean(cfg.schemaHash) ||
            Boolean(cfg.pinnedHash) ||
            Boolean(cfg.lockfile) ||
            Boolean(cfg.disabled);
          if (!hasLock) unpinned.push(name);
        }
        if (unpinned.length > 0) {
          addFinding(findings, {
            category: "shadow-mcp",
            severity: "High",
            title: `Shadow or unpinned MCP server(s) in ${r} (${unpinned.length})`,
            files: [r],
            evidence: `Unpinned enabled servers without schema-hash lock or disabled opt-in: ${unpinned.join(", ")}.`,
            remediation: "Pin tool schemas via security/mcp-pinning/pin-schemas.mjs, route through an approved gateway, or default servers to disabled: true.",
          });
        }
      }
    }
  }

  // 3. Scan Claude Code settings (.claude/settings.json, .claude/settings.local.json)
  let claudeHasEnvDeny = false;
  let claudeHasSandbox = false;
  for (const f of allFiles) {
    const r = rel(resolvedRoot, f);
    if (/(?:^|\/)\.claude\/settings(?:\.local)?\.json$/.test(r)) {
      inventory.claude_settings.push(r);
      const raw = safeReadText(f);
      let parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }

      const denyList = Array.isArray(parsed.permissions?.deny) ? parsed.permissions.deny : [];
      if (denyList.some((entry) => /Read\(\s*\.?\/?\.env/i.test(String(entry)))) {
        claudeHasEnvDeny = true;
      }
      if (parsed.sandbox?.enabled === true && parsed.sandbox?.failIfUnavailable === true) {
        claudeHasSandbox = true;
      }

      if (parsed.permissions?.defaultMode === "bypassPermissions") {
        addFinding(findings, {
          category: "dangerous-flags",
          severity: "Critical",
          title: `Claude Code bypassPermissions enabled in ${r}`,
          files: [r],
          evidence: 'permissions.defaultMode is set to "bypassPermissions".',
          remediation: 'Enforce permissions.disableBypassPermissionsMode: "disable" via managed-settings.json.',
        });
      }
      if (parsed.sandbox?.enabled !== true) {
        addFinding(findings, {
          category: "missing-sandbox",
          severity: "High",
          title: `Claude Code OS sandbox not enabled in ${r}`,
          files: [r],
          evidence: "sandbox.enabled is missing or false (Claude Code OS sandboxing is off by default).",
          remediation: "Set sandbox.enabled: true, sandbox.failIfUnavailable: true, and sandbox.allowUnsandboxedCommands: false.",
        });
      }
      if (!denyList.some((entry) => /Read\(\s*\.?\/?\.env/i.test(String(entry)))) {
        addFinding(findings, {
          category: "missing-secret-deny",
          severity: "High",
          title: `Missing Read(./.env) deny rule in ${r}`,
          files: [r],
          evidence: "permissions.deny does not block Read(./.env).",
          remediation: 'Add "Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)", "Read(~/.ssh/**)", and "Read(~/.aws/**)" to permissions.deny.',
        });
      }
    }
  }

  if (inventory.claude_settings.length === 0) {
    addFinding(findings, {
      category: "missing-sandbox",
      severity: "Medium",
      title: "No managed or repository .claude/settings.json found",
      files: [],
      evidence: "Missing repository-level Claude Code sandbox and secret-deny policy baseline.",
      remediation: "Deploy enterprise/policies/claude-code/managed-settings.json with OS sandbox enabled and secret reads denied.",
    });
  }

  // 4. Scan Codex CLI config (.codex/config.toml)
  let codexHasDenyRead = false;
  for (const f of allFiles) {
    const r = rel(resolvedRoot, f);
    if (/(?:^|\/)\.codex\/config\.toml$/.test(r)) {
      inventory.codex_configs.push(r);
      const raw = safeReadText(f);

      if (/deny_read/i.test(raw)) {
        codexHasDenyRead = true;
      } else {
        addFinding(findings, {
          category: "missing-secret-deny",
          severity: "High",
          title: `Missing deny_read secret rule in ${r}`,
          files: [r],
          evidence: "Codex CLI config.toml does not define deny_read rules for .env or credential paths.",
          remediation: "Deploy enterprise/policies/codex-cli/requirements.toml restricting secret file reads and enforcing human approval.",
        });
      }

      if (/sandbox_mode\s*=\s*"danger-full-access"/i.test(raw)) {
        addFinding(findings, {
          category: "dangerous-flags",
          severity: "Critical",
          title: `Codex sandbox_mode set to danger-full-access in ${r}`,
          files: [r],
          evidence: 'Found sandbox_mode = "danger-full-access".',
          remediation: 'Set sandbox_mode = "read-only" for review or "workspace-write" for bounded edits.',
        });
      }

      if (/^\[mcp_servers\./m.test(raw)) {
        const hasPin = /schema_hash|lockfile|disabled\s*=\s*true/i.test(raw);
        if (!hasPin) {
          addFinding(findings, {
            category: "shadow-mcp",
            severity: "High",
            title: `Unpinned MCP server entries in ${r}`,
            files: [r],
            evidence: "Detected [mcp_servers.*] entries without schema-hash pinning or disabled opt-in default.",
            remediation: "Pin MCP schemas via security/mcp-pinning/ and route through managed gateway endpoints.",
          });
        }
      }
    }
  }

  // 5. Scan instruction files (CLAUDE.md vs AGENTS.md conflict & >200 line bloat)
  const claudeMdFiles = [];
  const agentsMdFiles = [];
  for (const f of allFiles) {
    const base = path.basename(f);
    const r = rel(resolvedRoot, f);
    if (base === "CLAUDE.md" || base === "AGENTS.md") {
      const raw = safeReadText(f);
      const lineCount = raw.split("\n").length;
      inventory.instruction_files.push({ path: r, lines: lineCount });
      if (base === "CLAUDE.md") claudeMdFiles.push(r);
      if (base === "AGENTS.md") agentsMdFiles.push(r);

      if (lineCount > 200) {
        addFinding(findings, {
          category: "instruction-bloat",
          severity: "Medium",
          title: `Bloated instruction file ${r} (${lineCount} lines > 200)`,
          files: [r],
          evidence: `File contains ${lineCount} lines, causing instruction dilution and context bloat.`,
          remediation: "Keep AGENTS.md concise (<200 lines, ideally <150) and move domain playbooks into .agents/skills/*/SKILL.md.",
        });
      }
    }
  }

  if (claudeMdFiles.length > 0 && agentsMdFiles.length > 0) {
    addFinding(findings, {
      category: "instruction-conflict",
      severity: "Medium",
      title: "Conflicting CLAUDE.md and AGENTS.md instruction files detected",
      files: [...claudeMdFiles, ...agentsMdFiles],
      evidence: `Both CLAUDE.md (${claudeMdFiles.join(", ")}) and AGENTS.md (${agentsMdFiles.join(", ")}) exist, creating harness drift.`,
      remediation: "Consolidate shared engineering rules into a single concise AGENTS.md and remove redundant CLAUDE.md files.",
    });
  }

  // 6. Scan unvetted repo-level hooks
  for (const f of allFiles) {
    const r = rel(resolvedRoot, f);
    if (/(?:^|\/)(?:\.claude|\.codex)\/hooks\/.+\.(?:sh|mjs|js|py|json)$/i.test(r)) {
      inventory.hooks_detected.push(r);
    }
  }
  if (inventory.hooks_detected.length > 0) {
    const hasAibom = fs.existsSync(path.join(resolvedRoot, "security", "aibom.json"));
    if (!hasAibom) {
      addFinding(findings, {
        category: "unvetted-hooks",
        severity: "Medium",
        title: `Unvetted repository-level hook file(s) without AIBOM (${inventory.hooks_detected.length})`,
        files: inventory.hooks_detected,
        evidence: "Repo-level hooks exist with no committed security/aibom.json hash inventory.",
        remediation: "Audit hook scripts for fail-closed exit 2 behavior and hash them into security/aibom.json.",
      });
    }
  }

  // 7. Scan dangerous flags across non-secret config, script, and workflow files
  const scannedFlagHits = new Set();
  for (const f of allFiles) {
    const r = rel(resolvedRoot, f);
    const ext = path.extname(f).toLowerCase();
    const isScannable =
      [".json", ".toml", ".yml", ".yaml", ".sh", ".mjs", ".js", ".md"].includes(ext) ||
      r.startsWith(".github/workflows/");
    if (!isScannable || isSecretLikeFilename(path.basename(f))) continue;

    // Avoid duplicating exact .claude/settings.json bypassPermissions finding if already caught above
    const raw = safeReadText(f);
    for (const rule of DANGEROUS_FLAG_PATTERNS) {
      if (rule.pattern.test(raw)) {
        rule.pattern.lastIndex = 0;
        const key = `${r}:${rule.label}`;
        if (scannedFlagHits.has(key)) continue;
        scannedFlagHits.add(key);

        if (rule.label === "bypassPermissions" && /(?:^|\/)\.claude\/settings(?:\.local)?\.json$/.test(r)) {
          continue;
        }
        if (rule.label === "danger-full-access" && /(?:^|\/)\.codex\/config\.toml$/.test(r)) {
          continue;
        }

        addFinding(findings, {
          category: "dangerous-flags",
          severity: rule.severity,
          title: `Dangerous agent flag "${rule.label}" detected in ${r}`,
          files: [r],
          evidence: `Matched unsafe flag pattern "${rule.label}".`,
          remediation: "Remove unsafe bypass flags and enforce scoped OS sandboxing plus human-in-the-loop approval.",
        });
      }
    }
  }

  // 8. Scan CI workflows for untrusted external PR AI execution, SAST, and coverage gates
  for (const f of allFiles) {
    const r = rel(resolvedRoot, f);
    if (/(?:^|\/)\.github\/workflows\/.+\.ya?ml$/i.test(r)) {
      inventory.ci_workflows.push(r);
      const raw = safeReadText(f);

      if (SAST_PATTERNS.some((re) => re.test(raw))) {
        inventory.sast_detected = true;
      }
      if (COVERAGE_PATTERNS.some((re) => re.test(raw))) {
        inventory.coverage_gate_detected = true;
      }

      const runsAiAgent = /\b(claude|codex|anthropic|openai\/codex|claude-code-action)\b/i.test(raw);
      const usesPullRequestTarget = /\bpull_request_target\b/i.test(raw);
      const hasForkGuard = /head\.repo\.full_name\s*==\s*github\.repository|ci:approved-fork/i.test(raw);

      if (runsAiAgent && (usesPullRequestTarget || !hasForkGuard)) {
        addFinding(findings, {
          category: "untrusted-pr-ai-ci",
          severity: "Critical",
          title: `CI workflow runs AI agent without trusted-PR fork guard: ${r}`,
          files: [r],
          evidence: usesPullRequestTarget
            ? "Uses pull_request_target with AI agent execution (high prompt-injection / secret-exfiltration risk)."
            : "Runs AI agent on pull_request without explicit head.repo.full_name == github.repository or maintainer approval guard.",
          remediation: "Use ci-templates/github-actions/claude-hardened-security-review.yml or codex-headless-review.yml with fork blocking and env -i secret scrubbing.",
        });
      }
    }
  }

  // Check package.json for coverage gates as well
  const pkgPath = path.join(resolvedRoot, "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkgRaw = safeReadText(pkgPath);
    if (COVERAGE_PATTERNS.some((re) => re.test(pkgRaw))) {
      inventory.coverage_gate_detected = true;
    }
  }

  if (!inventory.sast_detected) {
    addFinding(findings, {
      category: "missing-sast",
      severity: "Medium",
      title: "No deterministic SAST workflow detected (Semgrep / CodeQL / Snyk / Trivy)",
      files: inventory.ci_workflows,
      evidence: "Scanned GitHub Actions workflows and found no deterministic static analysis step.",
      remediation: "Add Semgrep OSS or CodeQL ahead of semantic AI PR review.",
    });
  }

  if (!inventory.coverage_gate_detected) {
    addFinding(findings, {
      category: "missing-coverage-gate",
      severity: "Low",
      title: "No automated test-coverage gate detected",
      files: [],
      evidence: "No coverage runner flags or thresholds found in CI workflows or package.json.",
      remediation: "Adopt verification-gated-tdd with deterministic coverage thresholds in CI.",
    });
  }

  // Sort findings by severity
  const severityOrder = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  for (const f of findings) counts[f.severity]++;

  const rawScore =
    counts.Critical * SEVERITY_WEIGHT.Critical +
    counts.High * SEVERITY_WEIGHT.High +
    counts.Medium * SEVERITY_WEIGHT.Medium +
    counts.Low * SEVERITY_WEIGHT.Low;
  const riskScore = Math.min(100, rawScore);
  const readinessRating =
    riskScore >= 70
      ? "Critical Risk — Not Ready for Unsupervised Agents"
      : riskScore >= 40
        ? "High Risk — Remediation Required Before Rollout"
        : riskScore >= 15
          ? "Moderate Risk — Targeted Hardening Needed"
          : "Low Risk — Ready for Governed Pilot";

  return {
    schema_version: "1.0.0",
    generated_at: new Date().toISOString(),
    target_repository: resolvedRoot,
    read_only_guarantee: "Secret file contents were never read or logged; existence checks only.",
    risk_score: riskScore,
    max_risk_score: 100,
    readiness_rating: readinessRating,
    summary_counts: counts,
    inventory: {
      ...inventory,
      claude_has_env_deny: claudeHasEnvDeny,
      claude_has_sandbox: claudeHasSandbox,
      codex_has_deny_read: codexHasDenyRead,
    },
    findings,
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

  const report = scanRepository(opts.target);
  const json = JSON.stringify(report, null, 2) + "\n";

  if (opts.out) {
    const outPath = path.resolve(opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json, "utf8");
    console.log(
      `Audit complete: risk_score=${report.risk_score}/100 (${report.summary_counts.Critical} Critical, ${report.summary_counts.High} High, ${report.summary_counts.Medium} Medium, ${report.summary_counts.Low} Low) -> ${opts.out}`
    );
  } else {
    process.stdout.write(json);
  }
}

main();
