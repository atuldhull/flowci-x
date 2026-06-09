import Link from "next/link";
import { getProjects } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";
import { ConnectRepo } from "@/components/connect-repo";
import { timeAgo } from "@/lib/utils";
import { Star, GitBranch, ExternalLink } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RepositoriesPage() {
  const projects = await getProjects();

  return (
    <div>
      <PageHeader title="Repositories" description="Connect a real GitHub repo or browse your connected ones." />

      <div className="p-4 md:p-8">
        <ConnectRepo />
      </div>

      <div className="grid gap-4 px-4 pb-8 md:grid-cols-2 md:px-8 xl:grid-cols-3">
        {projects.map((p) => (
          <Link key={p.id} href={`/repositories/${p.id}`}>
            <Card className="h-full transition-all hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5">
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <GitBranch className="size-4 text-muted-foreground" />
                    <span className="font-semibold">{p.name}</span>
                  </div>
                  {p.lastRun && <StatusBadge status={p.lastRun.status} />}
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{p.description}</p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Badge variant="secondary">{p.framework}</Badge>
                  <Badge variant="outline">{p.language}</Badge>
                  {p.stack && <Badge variant="outline">{p.stack.packageManager}</Badge>}
                  {p.deployment && <Badge variant="success">{p.deployment.provider}</Badge>}
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Star className="size-3" /> {p.stars}</span>
                  <span>{p.totalRuns} runs · {p.successRate}% pass</span>
                  <span>{timeAgo(p.updatedAt)}</span>
                </div>

                {p.deployment?.url && (
                  <div className="mt-3 flex items-center gap-1 truncate text-xs text-primary">
                    <ExternalLink className="size-3" /> {p.deployment.url}
                  </div>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
