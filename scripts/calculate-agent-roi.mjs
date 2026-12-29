#!/usr/bin/env node
/**
 * Deterministic AgentOps ROI & TCO Financial Model Calculator
 * (Node.js 18+, zero external dependencies)
 *
 * Accepts client parameters via JSON (--input <params.json>):
 *   - devCount (required, positive integer)
 *   - loadedHourlyRate (default: 150 USD/hr)
 *   - workingWeeksPerYear (default: 48)
 *   - weeklyHoursReclaimedPerDev (required, non-negative number)
 *   - agentSeatAndTokenMonthlyCost (default: 200 USD/dev/mo; benchmarked vs $150-$250/dev/mo)
 *   - sprintFee (required, non-negative number)
 *   - monthlyRetainerFee (required, non-negative number)
 *   - doraComparisonJson (optional path to dora-comparison.json from compute-dora-metrics.mjs)
 *
 * Strict Guardrail:
 *   Separates "Modeled Scenario" (financial projections) from "Measured 30-Day Telemetry"
 *   (auditable DORA before-vs-after deltas).
 *
 * Usage:
 *   node scripts/calculate-agent-roi.mjs --input <params.json> [--dora-comparison <path>] [--out roi-summary.json] [--md-out roi-summary.md]
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

function parseArgs(argv) {
  const opts = {
    input: null,
    doraComparison: null,
    out: "roi-summary.json",
    mdOut: null,
    stdout: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--input") {
      opts.input = path.resolve(argv[++i]);
    } else if (arg.startsWith("--input=")) {
      opts.input = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--dora-comparison") {
      opts.doraComparison = path.resolve(argv[++i]);
    } else if (arg.startsWith("--dora-comparison=")) {
      opts.doraComparison = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--out") {
      opts.out = path.resolve(argv[++i]);
    } else if (arg.startsWith("--out=")) {
      opts.out = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--md-out") {
      opts.mdOut = path.resolve(argv[++i]);
    } else if (arg.startsWith("--md-out=")) {
      opts.mdOut = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--stdout") {
      opts.stdout = true;
      opts.out = null;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!opts.input) {
    throw new Error("Missing required --input <params.json>");
  }
  return opts;
}

function round(val, decimals = 2) {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function fmtUsd(n) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function extractDoraTelemetry(doraPath) {
  if (!doraPath || !fs.existsSync(doraPath)) return null;
  const raw = JSON.parse(fs.readFileSync(doraPath, "utf8"));
  const d = raw.overall_deltas?.dora_deltas;
  const s = raw.overall_deltas?.secondary_ai_deltas;
  if (!d || !s) return null;

  return {
    data_label: "Measured 30-Day Telemetry",
    source_file: doraPath,
    baseline_window: raw.baseline_window || null,
    post_pilot_window: raw.post_pilot_window || null,
    metrics: {
      pr_review_wait_hours: s.median_pr_review_wait_hours,
      deployment_rework_rate_pct: d.deployment_rework_rate_pct,
      change_fail_rate_pct: d.change_fail_rate_pct,
      failed_deployment_recovery_time_hours: d.failed_deployment_recovery_time_median_hours,
      deployment_frequency_per_week: d.deployment_frequency_per_week,
      change_lead_time_median_hours: d.change_lead_time_median_hours,
    },
  };
}

function calculateRoi(params, doraOverridePath) {
  const devCount = Number(params.devCount);
  const loadedHourlyRate = Number(params.loadedHourlyRate ?? 150);
  const workingWeeksPerYear = Number(params.workingWeeksPerYear ?? 48);
  const weeklyHoursReclaimedPerDev = Number(params.weeklyHoursReclaimedPerDev);
  const agentSeatAndTokenMonthlyCost = Number(params.agentSeatAndTokenMonthlyCost ?? 200);
  const sprintFee = Number(params.sprintFee ?? 0);
  const monthlyRetainerFee = Number(params.monthlyRetainerFee ?? 0);

  if (!Number.isFinite(devCount) || devCount <= 0) {
    throw new Error("devCount must be a positive number.");
  }
  if (!Number.isFinite(weeklyHoursReclaimedPerDev) || weeklyHoursReclaimedPerDev < 0) {
    throw new Error("weeklyHoursReclaimedPerDev must be a non-negative number.");
  }

  // Annualized Engineering Capacity Reclaimed (Modeled Scenario)
  const annualizedHoursReclaimed = devCount * weeklyHoursReclaimedPerDev * workingWeeksPerYear;
  const annualizedCapacityUsd = annualizedHoursReclaimed * loadedHourlyRate;
  const monthlyCapacityUsd = annualizedCapacityUsd / 12;

  // Governance Program Year-1 Investment
  const annualRetainerUsd = monthlyRetainerFee * 12;
  const year1ProgramInvestmentUsd = sprintFee + annualRetainerUsd;
  const netYear1ValueUsd = annualizedCapacityUsd - year1ProgramInvestmentUsd;

  const grossYear1ReturnMultiple =
    year1ProgramInvestmentUsd > 0 ? round(annualizedCapacityUsd / year1ProgramInvestmentUsd, 1) : null;
  const netYear1RoiMultiple =
    year1ProgramInvestmentUsd > 0 ? round(netYear1ValueUsd / year1ProgramInvestmentUsd, 1) : null;
  const netYear1RoiPct =
    year1ProgramInvestmentUsd > 0 ? round((netYear1ValueUsd / year1ProgramInvestmentUsd) * 100, 1) : null;
  const paybackMonths =
    monthlyCapacityUsd > 0 ? round(year1ProgramInvestmentUsd / monthlyCapacityUsd, 1) : null;

  // Underlying Coding-Agent TCO Comparison ($150-$250/dev/mo baseline)
  const annualAgentSeatTokenUsd = devCount * agentSeatAndTokenMonthlyCost * 12;
  const baselineLowAnnualUsd = devCount * 150 * 12;
  const baselineHighAnnualUsd = devCount * 250 * 12;
  const combinedYear1TcoUsd = annualAgentSeatTokenUsd + year1ProgramInvestmentUsd;
  const combinedGrossMultiple =
    combinedYear1TcoUsd > 0 ? round(annualizedCapacityUsd / combinedYear1TcoUsd, 1) : null;

  // Optional Measured 30-Day DORA Telemetry
  const doraPath = doraOverridePath || (params.doraComparisonJson ? path.resolve(params.doraComparisonJson) : null);
  const doraTelemetry = extractDoraTelemetry(doraPath);

  return {
    schema_version: "1.0.0",
    generated_at: new Date().toISOString(),
    guardrail_notice:
      "Financial savings and ROI multiples below are a Modeled Scenario based on explicit client inputs—NOT a contractual SLA. DORA deltas (when attached) represent Measured 30-Day Telemetry.",
    inputs: {
      devCount,
      loadedHourlyRate,
      workingWeeksPerYear,
      weeklyHoursReclaimedPerDev,
      agentSeatAndTokenMonthlyCost,
      sprintFee,
      monthlyRetainerFee,
    },
    modeled_scenario: {
      data_label: "Modeled Scenario",
      annualized_capacity_reclaimed: {
        hours_per_year: round(annualizedHoursReclaimed, 0),
        usd_per_year: round(annualizedCapacityUsd, 0),
        usd_per_month: round(monthlyCapacityUsd, 0),
      },
      year1_program_investment: {
        sprint_fee_usd: round(sprintFee, 0),
        annual_retainer_usd: round(annualRetainerUsd, 0),
        total_year1_usd: round(year1ProgramInvestmentUsd, 0),
      },
      year1_returns: {
        net_year1_value_usd: round(netYear1ValueUsd, 0),
        gross_year1_return_multiple: grossYear1ReturnMultiple,
        net_year1_roi_multiple: netYear1RoiMultiple,
        net_year1_roi_pct: netYear1RoiPct,
        payback_period_months: paybackMonths,
      },
      underlying_agent_tco_comparison: {
        client_seat_token_monthly_per_dev_usd: agentSeatAndTokenMonthlyCost,
        client_annual_seat_token_usd: round(annualAgentSeatTokenUsd, 0),
        market_baseline_annual_range_usd: {
          low_150_per_dev_mo: round(baselineLowAnnualUsd, 0),
          high_250_per_dev_mo: round(baselineHighAnnualUsd, 0),
        },
        combined_year1_tco_usd: round(combinedYear1TcoUsd, 0),
        combined_tco_gross_return_multiple: combinedGrossMultiple,
      },
    },
    measured_30d_telemetry: doraTelemetry,
  };
}

function renderMarkdown(result) {
  const m = result.modeled_scenario;
  const t = result.measured_30d_telemetry;
  const lines = [
    "# AgentOps ROI & Telemetry Summary",
    "",
    `> **Guardrail**: ${result.guardrail_notice}`,
    "",
    "## 1. Financial Breakdown — Modeled Scenario",
    "",
    "| Metric | Modeled Value |",
    "| :--- | ---: |",
    `| Developers in Scope | ${result.inputs.devCount} |`,
    `| Annualized Engineering Capacity Reclaimed (Hours) | **${m.annualized_capacity_reclaimed.hours_per_year.toLocaleString("en-US")} hrs/yr** |`,
    `| Annualized Engineering Capacity Reclaimed (USD @ ${fmtUsd(result.inputs.loadedHourlyRate)}/hr) | **${fmtUsd(m.annualized_capacity_reclaimed.usd_per_year)}/yr** |`,
    `| Year-1 Program Investment (Sprint ${fmtUsd(m.year1_program_investment.sprint_fee_usd)} + 12× Retainer ${fmtUsd(result.inputs.monthlyRetainerFee)}/mo) | ${fmtUsd(m.year1_program_investment.total_year1_usd)} |`,
    `| Gross Year-1 Return Multiple | **${m.year1_returns.gross_year1_return_multiple}x** |`,
    `| Net Year-1 ROI Multiple (Net Value: ${fmtUsd(m.year1_returns.net_year1_value_usd)}) | **${m.year1_returns.net_year1_roi_multiple}x (${m.year1_returns.net_year1_roi_pct}%)** |`,
    `| Payback Period | **~${m.year1_returns.payback_period_months} months** |`,
    "",
    "## 2. Underlying Coding-Agent TCO Comparison — Modeled Scenario",
    "",
    `- **Client Seat + Token Spend** (${fmtUsd(m.underlying_agent_tco_comparison.client_seat_token_monthly_per_dev_usd)}/dev/mo): **${fmtUsd(m.underlying_agent_tco_comparison.client_annual_seat_token_usd)}/yr** (market baseline \$150–\$250/dev/mo = ${fmtUsd(m.underlying_agent_tco_comparison.market_baseline_annual_range_usd.low_150_per_dev_mo)}–${fmtUsd(m.underlying_agent_tco_comparison.market_baseline_annual_range_usd.high_250_per_dev_mo)}/yr).`,
    `- **Combined Year-1 TCO (Seats/Tokens + Governance Program)**: **${fmtUsd(m.underlying_agent_tco_comparison.combined_year1_tco_usd)}/yr** (${m.underlying_agent_tco_comparison.combined_tco_gross_return_multiple}x gross return on combined TCO).`,
  ];

  if (t) {
    lines.push(
      "",
      "## 3. Before-vs-After DORA Outcomes — Measured 30-Day Telemetry",
      "",
      "| Metric | Pre-Pilot (30d) | Post-Pilot (30d) | Delta |",
      "| :--- | ---: | ---: | ---: |",
      `| Median PR Review Wait (hrs) | ${t.metrics.pr_review_wait_hours.baseline} | ${t.metrics.pr_review_wait_hours.post_pilot} | ${t.metrics.pr_review_wait_hours.absolute_delta} (${t.metrics.pr_review_wait_hours.pct_change}%) |`,
      `| Deployment Rework Rate (%) | ${t.metrics.deployment_rework_rate_pct.baseline}% | ${t.metrics.deployment_rework_rate_pct.post_pilot}% | ${t.metrics.deployment_rework_rate_pct.absolute_delta} pts (${t.metrics.deployment_rework_rate_pct.pct_change}%) |`,
      `| Change Fail Rate (%) | ${t.metrics.change_fail_rate_pct.baseline}% | ${t.metrics.change_fail_rate_pct.post_pilot}% | ${t.metrics.change_fail_rate_pct.absolute_delta} pts (${t.metrics.change_fail_rate_pct.pct_change}%) |`,
      `| Failed Deployment Recovery Time (hrs) | ${t.metrics.failed_deployment_recovery_time_hours.baseline} | ${t.metrics.failed_deployment_recovery_time_hours.post_pilot} | ${t.metrics.failed_deployment_recovery_time_hours.absolute_delta} (${t.metrics.failed_deployment_recovery_time_hours.pct_change}%) |`
    );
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

  const params = JSON.parse(fs.readFileSync(opts.input, "utf8"));
  const result = calculateRoi(params, opts.doraComparison);
  const json = JSON.stringify(result, null, 2) + "\n";

  if (opts.out) {
    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    fs.writeFileSync(opts.out, json, "utf8");
  }
  if (opts.mdOut) {
    fs.mkdirSync(path.dirname(opts.mdOut), { recursive: true });
    fs.writeFileSync(opts.mdOut, renderMarkdown(result), "utf8");
  }

  if (opts.stdout) {
    process.stdout.write(json);
  } else {
    const m = result.modeled_scenario;
    console.log(
      `ROI Model [Modeled Scenario]: ${m.annualized_capacity_reclaimed.hours_per_year} hrs/yr (${fmtUsd(m.annualized_capacity_reclaimed.usd_per_year)}), Gross Year-1=${m.year1_returns.gross_year1_return_multiple}x, Net ROI=${m.year1_returns.net_year1_roi_multiple}x, Payback=~${m.year1_returns.payback_period_months} months -> ${opts.out}`
    );
  }
}

main();
