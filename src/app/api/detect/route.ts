import { NextResponse } from "next/server";
import { z } from "zod";
import { detectStack } from "@/lib/engine/stack-detector";

export const runtime = "nodejs";

const Body = z.object({
  files: z.array(
    z.object({ path: z.string(), content: z.string().optional() }),
  ),
});

export async function POST(req: Request) {
  try {
    const { files } = Body.parse(await req.json());
    const profile = detectStack(files);
    return NextResponse.json({ profile });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 },
    );
  }
}
