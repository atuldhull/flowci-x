import type {
  PipelineGraph,
  FlowNode,
  CompileResult,
  StackProfile,
} from "../types";
import type { NodeType } from "../constants";

// ─────────────────────────────────────────────────────────────
// Pipeline Compiler
//
// Converts a visual React-Flow graph into deterministic, valid
// GitHub Actions YAML.
//
//   1. Validate the graph (single trigger, valid edges, no cycles,
//      sensible dependency rules).
//   2. Topologically sort the job nodes (Kahn's algorithm).
//   3. Emit YAML with correct `needs:` relationships.
//
// We hand-render YAML rather than dumping an object so we keep
// full control (and avoid the YAML 1.1 `on:` -> `true:` trap).
// ─────────────────────────────────────────────────────────────

interface CompileOptions {
  stack?: Partial<StackProfile>;
  workflowName?: string;
}

const DEFAULT_STACK: StackProfile = {
  language: "TypeScript",
  framework: "Next.js",
  packageManager: "npm",
  runtime: "node-20",
  buildCommand: "npm run build",
  installCommand: "npm ci",
  testCommand: "npm test",
  deployTarget: "vercel",
  confidence: 1,
  summary: "",
  signals: [],
  needsLlm: false,
};

function jobIdFor(node: FlowNode): string {
  const base = `${node.data.type}_${node.id}`.replace(/[^a-zA-Z0-9_]/g, "_");
  return base.toLowerCase();
}

// ── Validation + topological sort ────────────────────────────
function topoSort(
  nodes: FlowNode[],
  edges: { source: string; target: string }[],
): { order: string[]; errors: string[] } {
  const errors: string[] = [];
  const ids = new Set(nodes.map((n) => n.id));
  const indegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => {
    indegree.set(n.id, 0);
    adj.set(n.id, []);
  });

  for (const e of edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) {
      errors.push(`Edge references unknown node: ${e.source} -> ${e.target}`);
      continue;
    }
    adj.get(e.source)!.push(e.target);
    indegree.set(e.target, (indegree.get(e.target) ?? 0) + 1);
  }

  const queue = nodes.filter((n) => (indegree.get(n.id) ?? 0) === 0).map((n) => n.id);
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const next of adj.get(id) ?? []) {
      indegree.set(next, (indegree.get(next) ?? 0) - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }

  if (order.length !== nodes.length) {
    errors.push("Pipeline contains a cycle — jobs cannot depend on themselves.");
  }
  return { order, errors };
}

function validate(graph: PipelineGraph): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const triggers = graph.nodes.filter((n) => n.data.type === "trigger");

  if (triggers.length === 0) errors.push("Pipeline must have a Trigger node.");
  if (triggers.length > 1) errors.push("Pipeline must have exactly one Trigger node.");
  if (graph.nodes.length < 2) errors.push("Pipeline needs at least a Trigger and one job node.");

  const deploy = graph.nodes.find((n) => n.data.type === "deploy");
  const hasTest = graph.nodes.some((n) => n.data.type === "test");
  if (deploy && !hasTest) {
    warnings.push("Deploy step has no Test step upstream — consider adding tests before deploying.");
  }
  if (!graph.nodes.some((n) => n.data.type === "setup")) {
    warnings.push("No Setup node found — dependencies may not be installed before Build/Test.");
  }
  return { errors, warnings };
}

// ── Step generation per node type ────────────────────────────
function runtimeSetupSteps(stack: StackProfile): string[] {
  const lines: string[] = ["      - uses: actions/checkout@v4"];
  if (stack.runtime.startsWith("node")) {
    const ver = stack.runtime.split("-")[1] ?? "20";
    lines.push(
      "      - uses: actions/setup-node@v4",
      "        with:",
      `          node-version: "${ver}"`,
      `          cache: "${stack.packageManager === "npm" ? "npm" : stack.packageManager}"`,
    );
  } else if (stack.runtime.startsWith("python")) {
    const ver = stack.runtime.split("-")[1] ?? "3.11";
    lines.push(
      "      - uses: actions/setup-python@v5",
      "        with:",
      `          python-version: "${ver}"`,
    );
  } else if (stack.runtime.startsWith("go")) {
    const ver = stack.runtime.split("-")[1] ?? "1.22";
    lines.push(
      "      - uses: actions/setup-go@v5",
      "        with:",
      `          go-version: "${ver}"`,
    );
  }
  return lines;
}

function stepsFor(node: FlowNode, stack: StackProfile): string[] {
  const type = node.data.type as NodeType;
  const cfg = (node.data.config ?? {}) as Record<string, any>;
  switch (type) {
    case "setup":
      return [
        ...runtimeSetupSteps(stack),
        `      - name: Install dependencies`,
        `        run: ${cfg.command ?? stack.installCommand}`,
      ];
    case "build":
      return [
        ...runtimeSetupSteps(stack),
        `      - name: Build`,
        `        run: ${cfg.command ?? stack.buildCommand}`,
      ];
    case "test":
      return [
        ...runtimeSetupSteps(stack),
        `      - name: Run tests`,
        `        run: ${cfg.command ?? stack.testCommand}`,
      ];
    case "lint": {
      const lintCmd =
        cfg.command ??
        (stack.runtime.startsWith("python")
          ? "ruff check . || flake8 . || true"
          : stack.runtime.startsWith("go")
            ? "go vet ./..."
            : stack.runtime.startsWith("rust")
              ? "cargo clippy"
              : "npm run lint");
      return [
        ...runtimeSetupSteps(stack),
        `      - name: Lint`,
        `        run: ${lintCmd}`,
      ];
    }
    case "security":
      return [
        ...runtimeSetupSteps(stack),
        `      - name: Security audit`,
        `        run: ${cfg.command ?? (stack.runtime.startsWith("node") ? "npm audit --audit-level=high" : "pip-audit || true")}`,
      ];
    case "deploy":
      return [
        `      - name: Deploy to ${cfg.provider ?? stack.deployTarget}`,
        `        run: echo "Deploying to ${cfg.provider ?? stack.deployTarget}"`,
        `        # Configure the provider action + secrets in the Deployment Center`,
      ];
    case "notify":
      return [
        `      - name: Notify`,
        `        run: echo "Pipeline finished — sending ${cfg.channel ?? "status"} notification"`,
      ];
    case "custom":
      return [
        ...runtimeSetupSteps(stack),
        `      - name: ${node.data.label}`,
        `        run: ${cfg.command ?? 'echo "custom step"'}`,
      ];
    default:
      return [`      - run: echo "noop"`];
  }
}

