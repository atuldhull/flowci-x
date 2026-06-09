import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createRunWithNumber } from "@/lib/queries";
import { safeParse } from "@/lib/utils";
import type { StackProfile } from "@/lib/types";
import {
  orderSteps, successLog, failureLog, pickFailingStep, SIM_COMMIT_MESSAGES,
} from "@/lib/engine/run-simulator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  repositoryId: z.string(),
  outcome: z.enum(["success", "fail"]).optional(),
});

export async function POST(req: Request) {
  try {
    const { repositoryId, outcome } = Body.parse(await req.json());

    const repo = await prisma.repository.findUnique({
      where: { id: repositoryId },
      include: { pipelines: { include: { nodes: true }, where: { isActive: true }, take: 1 } },
    });
    if (!repo) return NextResponse.json({ error: "Repository not found" }, { status: 404 });

    const pipeline = repo.pipelines[0];
    const stack = safeParse<StackProfile | null>(repo.stackProfile, null);
    const framework = stack?.framework ?? "build";
    const steps = orderSteps(pipeline?.nodes ?? []);
    if (steps.length === 0) {
      return NextResponse.json({ error: "Pipeline has no runnable steps" }, { status: 400 });
    }

    // Decide outcome: explicit param, else ~55% chance of failure (good demos show fixes).
    const willFail = outcome ? outcome === "fail" : Math.random() < 0.55;
    const failingIndex = willFail ? pickFailingStep(steps) : -1;

    const run = await createRunWithNumber(repositoryId, {
      pipelineId: pipeline?.id,
      status: "in_progress",
      trigger: "manual",
      branch: repo.defaultBranch,
      commitSha: Math.random().toString(16).slice(2, 12),
      commitMessage: SIM_COMMIT_MESSAGES[Math.floor(Math.random() * SIM_COMMIT_MESSAGES.length)],
      riskScore: willFail ? 0.62 : 0.16,
    });
    const number = run.number;

    await Promise.all(
      steps.map((s, i) =>
        prisma.runStep.create({
          data: {
            runId: run.id,
            name: s.label,
            nodeType: s.type,
            orderIndex: i,
            status: "queued",
            logs: i === failingIndex ? failureLog(s.type, framework) : successLog(s.label, framework),
          },
        }),
      ),
    );

    const created = await prisma.runStep.findMany({
      where: { runId: run.id },
      orderBy: { orderIndex: "asc" },
      select: { id: true, name: true, nodeType: true, status: true, orderIndex: true },
    });

    return NextResponse.json({ runId: run.id, number, steps: created });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 },
    );
  }
}
