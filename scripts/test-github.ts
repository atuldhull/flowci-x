import { parseRepoInput, fetchRepository } from "../src/lib/integrations/github-fetch";
import { detectStack } from "../src/lib/engine/stack-detector";
import { compilePipeline, buildDefaultGraph } from "../src/lib/engine/pipeline-compiler";

const REPOS = [
  "vercel/ai-chatbot",
  "tiangolo/fastapi",
  "gin-gonic/gin",
  "facebook/react",
];

async function main() {
  for (const input of REPOS) {
    const p = parseRepoInput(input)!;
    try {
      const { meta, files } = await fetchRepository(p.owner, p.repo);
      const profile = detectStack(files);
      const compiled = compilePipeline(buildDefaultGraph(profile), { stack: profile });
      console.log(
        `\n● ${meta.fullName}  (${files.length} root files found)\n` +
        `   detected: ${profile.framework} / ${profile.language} / ${profile.packageManager} / ${profile.runtime}\n` +
        `   deploy:   ${profile.deployTarget}   confidence: ${profile.confidence}\n` +
        `   signals:  ${profile.signals.join(", ")}\n` +
        `   compiled: ${compiled.ok ? "valid YAML, " + compiled.order.length + " jobs" : "ERRORS"}`,
      );
    } catch (e) {
      console.log(`\n● ${input}  → ERROR: ${e instanceof Error ? e.message : e}`);
    }
  }
  process.exit(0);
}
main();
