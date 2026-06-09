import { advanceRun, RUN_TICK_MS } from "@/lib/run-driver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Server-Sent Events: drive a simulated run forward one tick at a time and
// PUSH each snapshot to the browser (no client polling). The browser consumes
// this with the native EventSource API. One-directional (server → client),
// which is exactly what a run feed needs — so it works inside a standard
// Next.js route handler with no custom server and no extra dependency.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (data: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));

      try {
        // A run can never need more ticks than 2× its steps; 200 is a safe
        // upper bound that also guards against an unexpected infinite loop.
        for (let guard = 0; guard < 200; guard++) {
          if (req.signal.aborted) break; // client navigated away / closed tab
          await sleep(RUN_TICK_MS);
          if (req.signal.aborted) break;

          const tick = await advanceRun(id);
          if (!tick) {
            send({ error: "Run not found", done: true, failed: false });
            break;
          }
          send(tick);
          if (tick.done || tick.failed) break;
        }
      } catch {
        // Stream is tearing down (controller closed / client gone) — nothing to do.
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // disable proxy buffering so events flush live
    },
  });
}
