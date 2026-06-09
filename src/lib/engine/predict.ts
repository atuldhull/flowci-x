import type { RiskAssessment, RiskFactor, StackProfile } from "../types";

// ─────────────────────────────────────────────────────────────
// Predictive Failure Analysis
//
// A transparent, explainable risk model (not a black box). It scores
// the probability that the *next* run fails, from historical signals
// plus properties of the pending change. Every factor is surfaced so
// the user understands the score — and gets concrete preventive
// recommendations.
//
// This is intentionally a weighted heuristic so it runs instantly and
// offline; the same factor interface can later feed a trained model.
// ─────────────────────────────────────────────────────────────

export interface PredictInput {
  recentStatuses: string[]; // most-recent-first run statuses
  changedFiles?: number;
  touchesLockfile?: boolean;
  touchesConfig?: boolean; // workflow/dockerfile/config changes
  hasTests: boolean;
  hasLint: boolean;
  stack?: Partial<StackProfile>;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function predictRisk(input: PredictInput): RiskAssessment {
  const factors: RiskFactor[] = [];
  let score = 0.08; // base rate

  // Recent failure rate (strongest signal)
  const recent = input.recentStatuses.slice(0, 6);
  const failures = recent.filter((s) => s === "failed").length;
  if (recent.length > 0) {
    const rate = failures / recent.length;
    const w = rate * 0.45;
    if (w > 0.01) {
      score += w;
      factors.push({
        label: "Recent failure rate",
        weight: w,
        detail: `${failures}/${recent.length} of the latest runs failed.`,
      });
    }
    // streak of consecutive failures
    let streak = 0;
    for (const s of recent) {
      if (s === "failed") streak++;
      else break;
    }
    if (streak >= 2) {
      const w2 = Math.min(0.2, streak * 0.07);
      score += w2;
      factors.push({
        label: "Consecutive failures",
        weight: w2,
        detail: `${streak} runs failed in a row — likely an unresolved issue.`,
      });
    }
  }

  // Large changesets
  if (input.changedFiles != null) {
    if (input.changedFiles > 40) {
      score += 0.18;
      factors.push({ label: "Very large changeset", weight: 0.18, detail: `${input.changedFiles} files changed.` });
    } else if (input.changedFiles > 15) {
      score += 0.1;
      factors.push({ label: "Large changeset", weight: 0.1, detail: `${input.changedFiles} files changed.` });
    }
  }

  // Risky file categories
  if (input.touchesLockfile) {
    score += 0.12;
    factors.push({ label: "Dependency lockfile changed", weight: 0.12, detail: "Dependency changes commonly break installs/builds." });
  }
  if (input.touchesConfig) {
    score += 0.1;
    factors.push({ label: "Build/CI config changed", weight: 0.1, detail: "Workflow/Dockerfile/config edits are high-risk." });
  }

  // Safety nets reduce risk
  if (input.hasTests) {
    score -= 0.08;
    factors.push({ label: "Test stage present", weight: -0.08, detail: "Tests catch regressions before deploy." });
  } else {
    score += 0.1;
    factors.push({ label: "No test stage", weight: 0.1, detail: "Add a Test node to catch failures earlier." });
  }
  if (input.hasLint) {
    score -= 0.04;
    factors.push({ label: "Lint stage present", weight: -0.04, detail: "Linting prevents many syntax-level failures." });
  }

  // Low stack-detection confidence is itself a risk
  if (input.stack?.confidence != null && input.stack.confidence < 0.7) {
    score += 0.08;
    factors.push({ label: "Uncertain stack detection", weight: 0.08, detail: "Pipeline may not match the real stack — verify it." });
  }

  score = clamp01(score);
  const level: RiskAssessment["level"] = score >= 0.6 ? "high" : score >= 0.3 ? "medium" : "low";

  const recommendations: string[] = [];
  if (!input.hasTests) recommendations.push("Add a Test node before Deploy to catch regressions.");
  if (input.touchesLockfile) recommendations.push("Run a clean install locally and verify the lockfile is committed.");
  if (failures >= 2) recommendations.push("Investigate the recurring failure before pushing again.");
  if (input.changedFiles && input.changedFiles > 40) recommendations.push("Split this change into smaller, reviewable PRs.");
  if (level === "low" && recommendations.length === 0) recommendations.push("Looks safe — proceed with the run.");

  return {
    score: Number(score.toFixed(2)),
    level,
    factors: factors.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)),
    recommendations,
  };
}
