import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "compute-dora-metrics.mjs");
const TEAMS_PATH = path.join(__dirname, "teams.json");
const PRE_PATH = path.join(__dirname, "pre-pilot-30d.json");
const POST_PATH = path.join(__dirname, "post-pilot-30d.json");

test("1. Baseline mode computes all 5 DORA metrics, 4 lead-time stages, secondary AI metrics, and excludes non-prod deploys", () => {
  const res = spawnSync(
    process.execPath,
    [SCRIPT_PATH, "--input", PRE_PATH, "--team-map", TEAMS_PATH, "--rollout-date", "2026-11-15", "--stdout"],
    { encoding: "utf8" }
  );
  assert.equal(res.status, 0, res.stderr);
  const report = JSON.parse(res.stdout);

  // Governance check: squad-level only, never individual developer scorecards
  assert.ok(report.governance_notice.includes("NEVER"));
  assert.equal(res.stdout.includes('"alice"'), false);

  // Sample counts (2 non-prod/merge-only events excluded)
  assert.equal(report.overall.sample_counts.production_deployments, 4);
  assert.equal(report.overall.sample_counts.excluded_non_prod_or_merge_events, 2);

  // 1. Deployment Frequency
  assert.equal(report.overall.dora_metrics.deployment_frequency.total_production_deploys, 4);
  assert.equal(report.overall.dora_metrics.deployment_frequency.deploys_per_day, 0.13);
  assert.equal(report.overall.dora_metrics.deployment_frequency.deploys_per_week, 0.93);

  // 2. Change Lead Time + 4 stages
  const lt = report.overall.dora_metrics.change_lead_time_hours;
  assert.equal(lt.median_total_hours, 28);
  assert.equal(lt.stages_median_hours.coding, 4.5);
  assert.equal(lt.stages_median_hours.pr_review_wait, 17);
  assert.equal(lt.stages_median_hours.approval, 4.5);
  assert.equal(lt.stages_median_hours.merge_and_deploy, 2);

  // 3. Change Fail Rate
  assert.equal(report.overall.dora_metrics.change_fail_rate_pct, 25);

  // 4. Failed Deployment Recovery Time
  assert.equal(report.overall.dora_metrics.failed_deployment_recovery_time_hours.median_hours, 6);

  // 5. Deployment Rework Rate
  assert.equal(report.overall.dora_metrics.deployment_rework_rate_pct, 25);

  // Secondary AI-impact metrics
  assert.equal(report.overall.secondary_ai_metrics.median_pr_review_wait_hours, 17);
  assert.equal(report.overall.secondary_ai_metrics.pr_size_lines.median, 500);
  assert.equal(report.overall.secondary_ai_metrics.incidents_per_100_merged_prs, 25);

  // Squad grouping via teams.json
  assert.ok(report.by_squad["payments-core-squad"]);
  assert.ok(report.by_squad["checkout-api-squad"]);
  assert.equal(report.by_squad["payments-core-squad"].dora_metrics.change_fail_rate_pct, 50);
  assert.equal(report.by_squad["checkout-api-squad"].dora_metrics.deployment_rework_rate_pct, 50);
});

test("2. Comparison mode (--baseline vs --post-pilot) computes exact deltas across all 5 DORA and AI metrics", () => {
  const res = spawnSync(
    process.execPath,
    [SCRIPT_PATH, "--baseline", PRE_PATH, "--post-pilot", POST_PATH, "--team-map", TEAMS_PATH, "--stdout"],
    { encoding: "utf8" }
  );
  assert.equal(res.status, 0, res.stderr);
  const cmp = JSON.parse(res.stdout);

  assert.equal(cmp.mode, "comparison");
  const d = cmp.overall_deltas.dora_deltas;
  const s = cmp.overall_deltas.secondary_ai_deltas;

  assert.equal(d.deployment_frequency_per_week.baseline, 0.93);
  assert.equal(d.deployment_frequency_per_week.post_pilot, 1.87);
  assert.equal(d.change_lead_time_median_hours.baseline, 28);
  assert.equal(d.change_lead_time_median_hours.post_pilot, 11);
  assert.equal(d.lead_time_stages_median_hours.pr_review_wait.baseline, 17);
  assert.equal(d.lead_time_stages_median_hours.pr_review_wait.post_pilot, 5);
  assert.equal(d.change_fail_rate_pct.absolute_delta, -12.5);
  assert.equal(d.failed_deployment_recovery_time_median_hours.absolute_delta, -4.5);
  assert.equal(d.deployment_rework_rate_pct.absolute_delta, -12.5);

  assert.equal(s.median_pr_review_wait_hours.absolute_delta, -12);
  assert.equal(s.median_pr_size_lines.absolute_delta, -300);
  assert.equal(s.incidents_per_100_merged_prs.absolute_delta, -12.5);

  assert.ok(cmp.by_squad_deltas["payments-core-squad"]);
  assert.ok(cmp.by_squad_deltas["checkout-api-squad"]);
});
