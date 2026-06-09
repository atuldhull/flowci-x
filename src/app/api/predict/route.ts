import { NextResponse } from "next/server";
import { z } from "zod";
import { predictRisk } from "@/lib/engine/predict";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  repositoryId: z.string().optional(),
  recentStatuses: z.array(z.string()).optional(),
  changedFiles: z.number().optional(),
  touchesLockfile: z.boolean().optional(),
  touchesConfig: z.boolean().optional(),
  hasTests: z.boolean().optional(),
  hasLint: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());

    // If a repo is provided, derive history + pipeline shape from the DB.
    let recentStatuses = body.recentStatuses ?? [];
    let hasTests = body.hasTests ?? false;
    let hasLint = body.hasLint ?? false;
    let stack: Record<string, any> | undefined;

    if (body.repositoryId) {
      const repo = await prisma.repository.findUnique({
        where: { id: body.repositoryId },
        include: {
          runs: { orderBy: { startedAt: "desc" }, take: 8 },
          pipelines: { include: { nodes: true }, take: 1 },
        },
      });
      if (repo) {
        recentStatuses = repo.runs.map((r) => r.status);
        const nodes = repo.pipelines[0]?.nodes ?? [];
        hasTests = nodes.some((n) => n.type === "test");
        hasLint = nodes.some((n) => n.type === "lint");
        stack = repo.stackProfile ? JSON.parse(repo.stackProfile) : undefined;
      }
    }

    const assessment = predictRisk({
      recentStatuses,
      changedFiles: body.changedFiles,
      touchesLockfile: body.touchesLockfile,
      touchesConfig: body.touchesConfig,
      hasTests,
      hasLint,
      stack,
    });

    return NextResponse.json(assessment);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 },
    );
  }
}
