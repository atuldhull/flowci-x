import type { FailureCategory } from "../constants";

// Curated failure knowledge base. Each entry is embedded at seed time
// and retrieved via cosine similarity during failure explanation (RAG).
// `source: "learned"` entries get appended over time from confirmed fixes.

export interface KbEntry {
  category: FailureCategory;
  title: string;
  signature: string; // dense text used for matching
  symptom: string;
  rootCause: string;
  fix: string;
  language?: string;
  framework?: string;
}

export const CURATED_KB: KbEntry[] = [
  {
    category: "dependency",
    title: "Missing npm dependency",
    signature: "cannot find module error module not found npm install missing package node",
    symptom: "Error: Cannot find module 'X' / Module not found: Can't resolve 'X'",
    rootCause:
      "A package is imported in the code but is not listed in package.json (or was never installed).",
    fix: "Add the package to dependencies and reinstall: `npm install X`. Commit the updated package.json and lock file.",
    language: "JavaScript",
  },
  {
    category: "version",
    title: "Node version mismatch",
    signature:
      "engine node version unsupported requires node the engine is incompatible nvm package engines",
    symptom: "npm warn EBADENGINE / error: The engine \"node\" is incompatible with this module.",
    rootCause:
      "The CI runner uses a Node version that does not satisfy the `engines` field or a dependency's requirement.",
    fix: "Pin the Node version in the workflow (actions/setup-node node-version) to match `engines.node` in package.json.",
    language: "JavaScript",
  },
  {
    category: "env",
    title: "Missing environment variable",
    signature:
      "environment variable undefined process env is not defined missing secret env var required config",
    symptom: "Error: Environment variable X is required / process.env.X is undefined at build time.",
    rootCause:
      "A required environment variable / secret is not configured in the CI or deployment environment.",
    fix: "Add the variable in the Deployment Center (or GitHub repo secrets) and reference it in the workflow `env:` block. Never hardcode secrets.",
  },
  {
    category: "syntax",
    title: "TypeScript / syntax error",
    signature:
      "syntaxerror unexpected token typescript ts error type cannot compile tsc parsing failed",
    symptom: "SyntaxError: Unexpected token / TS2304: Cannot find name / tsc compilation failed.",
    rootCause: "Invalid syntax or a type error is breaking the build/compile step.",
    fix: "Run the compiler locally (`tsc --noEmit`) to reproduce, fix the reported line, and re-run. Enable lint in the pipeline to catch this earlier.",
    language: "TypeScript",
  },
  {
    category: "test",
    title: "Failing unit test",
    signature: "test failed assertion expected received jest vitest pytest tests failing suite",
    symptom: "X tests failed. Expected Y, received Z. Process completed with exit code 1.",
    rootCause: "Code change broke an assertion, or a test is flaky / environment-dependent.",
    fix: "Reproduce locally with the same command, fix the assertion or the code under test. For flaky tests, isolate timing/network dependencies.",
  },
  {
    category: "dependency",
    title: "Python dependency resolution error",
    signature:
      "pip could not find a version no matching distribution requirements.txt resolutionimpossible python dependency conflict",
    symptom: "ERROR: Could not find a version that satisfies the requirement / ResolutionImpossible.",
    rootCause: "Conflicting or unavailable package versions in requirements.txt for the runner's Python version.",
    fix: "Pin compatible versions, align the Python version in setup-python, and regenerate the lock file.",
    language: "Python",
  },
  {
    category: "build",
    title: "Out-of-memory during build",
    signature:
      "javascript heap out of memory fatal allocation failed killed exit code 137 oom build memory",
    symptom: "FATAL ERROR: Reached heap limit / Killed / exit code 137 during build.",
    rootCause: "The build exceeded the runner's memory (large bundles, source maps, or memory leaks).",
    fix: "Raise the Node heap (`NODE_OPTIONS=--max-old-space-size=4096`), disable source maps in prod, or split the build.",
  },
  {
    category: "deploy",
    title: "Vercel build constraint / output not found",
    signature:
      "vercel build failed no output directory not found framework preset routes-manifest deployment error",
    symptom: "Error: No Output Directory named 'X' found / routes-manifest.json missing on Vercel.",
    rootCause: "Vercel's expected output directory or framework preset does not match the build output.",
    fix: "Set the correct framework preset / output directory in Vercel project settings, and ensure the build command produces it.",
    framework: "Next.js",
  },
  {
    category: "network",
    title: "Network / registry timeout",
    signature: "etimedout econnrefused network timeout registry fetch failed could not resolve host dns",
    symptom: "npm ERR! network ETIMEDOUT / could not resolve host / registry fetch failed.",
    rootCause: "Transient network failure reaching a package registry or external service during CI.",
    fix: "Retry the job; add caching and a retry step. If persistent, check registry status or proxy configuration.",
  },
  {
    category: "build",
    title: "Lockfile out of sync",
    signature:
      "npm ci can only install with existing package-lock lockfile out of sync frozen lockfile mismatch",
    symptom: "npm ci error: lockfile is out of sync / `--frozen-lockfile` failed.",
    rootCause: "package.json changed but the lock file was not regenerated/committed.",
    fix: "Run `npm install` locally to update the lock file and commit it, or use `npm install` instead of `npm ci` in CI.",
    language: "JavaScript",
  },
];
