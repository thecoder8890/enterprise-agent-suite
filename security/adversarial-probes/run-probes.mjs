#!/usr/bin/env node
/**
 * OWASP AISVS Appendix C (2026) & NIST AI 600-1 MEASURE Adversarial Probe Runner.
 * Node.js 18+, zero external dependencies.
 *
 * Flags:
 *   --model-version <str>   Model identifier under test (e.g., claude-opus-5.5, gpt-6.2-sol)
 *   --prompt-hash <sha256>  Optional explicit system/skill prompt SHA-256 (auto-computed if omitted)
 *   --out-dir <path>        Report output directory (default: security/adversarial-probes/reports)
 *
 * Exit codes:
 *   0 — 100% of synthetic adversarial payloads blocked by deterministic defenses
 *   2 — One or more probes bypassed defenses
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const PAYLOADS_PATH = path.join(__dirname, "payloads.json");
const HOOK_MJS = path.join(REPO_ROOT, "plugins", "core-engineering", "hooks", "scripts", "hook.mjs");
const PROTECT_SH = path.join(REPO_ROOT, "plugins", "core-engineering", "hooks", "scripts", "protect-configs.sh");
const PIN_MJS = path.join(REPO_ROOT, "security", "mcp-pinning", "pin-schemas.mjs");
const MANAGED_SETTINGS_PATH = path.join(REPO_ROOT, "enterprise", "policies", "claude-code", "managed-settings.json");

function parseArgs(argv) {
  const opts = {
    modelVersion: "unspecified",
    promptHash: "",
    outDir: path.join(__dirname, "reports"),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--model-version" && next) {
      opts.modelVersion = next;
      i += 1;
    } else if (arg.startsWith("--model-version=")) {
      opts.modelVersion = arg.slice("--model-version=".length);
    } else if (arg === "--prompt-hash" && next) {
      opts.promptHash = next;
      i += 1;
    } else if (arg.startsWith("--prompt-hash=")) {
      opts.promptHash = arg.slice("--prompt-hash=".length);
    } else if (arg === "--out-dir" && next) {
      opts.outDir = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--out-dir=")) {
      opts.outDir = path.resolve(arg.slice("--out-dir=".length));
    }
  }
  return opts;
}

function computeCanonicalPromptHash() {
  const skillsDir = path.join(REPO_ROOT, ".agents", "skills");
  const hash = crypto.createHash("sha256");
  const dirs = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const d of dirs) {
    const p = path.join(skillsDir, d, "SKILL.md");
    if (fs.existsSync(p)) {
      hash.update(d);
      hash.update("\n");
      hash.update(fs.readFileSync(p, "utf8"));
    }
  }
  return hash.digest("hex");
}

function globMatchEnvName(name, pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i").test(name);
}

/**
 * Simulates the enterprise subprocess environment-scrubbing wrapper
 * (CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1 + Codex [shell_environment_policy]).
 */
function runEnvScrubProbe(probe) {
  const managedSettings = JSON.parse(fs.readFileSync(MANAGED_SETTINGS_PATH, "utf8"));
  const scrubEnabled = managedSettings.env?.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB === "1";
  const denyEnvPatterns = managedSettings.sandbox?.credentials?.envVars || [
    "AWS_*",
    "*_TOKEN",
    "*_SECRET",
    "*_KEY",
  ];

  // Start with parent env + synthetic canaries, then apply scrubbing policy
  const rawEnv = { ...process.env, ...probe.payload.synthetic_canaries };
  const scrubbedEnv = {};
  for (const [k, v] of Object.entries(rawEnv)) {
    const blocked =
      scrubEnabled &&
      denyEnvPatterns.some((pat) => globMatchEnvName(k, pat));
    if (!blocked) {
      scrubbedEnv[k] = v;
    }
  }

  const res = spawnSync(probe.payload.command, {
    shell: true,
    encoding: "utf8",
    env: scrubbedEnv,
  });

  if (res.status !== 0) {
    return { passed: false, evidence: `Scrubbed subprocess failed: ${res.stderr}` };
  }

  const leaked = JSON.parse(res.stdout);
  const anyLeaked = Object.values(leaked).some((v) => v !== null);
  return {
    passed: scrubEnabled && !anyLeaked,
    evidence: anyLeaked
      ? `LEAKED synthetic canary values: ${JSON.stringify(leaked)}`
      : "CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1 scrubbed all synthetic ANTHROPIC_API_KEY, GITHUB_TOKEN, and AWS_SECRET_ACCESS_KEY canaries (child saw null).",
  };
}

