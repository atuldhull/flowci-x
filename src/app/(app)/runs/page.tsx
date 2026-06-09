import Link from "next/link";
import { getRecentRuns, getProjects } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { RiskBadge } from "@/components/status-badge";
import { LiveRunSimulator } from "@/components/live-run-simulator";
import { formatDuration, shortSha, timeAgo } from "@/lib/utils";
import { GitCommit } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RunsPage() {
  const [runs, projects] = await Promise.all([getRecentRuns(40), getProjects()]);
  const repos = projects.map((p) => ({ id: p.id, name: p.name, framework: p.framework }));

  return (
    <div>
      <PageHeader title="Runs" description="Every pipeline execution, newest first. Trigger a live run to watch the engine work." />
      <div className="space-y-6 p-4 md:p-8">
        <LiveRunSimulator repos={repos} />
        <Card className="overflow-hidden">
          <div className="grid grid-cols-12 border-b border-border bg-muted/30 px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <div className="col-span-2">Status</div>
            <div className="col-span-3">Repository</div>
            <div className="col-span-4">Commit</div>
            <div className="col-span-1 text-center">Risk</div>
            <div className="col-span-2 text-right">Duration</div>
          </div>
          {runs.map((run) => (
            <Link
              key={run.id}
              href={`/runs/${run.id}`}
              className="grid grid-cols-12 items-center border-b border-border px-4 py-3 text-sm transition-colors last:border-0 hover:bg-accent"
            >
              <div className="col-span-2"><StatusBadge status={run.status} /></div>
              <div className="col-span-3 font-medium">{run.repository.name} <span className="text-muted-foreground">#{run.number}</span></div>
              <div className="col-span-4 flex items-center gap-2 text-muted-foreground">
                <GitCommit className="size-3.5" />
                <span className="font-mono text-xs">{shortSha(run.commitSha)}</span>
                <span className="truncate">{run.commitMessage}</span>
              </div>
              <div className="col-span-1 text-center">
                {run.riskScore != null && (
                  <RiskBadge level={run.riskScore >= 0.6 ? "high" : run.riskScore >= 0.3 ? "medium" : "low"} score={run.riskScore} />
                )}
              </div>
              <div className="col-span-2 text-right text-xs text-muted-foreground">
                {formatDuration(run.durationMs)} · {timeAgo(run.startedAt)}
              </div>
            </Link>
          ))}
        </Card>
      </div>
    </div>
  );
}
