import { prisma } from "./db";

// ─────────────────────────────────────────────────────────────
// Run Driver (server-side, DB-touching — NOT a pure engine)
//
// Advances a simulated run forward by exactly one tick. The outcome is
// already encoded in each step's pre-seeded logs ("exit code 1..9"), so a
// tick is stateless: it either STARTS the next queued step (→ in_progress)
// or COMPLETES the running step (→ success/failed). Shared by the polling
// `/api/runs/[id]/advance` route and the streaming `/api/runs/[id]/stream`
// route so both stay in lock-step.
// ─────────────────────────────────────────────────────────────

/** How long a single step "runs" before the next tick. */
export const RUN_TICK_MS = 650;

export interface RunStepSnapshot {
  id: string;
  name: string;
  nodeType: string;
  status: string;
  orderIndex: number;
}

export interface RunTick {
  steps: RunStepSnapshot[];
  runStatus: string;
  done: boolean;
  failed: boolean;
  failingStep?: string;
  failingLogs?: string | null;
}

async function snapshot(
  id: string,
  fallbackStatus: string,
): Promise<{ steps: RunStepSnapshot[]; runStatus: string }> {
  const steps = await prisma.runStep.findMany({
    where: { runId: id },
    orderBy: { orderIndex: "asc" },
    select: { id: true, name: true, nodeType: true, status: true, orderIndex: true },
  });
  const fresh = await prisma.run.findUnique({ where: { id }, select: { status: true } });
  return { steps, runStatus: fresh?.status ?? fallbackStatus };
}

/**
 * Advance a simulated run by one tick. Returns `null` if the run doesn't
 * exist; otherwise a snapshot plus `done`/`failed` flags (and the failing
 * step's logs when it fails).
 */
export async function advanceRun(id: string): Promise<RunTick | null> {
  const run = await prisma.run.findUnique({
    where: { id },
    include: { steps: { orderBy: { orderIndex: "asc" } } },
  });
  if (!run) return null;

  const running = run.steps.find((s) => s.status === "in_progress");

  if (running) {
    const failed = /exit code [1-9]/i.test(running.logs ?? "");
    await prisma.runStep.update({
      where: { id: running.id },
      data: {
        status: failed ? "failed" : "success",
        exitCode: failed ? 1 : 0,
        finishedAt: new Date(),
        durationMs: 4000 + Math.floor(Math.random() * 8000),
      },
    });

    if (failed) {
      await prisma.run.update({
        where: { id },
        data: { status: "failed", finishedAt: new Date(), durationMs: 60_000 },
      });
      const out = await snapshot(id, run.status);
      return {
        ...out,
        done: true,
        failed: true,
        failingStep: running.name,
        failingLogs: running.logs,
      };
    }

    const moreQueued = run.steps.some((s) => s.status === "queued" && s.id !== running.id);
    if (!moreQueued) {
      await prisma.run.update({
        where: { id },
        data: { status: "success", finishedAt: new Date(), durationMs: 60_000 },
      });
    }
    const out = await snapshot(id, run.status);
    return { ...out, done: !moreQueued, failed: false };
  }

  // Nothing running — start the next queued step.
  const next = run.steps.find((s) => s.status === "queued");
  if (next) {
    await prisma.runStep.update({
      where: { id: next.id },
      data: { status: "in_progress", startedAt: new Date() },
    });
    const out = await snapshot(id, run.status);
    return { ...out, done: false, failed: false };
  }

  // Nothing queued or running — finalize as success.
  await prisma.run.update({
    where: { id },
    data: { status: "success", finishedAt: new Date() },
  });
  const out = await snapshot(id, run.status);
  return { ...out, done: true, failed: false };
}
