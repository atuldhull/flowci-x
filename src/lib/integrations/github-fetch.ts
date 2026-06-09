import type { RepoFile } from "../types";

// Real GitHub repository fetcher (no OAuth needed for public repos).
//
// Strategy: raw-first. File presence/content is probed via
// raw.githubusercontent.com, which is NOT subject to the GitHub REST
// API's 60 req/hr unauthenticated limit. The REST API is used only as a
// best-effort enrichment for stars/description/default branch; if it's
// rate-limited we fall back to probing `main`/`master` directly. This
// makes real analysis work even unauthenticated. GITHUB_TOKEN (when set)
// raises limits and enables private repos.

export interface RepoMeta {
  fullName: string;
  owner: string;
  name: string;
  defaultBranch: string;
  description: string | null;
  htmlUrl: string;
  language: string | null;
  stars: number;
  private: boolean;
}

// Files we probe to detect the stack. Content is captured only for the
// few manifests the detector actually parses.
const CANDIDATES = [
  // Node / JS / TS
  "package.json", "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb",
  "tsconfig.json", "next.config.js", "next.config.mjs", "vite.config.ts",
  // Python
  "requirements.txt", "pyproject.toml", "poetry.lock", "Pipfile.lock",
  // Go / Rust
  "go.mod", "go.sum", "go.work", "Cargo.toml",
  // Java / Kotlin
  "pom.xml", "build.gradle", "build.gradle.kts", "settings.gradle",
  // Ruby / PHP
  "Gemfile", "Gemfile.lock", "composer.json", "composer.lock",
  // Containers / generic
  "Dockerfile", "Makefile",
];
// Manifests whose CONTENT we read to sniff the framework.
const CONTENT_FILES = new Set([
  "package.json", "requirements.txt", "pyproject.toml",
  "pom.xml", "build.gradle", "build.gradle.kts", "Gemfile", "composer.json",
]);
// Manifests matched by extension (arbitrary names), e.g. .NET project files.
const EXT_MANIFESTS = /\.(csproj|fsproj|sln)$/;

function ghHeaders(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "FlowCI-X",
  };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

/** Accept "owner/repo", a full URL, or "https://github.com/owner/repo". */
export function parseRepoInput(input: string): { owner: string; repo: string } | null {
  const cleaned = input.trim().replace(/\.git$/, "");
  const url = cleaned.match(/github\.com[/:]([^/]+)\/([^/?#]+)/);
  if (url) return { owner: url[1], repo: url[2] };
  const slug = cleaned.match(/^([\w.-]+)\/([\w.-]+)$/);
  if (slug) return { owner: slug[1], repo: slug[2] };
  return null;
}

async function rawGet(owner: string, repo: string, branch: string, path: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`,
      { cache: "no-store", headers: process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {} },
    );
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

/** List all blob paths in the repo tree (one REST call; [] on failure). */
async function listRepoFiles(owner: string, repo: string, branch: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`,
      { headers: ghHeaders(), cache: "no-store" },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { tree?: { path: string; type: string }[] };
    return (data.tree ?? []).filter((t) => t.type === "blob").map((t) => t.path);
  } catch {
    return [];
  }
}

/** Best-effort REST metadata; returns null if rate-limited/unavailable. */
async function tryRestMeta(owner: string, repo: string): Promise<RepoMeta | "notfound" | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: ghHeaders(), cache: "no-store",
    });
    if (res.status === 404) return "notfound";
    if (!res.ok) return null; // 403 rate limit etc. → fall back to raw
    const d = await res.json();
    return {
      fullName: d.full_name, owner: d.owner.login, name: d.name,
      defaultBranch: d.default_branch ?? "main",
      description: d.description ?? null, htmlUrl: d.html_url,
      language: d.language ?? null, stars: d.stargazers_count ?? 0, private: !!d.private,
    };
  } catch {
    return null;
  }
}

/** Fetch real repo metadata + the files needed for stack detection. */
export async function fetchRepository(
  owner: string,
  repo: string,
): Promise<{ meta: RepoMeta; files: RepoFile[] }> {
  const rest = await tryRestMeta(owner, repo);
  if (rest === "notfound") throw new Error(`Repository ${owner}/${repo} not found (or private without a token).`);

  // Resolve a working branch (REST default, else probe main/master).
  let branch = rest?.defaultBranch ?? "";
  if (!branch) {
    for (const b of ["main", "master"]) {
      const hit = await rawGet(owner, repo, b, "README.md") ?? await rawGet(owner, repo, b, "package.json");
      if (hit !== null) { branch = b; break; }
    }
    if (!branch) branch = "main";
  }

  const meta: RepoMeta = rest ?? {
    fullName: `${owner}/${repo}`, owner, name: repo, defaultBranch: branch,
    description: null, htmlUrl: `https://github.com/${owner}/${repo}`,
    language: null, stars: 0, private: false,
  };

  // Probe candidate files via raw at the ROOT first (fast, no REST rate limit).
  const files: RepoFile[] = [];
  await Promise.all(
    CANDIDATES.map(async (path) => {
      const content = await rawGet(owner, repo, branch, path);
      if (content !== null) {
        files.push(CONTENT_FILES.has(path) ? { path, content } : { path });
      }
    }),
  );

  // Fallback for monorepo / subfolder layouts (e.g. backend/, frontend/, app/):
  // list the repo tree and discover the same manifests anywhere, shallowest first.
  if (files.length === 0) {
    const candidateSet = new Set(CANDIDATES);
    const matched = (await listRepoFiles(owner, repo, branch))
      .filter((p) => {
        const base = p.split("/").pop() ?? "";
        return candidateSet.has(base) || EXT_MANIFESTS.test(base);
      })
      .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
      .slice(0, 15);
    await Promise.all(
      matched.map(async (path) => {
        const base = path.split("/").pop() ?? "";
        if (CONTENT_FILES.has(base)) {
          const content = await rawGet(owner, repo, branch, path);
          files.push({ path, ...(content !== null ? { content } : {}) });
        } else {
          files.push({ path });
        }
      }),
    );
  }

  if (files.length === 0) {
    throw new Error(
      `No recognizable project files found in ${owner}/${repo}. FlowCI X looks for a manifest like ` +
        `package.json, requirements.txt, pyproject.toml, go.mod, Cargo.toml, or a Dockerfile (at the root or in a subfolder).`,
    );
  }

  return { meta, files };
}
