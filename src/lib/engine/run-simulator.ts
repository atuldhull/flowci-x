import type { NodeType } from "../constants";

// ─────────────────────────────────────────────────────────────
// Run Simulator
//
// Drives a realistic pipeline execution locally so the "Live Execution
// Engine" is actually live — no GitHub runner required. A run is created
// with queued steps, then advanced one tick at a time (stateless: the
// outcome is encoded in each step's pre-seeded logs, so the /advance
// endpoint needs no server-side session).
// ─────────────────────────────────────────────────────────────

// Logical execution order for step types.
const STEP_ORDER: NodeType[] = [
  "setup", "lint", "security", "build", "test", "deploy", "notify",
];

export interface PlanStep {
  nodeKey: string;
  type: NodeType;
  label: string;
}

export function orderSteps(
  nodes: { nodeKey: string; type: string; label: string }[],
): PlanStep[] {
  return nodes
    .filter((n) => n.type !== "trigger")
    .map((n) => ({ nodeKey: n.nodeKey, type: n.type as NodeType, label: n.label }))
    .sort((a, b) => STEP_ORDER.indexOf(a.type) - STEP_ORDER.indexOf(b.type));
}

export function successLog(label: string, framework: string): string {
  return `> ${framework} :: ${label}
Running ${label.toLowerCase()} step...
 ✓ ${label} completed successfully
Process completed with exit code 0`;
}

// A small library of realistic failures keyed by the step that breaks.
export function failureLog(type: NodeType, framework: string): string {
  switch (type) {
    case "test":
      return `> jest --ci
 PASS  src/lib/utils.test.ts
 FAIL  src/components/AiPanel.test.tsx
  ● Test suite failed to run

    Cannot find module '@testing-library/react' from 'src/components/AiPanel.test.tsx'

Test Suites: 1 failed, 1 passed, 2 total
Process completed with exit code 1`;
    case "build":
      return `> ${framework} build
Creating an optimized production build ...
Module not found: Error: Can't resolve './components/Missing' in '/app/src'
Process completed with exit code 1`;
    case "lint":
      return `> eslint .
/app/src/index.ts
  12:7  error  'unusedVar' is assigned a value but never used  no-unused-vars
✖ 1 problem (1 error, 0 warnings)
Process completed with exit code 1`;
    case "security":
      return `> npm audit --audit-level=high
# npm audit report
lodash  <4.17.21  Severity: high  Prototype Pollution
Process completed with exit code 1`;
    case "deploy":
      return `> deploy
Error: Environment variable DATABASE_URL is required for deployment
Process completed with exit code 1`;
    default:
      return `> ${type}
Error: step failed
Process completed with exit code 1`;
  }
}

/** Pick which step fails for a failing run (prefer test, else build, else last). */
export function pickFailingStep(steps: PlanStep[]): number {
  const test = steps.findIndex((s) => s.type === "test");
  if (test !== -1) return test;
  const build = steps.findIndex((s) => s.type === "build");
  if (build !== -1) return build;
  return Math.max(steps.length - 1, 0);
}

export const SIM_COMMIT_MESSAGES = [
  "feat: add AI explanation panel",
  "refactor: extract pipeline compiler",
  "fix: handle empty stack profile",
  "chore: bump dependencies",
  "feat: wire deployment center",
];
