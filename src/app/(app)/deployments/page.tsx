import { getDeployments, getProjects } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";
import { DeployTrigger } from "@/components/deploy-trigger";
import { timeAgo, shortSha } from "@/lib/utils";
import { Rocket, ExternalLink, RotateCcw } from "lucide-react";

export const dynamic = "force-dynamic";

const PROVIDER_LABEL: Record<string, string> = { vercel: "Vercel", railway: "Railway", render: "Render" };

export default async function DeploymentsPage() {
  const [deployments, projects] = await Promise.all([getDeployments(), getProjects()]);
  const repos = projects.map((p) => ({ id: p.id, name: p.name, deployTarget: p.stack?.deployTarget ?? null }));

  return (
    <div>
      <PageHeader
        title="Deployment Center"
        description="Where successful builds go live. Providers are recommended automatically from the detected stack."
      >
        <DeployTrigger repos={repos} />
      </PageHeader>
      <div className="grid gap-4 p-4 md:grid-cols-2 md:p-8 xl:grid-cols-3">
        {deployments.map((d) => (
          <Card key={d.id} className="transition-colors hover:border-primary/40">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Rocket className="size-4" />
                  </div>
                  <span className="font-medium">{d.repository.name}</span>
                </div>
                <StatusBadge status={d.status} />
              </div>

              <div className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Provider</span>
                  <Badge variant="secondary">{PROVIDER_LABEL[d.provider] ?? d.provider}</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Environment</span>
                  <span>{d.environment}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Commit</span>
                  <span className="font-mono text-xs">{shortSha(d.commitSha)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Updated</span>
                  <span>{timeAgo(d.updatedAt)}</span>
                </div>
              </div>

              {d.url && (
                <a href={d.url} className="mt-4 flex items-center justify-center gap-1 rounded-lg border border-border py-2 text-sm text-primary transition-colors hover:bg-accent">
                  <ExternalLink className="size-3.5" /> {d.url.replace("https://", "")}
                </a>
              )}
              <div className="mt-2 flex items-center justify-center gap-1 text-xs text-muted-foreground">
                <RotateCcw className="size-3" /> Rollback available
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
