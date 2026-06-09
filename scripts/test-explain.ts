import { explainFailure } from "../src/lib/engine/failure-explainer";

async function main() {
  const cases = [
    {
      name: "missing dependency",
      logs: "> jest\nFAIL src/x.test.ts\nCannot find module '@testing-library/react'\nProcess completed with exit code 1",
    },
    {
      name: "missing env var",
      logs: "> next build\nError: Environment variable DATABASE_URL is required\nprocess.env.DATABASE_URL is undefined",
    },
    {
      name: "node version",
      logs: "npm warn EBADENGINE Unsupported engine\nThe engine \"node\" is incompatible with this module. Expected node >=20",
    },
    {
      name: "oom build",
      logs: "FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory\nexit code 137",
    },
  ];
  for (const c of cases) {
    const r = await explainFailure({ logs: c.logs, stack: { framework: "Next.js" } });
    console.log(`[${c.name}] -> category=${r.category} | rootCause="${r.rootCause}" | conf=${r.confidence} | provider=${r.provider}`);
  }
  process.exit(0);
}
main();
