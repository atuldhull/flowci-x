import { NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/integrations/github-actions";
import { ingestWorkflowRun } from "@/lib/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GitHub webhook receiver. Verifies the HMAC-SHA256 signature against
// GITHUB_WEBHOOK_SECRET, then ingests `workflow_run` events so real GitHub
// Actions runs show up in FlowCI's run history (replacing the local simulator
// once the pipeline is committed to the repo).
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-hub-signature-256");
  if (!verifyWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "Invalid or missing signature" }, { status: 401 });
  }

  const eventType = req.headers.get("x-github-event");
  if (eventType === "ping") return NextResponse.json({ ok: true, pong: true });
  if (eventType !== "workflow_run") return NextResponse.json({ ok: true, ignored: eventType });

  let payload: {
    workflow_run?: {
      id: number; head_sha: string; head_branch: string; status: string;
      conclusion: string | null; event: string; name: string | null;
    };
    repository?: { full_name?: string };
  };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON payload" }, { status: 400 });
  }

  const wr = payload.workflow_run;
  const repoFullName = payload.repository?.full_name;
  if (!wr || !wr.id || !repoFullName) {
    return NextResponse.json({ error: "Missing workflow_run or repository" }, { status: 400 });
  }

  const result = await ingestWorkflowRun({
    repoFullName,
    run: {
      githubRunId: String(wr.id),
      headSha: wr.head_sha,
      headBranch: wr.head_branch,
      status: wr.status,
      conclusion: wr.conclusion,
      event: wr.event,
      name: wr.name,
    },
  });
  return NextResponse.json(result);
}
