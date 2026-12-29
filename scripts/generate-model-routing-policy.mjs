#!/usr/bin/env node
/**
 * Tiered Model-Routing Policy Generator & Monthly Token Savings Estimator
 * (Node.js 18+, zero external dependencies)
 *
 * Emits optimized:
 *   - Claude Code subagent `model:` frontmatter overrides
 *   - OpenAI Codex CLI `.codex/agents/*.toml` role profiles
 * Mapping:
 *   - Linting, triage, log parsing -> Low-cost tier (Haiku 5.5 / GPT-5.6 Luna)
 *   - Standard feature TDD, PR review -> Mid tier (Sonnet 5.5 / GPT-6.2 Sol)
 *   - Complex multi-service refactoring, legacy architecture -> Frontier tier (Opus 5.5 / GPT-6.2 Astra)
 *
 * Usage:
 *   node scripts/generate-model-routing-policy.mjs [--dev-count 50] [--out-dir fleet/routing-output]
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

// Transparent per-1M-token reference pricing table (USD)
const PRICING_PER_MILLION = {
  "claude-haiku-5-5": { input: 0.10, output: 0.50, tier: "low-cost" },
  "claude-sonnet-5-5": { input: 0.80, output: 4.00, tier: "mid-tier" },
  "claude-opus-5-5": { input: 4.00, output: 20.00, tier: "frontier" },
  "gpt-5.6-luna": { input: 0.20, output: 1.20, tier: "low-cost" },
  "gpt-6.2-sol": { input: 1.50, output: 6.00, tier: "mid-tier" },
  "gpt-6.2-astra": { input: 10.00, output: 50.00, tier: "frontier" },
};

// Default workload mix per developer per month (millions of tokens)
const WORKLOAD_SPLITS = [
  { workload: "lint-triage-log-parsing", share: 0.55, claudeModel: "claude-haiku-5-5", codexModel: "gpt-5.6-luna" },
  { workload: "standard-tdd-pr-review", share: 0.35, claudeModel: "claude-sonnet-5-5", codexModel: "gpt-6.2-sol" },
  { workload: "complex-refactor-legacy-arch", share: 0.10, claudeModel: "claude-opus-5-5", codexModel: "gpt-6.2-astra" },
];

function parseArgs(argv) {
  const opts = {
    devCount: 50,
    monthlyInputMPerDev: 8, // 8M input tokens/dev/mo
    monthlyOutputMPerDev: 2, // 2M output tokens/dev/mo
    outDir: path.join(REPO_ROOT, "fleet", "routing-output"),
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dev-count") {
      opts.devCount = Number(argv[++i]);
    } else if (arg.startsWith("--dev-count=")) {
      opts.devCount = Number(arg.split("=")[1]);
    } else if (arg === "--out-dir") {
      opts.outDir = path.resolve(argv[++i]);
    } else if (arg.startsWith("--out-dir=")) {
      opts.outDir = path.resolve(arg.split("=").slice(1).join("="));
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function round(n, d = 2) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function computeMonthlyCost(modelId, inputM, outputM) {
  const p = PRICING_PER_MILLION[modelId];
  return inputM * p.input + outputM * p.output;
}

function calculateSavings(devCount, inputMPerDev, outputMPerDev) {
  const totalInputM = devCount * inputMPerDev;
  const totalOutputM = devCount * outputMPerDev;

  const claudeAllFrontier = computeMonthlyCost("claude-opus-5-5", totalInputM, totalOutputM);
  const codexAllFrontier = computeMonthlyCost("gpt-6.2-astra", totalInputM, totalOutputM);

  let claudeTiered = 0;
  let codexTiered = 0;
  for (const w of WORKLOAD_SPLITS) {
    claudeTiered += computeMonthlyCost(w.claudeModel, totalInputM * w.share, totalOutputM * w.share);
    codexTiered += computeMonthlyCost(w.codexModel, totalInputM * w.share, totalOutputM * w.share);
  }

  return {
    data_label: "Modeled Token-Routing Scenario",
    assumptions: {
      dev_count: devCount,
      monthly_input_tokens_per_dev_millions: inputMPerDev,
      monthly_output_tokens_per_dev_millions: outputMPerDev,
      workload_splits: WORKLOAD_SPLITS,
    },
    pricing_per_million_usd: PRICING_PER_MILLION,
    claude_code: {
      all_frontier_monthly_usd: round(claudeAllFrontier, 2),
      tiered_routing_monthly_usd: round(claudeTiered, 2),
      monthly_savings_usd: round(claudeAllFrontier - claudeTiered, 2),
      savings_pct: round(((claudeAllFrontier - claudeTiered) / claudeAllFrontier) * 100, 1),
    },
    codex_cli: {
      all_frontier_monthly_usd: round(codexAllFrontier, 2),
      tiered_routing_monthly_usd: round(codexTiered, 2),
      monthly_savings_usd: round(codexAllFrontier - codexTiered, 2),
      savings_pct: round(((codexAllFrontier - codexTiered) / codexAllFrontier) * 100, 1),
    },
  };
}

function emitRoutingProfiles(outDir, savings) {
  const claudeDir = path.join(outDir, "claude-code", "agents");
  const codexDir = path.join(outDir, "codex-cli", ".codex", "agents");
  fs.mkdirSync(claudeDir, { recursive: true });
  fs.mkdirSync(codexDir, { recursive: true });

  // Claude Code subagent model: frontmatter overrides
  const claudeOverrides = {
    "incident-explorer.md": `---
name: incident-explorer
description: High-volume read-only log parsing, CI failure triage, and breadcrumb collection routed to low-cost tier.
tools: Read, Grep, Glob
model: claude-haiku-5-5
---

Strictly read-only triage and log parsing subagent. Never modify repository files.
`,
    "security-reviewer.md": `---
name: security-reviewer
description: Standard OWASP PR security review and verification-gated TDD review routed to mid tier.
tools: Read, Grep, Glob
model: claude-sonnet-5-5
---

Strictly read-only PR security and TDD verification subagent.
`,
    "legacy-cartographer.md": `---
name: legacy-cartographer
description: Complex multi-service refactoring and legacy monolith architecture cartography routed to frontier tier.
tools: Read, Grep, Glob
model: claude-opus-5-5
---

Strictly read-only architecture and legacy dependency cartography subagent.
`,
  };

  for (const [filename, content] of Object.entries(claudeOverrides)) {
    fs.writeFileSync(path.join(claudeDir, filename), content, "utf8");
  }

  // Codex CLI .codex/agents/*.toml role profiles
  const codexProfiles = {
    "explorer.toml": `# Low-cost tier: linting, triage, and log parsing
model = "gpt-5.6-luna"
sandbox_mode = "read-only"
approval_policy = "on-request"
`,
    "reviewer.toml": `# Mid tier: standard feature TDD and PR review
model = "gpt-6.2-sol"
sandbox_mode = "read-only"
approval_policy = "on-request"
`,
    "modernizer.toml": `# Frontier tier: complex multi-service refactoring and legacy architecture
model = "gpt-6.2-astra"
sandbox_mode = "workspace-write"
approval_policy = "on-request"
`,
  };

  for (const [filename, content] of Object.entries(codexProfiles)) {
    fs.writeFileSync(path.join(codexDir, filename), content, "utf8");
  }

  const summaryPath = path.join(outDir, "routing-savings-summary.json");
  fs.writeFileSync(summaryPath, JSON.stringify(savings, null, 2) + "\n", "utf8");

  const md = [
    "# Tiered Model-Routing Policy & Modeled Token Savings",
    "",
    `> **Label**: ${savings.data_label} (${savings.assumptions.dev_count} developers, ${savings.assumptions.monthly_input_tokens_per_dev_millions}M input / ${savings.assumptions.monthly_output_tokens_per_dev_millions}M output tokens per dev/month).`,
    "",
    "## Tiered Routing Table",
    "",
    "| Workload Class | Share | Claude Code Model | Codex CLI Model |",
    "| :--- | ---: | :--- | :--- |",
    "| Linting, triage, log parsing | 55% | `claude-haiku-5-5` (\$0.10 / \$0.50 per 1M) | `gpt-5.6-luna` (\$0.20 / \$1.20 per 1M) |",
    "| Standard feature TDD, PR review | 35% | `claude-sonnet-5-5` (\$0.80 / \$4.00 per 1M) | `gpt-6.2-sol` (\$1.50 / \$6.00 per 1M) |",
    "| Complex multi-service refactoring, legacy architecture | 10% | `claude-opus-5-5` (\$4.00 / \$20.00 per 1M) | `gpt-6.2-astra` (\$10.00 / \$50.00 per 1M) |",
    "",
    "## Modeled Monthly Token Cost Comparison",
    "",
    "| Harness | All-Frontier Monthly | Tiered Routing Monthly | Modeled Monthly Savings |",
    "| :--- | ---: | ---: | ---: |",
    `| Claude Code | \$${savings.claude_code.all_frontier_monthly_usd.toLocaleString("en-US")} | \$${savings.claude_code.tiered_routing_monthly_usd.toLocaleString("en-US")} | **\$${savings.claude_code.monthly_savings_usd.toLocaleString("en-US")} (${savings.claude_code.savings_pct}%)** |`,
    `| OpenAI Codex CLI | \$${savings.codex_cli.all_frontier_monthly_usd.toLocaleString("en-US")} | \$${savings.codex_cli.tiered_routing_monthly_usd.toLocaleString("en-US")} | **\$${savings.codex_cli.monthly_savings_usd.toLocaleString("en-US")} (${savings.codex_cli.savings_pct}%)** |`,
    "",
  ].join("\n");

  fs.writeFileSync(path.join(outDir, "MODEL-ROUTING-POLICY.md"), md, "utf8");
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Usage error: ${err.message}`);
    process.exit(1);
  }

  const savings = calculateSavings(opts.devCount, opts.monthlyInputMPerDev, opts.monthlyOutputMPerDev);
  emitRoutingProfiles(opts.outDir, savings);

  console.log(
    `Generated model-routing policy in ${path.relative(REPO_ROOT, opts.outDir)}: Claude savings=${savings.claude_code.savings_pct}% ($${savings.claude_code.monthly_savings_usd}/mo), Codex savings=${savings.codex_cli.savings_pct}% ($${savings.codex_cli.monthly_savings_usd}/mo).`
  );
}

main();
