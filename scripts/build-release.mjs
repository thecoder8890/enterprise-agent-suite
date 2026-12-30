#!/usr/bin/env node
/**
 * Open-Core (MIT) vs. Private Enterprise Marketplace Release Builder.
 * Node.js 18+, zero external dependencies.
 *
 * Usage:
 *   node scripts/build-release.mjs --tier=public --version=0.1.0
 *   node scripts/build-release.mjs --tier=enterprise --version=0.1.0
 *
 * Guarantees:
 *   - Copies ONLY tier-approved skills, hooks, agents, and governance assets.
 *   - Strips all internal dev files (tests/, evals/, docs/partner-ops/, volatile probe logs).
 *   - Verifies every built plugin.json version matches --version and marketplace.json.
 *   - Updates 40-character commit SHA pins in enterprise marketplace.json and writes RELEASE-CHECKSUMS.sha256.
 *   - Runs evals/validate-all.mjs --root <releaseDir> on the built package.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA40_RE = /^[0-9a-f]{40}$/;
const ZERO_SHA_RE = /^0{40}$/;

function parseArgs(argv) {
  const opts = { tier: "", version: "", outDir: "", sha: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--tier" && next) {
      opts.tier = next;
      i += 1;
    } else if (arg.startsWith("--tier=")) {
      opts.tier = arg.slice("--tier=".length);
    } else if (arg === "--version" && next) {
      opts.version = next;
      i += 1;
    } else if (arg.startsWith("--version=")) {
      opts.version = arg.slice("--version=".length);
    } else if (arg === "--out-dir" && next) {
      opts.outDir = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--out-dir=")) {
      opts.outDir = path.resolve(arg.slice("--out-dir=".length));
    } else if (arg === "--sha" && next) {
      opts.sha = next;
      i += 1;
    } else if (arg.startsWith("--sha=")) {
      opts.sha = arg.slice("--sha=".length);
    }
  }

  if (opts.tier !== "public" && opts.tier !== "enterprise") {
    console.error("Error: --tier must be 'public' or 'enterprise'.");
    process.exit(1);
  }
  if (!SEMVER_RE.test(opts.version)) {
    console.error(`Error: --version "${opts.version}" must be valid SemVer (e.g., 0.1.0).`);
    process.exit(1);
  }

  if (!opts.outDir) {
    opts.outDir = path.join(REPO_ROOT, "dist", "releases", `${opts.tier}-v${opts.version}`);
  }
  return opts;
}

function copyFile(srcRel, dstRoot, dstRel = srcRel) {
  const src = path.join(REPO_ROOT, srcRel);
  const dst = path.join(dstRoot, dstRel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  // Preserve executable bit if set on source
  const mode = fs.statSync(src).mode;
  if (mode & 0o111) {
    fs.chmodSync(dst, mode);
  }
}

function writeJson(absPath, obj) {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, JSON.stringify(obj, null, 2) + "\n", "utf8");
}

function copySkill(skillName, outDir, pluginRelPaths) {
  const srcSkill = `.agents/skills/${skillName}/SKILL.md`;
  copyFile(srcSkill, outDir, `.agents/skills/${skillName}/SKILL.md`);
  copyFile(srcSkill, outDir, `.claude/skills/${skillName}/SKILL.md`);

  const openaiYaml = `.agents/skills/${skillName}/agents/openai.yaml`;
  if (fs.existsSync(path.join(REPO_ROOT, openaiYaml))) {
    copyFile(openaiYaml, outDir, openaiYaml);
  }

  for (const pluginRel of pluginRelPaths) {
    copyFile(srcSkill, outDir, `${pluginRel}/skills/${skillName}/SKILL.md`);
  }
}

function walkFilesSorted(rootDir, currentDir = rootDir, out = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkFilesSorted(rootDir, full, out);
    } else if (entry.isFile()) {
      out.push(path.relative(rootDir, full).replace(/\\/g, "/"));
    }
  }
  return out;
}

function computeReleaseSha40(outDir, explicitSha) {
  if (explicitSha) {
    if (!SHA40_RE.test(explicitSha) || ZERO_SHA_RE.test(explicitSha)) {
      throw new Error(`Invalid --sha "${explicitSha}": must be a non-zero 40-character lowercase hex string.`);
    }
    return explicitSha;
  }
  const gitRes = spawnSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" });
  const gitSha = (gitRes.stdout || "").trim();
  if (gitRes.status === 0 && SHA40_RE.test(gitSha)) {
    return gitSha;
  }
  // Deterministic 40-char SHA-256 prefix over sorted built files when not in a git repo
  const h = crypto.createHash("sha256");
  for (const relFile of walkFilesSorted(outDir)) {
    if (relFile === ".claude-plugin/marketplace.json" || relFile === "RELEASE-CHECKSUMS.sha256") continue;
    h.update(relFile + "\n");
    h.update(fs.readFileSync(path.join(outDir, relFile)));
  }
  return h.digest("hex").slice(0, 40);
}

function writeChecksums(outDir) {
  const lines = [];
  for (const relFile of walkFilesSorted(outDir)) {
    if (relFile === "RELEASE-CHECKSUMS.sha256") continue;
    const digest = crypto.createHash("sha256").update(fs.readFileSync(path.join(outDir, relFile))).digest("hex");
    lines.push(`${digest}  ${relFile}`);
  }
  fs.writeFileSync(path.join(outDir, "RELEASE-CHECKSUMS.sha256"), lines.join("\n") + "\n", "utf8");
}

function buildPublicRelease(outDir, version) {
  // 1. Copy root AGENTS.md (no CLAUDE.md)
  copyFile("AGENTS.md", outDir);

  // 2. Plugin 1: owasp-pr-security-lite
  writeJson(path.join(outDir, "plugins/owasp-pr-security-lite/.claude-plugin/plugin.json"), {
    name: "owasp-pr-security-lite",
    version,
    description: "MIT open-core OWASP PR security review skill and read-only security-reviewer subagent.",
    author: { name: "Enterprise Agent Suite Engineering" },
    license: "MIT",
  });
  copySkill("owasp-pr-security-review", outDir, ["plugins/owasp-pr-security-lite"]);
  copyFile(
    "plugins/core-engineering/agents/security-reviewer.md",
    outDir,
    "plugins/owasp-pr-security-lite/agents/security-reviewer.md"
  );

  // 3. Plugin 2: predeploy-iac-guardrail-lite
  writeJson(path.join(outDir, "plugins/predeploy-iac-guardrail-lite/.claude-plugin/plugin.json"), {
    name: "predeploy-iac-guardrail-lite",
    version,
    description: "MIT open-core fail-closed PreToolUse IaC guardrail hook and safe Terraform/Kubernetes workflow skill.",
    author: { name: "Enterprise Agent Suite Engineering" },
    license: "MIT",
    hooks: "./hooks/hooks.json",
  });
  copySkill("predeploy-iac-guardrail", outDir, ["plugins/predeploy-iac-guardrail-lite"]);
  copyFile(
    "plugins/core-engineering/hooks/scripts/hook.mjs",
    outDir,
    "plugins/predeploy-iac-guardrail-lite/hooks/scripts/hook.mjs"
  );
  copyFile("templates/policy.json", outDir, "plugins/predeploy-iac-guardrail-lite/templates/policy.json");
  writeJson(path.join(outDir, "plugins/predeploy-iac-guardrail-lite/hooks/hooks.json"), {
    description: "MIT open-core fail-closed IaC PreToolUse guardrail hook",
    hooks: {
      PreToolUse: [
        {
          matcher: "Bash|Edit|Write|apply_patch|mcp__.*",
          hooks: [
            {
              type: "command",
              command: "node ${CLAUDE_PLUGIN_ROOT}/hooks/scripts/hook.mjs --harness=claude",
            },
          ],
        },
      ],
    },
  });

  // 4. Plugin 3: legacy-cartographer-lite
  writeJson(path.join(outDir, "plugins/legacy-cartographer-lite/.claude-plugin/plugin.json"), {
    name: "legacy-cartographer-lite",
    version,
    description: "MIT open-core read-only COBOL/Java/Fortran/DB2 dependency cartography skill and subagent.",
    author: { name: "Enterprise Agent Suite Engineering" },
    license: "MIT",
  });
  copySkill("legacy-dependency-cartographer", outDir, ["plugins/legacy-cartographer-lite"]);
  copyFile(
    "plugins/core-engineering/agents/legacy-cartographer.md",
    outDir,
    "plugins/legacy-cartographer-lite/agents/legacy-cartographer.md"
  );

  // 5. Public Codex CLI config + read-only reviewer/explorer profiles
  copyFile(".codex/agents/reviewer.toml", outDir);
  copyFile(".codex/agents/explorer.toml", outDir);
  fs.mkdirSync(path.join(outDir, ".codex"), { recursive: true });
  fs.writeFileSync(
    path.join(outDir, ".codex", "config.toml"),
    [
      'sandbox_mode = "workspace-write"',
      "",
      "[features]",
      "multi_agent = true",
      "",
      "[agents.explorer]",
      'description = "Read-only codebase discovery and dependency analysis."',
      'config_file = ".codex/agents/explorer.toml"',
      "",
      "[agents.reviewer]",
      'description = "Read-only OWASP security review."',
      'config_file = ".codex/agents/reviewer.toml"',
      "",
    ].join("\n"),
    "utf8"
  );

  return [
    { name: "owasp-pr-security-lite", dir: "plugins/owasp-pr-security-lite" },
    { name: "predeploy-iac-guardrail-lite", dir: "plugins/predeploy-iac-guardrail-lite" },
    { name: "legacy-cartographer-lite", dir: "plugins/legacy-cartographer-lite" },
  ];
}

function buildEnterpriseRelease(outDir, version) {
  // 1. Copy root AGENTS.md & distribution/security docs (no tests/, evals/, docs/partner-ops/)
  copyFile("AGENTS.md", outDir);
  copyFile("docs/security/ENTERPRISE-SECURITY-WHITEPAPER.md", outDir);
  copyFile("docs/security/PROCUREMENT-QUESTIONNAIRE-ANSWERS.md", outDir);
  copyFile("security/aibom.json", outDir);
  copyFile("security/AIBOM.md", outDir);

  // 2. Plugin 1: plugins/core-engineering (enterprise-core-eng)
  const coreManifest = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "plugins/core-engineering/.claude-plugin/plugin.json"), "utf8")
  );
  coreManifest.version = version;
  writeJson(path.join(outDir, "plugins/core-engineering/.claude-plugin/plugin.json"), coreManifest);
  copyFile("plugins/core-engineering/hooks/hooks.json", outDir);
  copyFile("plugins/core-engineering/hooks/scripts/protect-configs.sh", outDir);
  copyFile("plugins/core-engineering/hooks/scripts/verify-tests-on-stop.sh", outDir);
  copyFile("plugins/core-engineering/hooks/scripts/hook.mjs", outDir);
  copyFile("plugins/core-engineering/.mcp.json", outDir);
  copyFile("plugins/core-engineering/agents/security-reviewer.md", outDir);
  copyFile("plugins/core-engineering/agents/incident-explorer.md", outDir);
  copyFile("plugins/core-engineering/agents/legacy-cartographer.md", outDir);

  const allSkills = fs
    .readdirSync(path.join(REPO_ROOT, ".agents/skills"), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const skill of allSkills) {
    copySkill(skill, outDir, ["plugins/core-engineering"]);
  }

  // 3. Plugin 2: plugins/enterprise-security-pack
  writeJson(path.join(outDir, "plugins/enterprise-security-pack/.claude-plugin/plugin.json"), {
    name: "enterprise-security-pack",
    version,
    description:
      "MCP cryptographic schema-hash pinning, OWASP AISVS adversarial probes, CycloneDX AIBOM, and MDM policy templates.",
    author: { name: "Enterprise Agent Suite Engineering" },
    license: "Commercial",
  });
  copySkill("run-adversarial-probes", outDir, ["plugins/enterprise-security-pack"]);
  copySkill("generate-aibom", outDir, ["plugins/enterprise-security-pack"]);
  copyFile("security/mcp-pinning/pin-schemas.mjs", outDir, "plugins/enterprise-security-pack/security/mcp-pinning/pin-schemas.mjs");
  copyFile("security/mcp-pinning/verify-pin.mjs", outDir, "plugins/enterprise-security-pack/security/mcp-pinning/verify-pin.mjs");
  copyFile(
    "security/mcp-pinning/gateway-configs/docker-mcp-gateway.compose.yml",
    outDir,
    "plugins/enterprise-security-pack/security/mcp-pinning/gateway-configs/docker-mcp-gateway.compose.yml"
  );
  copyFile(
    "security/mcp-pinning/gateway-configs/mcp-reverse-proxy.json",
    outDir,
    "plugins/enterprise-security-pack/security/mcp-pinning/gateway-configs/mcp-reverse-proxy.json"
  );
  copyFile("security/adversarial-probes/payloads.json", outDir, "plugins/enterprise-security-pack/security/adversarial-probes/payloads.json");
  copyFile("security/adversarial-probes/run-probes.mjs", outDir, "plugins/enterprise-security-pack/security/adversarial-probes/run-probes.mjs");
  copyFile("enterprise/policies/claude-code/managed-settings.json", outDir);
  copyFile("enterprise/policies/claude-code/managed-mcp.json", outDir);
  copyFile("enterprise/policies/codex-cli/requirements.toml", outDir);
  copyFile("enterprise/policies/telemetry/otel-setup.md", outDir);
  copyFile("scripts/render-client-policies.mjs", outDir);
  copyFile("scripts/generate-aibom.mjs", outDir);

  // 4. Plugin 3: plugins/enterprise-modernization-pack
  writeJson(path.join(outDir, "plugins/enterprise-modernization-pack/.claude-plugin/plugin.json"), {
    name: "enterprise-modernization-pack",
    version,
    description:
      "Verified-slice legacy modernization pack (cartography, PII-redacted golden-master harness, and parallel-run parity comparator).",
    author: { name: "Enterprise Agent Suite Engineering" },
    license: "Commercial",
  });
  for (const modSkill of [
    "legacy-dependency-cartographer",
    "parity-test-harness-builder",
    "sliced-migration-verifier",
    "cobol-java-slice-factory",
  ]) {
    copySkill(modSkill, outDir, ["plugins/enterprise-modernization-pack"]);
  }
  copyFile(
    "plugins/core-engineering/agents/legacy-cartographer.md",
    outDir,
    "plugins/enterprise-modernization-pack/agents/legacy-cartographer.md"
  );
  copyFile(
    "scripts/run-parity-comparator.mjs",
    outDir,
    "plugins/enterprise-modernization-pack/scripts/run-parity-comparator.mjs"
  );
  copyFile(
    "scripts/score-modernization-slices.mjs",
    outDir,
    "plugins/enterprise-modernization-pack/scripts/score-modernization-slices.mjs"
  );

  // 5. Full Codex CLI bundle
  copyFile(".codex/config.toml", outDir);
  copyFile(".codex/hooks.json", outDir);
  copyFile(".codex/agents/explorer.toml", outDir);
  copyFile(".codex/agents/reviewer.toml", outDir);
  copyFile(".codex/agents/modernizer.toml", outDir);
  copyFile("templates/policy.json", outDir);
  copyFile("templates/claude-security-guidance.md", outDir);
  copyFile("templates/codex-mcp-snippet.toml", outDir);
  copyFile("scripts/merge-codex-mcp.mjs", outDir);

  return [
    { name: "enterprise-core-eng", dir: "plugins/core-engineering" },
    { name: "enterprise-security-pack", dir: "plugins/enterprise-security-pack" },
    { name: "enterprise-modernization-pack", dir: "plugins/enterprise-modernization-pack" },
  ];
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const srcMarketplacePath = path.join(
    REPO_ROOT,
    `marketplace-${opts.tier}`,
    ".claude-plugin",
    "marketplace.json"
  );

  if (!fs.existsSync(srcMarketplacePath)) {
    console.error(`Missing marketplace source: ${srcMarketplacePath}`);
    process.exit(1);
  }

  // Clean and recreate target release directory
  fs.rmSync(opts.outDir, { recursive: true, force: true });
  fs.mkdirSync(opts.outDir, { recursive: true });

  const builtPlugins =
    opts.tier === "public"
      ? buildPublicRelease(opts.outDir, opts.version)
      : buildEnterpriseRelease(opts.outDir, opts.version);

  // Load, update SHA pins & version, and verify 1:1 version match with every built plugin.json
  const marketplace = JSON.parse(fs.readFileSync(srcMarketplacePath, "utf8"));
  const releaseSha = computeReleaseSha40(opts.outDir, opts.sha);

  if (marketplace.metadata?.version !== opts.version) {
    throw new Error(
      `Marketplace metadata.version (${marketplace.metadata?.version}) does not match --version (${opts.version}).`
    );
  }

  const pluginEntryMap = new Map((marketplace.plugins || []).map((p) => [p.name, p]));
  for (const built of builtPlugins) {
    const pJsonPath = path.join(opts.outDir, built.dir, ".claude-plugin", "plugin.json");
    const pJson = JSON.parse(fs.readFileSync(pJsonPath, "utf8"));
    const mEntry = pluginEntryMap.get(built.name);

    if (!mEntry) {
      throw new Error(`Built plugin "${built.name}" is missing from marketplace-${opts.tier}/.claude-plugin/marketplace.json.`);
    }
    if (pJson.version !== mEntry.version || pJson.version !== opts.version) {
      throw new Error(
        `Version mismatch for "${built.name}": plugin.json=${pJson.version}, marketplace.json=${mEntry.version}, --version=${opts.version}.`
      );
    }

    // Update 40-char commit SHA pin on object sources in enterprise marketplace
    if (mEntry.source && typeof mEntry.source === "object" && "sha" in mEntry.source) {
      if (ZERO_SHA_RE.test(releaseSha)) {
        throw new Error(`Refusing to publish placeholder all-zero SHA for "${built.name}".`);
      }
      mEntry.source.ref = `v${opts.version}`;
      mEntry.source.sha = releaseSha;
    }
  }

  writeJson(path.join(opts.outDir, ".claude-plugin", "marketplace.json"), marketplace);
  writeChecksums(opts.outDir);

  // Run evals/validate-all.mjs against the built release directory
  const valRes = spawnSync(
    process.execPath,
    [path.join(REPO_ROOT, "evals", "validate-all.mjs"), `--root=${opts.outDir}`],
    { encoding: "utf8" }
  );
  if (valRes.stdout) process.stdout.write(valRes.stdout);
  if (valRes.stderr) process.stderr.write(valRes.stderr);
  if (valRes.status !== 0) {
    console.error(`Release validation FAILED for ${opts.tier} v${opts.version}.`);
    process.exit(1);
  }

  console.log(
    `Release build SUCCEEDED: tier=${opts.tier}, version=${opts.version}, sha=${releaseSha}, plugins=${builtPlugins.length}, dir=${path.relative(REPO_ROOT, opts.outDir)}`
  );
}

try {
  main();
} catch (err) {
  console.error(`Release build failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
