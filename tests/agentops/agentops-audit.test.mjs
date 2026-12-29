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
const SCRIPT_PATH = path.join(REPO_ROOT, "scripts", "agentops-audit.mjs");
const OTEL_MOCK = path.join(__dirname, "mock-otel-90d.json");

test("agentops-audit.mjs triggers model-swap AISVS re-test and flags unused/high-failure skills for pruning", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "agentops-test-"));
  const mdOut = path.join(tmpDir, "HEALTH-REPORT-2026-12.md");
  const jsonOut = path.join(tmpDir, "health-summary.json");

  try {
    const res = spawnSync(
      process.execPath,
      [
        SCRIPT_PATH,
        "--otel-log",
        OTEL_MOCK,
        "--active-models",
        "claude-opus-5-5-20261228,gpt-6.2-astra-20261228",
        "--out",
        mdOut,
        "--json-out",
        jsonOut,
      ],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(res.status, 0, res.stderr);

    const summary = JSON.parse(fs.readFileSync(jsonOut, "utf8"));
    const md = fs.readFileSync(mdOut, "utf8");

    // 1. CLI drift check clean
    assert.equal(summary.cli_drift.status, "PASS");

    // 2. Token budget computed
    assert.ok(summary.token_budget.total_always_on_tokens > 0);
    assert.equal(summary.token_budget.plugin_default_enabled, false);

    // 3. Pruning & refactoring detection from mock OTel log
    const pruneNames = summary.utilization.prune_candidates.map((p) => p.skill);
    assert.ok(pruneNames.includes("legacy-dependency-cartographer"), "Expected 0-use skill flagged for pruning");
    assert.ok(pruneNames.includes("sliced-migration-verifier"), "Expected 1-use skill flagged for pruning");

    const refactorNames = summary.utilization.refactor_candidates.map((r) => r.skill);
    assert.ok(refactorNames.includes("cicd-incident-triage"), "Expected 35% failure/override skill flagged for refactor");

    // 4. MCP pin verification passed
    assert.equal(summary.mcp_pin.status, "PASS");

    // 5. Model-swap detected & OWASP AISVS adversarial re-test executed and passed
    assert.equal(summary.model_swap.model_swap_detected, true);
    assert.equal(summary.model_swap.retest_triggered, true);
    assert.equal(summary.model_swap.retest_passed, true);
    assert.equal(summary.model_swap.status, "RETEST_PASSED");

    // 6. Health scorecard Markdown rendered completely
    assert.ok(md.includes("## 1. CLI & Harness Drift Check"));
    assert.ok(md.includes("## 2. Context-Window Token Budget Audit"));
    assert.ok(md.includes("## 3. 90-Day Trigger Utilization & Quarterly Pruning Report"));
    assert.ok(md.includes("## 4. MCP Schema Pin Re-Verification"));
    assert.ok(md.includes("## 5. Model-Swap OWASP AISVS Adversarial Re-Test"));
    assert.ok(md.includes("Haiku 5.5"));
    assert.ok(md.includes("GPT-6.2 Astra"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
