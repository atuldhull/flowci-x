"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, Loader2, GitPullRequest, ShieldCheck, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CodeBlock } from "@/components/code-block";
import type { ExplanationResult } from "@/lib/types";

interface Props {
  runId: string;
  logs: string;
  stack?: Record<string, unknown>;
  initial?: ExplanationResult | null;
  explanationId?: string;
  hasFixPr?: boolean;
  autoRun?: boolean;
}

interface FixPr {
  prNumber: number | null;
  prUrl: string | null;
  branch: string;
}

export function AiExplainPanel({ runId, logs, stack, initial, explanationId, hasFixPr, autoRun }: Props) {
  const [result, setResult] = useState<ExplanationResult | null>(initial ?? null);
  const [loading, setLoading] = useState(false);
  const [explId, setExplId] = useState<string | null>(explanationId ?? null);
  const [pr, setPr] = useState<FixPr | null>(null);
  const [prLoading, setPrLoading] = useState(false);
  const [prDone, setPrDone] = useState(!!hasFixPr);
  const ran = useRef(false);

  const analyze = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logs, stack, runId }),
      });
      const data = await res.json();
      setResult(data);
      if (data.explanationId) setExplId(data.explanationId);
    } finally {
      setLoading(false);
    }
  };

  const openPr = async () => {
    if (!explId) return;
    setPrLoading(true);
    try {
      const res = await fetch("/api/fix-pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ explanationId: explId }),
      });
      const data = await res.json();
      if (data.fixPr) {
        setPr(data.fixPr);
        setPrDone(true);
      }
    } finally {
      setPrLoading(false);
    }
  };

  useEffect(() => {
    if (autoRun && !ran.current && !result) {
      ran.current = true;
      void analyze();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun]);

  if (!result) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-8 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Sparkles className="size-6" />
        </div>
        <div>
          <div className="font-medium">AI Failure Explainer</div>
          <p className="mt-1 text-sm text-muted-foreground">
            Parse the logs, retrieve similar known failures (RAG), and get a plain-English root cause + fix.
          </p>
        </div>
        <Button onClick={analyze} disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          Analyze with AI
        </Button>
      </div>
    );
  }

  const confPct = Math.round(result.confidence * 100);
  const confVariant = confPct >= 75 ? "success" : confPct >= 50 ? "warning" : "destructive";

  return (
    <div className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-medium text-primary">
          <Sparkles className="size-4" /> AI Explanation
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{result.category}</Badge>
          <Badge variant={confVariant as "success" | "warning" | "destructive"}>{confPct}% confidence</Badge>
        </div>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">Root cause</div>
        <div className="mt-1 font-medium">{result.rootCause}</div>
      </div>

      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">Explanation</div>
        <p className="mt-1 text-sm text-muted-foreground">{result.explanation}</p>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-border bg-card/60 p-3">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
        <div>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Suggested fix</div>
          <p className="mt-1 text-sm">{result.suggestedFix}</p>
        </div>
      </div>

      {result.patch && (
        <div>
          <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Proposed patch</div>
          <CodeBlock code={result.patch} language="diff" maxHeight={200} />
        </div>
      )}

      {result.references?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5" /> Grounded in:
          {result.references.map((r, i) => (
            <Badge key={i} variant="secondary">{r.title}</Badge>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {prDone ? (
          <Badge variant="success">
            <GitPullRequest className="size-3" />
            {pr?.prNumber ? `PR #${pr.prNumber} opened` : "Fix PR proposed"}
          </Badge>
        ) : (
          <Button size="sm" onClick={openPr} disabled={!explId || prLoading}>
            {prLoading ? <Loader2 className="size-4 animate-spin" /> : <GitPullRequest className="size-4" />}
            Open fix PR
          </Button>
        )}
        {pr?.prUrl && (
          <a href={pr.prUrl} className="text-xs text-primary hover:underline">view on GitHub →</a>
        )}
        <span className="text-xs text-muted-foreground">
          via {result.provider} · FlowCI X never auto-merges — you review every change.
        </span>
      </div>
    </div>
  );
}
