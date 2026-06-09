import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { safeParse } from "@/lib/utils";
import type { StackProfile } from "@/lib/types";
import { DEPLOY_PROVIDERS, type DeployProvider } from "@/lib/constants";
import { triggerDeployment, deployConfigured } from "@/lib/integrations/deploy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  repositoryId: z.string(),
  provider: z.enum(DEPLOY_PROVIDERS).optional(),
  runId: z.string().optional(),
  environment: z.string().optional(),
});

// Trigger a deployment for a repo. Real when the provider's token + target id
// are set, simulated otherwise. Persists a Deployment row either way.
export async function POST(req: Request) {
  try {
    const { repositoryId, provider, runId, environment } = Body.parse(await req.json());

    const repo = await prisma.repository.findUnique({ where: { id: repositoryId } });
    if (!repo) return NextResponse.json({ error: "Repository not found" }, { status: 404 });

    // Provider: explicit, else the stack's recommended deployTarget, else vercel.
    const stack = safeParse<StackProfile | null>(repo.stackProfile, null);
    const target = stack?.deployTarget as DeployProvider | undefined;
    const chosen: DeployProvider =
      provider ?? (target && DEPLOY_PROVIDERS.includes(target) ? target : "vercel");

    const run = runId ? await prisma.run.findUnique({ where: { id: runId } }) : null;

    const result = await triggerDeployment({
      provider: chosen,
      repoFullName: repo.fullName,
      commitSha: run?.commitSha ?? undefined,
      branch: repo.defaultBranch,
      environment: environment ?? "production",
    });

    const deployment = await prisma.deployment.create({
      data: {
        repositoryId: repo.id,
        runId: run?.id ?? null,
        provider: result.provider,
        environment: environment ?? "production",
        status: result.status,
        url: result.url,
        commitSha: run?.commitSha ?? null,
      },
    });

    return NextResponse.json({
      deployment,
      simulated: result.simulated,
      warning: result.warning,
      configured: deployConfigured(chosen),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Deploy failed" },
      { status: 400 },
    );
  }
}
