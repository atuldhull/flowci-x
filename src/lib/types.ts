import type { NodeType, FailureCategory } from "./constants";

// ── Repository / stack detection ─────────────────────────────
export interface RepoFile {
  path: string;          // e.g. "package.json" or "src/index.ts"
  content?: string;      // optional content for manifest files
}

export interface StackProfile {
  language: string;          // JavaScript | TypeScript | Python | Go | ...
  framework: string;         // Next.js | React | FastAPI | Express | ...
  packageManager: string;    // npm | yarn | pnpm | pip | poetry | go | ...
  runtime: string;           // node-20 | python-3.11 | go-1.22 | ...
  buildCommand: string;
  installCommand: string;
  testCommand: string;
  deployTarget: string;      // vercel | railway | render | docker
  confidence: number;        // 0..1
  summary: string;           // human architecture summary
  signals: string[];         // which files/heuristics fired
  needsLlm: boolean;         // true when deterministic detection was low-confidence
}

// ── Visual pipeline graph (React Flow compatible) ────────────
export interface FlowNodeData {
  type: NodeType;
  label: string;
  config?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FlowNode {
  id: string;
  type?: string;                 // React Flow node renderer key
  position: { x: number; y: number };
  data: FlowNodeData;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
}

export interface PipelineGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface CompileResult {
  yaml: string;
  order: string[];               // topologically sorted node ids
  warnings: string[];
  errors: string[];
  ok: boolean;
}

// ── Failure explanation ──────────────────────────────────────
export interface ParsedFailure {
  failingStep: string;
  exitCode: number | null;
  errorWindow: string;           // the trimmed, signal-dense slice of logs
  signature: string;             // normalised error signature
}

export interface KbMatch {
  id: string;
  title: string;
  category: FailureCategory;
  score: number;
  fix: string;
}

export interface ExplanationResult {
  category: FailureCategory;
  rootCause: string;
  explanation: string;
  suggestedFix: string;
  patch: string | null;
  confidence: number;
  provider: string;
  references: KbMatch[];
}

// ── Predictive risk ──────────────────────────────────────────
export interface RiskFactor {
  label: string;
  weight: number;       // contribution to the score
  detail: string;
}

export interface RiskAssessment {
  score: number;        // 0..1 probability of failure
  level: "low" | "medium" | "high";
  factors: RiskFactor[];
  recommendations: string[];
}
