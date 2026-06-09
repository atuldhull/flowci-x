import { PrismaClient } from "@prisma/client";
import { CURATED_KB } from "../src/lib/ai/knowledge-base-data";
import { embed, EMBED_DIM } from "../src/lib/ai/embeddings";
import { buildDefaultGraph, compilePipeline } from "../src/lib/engine/pipeline-compiler";
import type { StackProfile } from "../src/lib/types";

const prisma = new PrismaClient();

const FAILED_LOG = `> flowci-web@0.1.0 test
> jest --ci

 PASS  src/lib/utils.test.ts
 FAIL  src/components/AiPanel.test.tsx
  ● Test suite failed to run

    Cannot find module '@testing-library/react' from 'src/components/AiPanel.test.tsx'

      2 | import { render, screen } from '@testing-library/react';
        | ^
      3 |

    at Resolver._throwModNotFoundError (node_modules/jest-resolve/build/resolver.js:427:11)

Test Suites: 1 failed, 1 passed, 2 total
Tests:       1 failed, 6 passed, 7 total
Process completed with exit code 1`;

const SUCCESS_LOG = `> flowci-web@0.1.0 build
> next build

  ▲ Next.js 15.1.3
  Creating an optimized production build ...
 ✓ Compiled successfully
 ✓ Linting and checking validity of types
 ✓ Collecting page data
 ✓ Generating static pages (8/8)
Process completed with exit code 0`;

