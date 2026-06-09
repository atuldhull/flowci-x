import { NextResponse } from "next/server";
import { z } from "zod";
import { explainFailure } from "@/lib/engine/failure-explainer";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  logs: z.string().min(1),
  stack: z.record(z.any()).optional(),
  diff: z.string().optional(),
  runId: z.string().optional(), // if set, persist the explanation
});

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    const result = await explainFailure({
      logs: body.logs,
      stack: body.stack,
      diff: body.diff,
    });

    let explanationId: string | undefined;
    if (body.runId) {
      // Only advance to "explained" if the run isn't already further along.
      const run = await prisma.run.findUnique({ where: { id: body.runId }, select: { status: true } });
      if (run && run.status !== "fix_proposed") {
        await prisma.run.update({ where: { id: body.runId }, data: { status: "explained" } });
      }
      const created = await prisma.explanation.create({
        data: {
          runId: body.runId,
          category: result.category,
          rootCause: result.rootCause,
          explanation: result.explanation,
          suggestedFix: result.suggestedFix,
          patch: result.patch,
          confidence: result.confidence,
          provider: result.provider,
          references: JSON.stringify(result.references),
        },
      });
      explanationId = created.id;
    }

    return NextResponse.json({ ...result, explanationId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 },
    );
  }
}
