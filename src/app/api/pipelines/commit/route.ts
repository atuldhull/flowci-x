import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { commitWorkflowPr, githubConfigured } from "@/lib/integrations/github-actions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ repositoryId: z.string() });

// Commit a repo's compiled pipeline YAML to .github/workflows via a PR, so the
// pipeline runs for real on GitHub Actions. Real when GITHUB_TOKEN is set,
// simulated otherwise (the local run simulator remains the offline path).
export async function POST(req: Request) {
  try {
    const { repositoryId } = Body.parse(await req.json());

    const repo = await prisma.repository.findUnique({
      where: { id: repositoryId },
      include: { pipelines: { where: { isActive: true }, take: 1 } },
    });
    if (!repo) return NextResponse.json({ error: "Repository not found" }, { status: 404 });

    const yaml = repo.pipelines[0]?.compiledYaml;
    if (!yaml) {
      return NextResponse.json({ error: "No compiled pipeline YAML to commit" }, { status: 400 });
    }

    const result = await commitWorkflowPr({
      repoFullName: repo.fullName,
      baseBranch: repo.defaultBranch,
      yaml,
    });
    return NextResponse.json({ ...result, configured: githubConfigured() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Commit failed" },
      { status: 400 },
    );
  }
}
