"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Play, Loader2, CheckCircle2, XCircle, Circle, ArrowRight, Radio, RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AiExplainPanel } from "@/components/ai-explain-panel";
import { cn } from "@/lib/utils";

interface Repo {
  id: string;
  name: string;
  framework: string | null;
}
interface Step {
  id: string;
  name: string;
  nodeType: string;
  status: string;
  orderIndex: number;
}

// Matches RUN_TICK_MS on the server; used only by the polling fallback below.
const TICK_MS = 650;

interface TickData {
  steps?: Step[];
  runStatus?: string;
  done?: boolean;
  failed?: boolean;
  failingLogs?: string | null;
  error?: string;
}

export function LiveRunSimulator({ repos }: { repos: Repo[] }) {
  const router = useRouter();
  const [repoId, setRepoId] = useState(repos[0]?.id ?? "");
  const [running, setRunning] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [runNumber, setRunNumber] = useState<number | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [runStatus, setRunStatus] = useState<string>("");
  const [failingLogs, setFailingLogs] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const esRef = useRef<EventSource | null>(null);

  const repo = repos.find((r) => r.id === repoId);

  const cleanup = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (esRef.current) { esRef.current.close(); esRef.current = null; }
  }, []);

  // Tidy up any open stream / poll timer if the component unmounts mid-run.
  useEffect(() => cleanup, [cleanup]);

  // Apply one pushed (or polled) snapshot. Returns true once the run is over.
  const applyTick = useCallback((data: TickData) => {
    setSteps(data.steps ?? []);
    setRunStatus(data.runStatus ?? "");
    if (data.failed) {
      setFailingLogs(data.failingLogs ?? null);
      setRunning(false);
      router.refresh();
      return true;
    }
    if (data.done) {
      setRunning(false);
      router.refresh();
      return true;
    }
    return false;
  }, [router]);

  // Fallback: drive the run by polling /advance if the SSE stream can't connect.
  const poll = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/runs/${id}/advance`, { method: "POST" });
      const data: TickData = await res.json();
      if (applyTick(data)) return;
      timer.current = setTimeout(() => poll(id), TICK_MS);
    } catch {
      setRunning(false);
    }
  }, [applyTick]);

  // Primary path: subscribe to server-pushed snapshots over SSE.
  const stream = useCallback((id: string) => {
    let finished = false;
    const es = new EventSource(`/api/runs/${id}/stream`);
    esRef.current = es;
    es.onmessage = (e) => {
      const data: TickData = JSON.parse(e.data);
      if (applyTick(data)) {
        finished = true;
        es.close();
        esRef.current = null;
      }
    };
    es.onerror = () => {
      // EventSource auto-retries transient drops; only fall back to polling
      // if the connection is permanently closed before the run finished.
      if (finished) return;
      if (es.readyState === EventSource.CLOSED) {
        es.close();
        esRef.current = null;
        poll(id);
      }
    };
  }, [applyTick, poll]);

  const trigger = async (outcome?: "success" | "fail") => {
    cleanup();
    setRunning(true);
    setFailingLogs(null);
    setSteps([]);
    setRunStatus("queued");
    try {
      const res = await fetch("/api/runs/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId: repoId, outcome }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRunId(data.runId);
      setRunNumber(data.number);
      setSteps(data.steps);
      setRunStatus("in_progress");
      stream(data.runId);
    } catch {
      setRunning(false);
      setRunStatus("");
    }
  };

  const reset = () => {
    cleanup();
    setRunning(false);
    setRunId(null);
    setSteps([]);
    setFailingLogs(null);
    setRunStatus("");
  };

  return (
    <Card className="border-primary/30">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Radio className={cn("size-4", running ? "text-success animate-pulse" : "text-primary")} />
          Live pipeline run
          {running && <Badge variant="warning">running…</Badge>}
          {runStatus === "success" && <Badge variant="success">success</Badge>}
          {runStatus === "failed" && <Badge variant="destructive">failed</Badge>}
        </CardTitle>
        <div className="flex items-center gap-2">
          <select
            value={repoId}
            onChange={(e) => setRepoId(e.target.value)}
            disabled={running}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none disabled:opacity-50"
          >
            {repos.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
          {!running && (steps.length === 0 || runStatus === "") ? (
            <Button size="sm" onClick={() => trigger()} disabled={!repoId}>
              <Play className="size-4" /> Trigger run
            </Button>
          ) : running ? (
            <Button size="sm" disabled>
              <Loader2 className="size-4 animate-spin" /> Running
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={reset}>
              <RotateCcw className="size-4" /> New run
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {steps.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Pick a repo and hit <strong className="text-foreground">Trigger run</strong> to watch a pipeline
            execute step-by-step. ~55% of runs fail so you can see the AI explainer and a fix PR in action — or
            force an outcome below.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {steps.map((step, i) => {
              const Icon =
                step.status === "success" ? CheckCircle2
                  : step.status === "failed" ? XCircle
                  : step.status === "in_progress" ? Loader2
                  : Circle;
              const cls =
                step.status === "success" ? "text-success border-success/40 bg-success/10"
                  : step.status === "failed" ? "text-destructive border-destructive/40 bg-destructive/10"
                  : step.status === "in_progress" ? "text-warning border-warning/50 bg-warning/10 animate-pulse-ring"
                  : "text-muted-foreground border-border bg-muted/30";
              return (
                <div key={step.id} className="flex items-center gap-2">
                  <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", cls)}>
                    <Icon className={cn("size-4", step.status === "in_progress" && "animate-spin")} />
                    {step.name}
                  </div>
                  {i < steps.length - 1 && <ArrowRight className="size-4 text-muted-foreground" />}
                </div>
              );
            })}
          </div>
        )}

        {steps.length === 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Force outcome:</span>
            <button onClick={() => trigger("success")} disabled={!repoId} className="rounded-md border border-success/40 px-2 py-1 text-success hover:bg-success/10">pass</button>
            <button onClick={() => trigger("fail")} disabled={!repoId} className="rounded-md border border-destructive/40 px-2 py-1 text-destructive hover:bg-destructive/10">fail</button>
          </div>
        )}

        {runId && runNumber && (
          <div className="text-xs text-muted-foreground">
            Run #{runNumber} · persisted to history ·{" "}
            <a href={`/runs/${runId}`} className="text-primary hover:underline">open run detail →</a>
          </div>
        )}

        {failingLogs && runId && (
          <div className="pt-2">
            <AiExplainPanel
              runId={runId}
              logs={failingLogs}
              stack={repo ? { framework: repo.framework } : undefined}
              autoRun
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
