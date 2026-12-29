#!/usr/bin/env node
/**
 * Deterministic 30-Day DORA & PR-Review Telemetry Analyzer
 * (Node.js 18+, zero external dependencies)
 *
 * Computes all 5 official DORA metrics + secondary AI-impact metrics grouped by
 * real collaborating product squads (via --team-map teams.json):
 *   1. Deployment Frequency (actual production deployments only, NEVER merges to main)
 *   2. Change Lead Time (broken down: Coding -> PR Review Wait -> Approval -> Merge/Deploy)
 *   3. Change Fail Rate (% of production deploys causing production remediation)
 *   4. Failed Deployment Recovery Time (formerly MTTR)
 *   5. Deployment Rework Rate (% of unplanned production deploys triggered by defects)
 *   + Secondary AI-impact metrics:
 *       - Median PR Review Wait Time
 *       - PR Size (median & mean lines changed)
 *       - Incidents per 100 Merged PRs
 *
 * Governance Guardrail:
 *   Aggregates strictly at organization and collaborating-squad level.
 *   NEVER emits per-individual developer scores or rankings.
 *
 * Usage:
 *   Baseline / Single Window:
 *     node scripts/compute-dora-metrics.mjs --input <telemetry.json> [--team-map <teams.json>] [--rollout-date YYYY-MM-DD] [--out dora-baseline.json]
 *   Comparison Mode:
 *     node scripts/compute-dora-metrics.mjs --baseline <pre.json> --post-pilot <post.json> [--team-map <teams.json>] [--out dora-comparison.json]
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

function parseArgs(argv) {
  const opts = {
    input: null,
    baseline: null,
    postPilot: null,
    teamMap: null,
    rolloutDate: null,
    out: "dora-baseline.json",
    stdout: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--input") {
      opts.input = argv[++i];
    } else if (arg.startsWith("--input=")) {
      opts.input = arg.split("=").slice(1).join("=");
    } else if (arg === "--baseline") {
      opts.baseline = argv[++i];
    } else if (arg.startsWith("--baseline=")) {
      opts.baseline = arg.split("=").slice(1).join("=");
    } else if (arg === "--post-pilot") {
      opts.postPilot = argv[++i];
    } else if (arg.startsWith("--post-pilot=")) {
      opts.postPilot = arg.split("=").slice(1).join("=");
    } else if (arg === "--team-map") {
      opts.teamMap = argv[++i];
    } else if (arg.startsWith("--team-map=")) {
      opts.teamMap = arg.split("=").slice(1).join("=");
    } else if (arg === "--rollout-date") {
      opts.rolloutDate = argv[++i];
    } else if (arg.startsWith("--rollout-date=")) {
      opts.rolloutDate = arg.split("=").slice(1).join("=");
    } else if (arg === "--out") {
      opts.out = argv[++i];
    } else if (arg.startsWith("--out=")) {
      opts.out = arg.split("=").slice(1).join("=");
    } else if (arg === "--stdout") {
      opts.stdout = true;
      opts.out = null;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

function round(value, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function median(values) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
}

function percentile(values, p) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const idx = Math.min(nums.length - 1, Math.max(0, Math.ceil((p / 100) * nums.length) - 1));
  return nums[idx];
}

function mean(values) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((acc, v) => acc + v, 0) / nums.length;
}

function hoursBetween(startIso, endIso) {
  if (!startIso || !endIso) return null;
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  const diffHours = (end - start) / (1000 * 60 * 60);
  return diffHours >= 0 ? diffHours : 0;
}

function loadTeamMap(teamMapPath) {
  if (!teamMapPath) return null;
  const raw = JSON.parse(fs.readFileSync(path.resolve(teamMapPath), "utf8"));
  const repoToSquad = new Map();
  const engineerToSquad = new Map();
  const squads = [];

  for (const squad of raw.squads || []) {
    squads.push(squad.name);
    for (const repo of squad.repos || []) {
      repoToSquad.set(String(repo).toLowerCase(), squad.name);
    }
    for (const eng of squad.engineers || []) {
      engineerToSquad.set(String(eng).toLowerCase(), squad.name);
    }
  }

  return { repoToSquad, engineerToSquad, squads };
}

function resolveSquad(item, teamMap) {
  if (teamMap) {
    if (item.repo && teamMap.repoToSquad.has(String(item.repo).toLowerCase())) {
      return teamMap.repoToSquad.get(String(item.repo).toLowerCase());
    }
    if (item.author && teamMap.engineerToSquad.has(String(item.author).toLowerCase())) {
      return teamMap.engineerToSquad.get(String(item.author).toLowerCase());
    }
  }
  return item.squad || "unassigned-squad";
}

function computeGroupMetrics(prs, deployments, incidents, windowDays) {
  // 1. Deployment Frequency — STRICTLY actual production deployments (never merges to main or staging)
  const prodDeploys = deployments.filter(
    (d) =>
      String(d.environment || "").toLowerCase() === "production" &&
      String(d.status || "success").toLowerCase() === "success" &&
      d.is_merge_only !== true
  );

  const totalProdDeploys = prodDeploys.length;
  const deploysPerDay = windowDays > 0 ? totalProdDeploys / windowDays : 0;
  const deploysPerWeek = deploysPerDay * 7;

  // Map deployments by ID and PR number for lead-time linkage
  const deployById = new Map(prodDeploys.map((d) => [d.id, d]));

  // 2. Change Lead Time — Broken down by stage:
  //    Coding -> PR Review Wait -> Approval -> Merge/Deploy
  const codingHours = [];
  const reviewWaitHours = [];
  const approvalHours = [];
  const mergeDeployHours = [];
  const totalLeadHours = [];

  const mergedPrs = prs.filter((p) => Boolean(p.merged_at));
  const prSizes = [];

  for (const pr of mergedPrs) {
    const size = Number(pr.additions || 0) + Number(pr.deletions || 0);
    prSizes.push(size);

    const cH = hoursBetween(pr.first_commit_at, pr.opened_at);
    const rwH = hoursBetween(pr.opened_at, pr.first_review_at);
    const appH = hoursBetween(pr.first_review_at, pr.approved_at);

    let deployedAt = pr.deployed_at || null;
    if (!deployedAt && pr.deployment_id && deployById.has(pr.deployment_id)) {
      deployedAt = deployById.get(pr.deployment_id).deployed_at;
    }
    const mdH = hoursBetween(pr.approved_at || pr.merged_at, deployedAt || pr.merged_at);

    if (cH !== null) codingHours.push(cH);
    if (rwH !== null) reviewWaitHours.push(rwH);
    if (appH !== null) approvalHours.push(appH);
    if (mdH !== null) mergeDeployHours.push(mdH);

    const endTs = deployedAt || pr.merged_at;
    const totalH = hoursBetween(pr.first_commit_at, endTs);
    if (totalH !== null) totalLeadHours.push(totalH);
  }

  // 3. Change Fail Rate (% of production deploys causing production remediation)
  const failedDeployIds = new Set();
  for (const d of prodDeploys) {
    if (d.caused_incident === true || d.remediation_required === true) {
      failedDeployIds.add(d.id);
    }
  }
  for (const inc of incidents) {
    if (inc.deployment_id && deployById.has(inc.deployment_id)) {
      failedDeployIds.add(inc.deployment_id);
    }
  }
  const changeFailRatePct =
    totalProdDeploys > 0 ? (failedDeployIds.size / totalProdDeploys) * 100 : 0;

  // 4. Failed Deployment Recovery Time (formerly MTTR)
  const recoveryHours = incidents
    .map((inc) => hoursBetween(inc.opened_at, inc.resolved_at))
    .filter((h) => h !== null);

  // 5. Deployment Rework Rate (% of unplanned production deploys triggered by production defects)
  const reworkDeploys = prodDeploys.filter(
    (d) =>
      d.is_unplanned_rework === true ||
      d.trigger === "production_defect" ||
      d.trigger === "hotfix" ||
      d.trigger === "rollback"
  );
  const deploymentReworkRatePct =
    totalProdDeploys > 0 ? (reworkDeploys.length / totalProdDeploys) * 100 : 0;

  // Secondary AI-Impact Metrics
  const incidentsPer100MergedPrs =
    mergedPrs.length > 0 ? (incidents.length / mergedPrs.length) * 100 : 0;

  return {
    sample_counts: {
      merged_prs: mergedPrs.length,
      production_deployments: totalProdDeploys,
      excluded_non_prod_or_merge_events: deployments.length - totalProdDeploys,
      incidents: incidents.length,
      unplanned_rework_deployments: reworkDeploys.length,
    },
    dora_metrics: {
      deployment_frequency: {
        total_production_deploys: totalProdDeploys,
        deploys_per_day: round(deploysPerDay, 2),
        deploys_per_week: round(deploysPerWeek, 2),
      },
      change_lead_time_hours: {
        median_total_hours: round(median(totalLeadHours), 2),
        p75_total_hours: round(percentile(totalLeadHours, 75), 2),
        stages_median_hours: {
          coding: round(median(codingHours), 2),
          pr_review_wait: round(median(reviewWaitHours), 2),
          approval: round(median(approvalHours), 2),
          merge_and_deploy: round(median(mergeDeployHours), 2),
        },
      },
      change_fail_rate_pct: round(changeFailRatePct, 2),
      failed_deployment_recovery_time_hours: {
        median_hours: round(median(recoveryHours), 2),
        mean_hours: round(mean(recoveryHours), 2),
      },
      deployment_rework_rate_pct: round(deploymentReworkRatePct, 2),
    },
    secondary_ai_metrics: {
      median_pr_review_wait_hours: round(median(reviewWaitHours), 2),
      pr_size_lines: {
        median: round(median(prSizes), 0),
        mean: round(mean(prSizes), 1),
      },
      incidents_per_100_merged_prs: round(incidentsPer100MergedPrs, 2),
    },
  };
}

function analyzeWindow(rawData, teamMap, rolloutDate) {
  const windowDays = Number(rawData.window_days || 30);
  const prs = Array.isArray(rawData.pull_requests) ? rawData.pull_requests : [];
  const deployments = Array.isArray(rawData.deployments) ? rawData.deployments : [];
  const incidents = Array.isArray(rawData.incidents) ? rawData.incidents : [];

  const overall = computeGroupMetrics(prs, deployments, incidents, windowDays);

  // Group strictly by collaborating product squad (never individual engineers)
  const squadNames = new Set();
  const squadBuckets = new Map();

  function ensureBucket(name) {
    squadNames.add(name);
    if (!squadBuckets.has(name)) {
      squadBuckets.set(name, { prs: [], deployments: [], incidents: [] });
    }
    return squadBuckets.get(name);
  }

  for (const pr of prs) ensureBucket(resolveSquad(pr, teamMap)).prs.push(pr);
  for (const d of deployments) ensureBucket(resolveSquad(d, teamMap)).deployments.push(d);
  for (const inc of incidents) ensureBucket(resolveSquad(inc, teamMap)).incidents.push(inc);

  const bySquad = {};
  for (const squad of [...squadNames].sort()) {
    const b = squadBuckets.get(squad);
    bySquad[squad] = computeGroupMetrics(b.prs, b.deployments, b.incidents, windowDays);
  }

  return {
    schema_version: "1.0.0",
    governance_notice:
      "Team- and system-level DORA telemetry only. NEVER use these metrics for individual developer performance evaluation.",
    window: {
      label: rawData.window_label || "30-day-window",
      start_date: rawData.window_start || null,
      end_date: rawData.window_end || null,
      days: windowDays,
      rollout_date: rolloutDate || rawData.rollout_date || null,
    },
    overall,
    by_squad: bySquad,
  };
}

function deltaMetric(beforeVal, afterVal) {
  if (beforeVal === null || afterVal === null) {
    return { baseline: beforeVal, post_pilot: afterVal, absolute_delta: null, pct_change: null };
  }
  const absDelta = round(afterVal - beforeVal, 2);
  const pctChange = beforeVal !== 0 ? round(((afterVal - beforeVal) / beforeVal) * 100, 1) : null;
  return {
    baseline: beforeVal,
    post_pilot: afterVal,
    absolute_delta: absDelta,
    pct_change: pctChange,
  };
}

function compareGroup(baseGroup, postGroup) {
  return {
    dora_deltas: {
      deployment_frequency_per_week: deltaMetric(
        baseGroup.dora_metrics.deployment_frequency.deploys_per_week,
        postGroup.dora_metrics.deployment_frequency.deploys_per_week
      ),
      change_lead_time_median_hours: deltaMetric(
        baseGroup.dora_metrics.change_lead_time_hours.median_total_hours,
        postGroup.dora_metrics.change_lead_time_hours.median_total_hours
      ),
      lead_time_stages_median_hours: {
        coding: deltaMetric(
          baseGroup.dora_metrics.change_lead_time_hours.stages_median_hours.coding,
          postGroup.dora_metrics.change_lead_time_hours.stages_median_hours.coding
        ),
        pr_review_wait: deltaMetric(
          baseGroup.dora_metrics.change_lead_time_hours.stages_median_hours.pr_review_wait,
          postGroup.dora_metrics.change_lead_time_hours.stages_median_hours.pr_review_wait
        ),
        approval: deltaMetric(
          baseGroup.dora_metrics.change_lead_time_hours.stages_median_hours.approval,
          postGroup.dora_metrics.change_lead_time_hours.stages_median_hours.approval
        ),
        merge_and_deploy: deltaMetric(
          baseGroup.dora_metrics.change_lead_time_hours.stages_median_hours.merge_and_deploy,
          postGroup.dora_metrics.change_lead_time_hours.stages_median_hours.merge_and_deploy
        ),
      },
      change_fail_rate_pct: deltaMetric(
        baseGroup.dora_metrics.change_fail_rate_pct,
        postGroup.dora_metrics.change_fail_rate_pct
      ),
      failed_deployment_recovery_time_median_hours: deltaMetric(
        baseGroup.dora_metrics.failed_deployment_recovery_time_hours.median_hours,
        postGroup.dora_metrics.failed_deployment_recovery_time_hours.median_hours
      ),
      deployment_rework_rate_pct: deltaMetric(
        baseGroup.dora_metrics.deployment_rework_rate_pct,
        postGroup.dora_metrics.deployment_rework_rate_pct
      ),
    },
    secondary_ai_deltas: {
      median_pr_review_wait_hours: deltaMetric(
        baseGroup.secondary_ai_metrics.median_pr_review_wait_hours,
        postGroup.secondary_ai_metrics.median_pr_review_wait_hours
      ),
      median_pr_size_lines: deltaMetric(
        baseGroup.secondary_ai_metrics.pr_size_lines.median,
        postGroup.secondary_ai_metrics.pr_size_lines.median
      ),
      incidents_per_100_merged_prs: deltaMetric(
        baseGroup.secondary_ai_metrics.incidents_per_100_merged_prs,
        postGroup.secondary_ai_metrics.incidents_per_100_merged_prs
      ),
    },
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

  const teamMap = loadTeamMap(opts.teamMap);
  let output;

  if (opts.baseline && opts.postPilot) {
    const baseRaw = JSON.parse(fs.readFileSync(path.resolve(opts.baseline), "utf8"));
    const postRaw = JSON.parse(fs.readFileSync(path.resolve(opts.postPilot), "utf8"));
    const baseReport = analyzeWindow(baseRaw, teamMap, opts.rolloutDate);
    const postReport = analyzeWindow(postRaw, teamMap, opts.rolloutDate);

    const bySquadDeltas = {};
    const commonSquads = Object.keys(baseReport.by_squad).filter((s) => postReport.by_squad[s]);
    for (const squad of commonSquads.sort()) {
      bySquadDeltas[squad] = compareGroup(baseReport.by_squad[squad], postReport.by_squad[squad]);
    }

    output = {
      schema_version: "1.0.0",
      mode: "comparison",
      governance_notice:
        "Team- and system-level DORA telemetry only. NEVER use these metrics for individual developer performance evaluation.",
      baseline_window: baseReport.window,
      post_pilot_window: postReport.window,
      overall_deltas: compareGroup(baseReport.overall, postReport.overall),
      by_squad_deltas: bySquadDeltas,
      baseline: baseReport,
      post_pilot: postReport,
    };
  } else if (opts.input) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(opts.input), "utf8"));
    output = analyzeWindow(raw, teamMap, opts.rolloutDate);
  } else {
    console.error(
      "Usage:\n  Baseline:   node scripts/compute-dora-metrics.mjs --input <telemetry.json> [--team-map <teams.json>] [--out dora-baseline.json]\n  Comparison: node scripts/compute-dora-metrics.mjs --baseline <pre.json> --post-pilot <post.json> [--team-map <teams.json>] [--out dora-comparison.json]"
    );
    process.exit(1);
  }

  const json = JSON.stringify(output, null, 2) + "\n";
  if (opts.out) {
    const outPath = path.resolve(opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json, "utf8");
    console.log(`DORA metrics written to ${opts.out} (mode=${output.mode || "baseline"}).`);
  } else {
    process.stdout.write(json);
  }
}

main();
