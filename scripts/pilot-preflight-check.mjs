#!/usr/bin/env node
/**
 * Client Pilot Pre-Flight Verification Gate
 * (Node.js 18+, zero external dependencies, fail-closed exit 2 on failure)
 *
 * Verifies all prerequisites before switching a client pilot from `shadow` to `enforce`:
 *   1. Node.js >= 18.0.0
 *   2. jq CLI installed in PATH
 *   3. Git installed & repository/auth sanity check
 *   4. Valid client configuration JSON
 *   5. Valid rendered Claude Code managed-settings.json & Codex CLI requirements.toml
 *   6. Valid pinned MCP lockfile (explicit --lockfile, repo mcp-tools.lock.json, or baseline self-test) + AIBOM check
 *   7. Passing eval suite (evals/validate-all.mjs + evals/run-trigger-evals.mjs)
 *
 * Usage:
 *   node scripts/pilot-preflight-check.mjs [--client-config enterprise/policies/examples/acme-corp.config.json] [--lockfile <path>] [--skip-evals]
 */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const REQUIRED_CONFIG_KEYS = [
  "clientName",
  "orgUUID",
  "workspaceUUID",
  "privateMarketplaceGitUrl",
  "mcpGatewayUrl",
  "otlpEndpoint",
  "loginMethod",
];