// ── Main entry point ─────────────────────────────────────────
export function compilePipeline(
  graph: PipelineGraph,
  opts: CompileOptions = {},
): CompileResult {
  const stack: StackProfile = { ...DEFAULT_STACK, ...(opts.stack ?? {}) };
  const workflowName = opts.workflowName ?? "FlowCI X Pipeline";

  const { errors: vErrors, warnings } = validate(graph);
  const { order, errors: tErrors } = topoSort(graph.nodes, graph.edges);
  const errors = [...vErrors, ...tErrors];

  const triggerNode = graph.nodes.find((n) => n.data.type === "trigger");
  const jobNodes = graph.nodes.filter((n) => n.data.type !== "trigger");

  // Build predecessor map (excluding the trigger) for `needs:`.
  const preds = new Map<string, string[]>();
  jobNodes.forEach((n) => preds.set(n.id, []));
  for (const e of graph.edges) {
    if (triggerNode && e.source === triggerNode.id) continue;
    if (preds.has(e.target)) preds.get(e.target)!.push(e.source);
  }

  // ── Render YAML ──
  const triggerCfg = (triggerNode?.data.config ?? {}) as Record<string, any>;
  const branch = triggerCfg.branch ?? "main";
  const events: string[] = triggerCfg.events ?? ["push", "pull_request"];

  const lines: string[] = [];
  lines.push(`# Generated by FlowCI X — do not edit by hand.`);
  lines.push(`# Stack: ${stack.framework} (${stack.language}) via ${stack.packageManager}`);
  lines.push(`name: ${workflowName}`);
  lines.push("");
  lines.push("on:");
  if (events.includes("push")) {
    lines.push("  push:");
    lines.push(`    branches: ["${branch}"]`);
  }
  if (events.includes("pull_request")) {
    lines.push("  pull_request:");
    lines.push(`    branches: ["${branch}"]`);
  }
  if (events.includes("manual") || events.includes("workflow_dispatch")) {
    lines.push("  workflow_dispatch: {}");
  }
  lines.push("");
  lines.push("jobs:");

  // Emit jobs in topological order (skipping the trigger).
  const orderedJobNodes = order
    .map((id) => jobNodes.find((n) => n.id === id))
    .filter((n): n is FlowNode => !!n);

  if (orderedJobNodes.length === 0) {
    lines.push("  # (no job nodes — add Setup/Build/Test/Deploy nodes)");
  }

  for (const node of orderedJobNodes) {
    const jobId = jobIdFor(node);
    const need = (preds.get(node.id) ?? [])
      .map((srcId) => jobNodes.find((n) => n.id === srcId))
      .filter((n): n is FlowNode => !!n)
      .map((n) => jobIdFor(n));

    lines.push(`  ${jobId}:`);
    lines.push(`    name: ${node.data.label}`);
    lines.push(`    runs-on: ubuntu-latest`);
    if (need.length === 1) lines.push(`    needs: ${need[0]}`);
    else if (need.length > 1) lines.push(`    needs: [${need.join(", ")}]`);
    lines.push(`    steps:`);
    lines.push(...stepsFor(node, stack));
    lines.push("");
  }

  const yaml = lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";

  return {
    yaml,
    order: orderedJobNodes.map((n) => n.id),
    warnings,
    errors,
    ok: errors.length === 0,
  };
}

// ── Default pipeline factory (used on repo onboarding + seed) ──
export function buildDefaultGraph(stack: Partial<StackProfile> = {}): PipelineGraph {
  const wantsDeploy = stack.deployTarget && stack.deployTarget !== "none";
  const mk = (id: string, type: NodeType, label: string, x: number, y: number): FlowNode => ({
    id,
    type: "flowNode",
    position: { x, y },
    data: { type, label },
  });

  const nodes: FlowNode[] = [
    mk("n_trigger", "trigger", "Trigger", 0, 160),
    mk("n_setup", "setup", "Setup", 220, 160),
    mk("n_lint", "lint", "Lint", 440, 40),
    mk("n_build", "build", "Build", 440, 160),
    mk("n_test", "test", "Test", 660, 160),
  ];
  const edges = [
    { id: "e1", source: "n_trigger", target: "n_setup" },
    { id: "e2", source: "n_setup", target: "n_lint" },
    { id: "e3", source: "n_setup", target: "n_build" },
    { id: "e4", source: "n_build", target: "n_test" },
  ];

  if (wantsDeploy) {
    nodes.push(mk("n_deploy", "deploy", "Deploy", 880, 160));
    nodes.push(mk("n_notify", "notify", "Notify", 1100, 160));
    edges.push({ id: "e5", source: "n_test", target: "n_deploy" });
    edges.push({ id: "e6", source: "n_lint", target: "n_deploy" });
    edges.push({ id: "e7", source: "n_deploy", target: "n_notify" });
  }

  return { nodes, edges };
}
