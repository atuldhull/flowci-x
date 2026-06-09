import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { detectStack } from "@/lib/engine/stack-detector";
import { buildDefaultGraph, compilePipeline } from "@/lib/engine/pipeline-compiler";
import { parseRepoInput, fetchRepository } from "@/lib/integrations/github-fetch";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ repo: z.string().min(1) });

export async function POST(req: Request) {
  try {
    const { repo } = Body.parse(await req.json());
    const parsed = parseRepoInput(repo);
    if (!parsed) {
      return NextResponse.json({ error: "Use 'owner/repo' or a GitHub URL." }, { status: 400 });
    }

    // 1. Fetch REAL repo data from GitHub (raw-first, rate-limit resilient)
    const { meta, files } = await fetchRepository(parsed.owner, parsed.repo);

    // 2. Run the REAL stack detector on REAL files
    const profile = detectStack(files);

    // 3. Generate + compile a real pipeline
    const graph = buildDefaultGraph(profile);
    const compiled = compilePipeline(graph, { stack: profile, workflowName: `${meta.name} CI` });

    // 4. Persist as a connected repository (idempotent on owner/repo).
    // Attributed to the signed-in GitHub user when OAuth is set up, else the demo user.
    const user = await getCurrentUser();

    const repository = await prisma.repository.upsert({
      where: { userId_fullName: { userId: user.id, fullName: meta.fullName } },
      update: {
        description: meta.description,
        htmlUrl: meta.htmlUrl,
        language: profile.language,
        framework: profile.framework,
        stars: meta.stars,
        private: meta.private,
        defaultBranch: meta.defaultBranch,
        stackProfile: JSON.stringify(profile),
      },
      create: {
        userId: user.id,
        fullName: meta.fullName,
        name: meta.name,
        owner: meta.owner,
        description: meta.description,
        htmlUrl: meta.htmlUrl,
        language: profile.language,
        framework: profile.framework,
        stars: meta.stars,
        private: meta.private,
        defaultBranch: meta.defaultBranch,
        stackProfile: JSON.stringify(profile),
      },
    });

    const existing = await prisma.pipeline.findFirst({ where: { repositoryId: repository.id } });
    if (existing) {
      await prisma.pipelineNode.deleteMany({ where: { pipelineId: existing.id } });
      await prisma.pipeline.update({
        where: { id: existing.id },
        data: { graph: JSON.stringify(graph), compiledYaml: compiled.yaml, version: { increment: 1 } },
      });
      await Promise.all(graph.nodes.map((n) =>
        prisma.pipelineNode.create({
          data: { pipelineId: existing.id, nodeKey: n.id, type: n.data.type, label: n.data.label, positionX: n.position.x, positionY: n.position.y },
        }),
      ));
    } else {
      const pipeline = await prisma.pipeline.create({
        data: { repositoryId: repository.id, name: "Default Pipeline", graph: JSON.stringify(graph), compiledYaml: compiled.yaml },
      });
      await Promise.all(graph.nodes.map((n) =>
        prisma.pipelineNode.create({
          data: { pipelineId: pipeline.id, nodeKey: n.id, type: n.data.type, label: n.data.label, positionX: n.position.x, positionY: n.position.y },
        }),
      ));
    }

    return NextResponse.json({
      repository: { id: repository.id, fullName: meta.fullName, htmlUrl: meta.htmlUrl, stars: meta.stars },
      profile,
      fileCount: files.length,
      yaml: compiled.yaml,
      compileOk: compiled.ok,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Analysis failed" },
      { status: 400 },
    );
  }
}
