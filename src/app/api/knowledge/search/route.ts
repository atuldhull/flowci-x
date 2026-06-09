import { NextResponse } from "next/server";
import { z } from "zod";
import { searchKnowledgeBase } from "@/lib/ai/knowledge-base";

export const runtime = "nodejs";

const Body = z.object({
  query: z.string().min(1),
  topK: z.number().min(1).max(10).optional(),
});

export async function POST(req: Request) {
  try {
    const { query, topK } = Body.parse(await req.json());
    const matches = await searchKnowledgeBase(query, topK ?? 3);
    return NextResponse.json({ matches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 },
    );
  }
}
