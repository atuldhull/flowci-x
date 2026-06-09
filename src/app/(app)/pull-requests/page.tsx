import { getFixPrs } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/status-badge";
import { CodeBlock } from "@/components/code-block";
import { safeParse, timeAgo } from "@/lib/utils";
import { GitPullRequest, ShieldCheck, ExternalLink, GitBranch } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function PullRequestsPage() {
  const prs = await getFixPrs();

  return (
    <div>
      <PageHeader
        title="Pull Request Center"
        description="AI-generated fixes. Validated, scoped, and always human-reviewed — never auto-merged."
      />
      <div className="space-y-4 p-4 md:p-8">
        {prs.length === 0 && (
          <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">No fix PRs yet. They appear here when the Self-Healing Agent proposes a fix.</CardContent></Card>
        )}
        {prs.map((pr) => {
          const v = safeParse<Record<string, boolean>>(pr.validation, {});
          const repo = pr.explanation.run.repository;
          return (
            <Card key={pr.id}>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <GitPullRequest className="size-5" />
                    </div>
                    <div>
                      <div className="font-medium">{pr.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{repo.fullName}</span>
                        <GitBranch className="size-3" /> <span className="font-mono">{pr.branch}</span>
                        <span>· {timeAgo(pr.updatedAt)}</span>
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={pr.status === "opened" ? "fix_proposed" : pr.status} />
                </div>

                <p className="mt-3 text-sm text-muted-foreground">{pr.body}</p>

                {/* Validation gate */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {[
                    ["Diff syntax", v.diffSyntaxOk],
                    ["Applies cleanly", v.applyOk],
                    ["In scope", v.scopeOk],
                    ["Parses", v.parseOk],
                  ].map(([label, ok]) => (
                    <Badge key={label as string} variant={ok ? "success" : "secondary"}>
                      <ShieldCheck className="size-3" /> {label as string}
                    </Badge>
                  ))}
                </div>

                {pr.diff && <div className="mt-3"><CodeBlock code={pr.diff} language="diff" maxHeight={200} /></div>}

                {pr.prUrl && (
                  <a href={pr.prUrl} className="mt-3 inline-flex items-center gap-1 text-sm text-primary hover:underline">
                    View PR #{pr.prNumber} on GitHub <ExternalLink className="size-3" />
                  </a>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
