"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Github, Loader2, Search, CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CodeBlock } from "@/components/code-block";
import type { StackProfile } from "@/lib/types";

interface Result {
  repository: { id: string; fullName: string; htmlUrl: string; stars: number };
  profile: StackProfile;
  fileCount: number;
  yaml: string;
  compileOk: boolean;
}

const EXAMPLES = ["vercel/ai-chatbot", "tiangolo/fastapi", "gin-gonic/gin"];

export function ConnectRepo() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const analyze = async (repo: string) => {
    if (!repo.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/github/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Analysis failed");
      setResult(data);
      router.refresh(); // new repo now appears in the list below
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Github className="size-4 text-primary" /> Connect a real GitHub repository
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Paste any public repo — FlowCI X fetches its real files, detects the stack, and generates a pipeline. No login required.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={(e) => { e.preventDefault(); analyze(input); }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-background px-3">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="owner/repo  or  https://github.com/owner/repo"
              className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Button type="submit" disabled={loading || !input.trim()}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            Analyze
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Try:
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => { setInput(ex); analyze(ex); }}
              className="rounded-full border border-border px-2.5 py-1 font-mono transition-colors hover:border-primary/50 hover:text-foreground"
            >
              {ex}
            </button>
          ))}
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="size-4 shrink-0" /> {error}
          </div>
        )}

        {result && (
          <div className="space-y-3 rounded-lg border border-success/30 bg-success/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-medium text-success">
                <CheckCircle2 className="size-4" /> Analyzed {result.repository.fullName}
              </div>
              <span className="text-xs text-muted-foreground">{result.fileCount} files · {result.repository.stars}★</span>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{result.profile.framework}</Badge>
              <Badge variant="outline">{result.profile.language}</Badge>
              <Badge variant="outline">{result.profile.packageManager}</Badge>
              <Badge variant="outline">{result.profile.runtime}</Badge>
              <Badge variant="default">{Math.round(result.profile.confidence * 100)}% confident</Badge>
              <Badge variant="success">deploy → {result.profile.deployTarget}</Badge>
            </div>

            <p className="text-sm text-muted-foreground">{result.profile.summary}</p>

            <details className="group">
              <summary className="cursor-pointer text-sm text-primary hover:underline">Show generated GitHub Actions YAML</summary>
              <div className="mt-2"><CodeBlock code={result.yaml} language="yaml" maxHeight={300} /></div>
            </details>

            <Link
              href={`/repositories/${result.repository.id}`}
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Open repository <ArrowRight className="size-3" />
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
