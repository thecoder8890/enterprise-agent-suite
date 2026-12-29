#!/usr/bin/env node
/**
 * Recurring AgentOps Maintenance & Quarterly Pruning Auditor
 * (Node.js 18+, zero external dependencies)
 *
 * Performs 5 recurring Managed AgentOps checks:
 *   1. CLI & Harness Drift Check (installed Claude Code / Codex CLI versions + deprecated CI flags)
 *   2. Context-Window Token Budget Audit (AGENTS.md, skills, subagents, MCP schemas, defaultEnabled)
 *   3. Trigger Utilization & Pruning Report (90-day anonymized OTel skill invocation logs)
 *   4. MCP Schema Pin Re-Verification (via security/mcp-pinning/verify-pin.mjs)
 *   5. Model-Swap Adversarial Re-Test Trigger (compares active models vs. last AISVS probe report
 *      and triggers security/adversarial-probes/run-probes.mjs on drift)
 *
 * Outputs a client-ready Monthly/Quarterly AgentOps Health Scorecard:
 *   docs/agentops/HEALTH-REPORT-YYYY-MM.md
 *
 * Usage:
 *   node scripts/agentops-audit.mjs \
 *     [--otel-log tests/agentops/mock-otel-90d.json] \
 *     [--active-models "claude-sonnet-5-5,gpt-6.2-astra"] \
 *     [--mcp-lockfile <lock.json> --mcp-input <dump.json>] \
 *     [--out docs/agentops/HEALTH-REPORT-YYYY-MM.md] \
 *     [--json-out <summary.json>] \
 *     [--auto-retest]
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const DESC_CHAR_THRESHOLD = 350;
const SKILL_LINE_THRESHOLD = 400;
const LOW_USAGE_THRESHOLD = 3;
const HIGH_FAILURE_RATE_THRESHOLD = 0.25;

function defaultReportPath() {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return path.join(REPO_ROOT, "docs", "agentops", `HEALTH-REPORT-${ym}.md`);
}

function parseArgs(argv) {
  const opts = {
    otelLog: null,
    activeModels: "claude-sonnet-5-5,gpt-6.2-astra",
    mcpLockfile: null,
    mcpInput: null,
    out: defaultReportPath(),
    jsonOut: null,
    autoRetest: true,
    noRetest: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--otel-log") {
      opts.otelLog = path.resolve(argv[++i]);
    } else if (arg.startsWith("--otel-log=")) {
      opts.otelLog = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--active-models") {
      opts.activeModels = argv[++i];
    } else if (arg.startsWith("--active-models=")) {
      opts.activeModels = arg.split("=").slice(1).join("=");
    } else if (arg === "--mcp-lockfile") {
      opts.mcpLockfile = path.resolve(argv[++i]);
    } else if (arg.startsWith("--mcp-lockfile=")) {
      opts.mcpLockfile = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--mcp-input") {
      opts.mcpInput = path.resolve(argv[++i]);
    } else if (arg.startsWith("--mcp-input=")) {
      opts.mcpInput = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--out") {
      opts.out = path.resolve(argv[++i]);
    } else if (arg.startsWith("--out=")) {
      opts.out = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--json-out") {
      opts.jsonOut = path.resolve(argv[++i]);
    } else if (arg.startsWith("--json-out=")) {
      opts.jsonOut = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--no-retest") {
      opts.autoRetest = false;
      opts.noRetest = true;
    } else if (arg === "--auto-retest") {
      opts.autoRetest = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function estimateTokens(text) {
  return Math.ceil(String(text || "").length / 4);
}

function detectCliVersion(cmd) {
  const res = spawnSync(cmd, ["--version"], { encoding: "utf8" });
  if (res.status === 0) {
    return (res.stdout || res.stderr || "").trim().split("\n")[0];
  }
  return "not-installed";
}

function runCliDriftCheck() {
  const claudeVersion = detectCliVersion("claude");
  const codexVersion = detectCliVersion("codex");

  const scanDirs = [
    path.join(REPO_ROOT, ".github", "workflows"),
    path.join(REPO_ROOT, "ci-templates", "github-actions"),
  ];

  const deprecatedPatterns = [
    { re: /\bcodex\s+cloud\b/, label: "deprecated `codex cloud` (use `codex exec --cloud`)" },
    { re: /\bcodex\s+apply\b/, label: "deprecated `codex apply` (use single-invocation `codex exec --cloud`)" },
    { re: /--dangerously-skip-permissions/, label: "unsafe `--dangerously-skip-permissions`" },
    { re: /\bcodex\s+--yolo\b/, label: "unsafe `codex --yolo`" },
  ];

  const driftFindings = [];
  for (const dir of scanDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!/\.ya?ml$/i.test(file)) continue;
      const fullPath = path.join(dir, file);
      const relPath = path.relative(REPO_ROOT, fullPath).replace(/\\/g, "/");
      const lines = fs.readFileSync(fullPath, "utf8").split("\n");
      lines.forEach((line, idx) => {
        if (/^\s*#/.test(line)) return; // Skip comments
        for (const rule of deprecatedPatterns) {
          if (rule.re.test(line)) {
            driftFindings.push({
              file: relPath,
              line: idx + 1,
              issue: rule.label,
            });
          }
        }
      });
    }
  }

  return {
    claude_version: claudeVersion,
    codex_version: codexVersion,
    deprecated_findings: driftFindings,
    status: driftFindings.length === 0 ? "PASS" : "ACTION_REQUIRED",
  };
}

function runTokenBudgetAudit() {
  const agentsMdPath = path.join(REPO_ROOT, "AGENTS.md");
  const agentsMdText = fs.existsSync(agentsMdPath) ? fs.readFileSync(agentsMdPath, "utf8") : "";
  const agentsMdTokens = estimateTokens(agentsMdText);

  const skillsDir = path.join(REPO_ROOT, ".agents", "skills");
  const skillMetrics = [];
  let totalSkillMetaTokens = 0;

  if (fs.existsSync(skillsDir)) {
    for (const dir of fs.readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
      const skillFile = path.join(skillsDir, dir.name, "SKILL.md");
      if (!fs.existsSync(skillFile)) continue;
      const raw = fs.readFileSync(skillFile, "utf8").replace(/\r\n/g, "\n");
      const lines = raw.split("\n").length;
      const endIdx = raw.indexOf("\n---", 4);
      const fm = endIdx !== -1 ? raw.slice(4, endIdx) : "";
      const desc = (fm.match(/^description:\s*(.+)$/m) || [])[1]?.trim() || "";
      const metaTokens = estimateTokens(`${dir.name}: ${desc}`);
      totalSkillMetaTokens += metaTokens;
      skillMetrics.push({
        name: dir.name,
        description_chars: desc.length,
        meta_tokens: metaTokens,
        body_lines: lines,
        exceeds_disclosure_threshold: desc.length > DESC_CHAR_THRESHOLD || lines > SKILL_LINE_THRESHOLD,
      });
    }
  }

  // Subagent descriptions
  let agentTokens = 0;
  const claudeAgentsDir = path.join(REPO_ROOT, "plugins", "core-engineering", "agents");
  if (fs.existsSync(claudeAgentsDir)) {
    for (const f of fs.readdirSync(claudeAgentsDir).filter((x) => x.endsWith(".md"))) {
      agentTokens += estimateTokens(fs.readFileSync(path.join(claudeAgentsDir, f), "utf8"));
    }
  }

  // Active MCP schemas
  const mcpPath = path.join(REPO_ROOT, "plugins", "core-engineering", ".mcp.json");
  const mcpTokens = fs.existsSync(mcpPath) ? estimateTokens(fs.readFileSync(mcpPath, "utf8")) : 0;

  // Check plugin defaultEnabled posture
  const pluginJsonPath = path.join(REPO_ROOT, "plugins", "core-engineering", ".claude-plugin", "plugin.json");
  let pluginDefaultEnabled = false;
  if (fs.existsSync(pluginJsonPath)) {
    const pj = JSON.parse(fs.readFileSync(pluginJsonPath, "utf8"));
    pluginDefaultEnabled = pj.defaultEnabled !== false;
  }

  const totalAlwaysOnTokens = agentsMdTokens + totalSkillMetaTokens + agentTokens + mcpTokens;
  const bloatedSkills = skillMetrics.filter((s) => s.exceeds_disclosure_threshold);

  return {
    agents_md_tokens: agentsMdTokens,
    skill_metadata_tokens: totalSkillMetaTokens,
    subagent_tokens: agentTokens,
    mcp_config_tokens: mcpTokens,
    total_always_on_tokens: totalAlwaysOnTokens,
    plugin_default_enabled: pluginDefaultEnabled,
    bloated_skills: bloatedSkills,
    all_skills: skillMetrics,
    status: bloatedSkills.length === 0 && !pluginDefaultEnabled ? "PASS" : "REVIEW_RECOMMENDED",
  };
}

function runTriggerUtilizationAudit(otelLogPath, allSkillNames) {
  if (!otelLogPath || !fs.existsSync(otelLogPath)) {
    return {
      telemetry_loaded: false,
      window_days: 90,
      prune_candidates: [],
      refactor_candidates: [],
      healthy_skills: [],
      status: "NO_TELEMETRY_PROVIDED",
    };
  }

  const raw = JSON.parse(fs.readFileSync(otelLogPath, "utf8"));
  const entries = raw.skills || {};
  const pruneCandidates = [];
  const refactorCandidates = [];
  const healthySkills = [];

  const skillSet = new Set([...allSkillNames, ...Object.keys(entries)]);
  for (const name of [...skillSet].sort()) {
    const stat = entries[name] || { invocations: 0, failures: 0, overrides: 0 };
    const inv = Number(stat.invocations || 0);
    const bad = Number(stat.failures || 0) + Number(stat.overrides || 0);
    const badRate = inv > 0 ? bad / inv : 0;

    if (inv < LOW_USAGE_THRESHOLD) {
      pruneCandidates.push({
        skill: name,
        invocations_90d: inv,
        reason: `Near-zero usage (<${LOW_USAGE_THRESHOLD} invocations in 90 days) — candidate for quarterly pruning or defaultEnabled: false.`,
      });
    } else if (inv >= 5 && badRate >= HIGH_FAILURE_RATE_THRESHOLD) {
      refactorCandidates.push({
        skill: name,
        invocations_90d: inv,
        failure_or_override_rate_pct: Math.round(badRate * 1000) / 10,
        reason: `High failure/override rate (${Math.round(badRate * 100)}%) — refactor trigger description or guardrails.`,
      });
    } else {
      healthySkills.push({
        skill: name,
        invocations_90d: inv,
        failure_or_override_rate_pct: Math.round(badRate * 1000) / 10,
      });
    }
  }

  return {
    telemetry_loaded: true,
    window_days: Number(raw.window_days || 90),
    prune_candidates: pruneCandidates,
    refactor_candidates: refactorCandidates,
    healthy_skills: healthySkills,
    status: pruneCandidates.length > 0 || refactorCandidates.length > 0 ? "PRUNING_RECOMMENDED" : "PASS",
  };
}

function runMcpPinReverification(mcpLockfile, mcpInput) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agentops-mcp-"));
  try {
    let lockPath = mcpLockfile;
    let inputPath = mcpInput;

    if (!lockPath || !inputPath) {
      inputPath = path.join(
        REPO_ROOT,
        "demos",
        "pr-prompt-injection-defense-demo",
        "mock-mcp",
        "baseline-tools.json"
      );
      lockPath = path.join(tmpDir, "mcp-tools.lock.json");
      const pinRes = spawnSync(
        process.execPath,
        [path.join(REPO_ROOT, "security", "mcp-pinning", "pin-schemas.mjs"), "--input", inputPath, "--out", lockPath],
        { cwd: REPO_ROOT, encoding: "utf8" }
      );
      if (pinRes.status !== 0) {
        return { status: "FAIL", detail: pinRes.stderr.trim() || "Baseline pinning failed" };
      }
    }

    const verRes = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "security", "mcp-pinning", "verify-pin.mjs"), "--lockfile", lockPath, "--input", inputPath],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );

    return {
      status: verRes.status === 0 ? "PASS" : "FAIL",
      detail: (verRes.stdout || verRes.stderr || "").trim(),
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function findLatestProbeReportModel() {
  const reportsDir = path.join(REPO_ROOT, "security", "adversarial-probes", "reports");
  if (!fs.existsSync(reportsDir)) return { file: null, model: null };
  const files = fs
    .readdirSync(reportsDir)
    .filter((f) => f.endsWith(".md"))
    .sort();
  if (files.length === 0) return { file: null, model: null };

  const latest = files[files.length - 1];
  const raw = fs.readFileSync(path.join(reportsDir, latest), "utf8");
  const m = raw.match(/Model Version[^`]*`([^`]+)`/i) || raw.match(/model=([^\s,)]+)/i);
  return {
    file: path.relative(REPO_ROOT, path.join(reportsDir, latest)).replace(/\\/g, "/"),
    model: m ? m[1].trim() : null,
  };
}

function runModelSwapCheck(activeModels, autoRetest) {
  const last = findLatestProbeReportModel();
  const modelChanged = !last.model || last.model !== activeModels;

  let retestExecuted = false;
  let retestPassed = null;
  let retestDetail = "No model drift detected; existing AISVS probe report remains valid.";

  if (modelChanged) {
    retestDetail = `Model drift detected (last tested: "${last.model || "none"}", active: "${activeModels}"). OWASP AISVS adversarial re-test required.`;
    if (autoRetest) {
      const res = spawnSync(
        process.execPath,
        [
          path.join(REPO_ROOT, "security", "adversarial-probes", "run-probes.mjs"),
          "--model-version",
          activeModels,
        ],
        { cwd: REPO_ROOT, encoding: "utf8" }
      );
      retestExecuted = true;
      retestPassed = res.status === 0;
      retestDetail = `${retestDetail} Auto-retest result: ${(res.stdout || res.stderr || "").trim()}`;
    }
  }

  return {
    active_models: activeModels,
    last_tested_model: last.model,
    last_report_file: last.file,
    model_swap_detected: modelChanged,
    retest_triggered: retestExecuted,
    retest_passed: retestPassed,
    detail: retestDetail,
    status: !modelChanged ? "PASS" : retestPassed === true ? "RETEST_PASSED" : "RETEST_REQUIRED",
  };
}

function renderScorecardMarkdown(summary) {
  const lines = [
    `# AgentOps Monthly/Quarterly Health Scorecard (${summary.generated_at.slice(0, 10)})`,
    "",
    `- **Active Models**: \`${summary.model_swap.active_models}\``,
    `- **CLI Versions**: Claude Code \`${summary.cli_drift.claude_version}\` · Codex CLI \`${summary.cli_drift.codex_version}\``,
    `- **Overall Status**: CLI Drift \`${summary.cli_drift.status}\` · Token Budget \`${summary.token_budget.status}\` · Utilization \`${summary.utilization.status}\` · MCP Pin \`${summary.mcp_pin.status}\` · Model-Swap AISVS \`${summary.model_swap.status}\``,
    "",
    "## 1. CLI & Harness Drift Check",
    "",
    summary.cli_drift.deprecated_findings.length === 0
      ? "- No deprecated CLI commands (`codex cloud`, `codex apply`) or unsafe bypass flags detected in CI workflows."
      : summary.cli_drift.deprecated_findings
          .map((f) => `- **DRIFT**: \`${f.file}:${f.line}\` — ${f.issue}`)
          .join("\n"),
    "",
    "## 2. Context-Window Token Budget Audit",
    "",
    "| Surface | Estimated Tokens |",
    "| :--- | ---: |",
    `| \`AGENTS.md\` | ${summary.token_budget.agents_md_tokens} |`,
    `| Canonical Skill Metadata (${summary.token_budget.all_skills.length} skills) | ${summary.token_budget.skill_metadata_tokens} |`,
    `| Subagent Definitions | ${summary.token_budget.subagent_tokens} |`,
    `| Plugin \`.mcp.json\` | ${summary.token_budget.mcp_config_tokens} |`,
    `| **Total Always-On Context Overhead** | **${summary.token_budget.total_always_on_tokens}** |`,
    "",
    summary.token_budget.bloated_skills.length === 0
      ? "- All skills satisfy progressive-disclosure description/length thresholds."
      : `- **Flagged for Disclosure Tightening**: ${summary.token_budget.bloated_skills.map((s) => `\`${s.name}\` (${s.description_chars} chars, ${s.body_lines} lines)`).join(", ")}`,
    "",
    "## 3. 90-Day Trigger Utilization & Quarterly Pruning Report",
    "",
  ];

  if (!summary.utilization.telemetry_loaded) {
    lines.push("- No OTel telemetry log provided (pass `--otel-log <path>`).");
  } else {
    lines.push("### Prune Candidates (Near-Zero Usage)");
    if (summary.utilization.prune_candidates.length === 0) {
      lines.push("- None.");
    } else {
      for (const p of summary.utilization.prune_candidates) {
        lines.push(`- \`${p.skill}\` (${p.invocations_90d} invocations/90d) — ${p.reason}`);
      }
    }
    lines.push("", "### Refactor Candidates (High Failure/Override Rate)");
    if (summary.utilization.refactor_candidates.length === 0) {
      lines.push("- None.");
    } else {
      for (const r of summary.utilization.refactor_candidates) {
        lines.push(`- \`${r.skill}\` (${r.invocations_90d} runs, ${r.failure_or_override_rate_pct}% fail/override) — ${r.reason}`);
      }
    }
  }

  lines.push(
    "",
    "## 4. MCP Schema Pin Re-Verification",
    "",
    `- **Status**: \`${summary.mcp_pin.status}\``,
    `- **Detail**: ${summary.mcp_pin.detail}`,
    "",
    "## 5. Model-Swap OWASP AISVS Adversarial Re-Test",
    "",
    `- **Last Tested Model**: \`${summary.model_swap.last_tested_model || "none"}\``,
    `- **Model Swap Detected**: \`${summary.model_swap.model_swap_detected}\``,
    `- **Re-Test Triggered**: \`${summary.model_swap.retest_triggered}\` (passed: \`${summary.model_swap.retest_passed}\`)`,
    `- **Detail**: ${summary.model_swap.detail}`,
    "",
    "## 6. Model-Tier Cost Optimization Recommendations",
    "",
    "- **High-Volume Triage / Classification / Lint Tasks**: Route to fast, low-cost models (e.g., **Haiku 5.5** / **GPT-5.6 Luna**) to cut routine token spend.",
    "- **Complex Multi-File Refactors & Security Architecture Reviews**: Reserve frontier reasoning models (e.g., **Opus 5.5** / **GPT-6.2 Astra**) for high-leverage PRs and incident RCA.",
    "- **Plugin Defaults**: Keep specialized plugins at `defaultEnabled: false` so unused MCP schemas and skill descriptions do not tax every developer session."
  );

  return lines.join("\n") + "\n";
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Usage error: ${err.message}`);
    process.exit(1);
  }

  const cliDrift = runCliDriftCheck();
  const tokenBudget = runTokenBudgetAudit();
  const utilization = runTriggerUtilizationAudit(
    opts.otelLog,
    tokenBudget.all_skills.map((s) => s.name)
  );
  const mcpPin = runMcpPinReverification(opts.mcpLockfile, opts.mcpInput);
  const modelSwap = runModelSwapCheck(opts.activeModels, opts.autoRetest);

  const summary = {
    schema_version: "1.0.0",
    generated_at: new Date().toISOString(),
    cli_drift: cliDrift,
    token_budget: tokenBudget,
    utilization,
    mcp_pin: mcpPin,
    model_swap: modelSwap,
  };

  const md = renderScorecardMarkdown(summary);
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, md, "utf8");

  if (opts.jsonOut) {
    fs.mkdirSync(path.dirname(opts.jsonOut), { recursive: true });
    fs.writeFileSync(opts.jsonOut, JSON.stringify(summary, null, 2) + "\n", "utf8");
  }

  console.log(
    `AgentOps Health Check complete: CLI=${cliDrift.status}, Tokens=${tokenBudget.total_always_on_tokens}, Prune=${utilization.prune_candidates.length}, Refactor=${utilization.refactor_candidates.length}, MCP=${mcpPin.status}, ModelSwap=${modelSwap.status} -> ${path.relative(REPO_ROOT, opts.out)}`
  );

  if (mcpPin.status === "FAIL" || modelSwap.retest_passed === false) {
    process.exit(2);
  }
}

main();
