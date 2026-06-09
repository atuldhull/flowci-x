import Link from "next/link";
import { getDashboardStats, getRecentRuns, getProjects } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { RunsAreaChart, CategoryPieChart } from "@/components/charts";
import { LiveRunSimulator } from "@/components/live-run-simulator";
import { formatDuration, shortSha, timeAgo } from "@/lib/utils";
import {
  FolderGit2, Activity, CheckCircle2, Timer, Rocket, Sparkles, ArrowRight,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [stats, runs, projects] = await Promise.all([
    getDashboardStats(),
    getRecentRuns(8),
    getProjects(),
  ]);

  const cards = [
    { label: "Repositories", value: stats.repoCount, icon: FolderGit2, hint: "connected" },
    { label: "Total Runs", value: stats.runCount, icon: Activity, hint: "all time" },
    { label: "Success Rate", value: `${stats.successRate}%`, icon: CheckCircle2, hint: "last 200 runs" },
    { label: "Avg Duration", value: formatDuration(stats.avgDuration), icon: Timer, hint: "per run" },
    { label: "Live Deploys", value: stats.deployCount, icon: Rocket, hint: "in production" },
    { label: "AI Explanations", value: stats.failed, icon: Sparkles, hint: "failures analyzed" },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" description="Live overview of your pipelines, runs and deployments." />

      <div className="space-y-6 p-4 md:p-8">
        {/* Stat cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Card key={c.label} className="transition-colors hover:border-primary/40">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{c.label}</span>
                    <Icon className="size-4 text-primary" />
                  </div>
                  <div className="mt-2 text-2xl font-bold">{c.value}</div>
                  <div className="text-[11px] text-muted-foreground">{c.hint}</div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Live run simulator */}
        <LiveRunSimulator repos={projects.map((p) => ({ id: p.id, name: p.name, framework: p.framework }))} />

        {/* Charts */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Run activity</CardTitle>
              <p className="text-sm text-muted-foreground">Success vs. failure over the last 14 days</p>
            </CardHeader>
            <CardContent>
              <RunsAreaChart data={stats.timeline} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Failure categories</CardTitle>
              <p className="text-sm text-muted-foreground">From AI explanations</p>
            </CardHeader>
            <CardContent>
              <CategoryPieChart data={stats.categories} />
            </CardContent>
          </Card>
        </div>

        {/* Recent runs + projects */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Recent runs</CardTitle>
              <Link href="/runs" className="text-sm text-primary hover:underline flex items-center gap-1">
                View all <ArrowRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-1">
              {runs.map((run) => (
                <Link
                  key={run.id}
                  href={`/runs/${run.id}`}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 transition-colors hover:bg-accent"
                >
                  <div className="flex items-center gap-3">
                    <StatusBadge status={run.status} />
                    <div>
                      <div className="text-sm font-medium">{run.repository.name} · #{run.number}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {shortSha(run.commitSha)} · {run.commitMessage}
                      </div>
                    </div>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <div>{formatDuration(run.durationMs)}</div>
                    <div>{timeAgo(run.startedAt)}</div>
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Projects</CardTitle>
              <Link href="/repositories" className="text-sm text-primary hover:underline flex items-center gap-1">
                All <ArrowRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/repositories/${p.id}`}
                  className="block rounded-lg border border-border p-3 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{p.name}</span>
                    <span className="text-xs text-muted-foreground">{p.successRate}%</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{p.framework} · {p.language}</div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-success"
                      style={{ width: `${p.successRate}%` }}
                    />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
