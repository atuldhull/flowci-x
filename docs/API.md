# FlowCI X — API Reference

All endpoints are Next.js Route Handlers running on the Node runtime under `/api`.
Requests/responses are JSON. Inputs are validated with **zod**; invalid bodies return
`400 { "error": "..." }`.

Base URL (local): `http://localhost:3003`

---

## `GET /api/health`
Liveness + dependency check.

```json
{ "status": "ok", "service": "flowci-x", "db": "up", "llmProvider": "mock", "time": "..." }
```

---

## `POST /api/github/analyze`
**Connect a REAL public GitHub repo.** Fetches the live file tree + manifest contents
(raw-first, so it works unauthenticated), runs the real stack detector, generates +
compiles a pipeline, and persists it as a connected repository. Set `GITHUB_TOKEN` for
private repos / higher limits.

**Request** → `{ "repo": "owner/name" | "https://github.com/owner/name" }`
**Response**
```json
{ "repository": { "id","fullName","htmlUrl","stars" }, "profile": StackProfile,
  "fileCount": 42, "yaml": "name: ...", "compileOk": true }
```
Verified live: `tiangolo/fastapi` → FastAPI/Python/render, `vercel/ai-chatbot` → Next.js/TS/Vercel, `gin-gonic/gin` → Go.

## `POST /api/detect`
Detect the technology stack from a supplied list of files (used internally / for testing).

**Request**
```json
{ "files": [ { "path": "package.json", "content": "{...}" }, { "path": "pnpm-lock.yaml" } ] }
```

**Response** → `{ "profile": StackProfile }`
```json
{
  "profile": {
    "language": "TypeScript", "framework": "Next.js", "packageManager": "pnpm",
    "runtime": "node-20", "buildCommand": "next build", "installCommand": "pnpm install",
    "testCommand": "npm test", "deployTarget": "vercel", "confidence": 0.9,
    "summary": "Next.js project (TypeScript, pnpm)...", "signals": ["package.json","tsconfig.json"],
    "needsLlm": false
  }
}
```

---

## `POST /api/compile`
Compile a visual pipeline graph into GitHub Actions YAML.

**Request**
```json
{
  "graph": { "nodes": [ { "id": "n1", "position": {"x":0,"y":0}, "data": {"type":"trigger","label":"Trigger"} } ], "edges": [] },
  "stack": { "framework": "Next.js", "runtime": "node-20", "packageManager": "npm" },
  "workflowName": "FlowCI X Pipeline",
  "pipelineId": "optional — if set, the compiled YAML is persisted"
}
```

**Response** → `CompileResult`
```json
{ "yaml": "name: ...\non:\n  push:\n...", "order": ["n_setup","n_build","n_test"], "warnings": [], "errors": [], "ok": true }
```
Errors include cycle detection (`"Pipeline contains a cycle…"`) and missing trigger.

---

## `POST /api/explain`
Explain a failed run from its logs (RAG + rule-based or LLM).

**Request**
```json
{ "logs": "Cannot find module '@testing-library/react'\nexit code 1", "stack": { "framework": "Next.js" }, "diff": "optional unified diff", "runId": "optional — persists the explanation" }
```

**Response** → `ExplanationResult`
```json
{
  "category": "dependency", "rootCause": "Missing npm dependency",
  "explanation": "The test step failed because ...", "suggestedFix": "npm install ...",
  "patch": "--- a/package.json\n+++ b/package.json\n...", "confidence": 0.81,
  "provider": "mock", "references": [ { "id": "...", "title": "Missing npm dependency", "category": "dependency", "score": 0.62, "fix": "..." } ]
}
```

---

## `POST /api/predict`
Predictive failure risk for the next run.

**Request** (either pass a repo to derive history, or supply signals directly)
```json
{ "repositoryId": "optional", "recentStatuses": ["failed","failed","success"], "changedFiles": 60, "touchesLockfile": true, "touchesConfig": false, "hasTests": false, "hasLint": false }
```

**Response** → `RiskAssessment`
```json
{
  "score": 0.77, "level": "high",
  "factors": [ { "label": "Recent failure rate", "weight": 0.45, "detail": "2/2 ... failed." } ],
  "recommendations": [ "Add a Test node before Deploy ...", "Investigate the recurring failure ..." ]
}
```

---

## `POST /api/knowledge/search`
Vector search the failure knowledge base (offline RAG).

**Request** → `{ "query": "cannot find module react", "topK": 3 }`

**Response**
```json
{ "matches": [ { "id":"...", "title":"Missing npm dependency", "category":"dependency", "score":0.62, "fix":"..." } ] }
```

---

## `POST /api/chat`
AI DevOps assistant, grounded in live project data.

**Request** → `{ "message": "why did my last run fail?", "repoId": "optional" }`

**Response** → `{ "answer": "...", "provider": "mock|ollama|...", "sources": ["Missing npm dependency"] }`

---

## `POST /api/runs/simulate`
Trigger a live pipeline run (local execution engine — no GitHub runner needed).
Creates a run + queued steps from the repo's active pipeline.

