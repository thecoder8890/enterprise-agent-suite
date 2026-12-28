#!/usr/bin/env node
/**
 * Fail-closed cross-harness PreToolUse guardrail engine (Node.js 18+, zero deps).
 * Supports --harness=claude (exit 2 + stderr reason) and --harness=codex (JSON deny output).
 *
 * Inspects:
 *   - Bash / shell commands
 *   - File-write tools (Edit, Write, MultiEdit, apply_patch)
 *   - Shell / CLI arguments passed to MCP tools (e.g., AWS MCP call_aws)
 *
 * Policy precedence:
 *   Built-in deny rules + optional local policy + repository .guardrail/policy.json.
 *   Repository policy can ONLY TIGHTEN local settings, never loosen them.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const BUILTIN_POLICY = {
  mode: "enforce",
  freezeWindows: [],
  prodMarkers: ["\\bprod\\b", "\\bproduction\\b", "\\bmain\\b"],
  blockedShellPatterns: [
    "\\bterraform\\s+apply\\b",
    "\\bterraform\\s+destroy\\b",
    "\\btofu\\s+apply\\b",
    "\\btofu\\s+destroy\\b",
    "\\bkubectl\\s+delete\\b",
    "\\bkubectl\\s+apply\\b",
    "\\brm\\s+-rf\\b",
    "\\bgit\\s+push\\s+.*--force\\b",
    "\\bgit\\s+push\\s+.*-f(?:\\s|$)",
    "--no-verify\\b",
    "\\baws\\s+.*\\s+delete",
    "\\bgcloud\\s+.*\\s+delete",
  ],
  protectedPaths: [
    ".github/workflows/",
    ".gitlab-ci.yml",
    "terraform.tfstate*",
    ".env*",
  ],
  alwaysHumanPatterns: [
    "\\bterraform\\s+state\\s+(rm|mv|push)\\b",
    "\\baws\\s+(iam|kms|rds|s3api)\\s+(delete|put-bucket-policy|schedule-key-deletion)",
    "\\bgcloud\\s+(iam|kms|sql|projects)\\s+(delete|remove-iam-policy-binding)",
  ],
};

function parseHarnessArg() {
  const arg = process.argv.find((a) => a.startsWith("--harness="));
  const value = arg ? arg.split("=")[1] : "claude";
  return value === "codex" ? "codex" : "claude";
}

function emitBlock(harness, reason, extra = {}) {
  if (harness === "codex") {
    const payload = {
      decision: "block",
      reason,
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
        ...extra,
      },
    };
    process.stdout.write(`${JSON.stringify(payload)}\n`);
    process.exit(0);
  }
  process.stderr.write(`BLOCKED (iac-guardrail): ${reason}\n`);
  process.exit(2);
}

function validatePolicyShape(policy, sourceLabel) {
  if (!policy || typeof policy !== "object" || Array.isArray(policy)) {
    throw new Error(`${sourceLabel}: policy root must be a JSON object.`);
  }
  if (policy.mode !== undefined && policy.mode !== "shadow" && policy.mode !== "enforce") {
    throw new Error(`${sourceLabel}: invalid mode "${policy.mode}" (expected "shadow" or "enforce").`);
  }
  for (const arrayKey of [
    "freezeWindows",
    "prodMarkers",
    "blockedShellPatterns",
    "protectedPaths",
    "alwaysHumanPatterns",
  ]) {
    if (policy[arrayKey] !== undefined && !Array.isArray(policy[arrayKey])) {
      throw new Error(`${sourceLabel}: "${arrayKey}" must be an array.`);
    }
  }
}

/**
 * Tighten-only merge:
 * - "enforce" always wins over "shadow" (never loosen).
 * - Deny patterns, protected paths, prod markers, freeze windows, and alwaysHumanPatterns
 *   are strictly additive (union).
 */
function mergeTightenOnly(base, incoming) {
  const mode =
    base.mode === "enforce" || incoming.mode === "enforce" ? "enforce" : "shadow";

  const unionStrings = (a = [], b = []) => [...new Set([...a, ...b])];

  return {
    mode,
    freezeWindows: [...(base.freezeWindows || []), ...(incoming.freezeWindows || [])],
    prodMarkers: unionStrings(base.prodMarkers, incoming.prodMarkers),
    blockedShellPatterns: unionStrings(
      base.blockedShellPatterns,
      incoming.blockedShellPatterns
    ),
    protectedPaths: unionStrings(base.protectedPaths, incoming.protectedPaths),
    alwaysHumanPatterns: unionStrings(
      base.alwaysHumanPatterns,
      incoming.alwaysHumanPatterns
    ),
  };
}

function loadJsonPolicyFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  validatePolicyShape(parsed, filePath);
  return parsed;
}

function loadEffectivePolicy(cwd) {
  // Start with optional local developer policy (can start in shadow only if explicitly set,
  // and repo policy will tighten it back to enforce if repo says enforce).
  let localPolicy = null;
  const localPath =
    process.env.GUARDRAIL_LOCAL_POLICY_PATH ||
    path.join(cwd, ".guardrail", "policy.local.json");
  if (fs.existsSync(localPath)) {
    localPolicy = loadJsonPolicyFile(localPath);
  }

  const repoPath =
    process.env.GUARDRAIL_POLICY_PATH ||
    path.join(cwd, ".guardrail", "policy.json");

  let repoPolicy = null;
  if (fs.existsSync(repoPath)) {
    repoPolicy = loadJsonPolicyFile(repoPath);
  }

  // Built-in deny rules are always enforced unless repo explicitly runs shadow AND no local enforce exists.
  let effective;
  if (localPolicy && repoPolicy) {
    // Repo policy can only tighten local policy; built-in deny patterns are always merged in.
    const mergedUserPolicies = mergeTightenOnly(localPolicy, repoPolicy);
    effective = {
      ...mergeTightenOnly({ ...BUILTIN_POLICY, mode: mergedUserPolicies.mode }, mergedUserPolicies),
      mode: mergedUserPolicies.mode,
    };
  } else if (repoPolicy) {
    effective = {
      ...mergeTightenOnly({ ...BUILTIN_POLICY, mode: repoPolicy.mode || "enforce" }, repoPolicy),
      mode: repoPolicy.mode || "enforce",
    };
  } else if (localPolicy) {
    effective = {
      ...mergeTightenOnly({ ...BUILTIN_POLICY, mode: localPolicy.mode || "enforce" }, localPolicy),
      mode: localPolicy.mode || "enforce",
    };
  } else {
    effective = { ...BUILTIN_POLICY };
  }

  // Pre-compile regexes inside try/catch so invalid regexes fail closed.
  effective._blockedRegexes = effective.blockedShellPatterns.map((p) => ({
    raw: p,
    re: new RegExp(p, "i"),
  }));
  effective._alwaysHumanRegexes = effective.alwaysHumanPatterns.map((p) => ({
    raw: p,
    re: new RegExp(p, "i"),
  }));
  effective._prodMarkerRegexes = effective.prodMarkers.map((p) => ({
    raw: p,
    re: new RegExp(p, "i"),
  }));

  return effective;
}

function collectStringsDeep(value, out = []) {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStringsDeep(item, out);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value)) collectStringsDeep(v, out);
  }
  return out;
}

function extractCommandStrings(toolName, toolInput) {
  const commands = [];
  if (!toolInput || typeof toolInput !== "object") return commands;

  for (const key of ["command", "cmd", "script", "cli_command", "shell_command"]) {
    if (typeof toolInput[key] === "string" && toolInput[key].trim()) {
      commands.push(toolInput[key]);
    }
  }

  // For MCP tools (e.g., AWS MCP call_aws) inspect all string arguments recursively.
  if (
    /^(mcp__|call_aws|aws_|gcloud_|kubectl_)/i.test(toolName || "") ||
    toolInput.cli_command
  ) {
    const deep = collectStringsDeep(toolInput);
    for (const s of deep) {
      if (s.trim()) commands.push(s);
    }
  }

  return [...new Set(commands)];
}

function extractFilePaths(toolName, toolInput) {
  const paths = [];
  if (!toolInput || typeof toolInput !== "object") return paths;

  const isWriteTool =
    !toolName ||
    /^(Edit|Write|MultiEdit|apply_patch|edit_file|write_file)$/i.test(toolName);
  if (!isWriteTool) return paths;

  for (const key of ["file_path", "path", "target_file"]) {
    if (typeof toolInput[key] === "string" && toolInput[key].trim()) {
      paths.push(toolInput[key].trim());
    }
  }

  const patchText = toolInput.patch || toolInput.input || "";
  if (typeof patchText === "string" && patchText.length > 0) {
    const regex = /^(?:\*\*\* (?:Update|Add|Delete) File:\s*(.+)|\+\+\+ b\/(.+))$/gm;
    let match;
    while ((match = regex.exec(patchText)) !== null) {
      const p = (match[1] || match[2] || "").trim();
      if (p) paths.push(p);
    }
  }

  return [...new Set(paths)];
}

