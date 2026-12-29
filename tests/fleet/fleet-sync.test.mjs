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
const DRIFT_SCRIPT = path.join(REPO_ROOT, "scripts", "fleet-drift-check.mjs");
const ROUTING_SCRIPT = path.join(REPO_ROOT, "scripts", "generate-model-routing-policy.mjs");
const EXAMPLE_REGISTRY = path.join(REPO_ROOT, "fleet", "clients.registry.example.json");

test("1. fleet-drift-check.mjs detects SHA/CLI drift, P0 model-swap AISVS re-test, and P2 token/272K alerts across 3-client fixture", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fleet-drift-test-"));
  try {
    const res = spawnSync(
      process.execPath,
      [DRIFT_SCRIPT, "--registry", EXAMPLE_REGISTRY, "--out-dir", tmpDir, "--date", "2026-12-29"],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(res.status, 0, res.stderr);

    const jsonPath = path.join(tmpDir, "fleet-status-2026-12-29.json");
    const mdPath = path.join(tmpDir, "fleet-status-2026-12-29.md");
    assert.ok(fs.existsSync(jsonPath));
    assert.ok(fs.existsSync(mdPath));

    const report = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    assert.equal(report.summary.total_clients, 3);
    assert.equal(report.summary.compliant_clients, 1);
    assert.equal(report.summary.clients_with_drift, 2);
    assert.equal(report.summary.p0_count, 1);

    const acme = report.clients.find((c) => c.clientId === "acme-fintech");
    const acmeCats = new Set(acme.alerts.map((a) => a.category));
    assert.ok(acmeCats.has("plugin-version-drift"));
    assert.ok(acmeCats.has("plugin-sha-drift"));
    assert.ok(acmeCats.has("deprecated-cli-pattern"));
    assert.ok(acmeCats.has("token-routing-inefficiency"));

    const northstar = report.clients.find((c) => c.clientId === "northstar-health");
    const nsCats = new Set(northstar.alerts.map((a) => a.category));
    assert.ok(nsCats.has("model-swap-aisvs-retest"));
    assert.ok(nsCats.has("codex-272k-pricing-threshold"));
    assert.ok(nsCats.has("token-routing-inefficiency"));

    const kestrel = report.clients.find((c) => c.clientId === "kestrel-logistics");
    assert.equal(kestrel.status, "COMPLIANT");
    assert.equal(kestrel.alert_count, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("2. generate-model-routing-policy.mjs emits Claude/Codex tiered profiles and computes transparent monthly savings", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fleet-routing-test-"));
  try {
    const res = spawnSync(
      process.execPath,
      [ROUTING_SCRIPT, "--dev-count", "50", "--out-dir", tmpDir],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(res.status, 0, res.stderr);

    const explorerMd = fs.readFileSync(path.join(tmpDir, "claude-code", "agents", "incident-explorer.md"), "utf8");
    const reviewerMd = fs.readFileSync(path.join(tmpDir, "claude-code", "agents", "security-reviewer.md"), "utf8");
    const cartoMd = fs.readFileSync(path.join(tmpDir, "claude-code", "agents", "legacy-cartographer.md"), "utf8");
    assert.match(explorerMd, /model:\s*claude-haiku-5-5/);
    assert.match(reviewerMd, /model:\s*claude-sonnet-5-5/);
    assert.match(cartoMd, /model:\s*claude-opus-5-5/);

    const explorerToml = fs.readFileSync(path.join(tmpDir, "codex-cli", ".codex", "agents", "explorer.toml"), "utf8");
    const reviewerToml = fs.readFileSync(path.join(tmpDir, "codex-cli", ".codex", "agents", "reviewer.toml"), "utf8");
    const modernizerToml = fs.readFileSync(path.join(tmpDir, "codex-cli", ".codex", "agents", "modernizer.toml"), "utf8");
    assert.match(explorerToml, /model\s*=\s*"gpt-5\.6-luna"/);
    assert.match(reviewerToml, /model\s*=\s*"gpt-6\.2-sol"/);
    assert.match(modernizerToml, /model\s*=\s*"gpt-6\.2-astra"/);

    const summary = JSON.parse(fs.readFileSync(path.join(tmpDir, "routing-savings-summary.json"), "utf8"));
    assert.ok(summary.claude_code.monthly_savings_usd > 0);
    assert.ok(summary.claude_code.savings_pct > 75);
    assert.ok(summary.codex_cli.monthly_savings_usd > 0);
    assert.ok(summary.codex_cli.savings_pct > 75);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
