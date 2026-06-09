import { NextResponse } from "next/server";
import { advanceRun } from "@/lib/run-driver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Advance a simulated run by one tick (polling fallback for clients that
// can't hold an SSE stream — see `/api/runs/[id]/stream` for the push path).
// The tick logic lives in `@/lib/run-driver` so both routes stay in sync.
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const tick = await advanceRun(id);
  if (!tick) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  return NextResponse.json(tick);
}
