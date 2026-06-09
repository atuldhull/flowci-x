import { getDashboardStats, getProjects } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RunsAreaChart, CategoryPieChart, SuccessBarChart } from "@/components/charts";
import { formatDuration } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const [stats, projects] = await Promise.all([getDashboardStats(), getProjects()]);
  const perRepo = projects.map((p) => ({ name: p.name, rate: p.successRate }));

  const kpis = [
    { label: "Success rate", value: `${stats.successRate}%` },
    { label: "Total runs", value: stats.runCount },
    { label: "Avg duration", value: formatDuration(stats.avgDuration) },
    { label: "Failures analyzed", value: stats.failed },
  ];

  return (
    <div>
      <PageHeader title="Analytics" description="Reliability and performance across all pipelines." />
      <div className="space-y-6 p-4 md:p-8">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {kpis.map((k) => (
            <Card key={k.label}>
              <CardContent className="p-5">
                <div className="text-xs text-muted-foreground">{k.label}</div>
                <div className="mt-2 text-3xl font-bold">{k.value}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Run activity (14 days)</CardTitle>
          </CardHeader>
          <CardContent><RunsAreaChart data={stats.timeline} /></CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Success rate by repository</CardTitle></CardHeader>
            <CardContent><SuccessBarChart data={perRepo} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Failure categories</CardTitle></CardHeader>
            <CardContent><CategoryPieChart data={stats.categories} /></CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
