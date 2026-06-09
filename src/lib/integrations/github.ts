// GitHub integration adapter.
//
// Gated on a token: with GITHUB_TOKEN set, FlowCI X opens a REAL pull request
// that carries a real commit (via the Git Data API: tree → commit → ref);
// without one (the default local/demo mode) it returns a realistic simulated
// PR so the full self-healing loop is demoable offline. Either way FlowCI X
// NEVER merges — the PR is always left for human review. If a live call fails
// it degrades to a simulated PR (with a surfaced warning) so the demo loop is
// never hard-broken.

const GH_API = "https://api.github.com";

export function githubConfigured(): boolean {
  return !!process.env.GITHUB_TOKEN;
}

function ghHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "FlowCI-X",
    "Content-Type": "application/json",
  };
}

/** Thin GitHub REST call that throws a readable error on non-2xx. */
async function ghApi<T>(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`${GH_API}${path}`, {
    method: init?.method ?? "GET",
    headers: ghHeaders(),
    cache: "no-store",
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`GitHub ${init?.method ?? "GET"} ${path} → ${res.status} ${detail.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export interface FileChange {
  path: string; // repo-relative path, e.g. ".github/workflows/flowci.yml"
  content: string;
}

// ── Git Data commit flow: tree → commit → ref ──────────────────
// Pushes one or more file changes onto `branch` (created off `baseBranch`
// if it doesn't exist). Blobs are created server-side from the inline
// `content` of each tree entry. Returns the new commit SHA.
export async function commitChanges(params: {
  repoFullName: string;
  baseBranch: string;
  branch: string;
  files: FileChange[];
  message: string;
}): Promise<{ commitSha: string; branch: string }> {
  const { repoFullName, baseBranch, branch, files, message } = params;
  if (files.length === 0) throw new Error("commitChanges: no files to commit");

  // 1. Tip of the base branch + its tree.
  const baseRef = await ghApi<{ object: { sha: string } }>(
    `/repos/${repoFullName}/git/ref/heads/${baseBranch}`,
  );
  const baseSha = baseRef.object.sha;
  const baseCommit = await ghApi<{ tree: { sha: string } }>(
    `/repos/${repoFullName}/git/commits/${baseSha}`,
  );

  // 2. New tree with our file changes layered on the base tree.
  const tree = await ghApi<{ sha: string }>(`/repos/${repoFullName}/git/trees`, {
    method: "POST",
    body: {
      base_tree: baseCommit.tree.sha,
      tree: files.map((f) => ({
        path: f.path,
        mode: "100644",
        type: "blob",
        content: f.content,
      })),
    },
  });

  // 3. Commit pointing at the new tree, parented to the base tip.
  const commit = await ghApi<{ sha: string }>(`/repos/${repoFullName}/git/commits`, {
    method: "POST",
    body: { message, tree: tree.sha, parents: [baseSha] },
  });

  // 4. Point the (new or existing) branch ref at the commit.
  await upsertRef(repoFullName, branch, commit.sha);

  return { commitSha: commit.sha, branch };
}

/** Create `refs/heads/<branch>`; if it already exists, fast-forward it. */
async function upsertRef(repoFullName: string, branch: string, sha: string): Promise<void> {
  try {
    await ghApi(`/repos/${repoFullName}/git/refs`, {
      method: "POST",
      body: { ref: `refs/heads/${branch}`, sha },
    });
  } catch {
    // Ref likely exists — update it (force, since it's our managed fix branch).
    await ghApi(`/repos/${repoFullName}/git/refs/heads/${branch}`, {
      method: "PATCH",
      body: { sha, force: true },
    });
  }
}

export interface CreatePrParams {
  repoFullName: string; // owner/repo
  branch: string;
  baseBranch?: string;
  title: string;
  body: string;
  files?: FileChange[]; // committed to `branch` before the PR is opened
}

export interface CreatePrResult {
  prNumber: number;
  prUrl: string;
  simulated: boolean;
  commitSha?: string;
  warning?: string;
}

export async function createFixPullRequest(
  params: CreatePrParams,
): Promise<CreatePrResult> {
  const { repoFullName, branch, baseBranch = "main", title, body, files } = params;

  if (!githubConfigured()) {
    return simulatedPr(repoFullName);
  }

  try {
    // Commit the proposed change so the branch actually differs from base.
    let commitSha: string | undefined;
    if (files && files.length > 0) {
      const committed = await commitChanges({ repoFullName, baseBranch, branch, files, message: title });
      commitSha = committed.commitSha;
    }

    try {
      const pr = await ghApi<{ number: number; html_url: string }>(
        `/repos/${repoFullName}/pulls`,
        { method: "POST", body: { title, head: branch, base: baseBranch, body } },
      );
      return { prNumber: pr.number, prUrl: pr.html_url, simulated: false, commitSha };
    } catch (prErr) {
      // GitHub returns 422 when an open PR already exists for this head branch
      // (a re-run). That's recoverable — surface the REAL existing PR rather
      // than fabricating a simulated one.
      const existing = await findOpenPr(repoFullName, branch);
      if (existing) {
        return { prNumber: existing.number, prUrl: existing.html_url, simulated: false, commitSha };
      }
      throw prErr;
    }
  } catch (err) {
    // Graceful fallback: a token/permission/branch hiccup must not break the
    // self-healing loop — return a simulated PR and surface why.
    const sim = simulatedPr(repoFullName);
    return { ...sim, warning: err instanceof Error ? err.message : "GitHub call failed; returned a simulated PR." };
  }
}

/** Find an already-open PR for `branch` (best-effort; null on none/error). */
async function findOpenPr(
  repoFullName: string,
  branch: string,
): Promise<{ number: number; html_url: string } | null> {
  const owner = repoFullName.split("/")[0];
  try {
    const list = await ghApi<{ number: number; html_url: string }[]>(
      `/repos/${repoFullName}/pulls?head=${owner}:${branch}&state=open`,
    );
    return list[0] ?? null;
  } catch {
    return null;
  }
}

function simulatedPr(repoFullName: string): CreatePrResult {
  const prNumber = 100 + Math.floor(Math.random() * 900);
  return {
    prNumber,
    prUrl: `https://github.com/${repoFullName}/pull/${prNumber}`,
    simulated: true,
  };
}
