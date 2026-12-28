import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const SCRIPT_PATH = path.join(REPO_ROOT, "ci-templates", "scripts", "enforce-diff-budget.mjs");
const SCHEMA_PATH = path.join(REPO_ROOT, "ci-templates", "schemas", "ci-agent-output.schema.json");

function runBudgetGate(numstat, args = []) {
  return spawnSync(process.execPath, [SCRIPT_PATH, "--stdin", "--json", ...args], {
    input: numstat,
    encoding: "utf8",
  });
}

test("1. Clean diff within max-files and max-lines passes (exit 0)", () => {
  const numstat = [
    "12\t4\tsrc/auth/session.ts",
    "25\t10\ttests/auth/session.test.ts",
  ].join("\n");

  const res = runBudgetGate(numstat, ["--max-files", "5", "--max-lines", "100"]);
  assert.equal(res.status, 0, res.stderr);
  const report = JSON.parse(res.stdout);
  assert.equal(report.passed, true);
  assert.equal(report.files_changed, 2);
  assert.equal(report.total_lines_changed, 51);
  assert.equal(report.violations.length, 0);
});

test("2. Exceeding --max-files fails closed (exit 2)", () => {
  const numstat = [
    "2\t0\tsrc/a.ts",
    "2\t0\tsrc/b.ts",
    "2\t0\tsrc/c.ts",
    "2\t0\tsrc/d.ts",
  ].join("\n");

  const res = runBudgetGate(numstat, ["--max-files", "3", "--max-lines", "100"]);
  assert.equal(res.status, 2);
  const report = JSON.parse(res.stdout);
  assert.equal(report.passed, false);
  assert.ok(report.violations.some((v) => v.rule === "max-files"));
});

test("3. Exceeding --max-lines fails closed (exit 2)", () => {
  const numstat = [
    "260\t180\tsrc/billing/engine.ts",
  ].join("\n");

  const res = runBudgetGate(numstat, ["--max-files", "5", "--max-lines", "400"]);
  assert.equal(res.status, 2);
  const report = JSON.parse(res.stdout);
  assert.equal(report.passed, false);
  assert.ok(report.violations.some((v) => v.rule === "max-lines"));
  assert.equal(report.total_lines_changed, 440);
});

test("4. Modifying .github/workflows/ fails closed (exit 2)", () => {
  const numstat = "5\t1\t.github/workflows/release.yml\n";
  const res = runBudgetGate(numstat, ["--max-files", "10", "--max-lines", "400"]);
  assert.equal(res.status, 2);
  const report = JSON.parse(res.stdout);
  assert.equal(report.passed, false);
  assert.ok(report.violations.some((v) => v.rule === "forbidden-path" && v.path === ".github/workflows/release.yml"));
});

test("5. Modifying terraform.tfstate or terraform.tfstate.backup fails closed (exit 2)", () => {
  const numstat = [
    "10\t2\tinfra/prod/terraform.tfstate",
    "1\t1\tterraform.tfstate.backup",
  ].join("\n");

  const res = runBudgetGate(numstat, ["--max-files", "10", "--max-lines", "400"]);
  assert.equal(res.status, 2);
  const report = JSON.parse(res.stdout);
  assert.equal(report.passed, false);
  assert.equal(report.violations.filter((v) => v.rule === "forbidden-path").length, 2);
});

test("6. Modifying lockfiles fails closed unless --allow-lockfiles is set", () => {
  const numstat = [
    "14\t3\tpackage-lock.json",
    "8\t2\tservices/api/pnpm-lock.yaml",
  ].join("\n");

  const blocked = runBudgetGate(numstat, ["--max-files", "10", "--max-lines", "400"]);
  assert.equal(blocked.status, 2);
  const blockedReport = JSON.parse(blocked.stdout);
  assert.equal(blockedReport.violations.filter((v) => v.rule === "forbidden-path").length, 2);

  const allowed = runBudgetGate(numstat, ["--max-files", "10", "--max-lines", "400", "--allow-lockfiles"]);
  assert.equal(allowed.status, 0, allowed.stderr);
  const allowedReport = JSON.parse(allowed.stdout);
  assert.equal(allowedReport.passed, true);
});

test("7. Malformed numstat input fails closed (exit 2)", () => {
  const res = runBudgetGate("not-a-valid-numstat-line\n");
  assert.equal(res.status, 2);
});

test("8. ci-agent-output.schema.json enforces strict required fields and additionalProperties: false", () => {
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, "utf8"));
  assert.equal(schema.additionalProperties, false);
  const expectedRequired = [
    "status",
    "summary",
    "files_modified",
    "security_findings",
    "tests_executed",
    "diff_line_count",
    "model_used",
  ];
  for (const field of expectedRequired) {
    assert.ok(schema.required.includes(field), `Missing required field: ${field}`);
    assert.ok(schema.properties[field], `Missing property definition: ${field}`);
  }
  assert.equal(schema.properties.security_findings.items.additionalProperties, false);
  assert.equal(schema.properties.tests_executed.items.additionalProperties, false);
});