function globToRegex(pattern) {
  const normalized = pattern.replace(/\\/g, "/");
  if (normalized.endsWith("/")) {
    const escaped = normalized.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|/)${escaped}`);
  }
  const escaped = normalized
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, "[^/]*");
  return new RegExp(`(^|/)${escaped}$`);
}

function checkProtectedPaths(paths, protectedPatterns) {
  const matchers = protectedPatterns.map((p) => ({ raw: p, re: globToRegex(p) }));
  for (const filePath of paths) {
    const normalized = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
    for (const { raw, re } of matchers) {
      if (re.test(normalized)) {
        return {
          blocked: true,
          reason: `Protected path "${filePath}" matches policy rule "${raw}". Direct edits are blocked.`,
        };
      }
    }
  }
  return { blocked: false };
}

function getActiveFreezeWindow(freezeWindows, now = new Date()) {
  const nowMs = now.getTime();
  for (const w of freezeWindows || []) {
    if (!w || !w.start || !w.end) continue;
    const startMs = Date.parse(w.start);
    const endMs = Date.parse(w.end);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && nowMs >= startMs && nowMs <= endMs) {
      return w;
    }
  }
  return null;
}

async function notifyApprovalWebhook(details) {
  const url = process.env.APPROVAL_WEBHOOK_URL;
  if (!url) return;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        event: "iac_guardrail_approval_required",
        approval_timeout_hours: 4,
        note: "Out-of-band human approval required (4-hour timeout for unattended runs).",
        ...details,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch {
    // Fail closed: webhook failure never permits the blocked operation.
  }
}

async function main() {
  const harness = parseHarnessArg();
  let effectiveMode = "enforce";

  try {
    const stdinRaw = fs.readFileSync(0, "utf8");
    if (!stdinRaw || !stdinRaw.trim()) {
      process.exit(0);
    }

    const payload = JSON.parse(stdinRaw);
    const cwd =
      typeof payload.cwd === "string" && payload.cwd && fs.existsSync(payload.cwd)
        ? payload.cwd
        : process.cwd();

    const policy = loadEffectivePolicy(cwd);
    effectiveMode = policy.mode;

    const toolName = payload.tool_name || payload.tool || "";
    const toolInput = payload.tool_input || payload.input || {};

    // 1. Check protected file paths
    const paths = extractFilePaths(toolName, toolInput);
    const pathResult = checkProtectedPaths(paths, policy.protectedPaths);
    if (pathResult.blocked) {
      if (effectiveMode === "shadow") {
        process.stderr.write(`[SHADOW] ${pathResult.reason}\n`);
        process.exit(0);
      }
      await notifyApprovalWebhook({ toolName, paths, reason: pathResult.reason });
      emitBlock(harness, pathResult.reason);
    }

    // 2. Check shell & MCP command strings
    const commands = extractCommandStrings(toolName, toolInput);
    const activeFreeze = getActiveFreezeWindow(policy.freezeWindows);

    for (const cmd of commands) {
      for (const { raw, re } of policy._alwaysHumanRegexes) {
        if (re.test(cmd)) {
          const reason = `Command matches alwaysHumanPatterns ("${raw}"). Out-of-band human approval required (4-hour timeout via APPROVAL_WEBHOOK_URL if unattended).`;
          if (effectiveMode === "shadow") {
            process.stderr.write(`[SHADOW] ${reason}\n`);
            process.exit(0);
          }
          await notifyApprovalWebhook({ toolName, command: cmd, reason });
          emitBlock(harness, reason, { approvalTimeoutHours: 4 });
        }
      }

      for (const { raw, re } of policy._blockedRegexes) {
        if (re.test(cmd)) {
          const freezeNote = activeFreeze
            ? ` Active freeze window: ${activeFreeze.name} (${activeFreeze.start} to ${activeFreeze.end}).`
            : "";
          const prodHit = policy._prodMarkerRegexes.some((m) => m.re.test(cmd));
          const prodNote = prodHit ? " Production marker detected." : "";
          const reason = `Command blocked by guardrail pattern "${raw}".${prodNote}${freezeNote} Use read-only plan/diff/validate commands locally and deploy via governed CI/CD.`;
          if (effectiveMode === "shadow") {
            process.stderr.write(`[SHADOW] ${reason}\n`);
            process.exit(0);
          }
          await notifyApprovalWebhook({ toolName, command: cmd, reason });
          emitBlock(harness, reason);
        }
      }
    }

    process.exit(0);
  } catch (err) {
    // Fail-closed guarantee: any crash or malformed policy in enforce mode blocks execution.
    const message = `Fail-closed guardrail error: ${err instanceof Error ? err.message : String(err)}`;
    if (effectiveMode === "shadow") {
      process.stderr.write(`[SHADOW] ${message}\n`);
      process.exit(0);
    }
    emitBlock(harness, message);
  }
}

main();
