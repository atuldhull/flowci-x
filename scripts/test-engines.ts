/**
 * Standalone smoke test for FlowCI X core engines.
 * Runs with zero DB/network:  npm run test:engines
 *
 * Exercises the deterministic algorithms that power the platform:
 * stack detection, pipeline compilation (topo sort + YAML), the local
 * RAG embedding, predictive risk, and patch validation.
 */
import { detectStack } from "../src/lib/engine/stack-detector";
import { compilePipeline, buildDefaultGraph } from "../src/lib/engine/pipeline-compiler";
import { predictRisk } from "../src/lib/engine/predict";
import { validatePatch } from "../src/lib/engine/patch-validator";
import { embed, cosineSimilarity } from "../src/lib/ai/embeddings";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    console.log(`  ❌ ${name}`);
  }
}

console.log("\n── 1. Stack Detection ──");
const nextStack = detectStack([
  { path: "package.json", content: JSON.stringify({ dependencies: { next: "15.1.3", react: "19" }, scripts: { build: "next build", test: "jest" } }) },
  { path: "tsconfig.json", content: "{}" },
  { path: "pnpm-lock.yaml" },
]);
console.log(`  → ${nextStack.framework} / ${nextStack.language} / ${nextStack.packageManager} (conf ${nextStack.confidence})`);
check("detects Next.js", nextStack.framework === "Next.js");
check("detects TypeScript", nextStack.language === "TypeScript");
check("detects pnpm", nextStack.packageManager === "pnpm");
check("targets vercel", nextStack.deployTarget === "vercel");

const pyStack = detectStack([{ path: "requirements.txt", content: "fastapi==0.110\nuvicorn" }]);
console.log(`  → ${pyStack.framework} / ${pyStack.language} (conf ${pyStack.confidence})`);
check("detects FastAPI", pyStack.framework === "FastAPI");

const unknown = detectStack([{ path: "README.md" }]);
check("flags unknown for LLM", unknown.needsLlm === true);

console.log("\n── 2. Pipeline Compiler ──");
const graph = buildDefaultGraph(nextStack);
const compiled = compilePipeline(graph, { stack: nextStack, workflowName: "Demo CI" });
console.log(compiled.yaml.split("\n").slice(0, 10).map((l) => "    " + l).join("\n") + "\n    ...");
check("compiles without errors", compiled.ok);
check("emits GitHub Actions on:", compiled.yaml.includes("on:") && compiled.yaml.includes("jobs:"));
check("topological order produced", compiled.order.length === graph.nodes.length - 1);
check("setup job appears before build", compiled.yaml.indexOf("Setup") < compiled.yaml.indexOf("Build"));

// cycle detection
const cyclic = {
  nodes: [
    { id: "t", position: { x: 0, y: 0 }, data: { type: "trigger" as const, label: "T" } },
    { id: "a", position: { x: 0, y: 0 }, data: { type: "build" as const, label: "A" } },
    { id: "b", position: { x: 0, y: 0 }, data: { type: "test" as const, label: "B" } },
  ],
  edges: [
    { id: "1", source: "a", target: "b" },
    { id: "2", source: "b", target: "a" },
  ],
};
const cyclicResult = compilePipeline(cyclic);
check("detects cycles", !cyclicResult.ok && cyclicResult.errors.some((e) => e.includes("cycle")));

console.log("\n── 3. RAG Embedding ──");
const a = embed("Cannot find module react module not found npm install");
const b = embed("Module not found: cannot resolve dependency, run npm install");
const c = embed("python pytest assertion failed expected received");
console.log(`  → sim(related)=${cosineSimilarity(a, b).toFixed(3)}  sim(unrelated)=${cosineSimilarity(a, c).toFixed(3)}`);
check("related texts score higher than unrelated", cosineSimilarity(a, b) > cosineSimilarity(a, c));

console.log("\n── 4. Predictive Risk ──");
const risk = predictRisk({
  recentStatuses: ["failed", "failed", "success"],
  changedFiles: 60,
  touchesLockfile: true,
  hasTests: false,
  hasLint: false,
});
console.log(`  → score=${risk.score} level=${risk.level} factors=${risk.factors.length}`);
check("high-risk scenario scores high", risk.level === "high");
check("produces recommendations", risk.recommendations.length > 0);

const safe = predictRisk({ recentStatuses: ["success", "success", "success"], hasTests: true, hasLint: true });
check("safe scenario scores low", safe.level === "low");

console.log("\n── 5. Patch Validation ──");
const goodPatch = "--- a/package.json\n+++ b/package.json\n@@ -1,3 +1,4 @@\n   \"dependencies\": {\n+    \"react\": \"^19\"\n   }";
const v = validatePatch(goodPatch);
check("accepts a well-formed patch", v.ok);
const riskyPatch = "--- a/.github/workflows/ci.yml\n+++ b/.github/workflows/ci.yml\n@@ -1 +1 @@\n-old\n+new";
const rv = validatePatch(riskyPatch);
check("flags high-risk workflow edits", !rv.scopeOk);

console.log(`\n──────────────────────────────\n  ${passed} passed, ${failed} failed\n──────────────────────────────\n`);
process.exit(failed > 0 ? 1 : 0);
