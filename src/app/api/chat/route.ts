import { NextResponse } from "next/server";
import { z } from "zod";
import { askAssistant } from "@/lib/ai/assistant";

export const runtime = "nodejs";

const Body = z.object({
  message: z.string().min(1),
  repoId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const { message, repoId } = Body.parse(await req.json());
    const result = await askAssistant(message, repoId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 },
    );
  }
}