async function main() {
  console.log("🌱 Seeding FlowCI X...");

  // Clean slate (respect FK order)
  await prisma.embedding.deleteMany();
  await prisma.knowledgeBase.deleteMany();
  await prisma.fixPr.deleteMany();
  await prisma.explanation.deleteMany();
  await prisma.deployment.deleteMany();
  await prisma.runStep.deleteMany();
  await prisma.run.deleteMany();
  await prisma.pipelineNode.deleteMany();
  await prisma.pipeline.deleteMany();
  await prisma.repository.deleteMany();
  await prisma.user.deleteMany();

  // ── User ──
  const user = await prisma.user.create({
    data: {
      login: "demo-builder",
      name: "Demo Builder",
      email: "demo@flowci.app",
      avatarUrl: "https://avatars.githubusercontent.com/u/9919?v=4",
      githubId: "demo-1",
    },
  });

  // ── Repositories with stack profiles ──
  const stacks: Record<string, StackProfile> = {
    web: {
      language: "TypeScript", framework: "Next.js", packageManager: "npm",
      runtime: "node-20", buildCommand: "npm run build", installCommand: "npm ci",
      testCommand: "npm test", deployTarget: "vercel", confidence: 0.92,
      summary: "Next.js 15 App Router web app (TypeScript, npm). Deploys to Vercel.",
      signals: ["package.json", "tsconfig.json", "framework:Next.js"], needsLlm: false,
    },
    api: {
      language: "Python", framework: "FastAPI", packageManager: "pip",
      runtime: "python-3.11", buildCommand: "pip install -r requirements.txt",
      installCommand: "pip install -r requirements.txt", testCommand: "pytest",
      deployTarget: "render", confidence: 0.88,
      summary: "FastAPI service (Python 3.11). Deploys to Render.",
      signals: ["requirements.txt", "framework:FastAPI"], needsLlm: false,
    },
    bot: {
      language: "TypeScript", framework: "NestJS", packageManager: "pnpm",
      runtime: "node-20", buildCommand: "pnpm build", installCommand: "pnpm install",
      testCommand: "pnpm test", deployTarget: "railway", confidence: 0.9,
      summary: "NestJS API (TypeScript, pnpm). Deploys to Railway.",
      signals: ["package.json", "pnpm-lock.yaml", "framework:NestJS"], needsLlm: false,
    },
  };

  const repoDefs = [
    { key: "web", fullName: "demo-builder/ai-native-builder", name: "ai-native-builder", desc: "AI-native project scaffolder + dashboard", lang: "TypeScript", framework: "Next.js", stars: 128 },
    { key: "api", fullName: "demo-builder/insight-api", name: "insight-api", desc: "Analytics API powering the dashboard", lang: "Python", framework: "FastAPI", stars: 54 },
    { key: "bot", fullName: "demo-builder/deploy-bot", name: "deploy-bot", desc: "ChatOps deploy assistant", lang: "TypeScript", framework: "NestJS", stars: 31 },
  ] as const;

  const repos: Record<string, { id: string }> = {};

  for (const def of repoDefs) {
    const stack = stacks[def.key];
    const repo = await prisma.repository.create({
      data: {
        userId: user.id,
        fullName: def.fullName,
        name: def.name,
        owner: "demo-builder",
        description: def.desc,
        htmlUrl: `https://github.com/${def.fullName}`,
        language: def.lang,
        framework: def.framework,
        stars: def.stars,
        stackProfile: JSON.stringify(stack),
      },
    });
    repos[def.key] = repo;

    // Pipeline from default graph + real compiler
    const graph = buildDefaultGraph(stack);
    const compiled = compilePipeline(graph, { stack, workflowName: `${def.name} CI` });
    const pipeline = await prisma.pipeline.create({
      data: {
        repositoryId: repo.id,
        name: "Default Pipeline",
        graph: JSON.stringify(graph),
        compiledYaml: compiled.yaml,
      },
    });
    for (const node of graph.nodes) {
      await prisma.pipelineNode.create({
        data: {
          pipelineId: pipeline.id,
          nodeKey: node.id,
          type: node.data.type,
          label: node.data.label,
          positionX: node.position.x,
          positionY: node.position.y,
        },
      });
    }

    // Runs history for analytics
    const history = def.key === "web"
      ? ["success", "success", "failed", "success", "success", "failed", "success", "success"]
      : def.key === "api"
      ? ["success", "success", "success", "failed", "success", "success"]
      : ["failed", "success", "success", "success", "success"];

    let runNumber = history.length;
    for (let i = 0; i < history.length; i++) {
      const status = history[i];
      const daysAgo = history.length - i;
      const startedAt = new Date(Date.now() - daysAgo * 86400_000);
      const run = await prisma.run.create({
        data: {
          repositoryId: repo.id,
          pipelineId: pipeline.id,
          number: runNumber - i,
          status,
          trigger: "push",
          branch: "main",
          commitSha: Math.random().toString(16).slice(2, 12),
          commitMessage: status === "failed" ? "feat: add AI explanation panel" : "chore: routine update",
          riskScore: status === "failed" ? 0.71 : 0.18,
          durationMs: 40_000 + Math.floor(Math.random() * 80_000),
          startedAt,
          finishedAt: new Date(startedAt.getTime() + 60_000),
        },
      });

      const stepNames: [string, string][] = [
        ["Setup", "setup"], ["Lint", "lint"], ["Build", "build"], ["Test", "test"],
      ];
      for (let s = 0; s < stepNames.length; s++) {
        const [name, type] = stepNames[s];
        const isFailingStep = status === "failed" && type === "test";
        await prisma.runStep.create({
          data: {
            runId: run.id,
            name,
            nodeType: type,
            orderIndex: s,
            status: status === "failed" ? (s < 3 ? "success" : "failed") : "success",
            exitCode: isFailingStep ? 1 : 0,
            logs: isFailingStep ? FAILED_LOG : SUCCESS_LOG,
            durationMs: 10_000 + s * 5_000,
          },
        });
      }

      // For the most recent failed web run, attach AI explanation + fix PR
      if (def.key === "web" && status === "failed" && i === 2) {
        const explanation = await prisma.explanation.create({
          data: {
            runId: run.id,
            category: "dependency",
            rootCause: "Missing npm dependency",
            explanation:
              "The Test step failed because the test imports '@testing-library/react', but that package is not installed (it's missing from package.json). Jest couldn't resolve the module, so the suite failed with exit code 1.",
            suggestedFix:
              "Add @testing-library/react to devDependencies and reinstall: `npm install -D @testing-library/react`. Commit the updated package.json and lock file.",
            patch:
              "--- a/package.json\n+++ b/package.json\n@@ devDependencies @@\n   \"devDependencies\": {\n+    \"@testing-library/react\": \"^16.0.0\",\n   }",
            confidence: 0.88,
            provider: "mock",
            references: JSON.stringify([{ title: "Missing npm dependency", category: "dependency" }]),
          },
        });
        await prisma.fixPr.create({
          data: {
            explanationId: explanation.id,
            status: "opened",
            branch: "flowci/fix-missing-testing-library",
            title: "fix: add missing @testing-library/react dependency",
            body: "FlowCI X detected a missing test dependency and proposes adding it. Please review before merging.",
            diff: explanation.patch,
            prNumber: 42,
            prUrl: `https://github.com/${def.fullName}/pull/42`,
            validation: JSON.stringify({ diffSyntaxOk: true, applyOk: true, scopeOk: true, parseOk: true }),
          },
        });
        await prisma.run.update({ where: { id: run.id }, data: { status: "fix_proposed" } });
      }
    }

    // Deployments
    if (stack.deployTarget !== "docker") {
      await prisma.deployment.create({
        data: {
          repositoryId: repo.id,
          provider: stack.deployTarget,
          environment: "production",
          status: "live",
          url: `https://${def.name}.${stack.deployTarget}.app`,
          commitSha: Math.random().toString(16).slice(2, 12),
        },
      });
    }
  }

  // ── Knowledge base + embeddings ──
  for (const entry of CURATED_KB) {
    const kb = await prisma.knowledgeBase.create({
      data: {
        category: entry.category,
        title: entry.title,
        signature: entry.signature,
        symptom: entry.symptom,
        rootCause: entry.rootCause,
        fix: entry.fix,
        language: entry.language,
        framework: entry.framework,
        source: "curated",
      },
    });
    await prisma.embedding.create({
      data: {
        knowledgeBaseId: kb.id,
        vector: JSON.stringify(embed(entry.signature)),
        dim: EMBED_DIM,
        model: "local-hash-embed",
      },
    });
  }

  const counts = {
    users: await prisma.user.count(),
    repositories: await prisma.repository.count(),
    pipelines: await prisma.pipeline.count(),
    runs: await prisma.run.count(),
    explanations: await prisma.explanation.count(),
    knowledgeBase: await prisma.knowledgeBase.count(),
  };
  console.log("✅ Seed complete:", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
