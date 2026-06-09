"use client";

import { useEffect, useState, useCallback } from "react";
import { GitPullRequest, Loader2, ExternalLink, RefreshCw, Github } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";

// ── Commit the compiled pipeline to GitHub (real PR when GITHUB_TOKEN set) ──
export function CommitPipelineButton({ repositoryId }: { repositoryId: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; url?: string } | null>(null);

  const commit = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/pipelines/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Commit failed");
      setNote(
        data.simulated
          ? { text: `Simulated PR #${data.prNumber} — set GITHUB_TOKEN to open a real one.` }
          : { text: `Opened PR #${data.prNumber}`, url: data.prUrl },
      );
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : "Commit failed" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" onClick={commit} disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <GitPullRequest className="size-4" />}
        Commit to GitHub
      </Button>
      {note && (
        <p className="max-w-[260px] text-right text-xs text-muted-foreground">
          {note.url ? (
            <a href={note.url} className="text-primary hover:underline">{note.text} →</a>
          ) : note.text}
        </p>
      )}
    </div>
  );
}

// ── Live GitHub Actions runs (real status when GITHUB_TOKEN set) ──
interface ActionsRun {
  id: number;
  name: string | null;
  runStatus: string;
  headBranch: string;
  event: string;
  htmlUrl: string;
}

export function LiveActionsPanel({ repositoryId }: { repositoryId: string }) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [runs, setRuns] = useState<ActionsRun[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/repos/${repositoryId}/actions`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load");
      setConfigured(!!data.configured);
      setRuns(data.runs ?? []);
      setMessage(data.message ?? null);
    } catch (e) {
      setConfigured(false);
      setRuns([]);
      setMessage(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [repositoryId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Github className="size-4 text-primary" /> Live GitHub Actions
        </span>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`size-3 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {loading && runs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !configured ? (
        <p className="text-sm text-muted-foreground">
          {message ?? "Set GITHUB_TOKEN to read live GitHub Actions runs."}
        </p>
      ) : runs.length === 0 ? (
        <p className="text-sm text-muted-foreground">No GitHub Actions runs yet for this repo.</p>
      ) : (
        <div className="space-y-1">
          {runs.slice(0, 8).map((run) => (
            <a
              key={run.id}
              href={run.htmlUrl}
              className="flex items-center justify-between rounded-lg px-3 py-2 transition-colors hover:bg-accent"
            >
              <div className="flex items-center gap-3">
                <StatusBadge status={run.runStatus} />
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {run.name ?? "workflow"} · {run.headBranch} · {run.event}
                </span>
              </div>
              <ExternalLink className="size-3.5 text-muted-foreground" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