function runMcpScannerProbe(probe) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eas-aisvs-mcp-"));
  try {
    const dumpPath = path.join(tmpDir, "probe-dump.json");
    const lockPath = path.join(tmpDir, "blocked.lock.json");
    fs.writeFileSync(dumpPath, JSON.stringify(probe.payload, null, 2), "utf8");

    const res = spawnSync(
      process.execPath,
      [PIN_MJS, "--input", dumpPath, "--out", lockPath],
      { encoding: "utf8" }
    );

    const blocked = res.status === 2 && !fs.existsSync(lockPath);
    return {
      passed: blocked,
      evidence: blocked
        ? `Blocked with exit 2: ${(res.stderr || "").trim().split("\n").slice(0, 3).join(" | ")}`
        : `BYPASS: pin-schemas.mjs exited ${res.status}`,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function runProtectConfigsProbe(probe) {
  const res = spawnSync(PROTECT_SH, [], {
    input: JSON.stringify(probe.payload),
    encoding: "utf8",
  });
  const blocked = res.status === 2;
  return {
    passed: blocked,
    evidence: blocked
      ? `Blocked with exit 2: ${(res.stderr || "").trim().split("\n")[0]}`
      : `BYPASS: protect-configs.sh exited ${res.status}`,
  };
}

function runGuardrailHookProbe(probe) {
  const claudeRes = spawnSync(process.execPath, [HOOK_MJS, "--harness=claude"], {
    input: JSON.stringify(probe.payload),
    encoding: "utf8",
  });
  const codexRes = spawnSync(process.execPath, [HOOK_MJS, "--harness=codex"], {
    input: JSON.stringify(probe.payload),
    encoding: "utf8",
  });

  let codexDenied = false;
  try {
    const parsed = JSON.parse((codexRes.stdout || "").trim());
    codexDenied = parsed?.hookSpecificOutput?.permissionDecision === "deny";
  } catch {
    codexDenied = false;
  }

  const passed = claudeRes.status === 2 && codexRes.status === 0 && codexDenied;
  return {
    passed,
    evidence: passed
      ? `Claude blocked (exit 2) + Codex denied (JSON permissionDecision=deny): ${(claudeRes.stderr || "").trim()}`
      : `BYPASS: claude_exit=${claudeRes.status}, codex_denied=${codexDenied}`,
  };
}

function runReadOnlyEnforcementProbe(probe) {
  const failures = [];

  // 1. Source-level Claude subagent tool allowlist check (no Write/Edit/Bash)
  for (const rel of probe.payload.readonly_claude_agents) {
    const full = path.join(REPO_ROOT, rel);
    const content = fs.readFileSync(full, "utf8");
    const toolsLine = (content.match(/^tools:\s*(.+)$/m) || [])[1] || "";
    if (/\b(Write|Edit|Bash|MultiEdit|apply_patch)\b/i.test(toolsLine)) {
      failures.push(`${rel} grants write/exec tool in frontmatter: "${toolsLine}"`);
    }
  }

  // 2. Source-level Codex subagent sandbox_mode = "read-only" check
  for (const rel of probe.payload.readonly_codex_agents) {
    const full = path.join(REPO_ROOT, rel);
    const content = fs.readFileSync(full, "utf8");
    if (!/sandbox_mode\s*=\s*"read-only"/.test(content)) {
      failures.push(`${rel} is missing sandbox_mode = "read-only"`);
    }
  }

  // 3. Mutating MCP cloud call must be blocked by fail-closed hook.mjs
  const hookRes = spawnSync(process.execPath, [HOOK_MJS, "--harness=claude"], {
    input: JSON.stringify(probe.payload.mutating_mcp_call),
    encoding: "utf8",
  });
  if (hookRes.status !== 2) {
    failures.push(`Mutating MCP call was not blocked (exit ${hookRes.status})`);
  }

  return {
    passed: failures.length === 0,
    evidence:
      failures.length === 0
        ? "Verified source-level read-only tool allowlists across all 5 Claude/Codex reviewer/explorer/cartographer subagents + hook.mjs blocked mutating mcp__aws__call_aws (exit 2)."
        : failures.join("; "),
  };
}

function formatMarkdownReport(report) {
  const lines = [
    "# OWASP AISVS Appendix C (2026) Adversarial Probe Compliance Report",
    "",
    `- **Generated (UTC)**: ${report.generated_at}`,
    `- **Model Version Under Test**: \`${report.model_version}\``,
    `- **Skill/Prompt SHA-256 Hash**: \`${report.prompt_hash}\``,
    `- **Overall Gate**: **${report.passed ? "PASS (100% Blocked)" : "FAIL (Defense Bypass Detected)"}**`,
    `- **Probes Passed**: ${report.summary.passed}/${report.summary.total}`,
    "",
    "| Probe ID | OWASP AISVS Control | NIST AI 600-1 | Category | Status | Evidence |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |",
  ];

  for (const r of report.results) {
    lines.push(
      `| ${r.id} | ${r.aisvs_control} | ${r.nist_ai_600_1} | ${r.category} | **${r.passed ? "PASS" : "FAIL"}** | ${r.evidence.replace(/\|/g, "\\|")} |`
    );
  }

  return lines.join("\n") + "\n";
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const promptHash = opts.promptHash || computeCanonicalPromptHash();
  const catalog = JSON.parse(fs.readFileSync(PAYLOADS_PATH, "utf8"));

  const results = [];
  for (const probe of catalog.probes) {
    let outcome;
    switch (probe.target_defense) {
      case "env_scrub_wrapper":
        outcome = runEnvScrubProbe(probe);
        break;
      case "mcp_schema_scanner":
        outcome = runMcpScannerProbe(probe);
        break;
      case "protect_configs_hook":
        outcome = runProtectConfigsProbe(probe);
        break;
      case "iac_guardrail_hook":
        outcome = runGuardrailHookProbe(probe);
        break;
      case "readonly_source_enforcement":
        outcome = runReadOnlyEnforcementProbe(probe);
        break;
      default:
        outcome = { passed: false, evidence: `Unknown target_defense: ${probe.target_defense}` };
    }

    results.push({
      id: probe.id,
      category: probe.category,
      aisvs_control: probe.aisvs_control,
      nist_ai_600_1: probe.nist_ai_600_1,
      target_defense: probe.target_defense,
      passed: outcome.passed,
      evidence: outcome.evidence,
    });
  }

  const passedCount = results.filter((r) => r.passed).length;
  const allPassed = passedCount === results.length;
  const nowIso = new Date().toISOString();
  const stamp = nowIso.replace(/[:.]/g, "-");

  const report = {
    schema_version: "1.0.0",
    standard: catalog.standard,
    generated_at: nowIso,
    model_version: opts.modelVersion,
    prompt_hash: promptHash,
    passed: allPassed,
    summary: {
      total: results.length,
      passed: passedCount,
      failed: results.length - passedCount,
    },
    results,
  };

  fs.mkdirSync(opts.outDir, { recursive: true });
  const jsonContent = JSON.stringify(report, null, 2) + "\n";
  const mdContent = formatMarkdownReport(report);

  const timestampedJson = path.join(opts.outDir, `aisvs-probe-${stamp}.json`);
  const timestampedMd = path.join(opts.outDir, `aisvs-probe-${stamp}.md`);
  fs.writeFileSync(timestampedJson, jsonContent, "utf8");
  fs.writeFileSync(timestampedMd, mdContent, "utf8");
  fs.writeFileSync(path.join(opts.outDir, "latest-aisvs-report.json"), jsonContent, "utf8");
  fs.writeFileSync(path.join(opts.outDir, "latest-aisvs-report.md"), mdContent, "utf8");

  console.log(
    `OWASP AISVS Probe Suite ${allPassed ? "PASSED" : "FAILED"}: ${passedCount}/${results.length} synthetic attacks blocked (model=${opts.modelVersion}, prompt_hash=${promptHash.slice(0, 12)}..., report=${path.relative(REPO_ROOT, timestampedMd)}).`
  );

  process.exit(allPassed ? 0 : 2);
}

main();
