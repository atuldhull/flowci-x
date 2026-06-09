import { z } from "zod";
import type {
  ParsedFailure,
  ExplanationResult,
  StackProfile,
  KbMatch,
} from "../types";
import type { FailureCategory } from "../constants";
import { FAILURE_CATEGORIES } from "../constants";
import { searchKnowledgeBase } from "../ai/knowledge-base";
import { generateJSON, isLlmAvailable } from "../ai/llm";

// ─────────────────────────────────────────────────────────────
// AI Failure Explainer
//
//   logs ─▶ structural parse ─▶ error-window extraction
//        ─▶ RAG retrieval ─▶ (LLM reasoning | rule-based)
//        ─▶ schema-validated result
//
// Works fully offline (rule-based) and upgrades automatically when a
// live LLM provider is configured. Any LLM error falls back to rules.
// ─────────────────────────────────────────────────────────────

const ERROR_MARKERS = [
  /error[: ]/i,
  /\bfailed\b/i,
  /\bfatal\b/i,
  /cannot find module/i,
  /not found/i,
  /traceback/i,
  /exception/i,
  /exit code [1-9]/i,
];

/** Step 1+2: parse logs into a failing step + dense error window. */
export function parseLogs(logs: string): ParsedFailure {
  const lines = logs.split(/\r?\n/);

  // exit code
  let exitCode: number | null = null;
  const exitMatch = logs.match(/exit code (\d+)/i);
  if (exitMatch) exitCode = parseInt(exitMatch[1], 10);

  // failing step — look for a "Run ..." / "> step" / "##[group]" near an error
  let firstErrorIdx = lines.findIndex((l) => ERROR_MARKERS.some((m) => m.test(l)));
  if (firstErrorIdx === -1) firstErrorIdx = Math.max(lines.length - 6, 0);

  let failingStep = "unknown step";
  for (let i = firstErrorIdx; i >= 0; i--) {
    const m = lines[i].match(/^(?:>|\$|Run|##\[group\])\s*(.+)/);
    if (m) {
      failingStep = m[1].trim().slice(0, 120);
      break;
    }
  }

  // error window — a slice around the first error marker (signal reduction)
  const start = Math.max(firstErrorIdx - 2, 0);
  const end = Math.min(firstErrorIdx + 8, lines.length);
  const errorWindow = lines.slice(start, end).join("\n").trim();

  // normalised signature for matching/embedding
  const signature = errorWindow
    .toLowerCase()
    .replace(/[0-9a-f]{7,40}/g, " ") // hashes
    .replace(/\/[^\s]+/g, " ") // paths
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);

  return { failingStep, exitCode, errorWindow, signature };
}

/**
 * Heuristic classification. High-precision literal signals take priority
 * over fuzzy RAG retrieval — "cannot find module" is unambiguous, so it
 * must beat a marginal embedding match. RAG only breaks genuine ties.
 */
function classify(parsed: ParsedFailure, topMatch?: KbMatch): FailureCategory {
  const s = parsed.signature;
  if (/cannot find module|module not found|no matching distribution|could not find a version/.test(s)) return "dependency";
  if (/environment variable|process\.env|missing secret|is not defined/.test(s)) return "env";
  if (/syntaxerror|unexpected token|ts\d{3,4}|cannot find name/.test(s)) return "syntax";
  if (/ebadengine|node version|incompatible|requires node|python-version/.test(s)) return "version";
  if (/assertion|tests? failed|test suite|expected .*received/.test(s)) return "test";
  if (/heap out of memory|exit code 137|\bkilled\b/.test(s)) return "build";
  if (/etimedout|econnrefused|network|registry|resolve host/.test(s)) return "network";
  if (/vercel|output directory|routes-manifest/.test(s)) return "deploy";
  // Ambiguous — defer to retrieval.
  if (topMatch && topMatch.score > 0.3) return topMatch.category;
  return "unknown";
}

function buildPatch(category: FailureCategory, parsed: ParsedFailure): string | null {
  if (category === "dependency") {
    const pkg = parsed.errorWindow.match(/(?:module|resolve|find) ['"]([^'"]+)['"]/i)?.[1];
    if (pkg && !pkg.startsWith(".")) {
      return [
        "--- a/package.json",
        "+++ b/package.json",
        "@@ dependencies @@",
        '   "dependencies": {',
        `+    "${pkg}": "latest",`,
        "   }",
      ].join("\n");
    }
  }
  return null;
}

/** Rule-based explanation — deterministic, no model required. */
function ruleBasedExplanation(
  parsed: ParsedFailure,
  matches: KbMatch[],
  stack?: Partial<StackProfile>,
): ExplanationResult {
  const category = classify(parsed, matches[0]);
  // Prefer the retrieved case whose category agrees with our classification,
  // so the explanation text matches the diagnosed root cause.
  const primary = matches.find((m) => m.category === category) ?? matches[0];
  const confidence = primary
    ? Math.min(0.95, 0.5 + primary.score * 0.5)
    : 0.45;

  const stackCtx = stack?.framework ? ` in your ${stack.framework} project` : "";
  const rootCause = primary
    ? primary.title
    : `A "${category}" failure occurred at: ${parsed.failingStep}`;

  const explanation = primary
    ? `The "${parsed.failingStep}" step failed${stackCtx}. This matches a known "${primary.title}" pattern. ${matches.length} similar case(s) were found in the knowledge base.`
    : `The "${parsed.failingStep}" step failed${stackCtx} with exit code ${parsed.exitCode ?? "non-zero"}. Review the error window for the precise message.`;

  const suggestedFix = primary?.fix ?? "Reproduce the failing command locally to see the full error, then address the reported cause.";

  return {
    category,
    rootCause,
    explanation,
    suggestedFix,
    patch: buildPatch(category, parsed),
    confidence: Number(confidence.toFixed(2)),
    provider: "mock",
    references: matches,
  };
}

// zod schema the LLM must satisfy
const LlmSchema = z.object({
  category: z.enum(FAILURE_CATEGORIES),
  rootCause: z.string().min(3),
  explanation: z.string().min(3),
  suggestedFix: z.string().min(3),
  patch: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1),
});

