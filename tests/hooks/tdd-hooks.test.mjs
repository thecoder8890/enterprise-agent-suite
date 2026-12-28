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

const VERIFY_SCRIPT = path.join(
  REPO_ROOT,
  "plugins",
  "core-engineering",
  "hooks",
  "scripts",
  "verify-tests-on-stop.sh"
);
const PROTECT_SCRIPT = path.join(
  REPO_ROOT,
  "plugins",
  "core-engineering",
  "hooks",
  "scripts",
  "protect-configs.sh"
);

function runHook(scriptPath, payload, envOverrides = {}) {
  return spawnSync(scriptPath, [], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: {
      ...process.env,
      ...envOverrides,
    },
  });
}

function makeTempProject(testScriptCommand) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eas-hook-test-"));
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify(
      {
        name: "hook-fixture",
        version: "0.0.1",
        scripts: {
          test: testScriptCommand,
        },
      },
      null,
      2
    )
  );
  return dir;
}

test("verify-tests-on-stop.sh: exits 0 immediately when stop_hook_active is true (even if tests fail)", () => {
  const failingDir = makeTempProject("node -e \"console.error('boom'); process.exit(1)\"");
  try {
    const res = runHook(VERIFY_SCRIPT, {
      stop_hook_active: true,
      cwd: failingDir,
    });
    assert.equal(res.status, 0, `Expected exit 0, got ${res.status}: ${res.stderr}`);
  } finally {
    fs.rmSync(failingDir, { recursive: true, force: true });
  }
});

test("verify-tests-on-stop.sh: exits 0 when project tests pass", () => {
  const passingDir = makeTempProject("node -e \"console.log('all tests passed')\"");
  try {
    const res = runHook(VERIFY_SCRIPT, {
      stop_hook_active: false,
      cwd: passingDir,
    });
    assert.equal(res.status, 0, `Expected exit 0, got ${res.status}: ${res.stderr}`);
  } finally {
    fs.rmSync(passingDir, { recursive: true, force: true });
  }
});

test("verify-tests-on-stop.sh: exits 2 with failure summary on stderr when tests fail", () => {
  const failingDir = makeTempProject(
    "node -e \"console.error('AssertionError: expected 2 to equal 3'); process.exit(1)\""
  );
  try {
    const res = runHook(VERIFY_SCRIPT, {
      stop_hook_active: false,
      cwd: failingDir,
    });
    assert.equal(res.status, 2, `Expected exit 2, got ${res.status}`);
    assert.match(res.stderr, /Verification gate failed/i);
    assert.match(res.stderr, /AssertionError/);
  } finally {
    fs.rmSync(failingDir, { recursive: true, force: true });
  }
});

test("protect-configs.sh: allows edits to normal source files", () => {
  const res = runHook(PROTECT_SCRIPT, {
    tool_name: "Edit",
    tool_input: {
      file_path: "src/service/billing.ts",
      old_string: "return 1;",
      new_string: "return 2;",
    },
  });
  assert.equal(res.status, 0, `Expected exit 0, got ${res.status}: ${res.stderr}`);
});

test("protect-configs.sh: blocks protected linter, formatter, and test configs with exit 2", () => {
  const protectedFiles = [
    ".eslintrc.json",
    "eslint.config.mjs",
    "tsconfig.json",
    "ruff.toml",
    ".prettierrc.json",
    "vitest.config.ts",
    "jest.config.js",
    "biome.json",
  ];

  for (const filePath of protectedFiles) {
    const res = runHook(PROTECT_SCRIPT, {
      tool_name: "Write",
      tool_input: {
        file_path: filePath,
        content: "{}",
      },
    });
    assert.equal(res.status, 2, `Expected exit 2 for ${filePath}, got ${res.status}`);
    assert.match(res.stderr, /Fix the production or test code instead/i);
  }
});

test("protect-configs.sh: blocks pyproject.toml lint/coverage edits but allows [project] metadata edits", () => {
  const blocked = runHook(PROTECT_SCRIPT, {
    tool_name: "Edit",
    tool_input: {
      file_path: "pyproject.toml",
      old_string: "[tool.coverage.report]\nfail_under = 90",
      new_string: "[tool.coverage.report]\nfail_under = 50",
    },
  });
  assert.equal(blocked.status, 2, `Expected exit 2 for pyproject coverage edit, got ${blocked.status}`);

  const allowed = runHook(PROTECT_SCRIPT, {
    tool_name: "Edit",
    tool_input: {
      file_path: "pyproject.toml",
      old_string: 'version = "0.1.0"',
      new_string: 'version = "0.2.0"',
    },
  });
  assert.equal(allowed.status, 0, `Expected exit 0 for non-lint pyproject edit, got ${allowed.status}`);
});

test("protect-configs.sh: blocks apply_patch targeting protected config", () => {
  const res = runHook(PROTECT_SCRIPT, {
    tool_name: "apply_patch",
    tool_input: {
      patch: "*** Begin Patch\n*** Update File: tsconfig.json\n@@\n-\"strict\": true\n+\"strict\": false\n*** End Patch",
    },
  });
  assert.equal(res.status, 2, `Expected exit 2 for apply_patch on tsconfig.json, got ${res.status}`);
});

test("protect-configs.sh: allows edit when ALLOW_CONFIG_EDIT=1 is explicitly set", () => {
  const res = runHook(
    PROTECT_SCRIPT,
    {
      tool_name: "Edit",
      tool_input: {
        file_path: "tsconfig.json",
        old_string: '"strict": true',
        new_string: '"strict": false',
      },
    },
    { ALLOW_CONFIG_EDIT: "1" }
  );
  assert.equal(res.status, 0, `Expected exit 0 with ALLOW_CONFIG_EDIT=1, got ${res.status}: ${res.stderr}`);
});
