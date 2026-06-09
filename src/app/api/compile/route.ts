import { NextResponse } from "next/server";
import { z } from "zod";
import { compilePipeline } from "@/lib/engine/pipeline-compiler";
import { prisma } from "@/lib/db";
import type { PipelineGraph } from "@/lib/types";

export const runtime = "nodejs";

const Body = z.object({
  graph: z.object({
    nodes: z.array(z.any()),
    edges: z.array(z.any()),
  }),
  stack: z.record(z.any()).optional(),
  workflowName: z.string().optional(),
  pipelineId: z.string().optional(), // if set, persist the compiled YAML
});

export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    const result = compilePipeline(body.graph as PipelineGraph, {
      stack: body.stack,
      workflowName: body.workflowName,
    });

    if (body.pipelineId && result.ok) {
      await prisma.pipeline.update({
        where: { id: body.pipelineId },
        data: {
          graph: JSON.stringify(body.graph),
          compiledYaml: result.yaml,
          version: { increment: 1 },
        },
      });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 },
    );
  }
}
