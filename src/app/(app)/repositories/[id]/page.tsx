import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectDetail } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { CodeBlock } from "@/components/code-block";
import { RiskWidget } from "@/components/risk-widget";
import { CommitPipelineButton, LiveActionsPanel } from "@/components/pipeline-github";
import { cn, shortSha, timeAgo, formatDuration } from "@/lib/utils";
import { ExternalLink, Workflow, GitBranch, Boxes } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RepoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const repo = await getProjectDetail(id);
  if (!repo) notFound();

  const stack = repo.stack;
  const pipeline = repo.pipelines[0];

  return (
    <div>
      <PageHeader title={repo.name} description={repo.description ?? repo.fullName}>
        <Link href="/builder" className={cn(buttonVariants({ size: "sm" }))}>
          <Workflow className="size-4" /> Edit pipeline
        </Link>
      </PageHeader>

      <div className="space-y-6 p-4 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{repo.framework}</Badge>
          <Badge variant="outline">{repo.language}</Badge>
          {stack && <Badge variant="outline">{stack.packageManager}</Badge>}
          {stack && <Badge variant="outline">{stack.runtime}</Badge>}
          {repo.htmlUrl && (
            <a href={repo.htmlUrl} className="ml-auto flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink className="size-3" /> {repo.fullName}
            </a>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* Stack profile */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Boxes className="size-4 text-primary" /> Stack profile</CardTitle>
            </CardHeader>
            <CardContent>
              {stack ? (
                <>
                  <p className="text-sm text-muted-foreground">{stack.summary}</p>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
                    {[
                      ["Framework", stack.framework],
                      ["Language", stack.language],
                      ["Package manager", stack.packageManager],
                      ["Runtime", stack.runtime],
                      ["Build", stack.buildCommand],
                      ["Test", stack.testCommand],
                      ["Deploy target", stack.deployTarget],
                      ["Confidence", `${Math.round(stack.confidence * 100)}%`],
                    ].map(([k, v]) => (
                      <div key={k as string} className="rounded-lg border border-border p-3">
                        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{k}</div>
                        <div className="mt-1 truncate font-mono text-xs">{v || "—"}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {stack.signals.map((s) => (
                      <span key={s} className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{s}</span>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No stack profile detected.</p>
              )}
            </CardContent>
          </Card>

          {/* Predictive risk */}
          <Card>
            <CardHeader>
              <CardTitle>Predictive analysis</CardTitle>
            </CardHeader>
            <CardContent>
              <RiskWidget repositoryId={repo.id} />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Compiled YAML */}
          <Card>
            <CardHeader className="flex-row items-start justify-between">
              <div>
                <CardTitle>Compiled workflow</CardTitle>
                <p className="text-sm text-muted-foreground">Generated from the visual pipeline</p>
              </div>
              {pipeline?.compiledYaml && <CommitPipelineButton repositoryId={repo.id} />}
            </CardHeader>
            <CardContent>
              {pipeline?.compiledYaml ? (
                <CodeBlock code={pipeline.compiledYaml} language="yaml" maxHeight={360} />
              ) : (
                <p className="text-sm text-muted-foreground">No compiled pipeline yet.</p>
              )}
            </CardContent>
          </Card>

          {/* Runs */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><GitBranch className="size-4 text-primary" /> Recent runs</CardTitle>
              <Link href="/runs" className="text-sm text-primary hover:underline">All</Link>
            </CardHeader>
            <CardContent className="space-y-1">
              {repo.runs.slice(0, 8).map((run) => (
                <Link
                  key={run.id}
                  href={`/runs/${run.id}`}
                  className="flex items-center justify-between rounded-lg px-3 py-2 transition-colors hover:bg-accent"
                >
                  <div className="flex items-center gap-3">
                    <StatusBadge status={run.status} />
                    <span className="font-mono text-xs text-muted-foreground">#{run.number} · {shortSha(run.commitSha)}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{formatDuration(run.durationMs)} · {timeAgo(run.startedAt)}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Live GitHub Actions (real status when GITHUB_TOKEN is set) */}
        <Card>
          <CardContent className="p-5">
            <LiveActionsPanel repositoryId={repo.id} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
