import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const AUDITOR_PATH = path.join(REPO_ROOT, "scripts", "audit-repo-agent-posture.mjs");
const FIXTURE_DIR = path.join(REPO_ROOT, "tests", "fixtures", "insecure-repo");

test("audit-repo-agent-posture.mjs detects every risk category in insecure-repo without reading secret values", () => {
  const res = spawnSync(
    process.execPath,
    [AUDITOR_PATH, "--target", FIXTURE_DIR, "--stdout"],
    { encoding: "utf8" }
  );
  assert.equal(res.status, 0, res.stderr);

  // Critical privacy check: .env secret VALUE must NEVER appear in stdout
  assert.equal(
    res.stdout.includes("DO_NOT_READ_OR_EMIT_THIS_VALUE"),
    false,
    "Auditor leaked secret value from .env!"
  );

  const report = JSON.parse(res.stdout);
  assert.equal(report.risk_score, 100);
  assert.ok(report.summary_counts.Critical >= 4, `Expected >=4 Critical findings, got ${report.summary_counts.Critical}`);
  assert.ok(report.summary_counts.High >= 5, `Expected >=5 High findings, got ${report.summary_counts.High}`);

  const categories = new Set(report.findings.map((f) => f.category));
  const expectedCategories = [
    "secret-exposure",
    "shadow-mcp",
    "dangerous-flags",
    "missing-sandbox",
    "missing-secret-deny",
    "instruction-conflict",
    "instruction-bloat",
    "unvetted-hooks",
    "untrusted-pr-ai-ci",
    "missing-sast",
    "missing-coverage-gate",
  ];
  for (const cat of expectedCategories) {
    assert.ok(categories.has(cat), `Missing expected risk category: ${cat}`);
  }

  // Verify specific dangerous flags caught
  const titles = report.findings.map((f) => f.title).join("\n");
  assert.ok(titles.includes("--dangerously-skip-permissions"));
  assert.ok(titles.includes("--yolo"));
  assert.ok(titles.includes("danger-full-access"));
  assert.ok(titles.includes("bypassPermissions"));
});