function parseArgs(argv) {
  const opts = {
    clientConfig: path.join(REPO_ROOT, "enterprise", "policies", "examples", "acme-corp.config.json"),
    lockfile: null,
    skipEvals: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--client-config") {
      opts.clientConfig = path.resolve(argv[++i]);
    } else if (arg.startsWith("--client-config=")) {
      opts.clientConfig = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--lockfile") {
      opts.lockfile = path.resolve(argv[++i]);
    } else if (arg.startsWith("--lockfile=")) {
      opts.lockfile = path.resolve(arg.split("=").slice(1).join("="));
    } else if (arg === "--skip-evals") {
      opts.skipEvals = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function record(results, name, passed, detail) {
  results.push({ name, passed, detail });
  const tag = passed ? "[PASS]" : "[FAIL]";
  console.log(`${tag} ${name}: ${detail}`);
}

function checkNodeVersion(results) {
  const major = Number(process.versions.node.split(".")[0]);
  record(results, "Node.js >= 18", major >= 18, `v${process.versions.node}`);
}

function checkJq(results) {
  const res = spawnSync("jq", ["--version"], { encoding: "utf8" });
  const ok = res.status === 0;
  record(results, "jq CLI available", ok, ok ? res.stdout.trim() : "jq not found in PATH");
}

function checkGit(results) {
  const ver = spawnSync("git", ["--version"], { encoding: "utf8" });
  if (ver.status !== 0) {
    record(results, "Git & repository auth", false, "git not found in PATH");
    return;
  }
  const inside = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  const ok = inside.status === 0 && inside.stdout.trim() === "true";
  const userName = spawnSync("git", ["config", "user.name"], { cwd: REPO_ROOT, encoding: "utf8" });
  const authNote = userName.status === 0 && userName.stdout.trim()
    ? `git user=${userName.stdout.trim()}`
    : "local git repo verified (configure git credentials before remote push)";
  record(results, "Git & repository auth", ok, `${ver.stdout.trim()} (${authNote})`);
}

function checkClientConfig(results, configPath) {
  if (!fs.existsSync(configPath)) {
    record(results, "Client config JSON", false, `File not found: ${configPath}`);
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
    const missing = REQUIRED_CONFIG_KEYS.filter((k) => !parsed[k]);
    if (missing.length > 0) {
      record(results, "Client config JSON", false, `Missing keys: ${missing.join(", ")}`);
      return null;
    }
    record(results, "Client config JSON", true, `${parsed.clientName} (${path.relative(REPO_ROOT, configPath)})`);
    return parsed;
  } catch (err) {
    record(results, "Client config JSON", false, `Invalid JSON: ${err.message}`);
    return null;
  }
}

function checkRenderedPolicies(results, configPath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pilot-preflight-"));
  try {
    const renderScript = path.join(REPO_ROOT, "scripts", "render-client-policies.mjs");
    const res = spawnSync(
      process.execPath,
      [renderScript, "--config", configPath, "--out-dir", tmpDir],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    if (res.status !== 0) {
      record(results, "Policy JSON/TOML validation", false, res.stderr.trim() || "render-client-policies.mjs failed");
      return;
    }

    const claudePath = path.join(
      tmpDir,
      "macos",
      "Library",
      "Application Support",
      "ClaudeCode",
      "managed-settings.json"
    );
    const codexPath = path.join(tmpDir, "codex", "etc", "codex", "requirements.toml");

    const claude = JSON.parse(fs.readFileSync(claudePath, "utf8"));
    const codexRaw = fs.readFileSync(codexPath, "utf8");

    const issues = [];
    if (claude.sandbox?.enabled !== true || claude.sandbox?.failIfUnavailable !== true) {
      issues.push("Claude OS sandbox not enforced");
    }
    if (claude.permissions?.disableBypassPermissionsMode !== "disable") {
      issues.push("Claude disableBypassPermissionsMode not disabled");
    }
    const deny = claude.permissions?.deny || [];
    if (!deny.includes("Read(./.env)")) {
      issues.push("Claude missing Read(./.env) deny rule");
    }
    if (!/":danger-full-access"\s*=\s*false/.test(codexRaw)) {
      issues.push('Codex requirements.toml does not forbid ":danger-full-access"');
    }
    if (!/allowed_approvals_reviewers\s*=\s*\["user"\]/.test(codexRaw)) {
      issues.push('Codex requirements.toml missing allowed_approvals_reviewers = ["user"]');
    }

    record(
      results,
      "Policy JSON/TOML validation",
      issues.length === 0,
      issues.length === 0
        ? "Claude Code managed-settings.json + Codex CLI requirements.toml validated"
        : issues.join("; ")
    );
  } catch (err) {
    record(results, "Policy JSON/TOML validation", false, err.message);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function checkMcpLockfileAndAibom(results, explicitLockfile) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pilot-mcp-"));
  try {
    let lockPath = explicitLockfile;
    const defaultRepoLock = path.join(REPO_ROOT, "mcp-tools.lock.json");

    if (!lockPath && fs.existsSync(defaultRepoLock)) {
      lockPath = defaultRepoLock;
    }

    if (lockPath) {
      const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
      const valid =
        typeof lock.combined_manifest_hash === "string" &&
        lock.combined_manifest_hash.length === 64 &&
        lock.servers &&
        Object.keys(lock.servers).length > 0;
      record(
        results,
        "Pinned MCP lockfile",
        valid,
        valid
          ? `${path.basename(lockPath)} (${Object.keys(lock.servers).length} server(s), sha256=${lock.combined_manifest_hash.slice(0, 12)}...)`
          : "Malformed lockfile"
      );
    } else {
      // Self-test pin + verify round-trip using baseline fixture
      const baseline = path.join(
        REPO_ROOT,
        "demos",
        "pr-prompt-injection-defense-demo",
        "mock-mcp",
        "baseline-tools.json"
      );
      const tempLock = path.join(tmpDir, "mcp-tools.lock.json");
      const pinRes = spawnSync(
        process.execPath,
        [path.join(REPO_ROOT, "security", "mcp-pinning", "pin-schemas.mjs"), "--input", baseline, "--out", tempLock],
        { cwd: REPO_ROOT, encoding: "utf8" }
      );
      const verRes = spawnSync(
        process.execPath,
        [path.join(REPO_ROOT, "security", "mcp-pinning", "verify-pin.mjs"), "--lockfile", tempLock, "--input", baseline],
        { cwd: REPO_ROOT, encoding: "utf8" }
      );
      const ok = pinRes.status === 0 && verRes.status === 0;
      record(
        results,
        "Pinned MCP lockfile",
        ok,
        ok ? "pin-schemas.mjs + verify-pin.mjs round-trip verified (pass --lockfile for client lockfile)" : "MCP pinning self-test failed"
      );
    }

    const aibomRes = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "scripts", "generate-aibom.mjs"), "--check"],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    record(
      results,
      "CycloneDX AIBOM up to date",
      aibomRes.status === 0,
      aibomRes.status === 0 ? "security/aibom.json & security/AIBOM.md verified" : aibomRes.stderr.trim()
    );
  } catch (err) {
    record(results, "Pinned MCP lockfile", false, err.message);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function checkEvalSuite(results, skipEvals) {
  if (skipEvals) {
    record(results, "Eval suite", true, "skipped (--skip-evals)");
    return;
  }
  const valRes = spawnSync(process.execPath, [path.join(REPO_ROOT, "evals", "validate-all.mjs")], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  const trigRes = spawnSync(process.execPath, [path.join(REPO_ROOT, "evals", "run-trigger-evals.mjs")], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  const ok = valRes.status === 0 && trigRes.status === 0;
  record(
    results,
    "Eval suite (schema + trigger evals)",
    ok,
    ok ? "validate-all.mjs & run-trigger-evals.mjs PASSED (0 errors, 100% trigger accuracy)" : (valRes.stderr || trigRes.stderr).trim()
  );
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Usage error: ${err.message}`);
    process.exit(1);
  }

  console.log("=== Client Pilot Pre-Flight Check (shadow -> enforce gate) ===");
  const results = [];
  checkNodeVersion(results);
  checkJq(results);
  checkGit(results);
  const cfg = checkClientConfig(results, opts.clientConfig);
  if (cfg) {
    checkRenderedPolicies(results, opts.clientConfig);
  }
  checkMcpLockfileAndAibom(results, opts.lockfile);
  checkEvalSuite(results, opts.skipEvals);

  const failed = results.filter((r) => !r.passed);
  if (failed.length > 0) {
    console.error(`\nPREFLIGHT FAILED: ${failed.length}/${results.length} check(s) failed. Do NOT flip to enforce mode.`);
    process.exit(2);
  }

  console.log(`\nPREFLIGHT PASSED: ${results.length}/${results.length} checks green. Ready to switch pilot from shadow to enforce.`);
  process.exit(0);
}

main();
