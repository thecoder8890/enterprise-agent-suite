#!/usr/bin/env node
/**
 * Trigger clarity, overlap, and precision/recall evaluation runner
 * for enterprise-agent-suite (Node.js 18+, zero external dependencies).
 *
 * Outputs:
 *   - evals/reports/latest-eval.json
 *   - evals/reports/latest-eval.md
 *
 * Gates:
 *   - Precision >= 90%
 *   - Recall >= 90%
 *   - Zero ambiguous high-overlap skill pairs (Jaccard >= 0.55 on signature terms)
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const SKILLS_DIR = path.join(REPO_ROOT, ".agents", "skills");
const BENCHMARK_PATH = path.join(REPO_ROOT, "evals", "trigger-benchmark.json");
const REPORTS_DIR = path.join(REPO_ROOT, "evals", "reports");

const STOPWORDS = new Set([
  "a", "an", "and", "any", "are", "as", "at", "be", "before", "by", "can", "do",
  "for", "from", "in", "into", "is", "it", "its", "of", "on", "only", "or", "our",
  "out", "run", "that", "the", "their", "them", "this", "to", "under", "use",
  "using", "via", "when", "with", "within", "without", "all", "new", "one",
  "code", "file", "files", "check", "checks", "test", "tests", "strict",
  "strictly", "workflow", "enforce", "enforcing", "generate", "generating",
  "build", "building", "verify", "verifying", "output", "outputs", "report",
]);

const OVERLAP_THRESHOLD = 0.55;
const TRIGGER_SCORE_THRESHOLD = 0.16;

function tokenize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, " ")
    .split(/\s+/)
    .flatMap((tok) => (tok.includes("-") ? [tok, ...tok.split("-")] : [tok]))
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function parseSkill(skillDirName) {
  const filePath = path.join(SKILLS_DIR, skillDirName, "SKILL.md");
  const raw = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const endIdx = raw.indexOf("\n---", 4);
  const fm = raw.slice(4, endIdx);
  const body = raw.slice(endIdx + 4);

  const nameMatch = fm.match(/^name:\s*(.+)$/m);
  const descMatch = fm.match(/^description:\s*(.+)$/m);
  const name = nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, "") : skillDirName;
  const description = descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, "") : "";

  const nameTokens = new Set(tokenize(name));
  const descTokens = new Set(tokenize(description));
  // Extract headings and backticked identifiers from body as secondary domain terms
  const headingText = [...body.matchAll(/^#{1,3}\s+(.+)$/gm)].map((m) => m[1]).join(" ");
  const codeText = [...body.matchAll(/`([^`]+)`/g)].map((m) => m[1]).join(" ");
  const bodyDomainTokens = new Set(tokenize(`${headingText} ${codeText}`));

  return {
    name,
    description,
    nameTokens,
    descTokens,
    signatureTokens: new Set([...nameTokens, ...descTokens]),
    allTokens: new Set([...nameTokens, ...descTokens, ...bodyDomainTokens]),
  };
}

function jaccard(setA, setB) {
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function computeSkillOverlaps(skills) {
  const pairs = [];
  for (let i = 0; i < skills.length; i += 1) {
    for (let j = i + 1; j < skills.length; j += 1) {
      const sim = jaccard(skills[i].signatureTokens, skills[j].signatureTokens);
      pairs.push({
        skillA: skills[i].name,
        skillB: skills[j].name,
        jaccard: Number(sim.toFixed(4)),
        ambiguous: sim >= OVERLAP_THRESHOLD,
      });
    }
  }
  return pairs.sort((a, b) => b.jaccard - a.jaccard);
}

/**
 * Score how strongly a prompt matches a skill using IDF-weighted lexical overlap,
 * weighting kebab-case folder name tokens highest (Codex CLI hides descriptions on load).
 */
function buildIdf(skills) {
  const df = new Map();
  for (const s of skills) {
    for (const tok of s.allTokens) {
      df.set(tok, (df.get(tok) || 0) + 1);
    }
  }
  const idf = new Map();
  const n = skills.length;
  for (const [tok, count] of df.entries()) {
    idf.set(tok, Math.log((n + 1) / (count + 0.5)) + 0.5);
  }
  return idf;
}

function scorePromptForSkill(promptTokens, skill, idf) {
  if (promptTokens.length === 0) return 0;
  const uniquePrompt = [...new Set(promptTokens)];
  let weightedHits = 0;
  let totalPromptWeight = 0;

  for (const tok of uniquePrompt) {
    const w = idf.get(tok) || 1.0;
    totalPromptWeight += w;
    if (skill.nameTokens.has(tok)) {
      weightedHits += w * 1.6;
    } else if (skill.descTokens.has(tok)) {
      weightedHits += w * 1.15;
    } else if (skill.allTokens.has(tok)) {
      weightedHits += w * 0.65;
    }
  }

  return totalPromptWeight === 0 ? 0 : weightedHits / totalPromptWeight;
}

