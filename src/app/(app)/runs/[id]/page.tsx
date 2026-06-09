import Link from "next/link";
import { notFound } from "next/navigation";
import { getRunDetail } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { CodeBlock } from "@/components/code-block";
import { AiExplainPanel } from "@/components/ai-explain-panel";
import { safeParse, shortSha, formatDuration, timeAgo } from "@/lib/utils";
import type { ExplanationResult, StackProfile } from "@/lib/types";
import { CheckCircle2, XCircle, Circle, GitCommit, ArrowRight, ExternalLink } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RunDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const run = await getRunDetail(id);
  if (!run) notFound();

  const failingStep = run.steps.find((s) => s.status === "failed");
  const logs = failingStep?.logs ?? run.steps[run.steps.length - 1]?.logs ?? "No logs available.";
  const stack = safeParse<StackProfile | null>(run.repository.stackProfile, null);

  const dbExp = run.explanations[0];
  const initial: ExplanationResult | null = dbExp
    ? {
        category: dbExp.category as ExplanationResult["category"],
        rootCause: dbExp.rootCause,
        explanation: dbExp.explanation,
        suggestedFix: dbExp.suggestedFix ?? "",
        patch: dbExp.patch,
        confidence: dbExp.confidence,
        provider: dbExp.provider,
        references: safeParse(dbExp.references, []),
      }
    : null;

  return (
    <div>
      <PageHeader
        title={`${run.repository.name} · Run #${run.number}`}
        description={`${run.branch} · triggered by ${run.trigger}`}
      >
        <StatusBadge status={run.status} />
      </PageHeader>

      <div className="space-y-6 p-4 md:p-8">
        {/* Meta strip */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5"><GitCommit className="size-4" /> <span className="font-mono">{shortSha(run.commitSha)}</span> {run.commitMessage}</span>
          <span>Duration: {formatDuration(run.durationMs)}</span>
          <span>Started {timeAgo(run.startedAt)}</span>
          <Link href={`/repositories/${run.repositoryId}`} className="flex items-center gap-1 text-primary hover:underline">
            View repo <ExternalLink className="size-3" />
          </Link>
        </div>

        {/* DAG strip */}
        <Card>
          <CardHeader><CardTitle>Pipeline</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              {run.steps.map((step, i) => {
                const Icon =
                  step.status === "success" ? CheckCircle2 : step.status === "failed" ? XCircle : Circle;
                const color =
                  step.status === "success" ? "text-success border-success/40 bg-success/10"
                    : step.status === "failed" ? "text-destructive border-destructive/40 bg-destructive/10"
                    : "text-muted-foreground border-border bg-muted/30";
                return (
                  <div key={step.id} className="flex items-center gap-2">
                    <div className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${color}`}>
                      <Icon className="size-4" /> {step.name}
                    </div>
                    {i < run.steps.length - 1 && <ArrowRight className="size-4 text-muted-foreground" />}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Logs */}
          <Card>
            <CardHeader>
              <CardTitle>{failingStep ? `Logs · ${failingStep.name} (failed)` : "Logs"}</CardTitle>
            </CardHeader>
            <CardContent>
              <CodeBlock code={logs} language="bash" maxHeight={420} />
            </CardContent>
          </Card>

          {/* AI analysis */}
          <div>
            <AiExplainPanel
              runId={run.id}
              logs={logs}
              stack={stack ? (stack as unknown as Record<string, unknown>) : undefined}
              initial={initial}
              explanationId={dbExp?.id}
              hasFixPr={!!dbExp?.fixPr}
            />
            {dbExp?.fixPr && (
              <Card className="mt-4">
                <CardHeader><CardTitle>Linked fix PR</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{dbExp.fixPr.title}</span>
                    <StatusBadge status={dbExp.fixPr.status === "opened" ? "fix_proposed" : dbExp.fixPr.status} />
                  </div>
                  <p className="text-muted-foreground">{dbExp.fixPr.body}</p>
                  {dbExp.fixPr.prUrl && (
                    <a href={dbExp.fixPr.prUrl} className="flex items-center gap-1 text-primary hover:underline">
                      PR #{dbExp.fixPr.prNumber} <ExternalLink className="size-3" />
                    </a>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
