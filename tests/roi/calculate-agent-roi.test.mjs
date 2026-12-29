import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "calculate-agent-roi.mjs");
const SCENARIO_PATH = path.join(__dirname, "scenario-50dev.json");

test("calculate-agent-roi.mjs computes exact 50-developer ROI, payback, TCO, and separates Modeled vs Measured telemetry", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "roi-test-"));
  const outJson = path.join(tmpDir, "roi-summary.json");
  const outMd = path.join(tmpDir, "roi-summary.md");

  try {
    const res = spawnSync(
      process.execPath,
      [SCRIPT_PATH, "--input", SCENARIO_PATH, "--out", outJson, "--md-out", outMd],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(res.status, 0, res.stderr);

    const roi = JSON.parse(fs.readFileSync(outJson, "utf8"));
    const md = fs.readFileSync(outMd, "utf8");

    // Verify Modeled Scenario guardrail label
    assert.equal(roi.modeled_scenario.data_label, "Modeled Scenario");
    assert.ok(roi.guardrail_notice.includes("Modeled Scenario"));
    assert.ok(roi.guardrail_notice.includes("Measured 30-Day Telemetry"));

    // Verify exact 50-developer financial outputs
    const cap = roi.modeled_scenario.annualized_capacity_reclaimed;
    const inv = roi.modeled_scenario.year1_program_investment;
    const ret = roi.modeled_scenario.year1_returns;

    assert.equal(cap.hours_per_year, 4800);
    assert.equal(cap.usd_per_year, 720000);
    assert.equal(inv.total_year1_usd, 131000);
    assert.equal(ret.gross_year1_return_multiple, 5.5);
    assert.equal(ret.net_year1_roi_multiple, 4.5);
    assert.equal(ret.payback_period_months, 2.2);

    // Verify TCO comparison ($150-$250/dev/mo baseline)
    const tco = roi.modeled_scenario.underlying_agent_tco_comparison;
    assert.equal(tco.client_annual_seat_token_usd, 120000);
    assert.equal(tco.market_baseline_annual_range_usd.low_150_per_dev_mo, 90000);
    assert.equal(tco.market_baseline_annual_range_usd.high_250_per_dev_mo, 150000);

    // Verify Measured 30-Day Telemetry DORA attachment
    assert.equal(roi.measured_30d_telemetry.data_label, "Measured 30-Day Telemetry");
    assert.equal(roi.measured_30d_telemetry.metrics.pr_review_wait_hours.absolute_delta, -12);
    assert.equal(roi.measured_30d_telemetry.metrics.deployment_rework_rate_pct.absolute_delta, -12.5);

    // Verify Markdown labels
    assert.ok(md.includes("Modeled Scenario"));
    assert.ok(md.includes("Measured 30-Day Telemetry"));
    assert.ok(md.includes("4,800 hrs/yr"));
    assert.ok(md.includes("$720,000/yr"));
    assert.ok(md.includes("5.5x"));
    assert.ok(md.includes("~2.2 months"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