function formatMarkdownScorecard(report) {
  const lines = [
    "# Trigger & Ambiguity Evaluation Scorecard",
    "",
    `- **Generated**: ${report.generated_at}`,
    `- **Overall Gate**: ${report.passed ? "PASS" : "FAIL"}`,
    `- **Precision**: ${(report.metrics.precision * 100).toFixed(1)}% (target >= ${(report.targets.min_precision * 100).toFixed(0)}%)`,
    `- **Recall**: ${(report.metrics.recall * 100).toFixed(1)}% (target >= ${(report.targets.min_recall * 100).toFixed(0)}%)`,
    `- **F1 Score**: ${(report.metrics.f1 * 100).toFixed(1)}%`,
    `- **Accuracy**: ${(report.metrics.accuracy * 100).toFixed(1)}% (${report.metrics.correct}/${report.metrics.total_cases})`,
    `- **Ambiguous Skill Pairs (Jaccard >= ${OVERLAP_THRESHOLD})**: ${report.ambiguous_pairs.length}`,
    "",
    "## Per-Case Results",
    "",
    "| Case ID | Target Skill | Polarity | Predicted | Score | Top Match | Result |",
    "| :--- | :--- | :--- | :--- | ---: | :--- | :--- |",
  ];

  for (const r of report.case_results) {
    lines.push(
      `| ${r.id} | ${r.skill} | ${r.polarity} | ${r.predicted_trigger ? "TRIGGER" : "NO_TRIGGER"} | ${r.target_score.toFixed(3)} | ${r.top_skill} (${r.top_score.toFixed(3)}) | ${r.correct ? "PASS" : "FAIL"} |`
    );
  }

  lines.push("", "## Top Skill Description Overlaps", "", "| Skill A | Skill B | Jaccard Similarity | Status |", "| :--- | :--- | ---: | :--- |");
  for (const p of report.top_overlaps.slice(0, 8)) {
    lines.push(`| ${p.skillA} | ${p.skillB} | ${p.jaccard.toFixed(4)} | ${p.ambiguous ? "AMBIGUOUS" : "OK"} |`);
  }

  return lines.join("\n") + "\n";
}

function main() {
  const skillNames = fs
    .readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const skills = skillNames.map(parseSkill);
  const skillMap = new Map(skills.map((s) => [s.name, s]));
  const idf = buildIdf(skills);
  const overlaps = computeSkillOverlaps(skills);
  const ambiguousPairs = overlaps.filter((p) => p.ambiguous);

  const benchmark = JSON.parse(fs.readFileSync(BENCHMARK_PATH, "utf8"));
  const minPrecision = benchmark.target_metrics?.min_precision ?? 0.9;
  const minRecall = benchmark.target_metrics?.min_recall ?? 0.9;

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  const caseResults = [];

  for (const c of benchmark.cases) {
    const targetSkill = skillMap.get(c.skill);
    if (!targetSkill) {
      throw new Error(`Benchmark case ${c.id} references unknown skill "${c.skill}".`);
    }

    const promptTokens = tokenize(c.prompt);
    const scores = skills
      .map((s) => ({
        name: s.name,
        score: scorePromptForSkill(promptTokens, s, idf),
      }))
      .sort((a, b) => b.score - a.score);

    const top = scores[0];
    const targetEntry = scores.find((s) => s.name === c.skill);

    // Predict trigger for target skill if it is the top-ranked skill AND clears threshold
    const predictedTrigger =
      top.name === c.skill && targetEntry.score >= TRIGGER_SCORE_THRESHOLD;

    if (c.should_trigger && predictedTrigger) tp += 1;
    else if (!c.should_trigger && predictedTrigger) fp += 1;
    else if (!c.should_trigger && !predictedTrigger) tn += 1;
    else fn += 1;

    caseResults.push({
      id: c.id,
      skill: c.skill,
      polarity: c.polarity,
      should_trigger: c.should_trigger,
      predicted_trigger: predictedTrigger,
      correct: c.should_trigger === predictedTrigger,
      target_score: Number(targetEntry.score.toFixed(4)),
      top_skill: top.name,
      top_score: Number(top.score.toFixed(4)),
      expected_subagent: c.expected_subagent,
      expected_hook_outcome: c.expected_hook_outcome,
    });
  }

  const total = benchmark.cases.length;
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const accuracy = (tp + tn) / total;

  const passed =
    precision >= minPrecision &&
    recall >= minRecall &&
    ambiguousPairs.length === 0;

  const report = {
    schema_version: "1.0.0",
    generated_at: new Date().toISOString(),
    passed,
    targets: {
      min_precision: minPrecision,
      min_recall: minRecall,
      max_overlap_jaccard: OVERLAP_THRESHOLD,
    },
    metrics: {
      total_cases: total,
      correct: tp + tn,
      tp,
      fp,
      tn,
      fn,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      accuracy: Number(accuracy.toFixed(4)),
    },
    ambiguous_pairs: ambiguousPairs,
    top_overlaps: overlaps.slice(0, 10),
    case_results: caseResults,
  };

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(REPORTS_DIR, "latest-eval.json"),
    JSON.stringify(report, null, 2) + "\n",
    "utf8"
  );
  fs.writeFileSync(
    path.join(REPORTS_DIR, "latest-eval.md"),
    formatMarkdownScorecard(report),
    "utf8"
  );

  console.log(
    `Trigger Eval ${passed ? "PASSED" : "FAILED"}: precision=${(precision * 100).toFixed(1)}%, recall=${(recall * 100).toFixed(1)}%, accuracy=${(accuracy * 100).toFixed(1)}% (${tp + tn}/${total}), ambiguous_pairs=${ambiguousPairs.length}`
  );

  if (!passed) {
    process.exit(1);
  }
}

main();
