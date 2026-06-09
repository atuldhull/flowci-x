// Patch validation for the Self-Healing Agent.
//
// Before FlowCI X ever opens a pull request it validates the AI's
// proposed unified diff. The platform NEVER auto-merges — this gate
// just ensures the patch is well-formed, in-scope, and safe to review.

export interface PatchValidation {
  diffSyntaxOk: boolean;  // is it a parseable unified diff?
  applyOk: boolean;       // does it apply against a clean tree (simulated)?
  scopeOk: boolean;       // does it stay within allowed files?
  parseOk: boolean;       // do touched code files still look syntactically plausible?
  touchedFiles: string[];
  warnings: string[];
  ok: boolean;
}

// Files the agent is allowed to touch automatically. Workflow YAML and
// lockfiles require explicit human confirmation (higher blast radius).
const HIGH_RISK = [/\.github\/workflows\//, /package-lock\.json$/, /yarn\.lock$/, /pnpm-lock\.yaml$/];

export function validatePatch(diff: string): PatchValidation {
  const warnings: string[] = [];
  const touchedFiles: string[] = [];

  const hasHeaders = /^---\s+/m.test(diff) && /^\+\+\+\s+/m.test(diff);
  const hasHunk = /^@@.*@@/m.test(diff);
  const diffSyntaxOk = hasHeaders && hasHunk;
  if (!diffSyntaxOk) warnings.push("Diff is missing ---/+++ headers or @@ hunk markers.");

  // Collect touched files from +++ lines
  for (const line of diff.split(/\r?\n/)) {
    const m = line.match(/^\+\+\+\s+b\/(.+)$/);
    if (m) touchedFiles.push(m[1].trim());
  }

  // Scope check
  let scopeOk = true;
  for (const f of touchedFiles) {
    if (HIGH_RISK.some((re) => re.test(f))) {
      scopeOk = false;
      warnings.push(`High-risk file requires human confirmation: ${f}`);
    }
  }

  // Balanced hunks: count +/- lines look sane (no enormous deletions)
  const added = (diff.match(/^\+/gm) ?? []).length;
  const removed = (diff.match(/^-/gm) ?? []).length;
  if (removed > added + 50) {
    warnings.push("Patch deletes far more than it adds — review carefully.");
  }

  // Simulated apply: we don't have the working tree here, so we treat a
  // syntactically valid, in-scope, balanced diff as apply-able. The real
  // GitHub flow runs `git apply --check` before committing.
  const applyOk = diffSyntaxOk;

  // Lightweight parse plausibility for common code files
  let parseOk = true;
  if (touchedFiles.some((f) => /\.(ts|tsx|js|jsx|json)$/.test(f))) {
    const braces = balance(diff, "{", "}");
    const parens = balance(diff, "(", ")");
    if (braces < -1 || parens < -1) {
      parseOk = false;
      warnings.push("Patch may leave unbalanced brackets — manual review needed.");
    }
  }

  const ok = diffSyntaxOk && applyOk && scopeOk && parseOk;
  return { diffSyntaxOk, applyOk, scopeOk, parseOk, touchedFiles, warnings, ok };
}

function balance(text: string, open: string, close: string): number {
  let n = 0;
  for (const ch of text) {
    if (ch === open) n++;
    else if (ch === close) n--;
  }
  return n;
}