function buildPrompt(
  parsed: ParsedFailure,
  matches: KbMatch[],
  stack?: Partial<StackProfile>,
  diff?: string,
): { system: string; user: string } {
  const system =
    "You are FlowCI X, an expert CI/CD failure analyst. Given a failing build log window, " +
    "explain the root cause in plain English a beginner can understand and suggest a safe fix. " +
    "Respond ONLY with JSON: {category, rootCause, explanation, suggestedFix, patch, confidence}. " +
    `category must be one of: ${FAILURE_CATEGORIES.join(", ")}. confidence is 0..1.`;

  const refs = matches
    .map((m, i) => `${i + 1}. [${m.category}] ${m.title}: ${m.fix}`)
    .join("\n");

  const user = [
    `STACK: ${stack?.framework ?? "unknown"} (${stack?.language ?? "unknown"}), runtime ${stack?.runtime ?? "unknown"}`,
    `FAILING STEP: ${parsed.failingStep}`,
    `EXIT CODE: ${parsed.exitCode ?? "unknown"}`,
    `ERROR WINDOW:\n${parsed.errorWindow}`,
    diff ? `RECENT DIFF:\n${diff.slice(0, 1500)}` : "",
    refs ? `SIMILAR KNOWN FAILURES:\n${refs}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return { system, user };
}

/** Main entry point. */
export async function explainFailure(params: {
  logs: string;
  stack?: Partial<StackProfile>;
  diff?: string;
}): Promise<ExplanationResult> {
  const parsed = parseLogs(params.logs);
  const matches = await searchKnowledgeBase(parsed.signature, 3);

  if (!isLlmAvailable()) {
    return ruleBasedExplanation(parsed, matches, params.stack);
  }

  try {
    const { system, user } = buildPrompt(parsed, matches, params.stack, params.diff);
    const { text, provider } = await generateJSON(system, user);
    const json = JSON.parse(extractJson(text));
    const valid = LlmSchema.parse(json);
    return {
      category: valid.category,
      rootCause: valid.rootCause,
      explanation: valid.explanation,
      suggestedFix: valid.suggestedFix,
      patch: valid.patch ?? buildPatch(valid.category, parsed),
      confidence: valid.confidence,
      provider,
      references: matches,
    };
  } catch {
    // LLM unreachable or returned invalid JSON — degrade gracefully.
    const fallback = ruleBasedExplanation(parsed, matches, params.stack);
    return { ...fallback, provider: `${fallback.provider} (llm-fallback)` };
  }
}

/** Pull the first {...} JSON object out of a possibly chatty response. */
function extractJson(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) return text.slice(start, end + 1);
  return text;
}
