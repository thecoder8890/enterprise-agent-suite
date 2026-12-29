import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const SCORER = path.join(REPO_ROOT, "scripts", "score-modernization-slices.mjs");
const MOCK_GRAPH = path.join(REPO_ROOT, "tests", "modernization", "mock-cobol-db2-graph.json");

test("1. Ranks low-coupling leaf COBOL/DB2 modules first and flags tightly coupled core ledger modules as DEFERRED_HIGH_RISK", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "slice-scorer-"));
  const outMd = path.join(tmpDir, "slice-ranking.md");
  const outJson = path.join(tmpDir, "slice-ranking.json");

  execFileSync(
    process.execPath,
    [SCORER, "--manifest", MOCK_GRAPH, "--out-md", outMd, "--out-json", outJson],
    { encoding: "utf8" }
  );

  assert.equal(fs.existsSync(outMd), true);
  assert.equal(fs.existsSync(outJson), true);

  const report = JSON.parse(fs.readFileSync(outJson, "utf8"));
  assert.equal(report.summary.totalModules, 8);

  // Top 3 safest PoC slices must be the low-coupling leaf modules
  const top3Ids = report.rankedModules.slice(0, 3).map((m) => m.moduleId);
  assert.deepEqual(
    new Set(top3Ids),
    new Set(["RPT-STMT-FMT", "FEE-CALC-UTIL", "TAX-RATE-LOOKUP"])
  );
  for (const m of report.rankedModules.slice(0, 3)) {
    assert.equal(m.classification, "RECOMMENDED_FIRST_POC_SLICE");
    assert.ok(m.riskScore <= 30, `Expected leaf module ${m.moduleId} risk <= 30, got ${m.riskScore}`);
  }

  // Tightly coupled core ledger & EOD settlement must be flagged DEFERRED_HIGH_RISK
  const coreLedger = report.rankedModules.find((m) => m.moduleId === "CORE-LEDGER-POST");
  const eodSettlement = report.rankedModules.find((m) => m.moduleId === "EOD-SETTLEMENT-MGR");
  assert.equal(coreLedger.classification, "DEFERRED_HIGH_RISK");
  assert.equal(eodSettlement.classification, "DEFERRED_HIGH_RISK");
  assert.ok(coreLedger.riskFlags.some((f) => f.startsWith("EXCLUSIVE_DB2_TABLE_LOCK")));
  assert.ok(coreLedger.riskFlags.includes("CRITICAL_BATCH_SLA_WINDOW"));
  assert.ok(coreLedger.riskFlags.some((f) => f.startsWith("HIGH_CALL_GRAPH_COUPLING")));
  assert.ok(coreLedger.rank >= 7, `Expected CORE-LEDGER-POST near bottom, got rank ${coreLedger.rank}`);
});

test("2. Fails closed (exit code 2) on malformed dependency manifest", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "slice-scorer-bad-"));
  const badFile = path.join(tmpDir, "bad.json");
  fs.writeFileSync(badFile, JSON.stringify({ modules: [{ moduleId: "BROKEN" }] }), "utf8");

  let exitCode = 0;
  try {
    execFileSync(process.execPath, [SCORER, "--manifest", badFile], {
      encoding: "utf8",
      stdio: "pipe",
    });
  } catch (err) {
    exitCode = err.status;
  }
  assert.equal(exitCode, 2);
});
