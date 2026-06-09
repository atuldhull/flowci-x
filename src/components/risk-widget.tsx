"use client";

import { useEffect, useState } from "react";
import { Gauge, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RiskAssessment } from "@/lib/types";

export function RiskWidget({ repositoryId }: { repositoryId: string }) {
  const [data, setData] = useState<RiskAssessment | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repositoryId, changedFiles: 12, touchesLockfile: false }),
    })
      .then((r) => r.json())
      .then((d) => active && setData(d))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [repositoryId]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Analyzing risk…
      </div>
    );
  }
  if (!data) return null;

  const color =
    data.level === "high" ? "text-destructive" : data.level === "medium" ? "text-warning" : "text-success";
  const ring =
    data.level === "high" ? "stroke-destructive" : data.level === "medium" ? "stroke-warning" : "stroke-success";
  const pct = Math.round(data.score * 100);
  const circ = 2 * Math.PI * 32;

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative flex size-24 shrink-0 items-center justify-center">
        <svg className="size-24 -rotate-90" viewBox="0 0 80 80">
          <circle cx="40" cy="40" r="32" className="fill-none stroke-muted" strokeWidth="7" />
          <circle
            cx="40" cy="40" r="32"
            className={cn("fill-none transition-all", ring)}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={circ - (pct / 100) * circ}
          />
        </svg>
        <div className="absolute text-center">
          <div className={cn("text-xl font-bold", color)}>{pct}%</div>
          <div className="text-[10px] uppercase text-muted-foreground">{data.level}</div>
        </div>
      </div>

      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Gauge className="size-4 text-primary" /> Predicted failure risk for next run
        </div>
        <ul className="space-y-1 text-xs text-muted-foreground">
          {data.factors.slice(0, 3).map((f, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className={cn("inline-block size-1.5 rounded-full", f.weight > 0 ? "bg-destructive" : "bg-success")} />
              {f.label}: {f.detail}
            </li>
          ))}
        </ul>
        {data.recommendations[0] && (
          <div className="flex items-start gap-2 rounded-md border border-border bg-muted/40 p-2 text-xs">
            {data.level === "low" ? (
              <CheckCircle2 className="size-3.5 shrink-0 text-success" />
            ) : (
              <AlertTriangle className="size-3.5 shrink-0 text-warning" />
            )}
            {data.recommendations[0]}
          </div>
        )}
      </div>
    </div>
  );
}
