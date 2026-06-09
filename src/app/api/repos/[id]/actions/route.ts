import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fetchActionsRuns, githubConfigured } from "@/lib/integrations/github-actions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Read live GitHub Actions runs for a connected repo. Returns configured:false
// (not an error) when no token is set, so the UI can show the local-sim notice.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!githubConfigured()) {
    return NextResponse.json({
      configured: false,
      runs: [],
      message: "Set GITHUB_TOKEN to read live GitHub Actions runs. Until then, runs use the local simulator.",
    });
  }

  const repo = await prisma.repository.findUnique({ where: { id } });
  if (!repo) return NextResponse.json({ error: "Repository not found" }, { status: 404 });

  try {
    const runs = await fetchActionsRuns(repo.fullName);
    return NextResponse.json({ configured: true, runs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Actions fetch failed" },
      { status: 502 },
    );
  }
}
