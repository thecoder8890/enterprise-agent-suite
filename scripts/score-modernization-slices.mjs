#!/usr/bin/env node
/**
 * Enterprise Legacy Modernization Slice Scorer (Node.js 18+, zero external dependencies).
 *
 * Reads a COBOL/DB2/VSAM JSON dependency manifest (call graph fan-in/fan-out,
 * shared copybooks, DB2 table locks, batch SLA criticality, non-code coupling,
 * and maintenance cost) and ranks modules from safest first PoC slice to
 * highest-risk deferred slice.
 *
 * Fails closed (exit code 2) on malformed manifests or missing required fields.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const VALID_SLA = new Set(["NONE", "LOW", "MEDIUM", "HIGH", "CRITICAL"]);
const VALID_LOCK_MODES = new Set(["READ", "ROW_WRITE", "TABLE_EXCLUSIVE"]);

const SLA_WEIGHT = {
  NONE: 0,
  LOW: 3,
  MEDIUM: 8,
  HIGH: 15,
  CRITICAL: 22,
};

const LOCK_WEIGHT = {
  READ: 1,
  ROW_WRITE: 5,
  TABLE_EXCLUSIVE: 12,
};

const TIER_ORDER = {
  RECOMMENDED_FIRST_POC_SLICE: 1,
  CANDIDATE_WAVE_2_SLICE: 2,
  DEFERRED_HIGH_RISK: 3,
};

function parseArgs(argv) {
  const args = {
    manifest: null,
    outMd: null,
    outJson: null,
    jsonOnly: false,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--manifest" && argv[i + 1]) {
      args.manifest = argv[++i];
    } else if (a === "--out-md" && argv[i + 1]) {
      args.outMd = argv[++i];
    } else if (a === "--out-json" && argv[i + 1]) {
      args.outJson = argv[++i];
    } else if (a === "--json") {
      args.jsonOnly = true;
    } else if (a === "--help" || a === "-h") {
      console.log(
        "Usage: node scripts/score-modernization-slices.mjs --manifest <graph.json> [--out-md <report.md>] [--out-json <report.json>] [--json]"
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  return args;
}

function failClosed(msg) {
  console.error(`ERROR (fail-closed): ${msg}`);
  process.exit(2);
}

function validateManifest(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.modules) || data.modules.length === 0) {
    failClosed("Manifest must be a JSON object with a non-empty 'modules' array.");
  }
  const seen = new Set();
  for (const [idx, m] of data.modules.entries()) {
    const prefix = `modules[${idx}]`;
    if (!m || typeof m !== "object") failClosed(`${prefix} must be an object.`);
    if (typeof m.moduleId !== "string" || !m.moduleId.trim()) failClosed(`${prefix}.moduleId is required.`);
    if (seen.has(m.moduleId)) failClosed(`Duplicate moduleId '${m.moduleId}'.`);
    seen.add(m.moduleId);

    if (!m.callGraph || typeof m.callGraph !== "object") {
      failClosed(`${prefix} (${m.moduleId}) missing callGraph object.`);
    }
    const { fanIn, fanOut } = m.callGraph;
    if (!Number.isInteger(fanIn) || fanIn < 0 || !Number.isInteger(fanOut) || fanOut < 0) {
      failClosed(`${prefix} (${m.moduleId}) callGraph.fanIn and fanOut must be non-negative integers.`);
    }
    if (!Array.isArray(m.sharedCopybooks)) {
      failClosed(`${prefix} (${m.moduleId}) sharedCopybooks must be an array.`);
    }
    if (!Array.isArray(m.dbTableLocks)) {
      failClosed(`${prefix} (${m.moduleId}) dbTableLocks must be an array.`);
    }
    for (const lock of m.dbTableLocks) {
      if (!lock || typeof lock.table !== "string" || !VALID_LOCK_MODES.has(lock.lockMode)) {
        failClosed(
          `${prefix} (${m.moduleId}) has invalid dbTableLocks entry; expected { table, lockMode: READ|ROW_WRITE|TABLE_EXCLUSIVE }.`
        );
      }
    }
    if (!VALID_SLA.has(m.batchSlaCriticality)) {
      failClosed(
        `${prefix} (${m.moduleId}) batchSlaCriticality must be one of ${[...VALID_SLA].join(", ")}.`
      );
    }
    const maint = m.maintenanceCostScore ?? 5;
    if (typeof maint !== "number" || maint < 1 || maint > 10) {
      failClosed(`${prefix} (${m.moduleId}) maintenanceCostScore must be a number between 1 and 10.`);
    }
  }
}

export function scoreModule(m) {
  const fanIn = m.callGraph.fanIn;
  const fanOut = m.callGraph.fanOut;
  const copybookCount = m.sharedCopybooks.length;
  const exclusiveLocks = m.dbTableLocks.filter((l) => l.lockMode === "TABLE_EXCLUSIVE");
  const rowWriteLocks = m.dbTableLocks.filter((l) => l.lockMode === "ROW_WRITE");
  const readLocks = m.dbTableLocks.filter((l) => l.lockMode === "READ");

  const callGraphRisk = Math.min(30, Math.round((fanIn * 3.5 + fanOut * 2.5) * 10) / 10);
  const copybookRisk = Math.min(20, copybookCount * 4);
  const dbLockRisk = Math.min(
    25,
    exclusiveLocks.length * LOCK_WEIGHT.TABLE_EXCLUSIVE +
      rowWriteLocks.length * LOCK_WEIGHT.ROW_WRITE +
      readLocks.length * LOCK_WEIGHT.READ
  );
  const slaRisk = SLA_WEIGHT[m.batchSlaCriticality];

  const downstreamCount = Array.isArray(m.downstreamConsumers) ? m.downstreamConsumers.length : 0;
  const comp3Count = Number.isInteger(m.ebcdicComp3Fields) ? m.ebcdicComp3Fields : 0;
  const vsamCount = Array.isArray(m.vsamFiles) ? m.vsamFiles.length : 0;
  const nonCodeRisk = Math.min(
    15,
    downstreamCount * 2 + (comp3Count > 0 ? 3 : 0) + (vsamCount > 0 ? 4 : 0)
  );

  const riskScore = Math.min(100, Math.round((callGraphRisk + copybookRisk + dbLockRisk + slaRisk + nonCodeRisk) * 10) / 10);
  const maintenanceCostScore = m.maintenanceCostScore ?? 5;
  const pocPriorityScore = Math.round(((100 - riskScore) * 0.75 + maintenanceCostScore * 10 * 0.25) * 10) / 10;

  const riskFlags = [];
  if (exclusiveLocks.length > 0) {
    riskFlags.push(`EXCLUSIVE_DB2_TABLE_LOCK(${exclusiveLocks.map((l) => l.table).join(",")})`);
  }
  if (m.batchSlaCriticality === "CRITICAL") {
    riskFlags.push("CRITICAL_BATCH_SLA_WINDOW");
  }
  if (fanIn + fanOut >= 8) {
    riskFlags.push(`HIGH_CALL_GRAPH_COUPLING(in=${fanIn},out=${fanOut})`);
  }
  if (copybookCount >= 4) {
    riskFlags.push(`HEAVY_SHARED_COPYBOOK_COUPLING(${copybookCount})`);
  }
  if (vsamCount > 0) {
    riskFlags.push(`VSAM_FILE_COUPLING(${vsamCount})`);
  }
  if (downstreamCount >= 3) {
    riskFlags.push(`HIGH_DOWNSTREAM_BLAST_RADIUS(${downstreamCount})`);
  }

  let classification;
  if (
    riskScore <= 30 &&
    exclusiveLocks.length === 0 &&
    m.batchSlaCriticality !== "CRITICAL" &&
    m.batchSlaCriticality !== "HIGH"
  ) {
    classification = "RECOMMENDED_FIRST_POC_SLICE";
  } else if (
    riskScore <= 55 &&
    exclusiveLocks.length === 0 &&
    m.batchSlaCriticality !== "CRITICAL"
  ) {
    classification = "CANDIDATE_WAVE_2_SLICE";
  } else {
    classification = "DEFERRED_HIGH_RISK";
  }

  return {
    moduleId: m.moduleId,
    name: m.name || m.moduleId,
    domain: m.domain || "general",
    classification,
    pocPriorityScore,
    riskScore,
    maintenanceCostScore,
    breakdown: {
      callGraphRisk,
      copybookRisk,
      dbLockRisk,
      slaRisk,
      nonCodeRisk,
    },
    metrics: {
      fanIn,
      fanOut,
      sharedCopybooks: copybookCount,
      exclusiveDbLocks: exclusiveLocks.length,
      rowWriteDbLocks: rowWriteLocks.length,
      readDbLocks: readLocks.length,
      batchSlaCriticality: m.batchSlaCriticality,
      ebcdicComp3Fields: comp3Count,
      vsamFiles: vsamCount,
      downstreamConsumers: downstreamCount,
    },
    riskFlags,
  };
}

export function rankManifest(manifest) {
  validateManifest(manifest);
  const scored = manifest.modules.map(scoreModule);
  scored.sort((a, b) => {
    const tierDiff = TIER_ORDER[a.classification] - TIER_ORDER[b.classification];
    if (tierDiff !== 0) return tierDiff;
    if (b.pocPriorityScore !== a.pocPriorityScore) return b.pocPriorityScore - a.pocPriorityScore;
    if (a.riskScore !== b.riskScore) return a.riskScore - b.riskScore;
    return a.moduleId.localeCompare(b.moduleId);
  });

  const ranked = scored.map((item, i) => ({ rank: i + 1, ...item }));
  const summary = {
    systemName: manifest.systemName || "Unnamed Legacy System",
    totalModules: ranked.length,
    recommendedFirstPocSlices: ranked.filter((r) => r.classification === "RECOMMENDED_FIRST_POC_SLICE").map((r) => r.moduleId),
    candidateWave2Slices: ranked.filter((r) => r.classification === "CANDIDATE_WAVE_2_SLICE").map((r) => r.moduleId),
    deferredHighRiskModules: ranked.filter((r) => r.classification === "DEFERRED_HIGH_RISK").map((r) => r.moduleId),
  };

  return { summary, rankedModules: ranked };
}

function renderMarkdown(result) {
  const { summary, rankedModules } = result;
  const lines = [
    `# Modernization Slice Ranking — ${summary.systemName}`,
    "",
    `- **Total Modules Analyzed**: ${summary.totalModules}`,
    `- **Recommended First PoC Slices (${summary.recommendedFirstPocSlices.length})**: ${summary.recommendedFirstPocSlices.map((id) => `\`${id}\``).join(", ") || "None"}`,
    `- **Candidate Wave 2 Slices (${summary.candidateWave2Slices.length})**: ${summary.candidateWave2Slices.map((id) => `\`${id}\``).join(", ") || "None"}`,
    `- **Deferred High-Risk Modules (${summary.deferredHighRiskModules.length})**: ${summary.deferredHighRiskModules.map((id) => `\`${id}\``).join(", ") || "None"}`,
    "",
    "## Ranked Slice Matrix (Safest PoC Entry → Highest-Risk Deferred)",
    "",
    "| Rank | Module | Classification | PoC Priority | Risk Score | Maint. Cost | Fan-In/Out | Copybooks | DB Locks (E/W/R) | Batch SLA | Risk Flags |",
    "| ---: | :--- | :--- | ---: | ---: | ---: | :---: | ---: | :---: | :---: | :--- |",
  ];

  for (const r of rankedModules) {
    const m = r.metrics;
    const locks = `${m.exclusiveDbLocks}/${m.rowWriteDbLocks}/${m.readDbLocks}`;
    const flags = r.riskFlags.length ? r.riskFlags.join("; ") : "None";
    lines.push(
      `| ${r.rank} | \`${r.moduleId}\` (${r.name}) | **${r.classification}** | ${r.pocPriorityScore} | ${r.riskScore}/100 | ${r.maintenanceCostScore}/10 | ${m.fanIn}/${m.fanOut} | ${m.sharedCopybooks} | ${locks} | ${m.batchSlaCriticality} | ${flags} |`
    );
  }

  lines.push(
    "",
    "## Scoring Rules (Gate 2 Governance)",
    "",
    "- **Risk Score (0–100, lower is safer)**: Call graph coupling (max 30) + shared copybooks (max 20) + DB2 table locks (`TABLE_EXCLUSIVE`=12, `ROW_WRITE`=5, `READ`=1; max 25) + Batch SLA criticality (`CRITICAL`=22, `HIGH`=15, `MEDIUM`=8, `LOW`=3, `NONE`=0) + non-code coupling (downstream consumers, `COMP-3`, VSAM; max 15).",
    "- **PoC Priority Score**: `0.75 * (100 - RiskScore) + 0.25 * (MaintenanceCost * 10)` so high-pain, low-coupling leaf modules rank first.",
    "- **Automatic High-Risk Deferral**: Any module with `RiskScore > 55`, `CRITICAL` batch SLA, or `TABLE_EXCLUSIVE` DB2 locks is automatically classified `DEFERRED_HIGH_RISK` and blocked from PoC Wave 1."
  );

  return lines.join("\n") + "\n";
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.manifest) {
    failClosed("Missing required --manifest <path-to-dependency-graph.json> argument.");
  }
  const absPath = path.resolve(process.cwd(), args.manifest);
  if (!fs.existsSync(absPath)) {
    failClosed(`Manifest file not found: ${absPath}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(absPath, "utf8"));
  } catch (err) {
    failClosed(`Failed to parse JSON manifest: ${err.message}`);
  }

  const result = rankManifest(parsed);
  const md = renderMarkdown(result);
  const jsonText = JSON.stringify(result, null, 2) + "\n";

  if (args.outMd) {
    const outMdAbs = path.resolve(process.cwd(), args.outMd);
    fs.mkdirSync(path.dirname(outMdAbs), { recursive: true });
    fs.writeFileSync(outMdAbs, md, "utf8");
  }
  if (args.outJson) {
    const outJsonAbs = path.resolve(process.cwd(), args.outJson);
    fs.mkdirSync(path.dirname(outJsonAbs), { recursive: true });
    fs.writeFileSync(outJsonAbs, jsonText, "utf8");
  }

  if (args.jsonOnly) {
    process.stdout.write(jsonText);
  } else {
    process.stdout.write(md);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
