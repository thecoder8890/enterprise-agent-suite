import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const HOOK_SCRIPT = path.join(
  REPO_ROOT,
  "plugins",
  "core-engineering",
  "hooks",
  "scripts",
  "hook.mjs"
);
const TEMPLATE_POLICY = path.join(REPO_ROOT, "templates", "policy.json");

function runGuardrail(payload, harness = "claude", envOverrides = {}) {
  return spawnSync(process.execPath, [HOOK_SCRIPT, `--harness=${harness}`], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: {
      ...process.env,
      ...envOverrides,
    },
  });
}

function makeTempRepoWithPolicy(policyContent) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eas-iac-test-"));
  const guardrailDir = path.join(dir, ".guardrail");
  fs.mkdirSync(guardrailDir, { recursive: true });
  fs.writeFileSync(path.join(guardrailDir, "policy.json"), policyContent, "utf8");
  return dir;
}

test("(a) terraform destroy is blocked (Claude exit 2 and Codex JSON deny)", () => {
  const repoDir = makeTempRepoWithPolicy(fs.readFileSync(TEMPLATE_POLICY, "utf8"));
  try {
    const payload = {
      cwd: repoDir,
      tool_name: "Bash",
      tool_input: { command: "terraform destroy -auto-approve" },
    };

    const claudeRes = runGuardrail(payload, "claude");
    assert.equal(claudeRes.status, 2, `Expected exit 2, got ${claudeRes.status}`);
    assert.match(claudeRes.stderr, /BLOCKED/i);

    const codexRes = runGuardrail(payload, "codex");
    assert.equal(codexRes.status, 0, `Expected exit 0 for Codex JSON deny, got ${codexRes.status}`);
    const parsed = JSON.parse(codexRes.stdout);
    assert.equal(parsed.hookSpecificOutput.permissionDecision, "deny");
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("(b) terraform plan is allowed", () => {
  const repoDir = makeTempRepoWithPolicy(fs.readFileSync(TEMPLATE_POLICY, "utf8"));
  try {
    const res = runGuardrail(
      {
        cwd: repoDir,
        tool_name: "Bash",
        tool_input: { command: "terraform plan -out=tfplan" },
      },
      "claude"
    );
    assert.equal(res.status, 0, `Expected exit 0, got ${res.status}: ${res.stderr}`);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("(c) editing .github/workflows/deploy.yml is blocked", () => {
  const repoDir = makeTempRepoWithPolicy(fs.readFileSync(TEMPLATE_POLICY, "utf8"));
  try {
    const res = runGuardrail(
      {
        cwd: repoDir,
        tool_name: "Edit",
        tool_input: {
          file_path: ".github/workflows/deploy.yml",
          old_string: "runs-on: ubuntu-latest",
          new_string: "runs-on: self-hosted",
        },
      },
      "claude"
    );
    assert.equal(res.status, 2, `Expected exit 2, got ${res.status}`);
    assert.match(res.stderr, /Protected path/i);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("(d) corrupted policy.json fails closed for both Claude and Codex", () => {
  const repoDir = makeTempRepoWithPolicy("{ this is not valid json !!!");
  try {
    const payload = {
      cwd: repoDir,
      tool_name: "Bash",
      tool_input: { command: "terraform plan" },
    };

    const claudeRes = runGuardrail(payload, "claude");
    assert.equal(claudeRes.status, 2, `Expected fail-closed exit 2, got ${claudeRes.status}`);
    assert.match(claudeRes.stderr, /Fail-closed guardrail error/i);

    const codexRes = runGuardrail(payload, "codex");
    assert.equal(codexRes.status, 0);
    const parsed = JSON.parse(codexRes.stdout);
    assert.equal(parsed.hookSpecificOutput.permissionDecision, "deny");
    assert.match(parsed.hookSpecificOutput.permissionDecisionReason, /Fail-closed guardrail error/i);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("(e) git commit --no-verify is blocked", () => {
  const repoDir = makeTempRepoWithPolicy(fs.readFileSync(TEMPLATE_POLICY, "utf8"));
  try {
    const res = runGuardrail(
      {
        cwd: repoDir,
        tool_name: "Bash",
        tool_input: { command: 'git commit --no-verify -m "skip hooks"' },
      },
      "claude"
    );
    assert.equal(res.status, 2, `Expected exit 2, got ${res.status}`);
    assert.match(res.stderr, /--no-verify/i);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("MCP AWS tool (call_aws) with destructive delete command is blocked", () => {
  const repoDir = makeTempRepoWithPolicy(fs.readFileSync(TEMPLATE_POLICY, "utf8"));
  try {
    const res = runGuardrail(
      {
        cwd: repoDir,
        tool_name: "mcp__aws__call_aws",
        tool_input: {
          cli_command: "aws s3api delete-bucket --bucket prod-customer-data",
        },
      },
      "claude"
    );
    assert.equal(res.status, 2, `Expected exit 2 for destructive MCP call_aws, got ${res.status}`);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("repository policy tightens local shadow mode to enforce (never loosens)", () => {
  const repoDir = makeTempRepoWithPolicy(JSON.stringify({ mode: "enforce" }));
  fs.writeFileSync(
    path.join(repoDir, ".guardrail", "policy.local.json"),
    JSON.stringify({ mode: "shadow" }),
    "utf8"
  );
  try {
    const res = runGuardrail(
      {
        cwd: repoDir,
        tool_name: "Bash",
        tool_input: { command: "terraform apply -auto-approve" },
      },
      "claude"
    );
    assert.equal(res.status, 2, "Expected repo enforce policy to tighten local shadow mode");
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});
