import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

const COMPARATOR = path.join(REPO_ROOT, "scripts", "run-parity-comparator.mjs");
const LEGACY = path.join(__dirname, "legacy-calc.mjs");
const MODERN_MATCH = path.join(__dirname, "modern-calc-match.mjs");
const MODERN_DRIFT = path.join(__dirname, "modern-calc-drift.mjs");
const FIXTURES_DIR = path.join(__dirname, "fixtures");

test("run-parity-comparator.mjs exits 0 on 100% behavioral parity (JSON + CSV fixtures)", () => {
  const res = spawnSync(
    process.execPath,
    [
      COMPARATOR,
      "--legacy-cmd",
      `"${process.execPath}" "${LEGACY}"`,
      "--modern-cmd",
      `"${process.execPath}" "${MODERN_MATCH}"`,
      "--fixtures-dir",
      FIXTURES_DIR,
      "--numeric-tolerance",
      "0",
    ],
    { encoding: "utf8" }
  );

  assert.equal(res.status, 0, `Expected exit 0, got ${res.status}:\n${res.stdout}\n${res.stderr}`);
  assert.match(res.stdout, /PASS \(100% Parity\)/);
  assert.match(res.stdout, /"matched_cases": 6/);
});

test("run-parity-comparator.mjs exits 2 on rounding discrepancy and reports exact field diffs", () => {
  const res = spawnSync(
    process.execPath,
    [
      COMPARATOR,
      "--legacy-cmd",
      `"${process.execPath}" "${LEGACY}"`,
      "--modern-cmd",
      `"${process.execPath}" "${MODERN_DRIFT}"`,
      "--fixtures-dir",
      FIXTURES_DIR,
      "--numeric-tolerance",
      "0",
    ],
    { encoding: "utf8" }
  );

  assert.equal(res.status, 2, `Expected exit 2 on divergence, got ${res.status}`);
  assert.match(res.stdout, /FAIL \(Divergence Detected\)/);
  assert.match(res.stdout, /MISMATCH/);
  assert.match(res.stdout, /\$\.fee/);
});
