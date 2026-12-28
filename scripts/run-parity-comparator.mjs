#!/usr/bin/env node
/**
 * Parallel-Run Parity Comparator for Verified-Slice Legacy Modernization.
 * Node.js 18+, zero external dependencies.
 *
 * Flags:
 *   --legacy-cmd "<cmd>"          Command executing the legacy implementation (JSON stdin -> JSON stdout)
 *   --modern-cmd "<cmd>"          Command executing the modernized implementation (JSON stdin -> JSON stdout)
 *   --fixtures-dir "<dir>"        Directory containing .json and/or .csv fixture files
 *   --numeric-tolerance <number>  Allowed numeric delta (default: 0 for exact equality)
 *   --max-latency-ms <number>     Optional maximum allowed latency (ms) per case for modern command
 *
 * Exit codes:
 *   0 — 100% behavioral parity across all test cases
 *   2 — One or more output mismatches, runtime errors, or latency violations
 *   1 — Invalid CLI usage
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";

function parseArgs(argv) {
  const opts = {
    legacyCmd: "",
    modernCmd: "",
    fixturesDir: "",
    numericTolerance: 0,
    maxLatencyMs: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--legacy-cmd" && next) {
      opts.legacyCmd = next;
      i += 1;
    } else if (arg.startsWith("--legacy-cmd=")) {
      opts.legacyCmd = arg.slice("--legacy-cmd=".length);
    } else if (arg === "--modern-cmd" && next) {
      opts.modernCmd = next;
      i += 1;
    } else if (arg.startsWith("--modern-cmd=")) {
      opts.modernCmd = arg.slice("--modern-cmd=".length);
    } else if (arg === "--fixtures-dir" && next) {
      opts.fixturesDir = path.resolve(next);
      i += 1;
    } else if (arg.startsWith("--fixtures-dir=")) {
      opts.fixturesDir = path.resolve(arg.slice("--fixtures-dir=".length));
    } else if (arg === "--numeric-tolerance" && next !== undefined) {
      opts.numericTolerance = Number(next);
      i += 1;
    } else if (arg.startsWith("--numeric-tolerance=")) {
      opts.numericTolerance = Number(arg.slice("--numeric-tolerance=".length));
    } else if (arg === "--max-latency-ms" && next !== undefined) {
      opts.maxLatencyMs = Number(next);
      i += 1;
    } else if (arg.startsWith("--max-latency-ms=")) {
      opts.maxLatencyMs = Number(arg.slice("--max-latency-ms=".length));
    }
  }

  if (!opts.legacyCmd || !opts.modernCmd || !opts.fixturesDir) {
    console.error(
      "Usage: node scripts/run-parity-comparator.mjs --legacy-cmd <cmd> --modern-cmd <cmd> --fixtures-dir <dir> [--numeric-tolerance 0] [--max-latency-ms <ms>]"
    );
    process.exit(1);
  }
  if (Number.isNaN(opts.numericTolerance) || opts.numericTolerance < 0) {
    console.error("Invalid --numeric-tolerance: must be a non-negative number.");
    process.exit(1);
  }
  if (!fs.existsSync(opts.fixturesDir)) {
    console.error(`Fixtures directory not found: ${opts.fixturesDir}`);
    process.exit(1);
  }

  return opts;
}

function parseCsvLine(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function coerceCsvValue(raw) {
  if (raw === "") return "";
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

function loadFixtures(fixturesDir) {
  const files = fs
    .readdirSync(fixturesDir)
    .filter((f) => f.endsWith(".json") || f.endsWith(".csv"))
    .sort();

  const cases = [];

  for (const file of files) {
    const fullPath = path.join(fixturesDir, file);
    const raw = fs.readFileSync(fullPath, "utf8");

    if (file.endsWith(".json")) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((item, idx) => {
          const id = item && typeof item === "object" && item.id ? String(item.id) : `${file}#${idx + 1}`;
          const input = item && typeof item === "object" && "input" in item ? item.input : item;
          cases.push({ id, source: file, input });
        });
      } else if (parsed && typeof parsed === "object" && "input" in parsed) {
        cases.push({
          id: parsed.id ? String(parsed.id) : file,
          source: file,
          input: parsed.input,
        });
      } else {
        cases.push({ id: file, source: file, input: parsed });
      }
    } else if (file.endsWith(".csv")) {
      const lines = raw
        .replace(/\r\n/g, "\n")
        .split("\n")
        .filter((l) => l.trim().length > 0);
      if (lines.length < 2) continue;
      const headers = parseCsvLine(lines[0]);
      for (let r = 1; r < lines.length; r += 1) {
        const vals = parseCsvLine(lines[r]);
        const rowObj = {};
        for (let c = 0; c < headers.length; c += 1) {
          rowObj[headers[c]] = coerceCsvValue(vals[c] ?? "");
        }
        const id = rowObj.id ? String(rowObj.id) : `${file}#row-${r}`;
        cases.push({ id, source: file, input: rowObj });
      }
    }
  }

  return cases;
}

function invokeCommand(cmd, inputObj) {
  const start = performance.now();
  const res = spawnSync(cmd, {
    shell: true,
    input: JSON.stringify(inputObj),
    encoding: "utf8",
    timeout: 30000,
  });
  const elapsedMs = Number((performance.now() - start).toFixed(2));

  if (res.error) {
    return { ok: false, error: res.error.message, elapsedMs };
  }
  if (res.status !== 0) {
    return {
      ok: false,
      error: `Non-zero exit ${res.status}: ${(res.stderr || res.stdout || "").trim()}`,
      elapsedMs,
    };
  }

  try {
    const parsed = JSON.parse((res.stdout || "").trim());
    return { ok: true, output: parsed, elapsedMs };
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON stdout: ${err.message} (raw: ${(res.stdout || "").slice(0, 120)})`,
      elapsedMs,
    };
  }
}

function diffValues(legacyVal, modernVal, tolerance, currentPath = "$", diffs = []) {
  if (typeof legacyVal === "number" && typeof modernVal === "number") {
    if (Number.isNaN(legacyVal) && Number.isNaN(modernVal)) return diffs;
    const delta = Math.abs(legacyVal - modernVal);
    if (delta > tolerance) {
      diffs.push({
        path: currentPath,
        legacy: legacyVal,
        modern: modernVal,
        delta: Number(delta.toFixed(10)),
        tolerance,
      });
    }
    return diffs;
  }

  if (
    legacyVal === null ||
    modernVal === null ||
    typeof legacyVal !== "object" ||
    typeof modernVal !== "object"
  ) {
    if (!Object.is(legacyVal, modernVal)) {
      diffs.push({ path: currentPath, legacy: legacyVal, modern: modernVal });
    }
    return diffs;
  }

  if (Array.isArray(legacyVal) !== Array.isArray(modernVal)) {
    diffs.push({ path: currentPath, legacy: legacyVal, modern: modernVal });
    return diffs;
  }

  if (Array.isArray(legacyVal)) {
    const maxLen = Math.max(legacyVal.length, modernVal.length);
    for (let i = 0; i < maxLen; i += 1) {
      diffValues(legacyVal[i], modernVal[i], tolerance, `${currentPath}[${i}]`, diffs);
    }
    return diffs;
  }

  const keys = new Set([...Object.keys(legacyVal), ...Object.keys(modernVal)]);
  for (const key of [...keys].sort()) {
    diffValues(legacyVal[key], modernVal[key], tolerance, `${currentPath}.${key}`, diffs);
  }
  return diffs;
}

function formatMarkdownSummary(report) {
  const lines = [
    "# Parity Comparison Summary",
    "",
    `- **Status**: ${report.passed ? "PASS (100% Parity)" : "FAIL (Divergence Detected)"}`,
    `- **Cases Executed**: ${report.total_cases} (${report.matched_cases} matched, ${report.mismatched_cases} mismatched)`,
    `- **Numeric Tolerance**: ${report.numeric_tolerance}`,
    "",
    "| Case ID | Source | Status | Legacy (ms) | Modern (ms) | Diffs |",
    "| :--- | :--- | :--- | ---: | ---: | :--- |",
  ];

  for (const r of report.results) {
    const diffDesc =
      r.error
        ? r.error
        : r.diffs.length === 0
          ? "None"
          : r.diffs
              .map((d) => `${d.path}: legacy=${JSON.stringify(d.legacy)} vs modern=${JSON.stringify(d.modern)}`)
              .join("; ");
    lines.push(
      `| ${r.id} | ${r.source} | ${r.status} | ${r.legacy_ms} | ${r.modern_ms} | ${diffDesc} |`
    );
  }

  return lines.join("\n");
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const cases = loadFixtures(opts.fixturesDir);

  if (cases.length === 0) {
    console.error(`No .json or .csv fixtures found in ${opts.fixturesDir}`);
    process.exit(2);
  }

  const results = [];
  let matched = 0;

  for (const testCase of cases) {
    const legacyRes = invokeCommand(opts.legacyCmd, testCase.input);
    const modernRes = invokeCommand(opts.modernCmd, testCase.input);

    if (!legacyRes.ok || !modernRes.ok) {
      results.push({
        id: testCase.id,
        source: testCase.source,
        status: "ERROR",
        legacy_ms: legacyRes.elapsedMs,
        modern_ms: modernRes.elapsedMs,
        diffs: [],
        error: [
          !legacyRes.ok ? `legacy: ${legacyRes.error}` : null,
          !modernRes.ok ? `modern: ${modernRes.error}` : null,
        ]
          .filter(Boolean)
          .join(" | "),
      });
      continue;
    }

    const diffs = diffValues(legacyRes.output, modernRes.output, opts.numericTolerance);
    const latencyExceeded =
      opts.maxLatencyMs !== null && modernRes.elapsedMs > opts.maxLatencyMs;

    if (diffs.length === 0 && !latencyExceeded) {
      matched += 1;
      results.push({
        id: testCase.id,
        source: testCase.source,
        status: "MATCH",
        legacy_ms: legacyRes.elapsedMs,
        modern_ms: modernRes.elapsedMs,
        diffs: [],
      });
    } else {
      results.push({
        id: testCase.id,
        source: testCase.source,
        status: latencyExceeded ? "LATENCY_FAIL" : "MISMATCH",
        legacy_ms: legacyRes.elapsedMs,
        modern_ms: modernRes.elapsedMs,
        diffs,
        error: latencyExceeded
          ? `Modern latency ${modernRes.elapsedMs}ms exceeded max ${opts.maxLatencyMs}ms`
          : undefined,
      });
    }
  }

  const report = {
    schema_version: "1.0.0",
    passed: matched === cases.length,
    total_cases: cases.length,
    matched_cases: matched,
    mismatched_cases: cases.length - matched,
    numeric_tolerance: opts.numericTolerance,
    results,
  };

  console.log(formatMarkdownSummary(report));
  console.log("\n```json\n" + JSON.stringify(report, null, 2) + "\n```");

  process.exit(report.passed ? 0 : 2);
}

main();
