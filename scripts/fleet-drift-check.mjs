#!/usr/bin/env node
/**
 * Multi-Client Fleet Drift, Model-Swap & Token-Routing Auditor
 * (Node.js 18+, zero external dependencies)
 *
 * Reads fleet/clients.registry.json (or --registry <path>) and flags:
 *   a) Outdated plugin SHA/version or deprecated CLI patterns in CI workflows
 *   b) Active model version differing from lastModelTested (mandatory OWASP AISVS re-test)
 *   c) Token-routing inefficiencies:
 *        - Read-only explorer/triage/lint subagents running on frontier Opus/Astra tiers
 *        - Prompts exceeding Codex's 272K-token 2x input-pricing threshold
 *
 * Outputs prioritized action queue:
 *   - fleet/reports/fleet-status-YYYY-MM-DD.md
 *   - fleet/reports/fleet-status-YYYY-MM-DD.json
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const FRONTIER_MODEL_RE = /(?:opus|astra)/i;
const LOW_COST_SUBAGENT_RE = /(?:explorer|triage|lint|parser)/i;
const DEFAULT_CODEX_2X_THRESHOLD = 272000;

function parseArgs(argv) {
  const defaultReg = fs.existsSync(path.join(REPO_ROOT, "fleet", "clients.registry.json"))
    ? path.join(REPO_ROOT, "fleet", "clients.registry.json")
    : path.join(REPO_ROOT, "fleet", "clients.registry.example.json");

  const opts = {
    registry: defaultReg,
    outDir: path.join(REPO_ROOT, "fleet", "reports"),
    date: new Date().toISOString().slice(0, 10),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--registry") {
      opts.registry = path.resolve(argv[++i]);
    } else if (arg.startsWith("--registry=")) {
      opts.registry = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--out-dir") {
      opts.outDir = path.resolve(argv[++i]);
    } else if (arg.startsWith("--out-dir=")) {
      opts.outDir = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--date") {
      opts.date = argv[++i];
    } else if (arg.startsWith("--date=")) {
      opts.date = arg.split("=")[1];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function normalizeModelSet(models) {
  const arr = Array.isArray(models)
    ? models
    : String(models || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  return [...new Set(arr)].sort().join(",");
}

function auditClient(client, targetVersion, targetSha, codexThreshold) {
  const alerts = [];

  // (a) Plugin SHA / version drift & deprecated CLI patterns
  if (targetVersion && client.pinnedPluginVersion !== targetVersion) {
    alerts.push({
      priority: "P1",
      category: "plugin-version-drift",
      clientId: client.clientId,
      message: `Outdated plugin version ${client.pinnedPluginVersion} (target: ${targetVersion}).`,
      recommendedAction: `Run build-release.mjs --tier=enterprise --version=${targetVersion} and open SHA-pinned PR.`,
    });
  }
  if (targetSha && client.pinnedSha !== targetSha) {
    alerts.push({
      priority: "P1",
      category: "plugin-sha-drift",
      clientId: client.clientId,
      message: `Pinned commit SHA ${String(client.pinnedSha || "").slice(0, 12)} differs from target ${targetSha.slice(0, 12)}.`,
      recommendedAction: "Update .claude-plugin/marketplace.json 40-char sha pin and verify RELEASE-CHECKSUMS.sha256.",
    });
  }
  if (Array.isArray(client.ciDeprecatedPatterns) && client.ciDeprecatedPatterns.length > 0) {
    alerts.push({
      priority: "P1",
      category: "deprecated-cli-pattern",
      clientId: client.clientId,
      message: `Deprecated CI CLI patterns detected: ${client.ciDeprecatedPatterns.join(", ")}.`,
      recommendedAction: "Migrate CI workflow to single-invocation `codex exec --cloud --json --output-schema`.",
    });
  }

  // (b) Model-swap OWASP AISVS adversarial re-test trigger
  const activeKey = normalizeModelSet(client.activeModels);
  const testedKey = normalizeModelSet(client.lastModelTested);
  if (activeKey !== testedKey) {
    alerts.push({
      priority: "P0",
      category: "model-swap-aisvs-retest",
      clientId: client.clientId,
      message: `Active models (${activeKey}) differ from lastModelTested (${testedKey || "none"}). Mandatory OWASP AISVS Appendix C adversarial re-verification required.`,
      recommendedAction: `Run: node security/adversarial-probes/run-probes.mjs --model-version "${activeKey}"`,
    });
  }

  // (c) Token-routing inefficiencies
  const assignments = client.subagentModelAssignments || {};
  for (const [role, model] of Object.entries(assignments)) {
    if (LOW_COST_SUBAGENT_RE.test(role) && FRONTIER_MODEL_RE.test(String(model))) {
      alerts.push({
        priority: "P2",
        category: "token-routing-inefficiency",
        clientId: client.clientId,
        message: `High-volume read-only subagent "${role}" is routed to frontier model "${model}" instead of Haiku 5.5 / GPT-5.6 Luna.`,
        recommendedAction: "Apply optimized overrides from scripts/generate-model-routing-policy.mjs.",
      });
    }
  }

  if (
    Array.isArray(client.harnesses) &&
    client.harnesses.includes("codex-cli") &&
    Number(client.avgPromptTokens || 0) > codexThreshold
  ) {
    alerts.push({
      priority: "P2",
      category: "codex-272k-pricing-threshold",
      clientId: client.clientId,
      message: `Average prompt size (${client.avgPromptTokens.toLocaleString("en-US")} tokens) exceeds Codex's ${codexThreshold.toLocaleString("en-US")}-token 2x input-pricing threshold.`,
      recommendedAction: "Prune unused skills, enforce defaultEnabled: false, and trim AGENTS.md under 150 lines.",
    });
  }

  const priorityRank = { P0: 0, P1: 1, P2: 2 };
  alerts.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  return {
    clientId: client.clientId,
    status: alerts.length === 0 ? "COMPLIANT" : alerts.some((a) => a.priority === "P0") ? "CRITICAL_ACTION" : "DRIFT_DETECTED",
    alert_count: alerts.length,
    alerts,
  };
}

function renderMarkdown(report) {
  const lines = [
    `# Multi-Client Fleet Status & Action Queue (${report.report_date})`,
    "",
    `- **Clients Audited**: ${report.summary.total_clients}`,
    `- **Compliant**: ${report.summary.compliant_clients} · **Action Required**: ${report.summary.clients_with_drift}`,
    `- **Alerts by Priority**: P0 (Mandatory AISVS Re-Test): **${report.summary.p0_count}** · P1 (Release/CLI Drift): **${report.summary.p1_count}** · P2 (Token Cost Optimization): **${report.summary.p2_count}**`,
    "",
    "## Prioritized Action Queue",
    "",
  ];

  if (report.action_queue.length === 0) {
    lines.push("All clients are compliant with zero drift.");
  } else {
    lines.push("| Priority | Client | Category | Finding | Recommended Action |");
    lines.push("| :--- | :--- | :--- | :--- | :--- |");
    for (const a of report.action_queue) {
      lines.push(`| **${a.priority}** | \`${a.clientId}\` | \`${a.category}\` | ${a.message} | ${a.recommendedAction} |`);
    }
  }

  lines.push("", "## Client Compliance Summary", "", "| Client | Status | Alerts |", "| :--- | :--- | ---: |");
  for (const c of report.clients) {
    lines.push(`| \`${c.clientId}\` | **${c.status}** | ${c.alert_count} |`);
  }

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

  const reg = JSON.parse(fs.readFileSync(opts.registry, "utf8"));
  const codexThreshold = Number(reg.codexInputPricingThresholdTokens || DEFAULT_CODEX_2X_THRESHOLD);

  const clientResults = (reg.clients || []).map((c) =>
    auditClient(c, reg.targetPluginVersion, reg.targetSha, codexThreshold)
  );

  const priorityRank = { P0: 0, P1: 1, P2: 2 };
  const actionQueue = clientResults
    .flatMap((c) => c.alerts)
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  const report = {
    schema_version: "1.0.0",
    report_date: opts.date,
    registry_source: path.relative(REPO_ROOT, opts.registry).replace(/\\/g, "/"),
    summary: {
      total_clients: clientResults.length,
      compliant_clients: clientResults.filter((c) => c.status === "COMPLIANT").length,
      clients_with_drift: clientResults.filter((c) => c.status !== "COMPLIANT").length,
      p0_count: actionQueue.filter((a) => a.priority === "P0").length,
      p1_count: actionQueue.filter((a) => a.priority === "P1").length,
      p2_count: actionQueue.filter((a) => a.priority === "P2").length,
    },
    action_queue: actionQueue,
    clients: clientResults,
  };

  fs.mkdirSync(opts.outDir, { recursive: true });
  const jsonPath = path.join(opts.outDir, `fleet-status-${opts.date}.json`);
  const mdPath = path.join(opts.outDir, `fleet-status-${opts.date}.md`);

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  fs.writeFileSync(mdPath, renderMarkdown(report), "utf8");

  console.log(
    `Fleet drift check complete: clients=${report.summary.total_clients}, P0=${report.summary.p0_count}, P1=${report.summary.p1_count}, P2=${report.summary.p2_count} -> ${path.relative(REPO_ROOT, mdPath)}`
  );
}

main();