**Request** → `{ "repositoryId": "...", "outcome": "success" | "fail" (optional) }`
**Response** → `{ "runId": "...", "number": 7, "steps": [ { "id","name","nodeType","status","orderIndex" } ] }`

## `POST /api/runs/:id/advance`
Advance a simulated run by one tick (stateless — outcome encoded in step logs).
Each call either starts the next queued step or completes the running one.

**Response**
```json
{ "steps": [...], "runStatus": "in_progress", "done": false, "failed": false,
  "failingStep": "Test", "failingLogs": "...(only when failed)" }
```
This is the **polling fallback** — clients only hit it on a timer if the SSE
stream below can't connect. On `failed` they call `/api/explain`.

## `GET /api/runs/:id/stream`  (Server-Sent Events)
The **primary** live-run transport: the server drives the run forward one tick
at a time (`RUN_TICK_MS` apart) and **pushes** each snapshot — no client polling.
Content type `text/event-stream`; consumed in the browser with `EventSource`.
The tick logic is shared with `/advance` via `src/lib/run-driver.ts`.

**Each event** → `data: { "steps": [...], "runStatus", "done", "failed", "failingStep?", "failingLogs?" }`
The stream closes after the event where `done` or `failed` is `true`, or when the
client disconnects. Runs anywhere a standard Next.js route handler runs — no
custom server, no extra dependency.

## `POST /api/fix-pr`
Self-Healing Agent: validate the AI patch and open a reviewable PR. **Idempotent** —
returns the existing PR if one was already proposed. With `GITHUB_TOKEN` set it commits
the validated diff to a branch via the Git Data API (`commitChanges`: tree → commit → ref,
under `.flowci/fixes/`) and opens a **real** PR; otherwise a realistic simulated one. A live
failure degrades to a simulated PR with a `warning`. **Never auto-merges.**

**Request** → `{ "explanationId": "..." }`
**Response** → `{ "fixPr": { "prNumber", "prUrl", "branch", "status", "validation" }, "simulated": true, "warning": "..." }`

## `POST /api/pipelines/commit`
Commit a repo's compiled pipeline YAML to `.github/workflows/flowci.yml` via a PR so it runs on
GitHub Actions. Real when `GITHUB_TOKEN` is set, simulated otherwise.
**Request** → `{ "repositoryId": "..." }`
**Response** → `{ "prNumber", "prUrl", "path", "simulated", "configured", "warning?" }`

## `GET /api/repos/:id/actions`
Read live GitHub Actions runs for a connected repo (15s cached). Returns `configured:false`
(not an error) when no `GITHUB_TOKEN` is set.
→ `{ "configured": true, "runs": [ { "id","status","conclusion","runStatus","headSha","htmlUrl",... } ] }`

## `POST /api/webhooks/github`
GitHub webhook receiver. Verifies the `X-Hub-Signature-256` HMAC against `GITHUB_WEBHOOK_SECRET`
(401 if missing/invalid), then ingests `workflow_run` events into the run history.
**Response** → `{ "ok": true, "runId": "...", "created": true }`

## `POST /api/deployments/trigger`
Trigger a deployment. Real when the provider's token + target id are set (Vercel/Railway/Render),
simulated otherwise. Persists a `Deployment` row either way. Provider defaults to the stack's
recommended `deployTarget`.
**Request** → `{ "repositoryId": "...", "provider": "vercel"|"railway"|"render" (optional), "runId": "..." (optional) }`
**Response** → `{ "deployment": {...}, "simulated", "configured", "warning?" }`

## `GET /api/auth/github/login` · `GET /api/auth/github/callback` · `GET|POST /api/auth/logout`
Self-contained GitHub OAuth (authorization-code + CSRF `state` + HMAC-signed session cookie).
Active only when `GITHUB_CLIENT_ID/SECRET` are set; otherwise the app uses the seeded demo user.
`login` redirects to GitHub; `callback` sets the session and redirects to `/dashboard`; `logout` clears it.

## `GET /api/projects`
List connected repositories with stack + run stats.
→ `{ "projects": [ { "id","name","framework","language","successRate","totalRuns","lastRun","deployment","stack" } ] }`

## `GET /api/runs/:id`
Run detail with steps, explanations, and linked fix PR.
→ `{ "run": { ...run, "steps": [...], "explanations": [...], "repository": {...} } }`

## `GET /api/analytics`
Aggregate dashboard stats.
→ `{ "repoCount","runCount","deployCount","successRate","avgDuration","timeline":[...], "categories":[...] }`

---

## Status / category vocabularies

Defined in [`src/lib/constants.ts`](../src/lib/constants.ts):

- **Run status:** `queued · in_progress · success · failed · ai_analyzing · explained · fix_proposed · cancelled`
- **Failure category:** `dependency · syntax · env · version · test · build · deploy · network · unknown`
- **Node types:** `trigger · setup · build · test · lint · security · deploy · notify · custom`
- **Deploy provider:** `vercel · railway · render` · **status:** `pending · building · live · failed · rolled_back`

## Error shape
```json
{ "error": "human-readable message" }   // HTTP 400 (validation) or 404 (not found)
```
