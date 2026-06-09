import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { safeParse } from "./utils";
import type { StackProfile } from "./types";
import { mapActionsStatus } from "./integrations/github-actions";

// Server-side data access used by both server components and API routes.

export async function getProjects() {
  const repos = await prisma.repository.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 10 },
      deployments: { orderBy: { updatedAt: "desc" }, take: 1 },
      _count: { select: { runs: true } },
    },
  });

  return repos.map((r) => {
    const runs = r.runs;
    const total = runs.length || 1;
    const success = runs.filter((x) => x.status === "success").length;
    return {
      id: r.id,
      fullName: r.fullName,
      name: r.name,
      description: r.description,
      language: r.language,
      framework: r.framework,
      stars: r.stars,
      htmlUrl: r.htmlUrl,
      stack: safeParse<StackProfile | null>(r.stackProfile, null),
      lastRun: runs[0] ?? null,
      successRate: Math.round((success / total) * 100),
      totalRuns: r._count.runs,
      deployment: r.deployments[0] ?? null,
      updatedAt: r.updatedAt,
    };
  });
}

export async function getProjectDetail(id: string) {
  const repo = await prisma.repository.findUnique({
    where: { id },
    include: {
      pipelines: { include: { nodes: true }, orderBy: { createdAt: "desc" } },
      runs: {
        orderBy: { startedAt: "desc" },
        take: 20,
        include: { explanations: true },
      },
      deployments: { orderBy: { updatedAt: "desc" } },
    },
  });
  if (!repo) return null;
  return {
    ...repo,
    stack: safeParse<StackProfile | null>(repo.stackProfile, null),
  };
}

export async function getRunDetail(id: string) {
  return prisma.run.findUnique({
    where: { id },
    include: {
      steps: { orderBy: { orderIndex: "asc" } },
      explanations: { include: { fixPr: true } },
      repository: true,
      deployments: true,
    },
  });
}

export async function getDashboardStats() {
  const [repoCount, runCount, deployCount, runs, explanations] = await Promise.all([
    prisma.repository.count(),
    prisma.run.count(),
    prisma.deployment.count({ where: { status: "live" } }),
    prisma.run.findMany({ orderBy: { startedAt: "desc" }, take: 200 }),
    prisma.explanation.findMany(),
  ]);

  const success = runs.filter((r) => r.status === "success").length;
  const failed = runs.filter((r) => ["failed", "fix_proposed", "explained"].includes(r.status)).length;
  const successRate = runs.length ? Math.round((success / runs.length) * 100) : 0;
  const avgDuration = runs.length
    ? Math.round(runs.reduce((s, r) => s + (r.durationMs ?? 0), 0) / runs.length)
    : 0;

  // last 14-day timeline
  const byDay = new Map<string, { date: string; success: number; failed: number }>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = d.toISOString().slice(5, 10); // MM-DD
    byDay.set(key, { date: key, success: 0, failed: 0 });
  }
  for (const r of runs) {
    const key = new Date(r.startedAt).toISOString().slice(5, 10);
    const bucket = byDay.get(key);
    if (bucket) {
      if (r.status === "success") bucket.success++;
      else bucket.failed++;
    }
  }

  // failure categories
  const catMap = new Map<string, number>();
  for (const e of explanations) catMap.set(e.category, (catMap.get(e.category) ?? 0) + 1);

  return {
    repoCount,
    runCount,
    deployCount,
    successRate,
    failed,
    avgDuration,
    timeline: Array.from(byDay.values()),
    categories: Array.from(catMap.entries()).map(([name, value]) => ({ name, value })),
  };
}

export async function getRecentRuns(take = 12) {
  return prisma.run.findMany({
    orderBy: { startedAt: "desc" },
    take,
    include: { repository: true },
  });
}

export async function getFixPrs() {
  return prisma.fixPr.findMany({
    orderBy: { updatedAt: "desc" },
    include: { explanation: { include: { run: { include: { repository: true } } } } },
  });
}

export async function getDeployments() {
  return prisma.deployment.findMany({
    orderBy: { updatedAt: "desc" },
    include: { repository: true },
  });
}

/**
 * Ingest a GitHub Actions `workflow_run` webhook event into a Run row.
 * Dedups on the GitHub workflow_run id so repeated deliveries (queued →
 * in_progress → completed) of the SAME run update one row, while distinct
 * runs that happen to share a commit SHA (different workflow files, or
 * push vs pull_request) stay separate. Returns { ok:false } if the repo
 * isn't connected here.
 */
export async function ingestWorkflowRun(event: {
  repoFullName: string;
  run: {
    githubRunId: string;
    headSha: string;
    headBranch: string;
    status: string;
    conclusion: string | null;
    event: string;
    name: string | null;
  };
}): Promise<{ ok: boolean; runId?: string; created?: boolean }> {
  const repo = await prisma.repository.findFirst({ where: { fullName: event.repoFullName } });
  if (!repo) return { ok: false };

  const runStatus = mapActionsStatus(event.run.status, event.run.conclusion);
  const completed = event.run.status === "completed";
  const trigger =
    event.run.event === "pull_request" ? "pull_request"
      : event.run.event === "schedule" ? "schedule"
      : event.run.event === "push" ? "push"
      : "manual";

  const existing = await prisma.run.findUnique({ where: { githubRunId: event.run.githubRunId } });
  if (existing) {
    const updated = await prisma.run.update({
      where: { id: existing.id },
      data: { status: runStatus, finishedAt: completed ? new Date() : existing.finishedAt },
    });
    return { ok: true, runId: updated.id, created: false };
  }

  const created = await createRunWithNumber(repo.id, {
    githubRunId: event.run.githubRunId,
    status: runStatus,
    trigger,
    commitSha: event.run.headSha,
    commitMessage: event.run.name ?? "GitHub Actions run",
    branch: event.run.headBranch,
    finishedAt: completed ? new Date() : null,
  });
  return { ok: true, runId: created.id, created: true };
}

/**
 * Create a Run with the next per-repo `number`, retrying on the
 * (repositoryId, number) unique constraint so concurrent inserts don't
 * collide on a display number. Pass run fields EXCEPT repositoryId/number.
 */
export async function createRunWithNumber(
  repositoryId: string,
  data: Omit<Prisma.RunUncheckedCreateInput, "repositoryId" | "number">,
) {
  for (let attempt = 0; ; attempt++) {
    const last = await prisma.run.findFirst({
      where: { repositoryId },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    try {
      return await prisma.run.create({
        data: { ...data, repositoryId, number: (last?.number ?? 0) + 1 },
      });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002" && attempt < 5) continue;
      throw e;
    }
  }
}
