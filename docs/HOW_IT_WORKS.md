# How FlowCI X Works — The Complete Guide

This is the "read me to actually understand the project" file. Plain language,
no assumptions. It explains **what each part is, where it lives, what technology
powers it, and what you actually do with it.**

> New here? Read sections 1 → 2 → 9. Doing a viva/demo? Add 4, 6, 10, 11.

---

## 1. What FlowCI X is (in one breath)

A normal developer workflow is: *write code → push to GitHub → a "pipeline" builds
and tests it → it deploys to a server.* That pipeline is usually written in scary
YAML files, and when it breaks the error logs are cryptic.

**FlowCI X is an AI assistant that sits on top of that whole process.** It looks at
your project, figures out what it is, builds the pipeline *for* you (no YAML by hand),
watches it run, and when something breaks it explains *why* in plain English and offers
a fix. Think of it as a senior DevOps engineer that works for free, locally.

---

## 2. The end-to-end workflow (what actually happens)

This is the journey, step by step, and **which file does each step**:

| # | Step | What happens | Where in the code |
|---|------|--------------|-------------------|
| 1 | **Connect a repo** | You paste a GitHub URL. We fetch its real files. | `src/lib/integrations/github-fetch.ts` → `/api/github/analyze` |
| 2 | **Detect the stack** | We read `package.json` / `requirements.txt` / etc. and figure out the framework, language, package manager, runtime, and where to deploy. | `src/lib/engine/stack-detector.ts` (`detectStack`) |
| 3 | **Build a pipeline** | We auto-create a visual graph of steps (Trigger → Setup → Build → Test → Deploy). | `buildDefaultGraph()` in `pipeline-compiler.ts` |
| 4 | **Compile to YAML** | The visual graph is turned into a real GitHub Actions workflow file (with correct step ordering). | `compilePipeline()` in `pipeline-compiler.ts` |
| 5 | **Run it** | The pipeline executes step-by-step (live animation, server-pushed via SSE). | `/api/runs/simulate` + `/api/runs/[id]/stream` |
| 6 | **It fails** | A step errors out (e.g. a missing package). | `run-simulator.ts` produces realistic failure logs |
| 7 | **AI explains** | We read the logs, find similar past failures, and explain the root cause + fix in plain English with a confidence score. | `src/lib/engine/failure-explainer.ts` (`explainFailure`) |
| 8 | **Propose a fix** | We turn the fix into a code change, validate it's safe, and open a pull request for **you** to review. | `patch-validator.ts` + `/api/fix-pr` + `integrations/github.ts` |
| 9 | **Deploy** | A successful build goes live on a hosting provider. | Deployment Center page + `Deployment` model |

Two extra "always-on" helpers run alongside:
- **Predict failures before they happen** → `engine/predict.ts`
- **Chat about your projects** → `ai/assistant.ts` → `/api/chat`

---

## 3. The tech stack — what's used WHERE and WHY

Everything runs as **one Next.js app** (the website *and* the backend are the same
project — simpler to run). Here's every technology and the exact job it does:

### Frontend (what you see)
| Tech | Where it's used | What it does for you |
|---|---|---|
| **Next.js 15 (App Router)** | `src/app/**` | The website framework. Renders every page. |
| **TypeScript** | everything | Catches mistakes before you run the code. |
| **Tailwind CSS** | `src/app/globals.css`, `tailwind.config.ts` | All the styling. Colors/spacing come from "design tokens" (CSS variables). |
| **shadcn-style UI** | `src/components/ui/` (Button, Card, Badge) | Reusable building blocks for a clean look. Built with `cva` (no heavy libraries). |
| **React Flow** (`@xyflow/react`) | `src/app/(app)/builder/`, `components/pipeline/flow-node.tsx` | The **drag-and-drop pipeline canvas**. |
| **Recharts** | `src/components/charts.tsx` | The graphs on the Dashboard and Analytics pages. |
| **Framer Motion** | `src/app/page.tsx` (landing) | Smooth animations on the marketing page. |
| **lucide-react** | everywhere | All the icons. |
| **next-themes** | `components/theme-provider.tsx`, `theme-toggle.tsx` | Dark/light mode switch. |

### Backend (the brain — also Next.js, just the `api` folder)
| Tech | Where | What it does |
|---|---|---|
| **Next.js Route Handlers** | `src/app/api/**` | The API. Each folder = one endpoint (e.g. `/api/explain`). |
| **Prisma (ORM)** | `src/lib/db.ts`, `prisma/schema.prisma` | Talks to the database with normal TypeScript instead of raw SQL. |
| **SQLite** | `prisma/dev.db` | The database file. Zero setup. (Swappable for PostgreSQL.) |
| **zod** | every API route | Checks incoming data is valid before we trust it. |

### The AI layer
| Tech | Where | What it does |
|---|---|---|
| **LLM provider abstraction** | `src/lib/ai/llm.ts` | One switch (`LLM_PROVIDER`) chooses the AI brain: `mock` (offline), `ollama` (free local), `openai`, or `anthropic`. |
| **Local embeddings + RAG** | `src/lib/ai/embeddings.ts`, `knowledge-base.ts` | Turns text into numbers so we can find "similar past failures" by math (cosine similarity). No external vector database needed. |
| **Knowledge base** | `src/lib/ai/knowledge-base-data.ts` | A library of common failures + their fixes, that the AI looks things up in. |

### External world
| Tech | Where | What it does |
|---|---|---|
| **GitHub REST + raw.githubusercontent** | `src/lib/integrations/github-fetch.ts` | Reads real repositories. |
| **GitHub PR API** | `src/lib/integrations/github.ts` | Opens fix pull requests (real with a token, simulated without). |

> **Note on YAML:** the pipeline compiler **hand-writes** the GitHub Actions YAML
> (in `pipeline-compiler.ts`) instead of using a library, so we control every line
> and avoid a classic YAML gotcha where the word `on` gets turned into `true`.

---

## 4. The 10 features — what each one is and what you do with it

For each: **what it is**, **what you do with it**, **where the code is**, and whether
it's **real** or **simulated**.

### 1) Repository Intelligence 🟢 REAL
- **What:** Reads a repo's files and figures out the tech stack.
- **You:** Paste a GitHub repo on the Repositories page → instantly see framework, language, package manager, runtime, deploy target, and a confidence score.
- **Code:** `engine/stack-detector.ts`, `integrations/github-fetch.ts`, `components/connect-repo.tsx`.

### 2) Visual Pipeline Builder 🟢 REAL
- **What:** A drag-and-drop canvas of pipeline steps (nodes you connect with arrows).
- **You:** Go to **Builder**, add nodes (Build, Test, Deploy…), connect them, hit **Compile**.
- **Code:** `app/(app)/builder/page.tsx`, `components/pipeline/flow-node.tsx`.

### 3) Pipeline Compiler 🟢 REAL
- **What:** Converts your visual graph into a real GitHub Actions YAML file.
- **You:** Click Compile → see valid YAML you could drop into any repo. It checks for mistakes (loops, missing start node) and orders the jobs correctly.
- **Code:** `engine/pipeline-compiler.ts` (uses **topological sort** = figuring out what must run before what).

### 4) Live Execution Engine 🟡 REAL logic, SIMULATED runner
- **What:** Runs a pipeline and shows each step go green/red live.
- **You:** Hit **▶ Trigger run** on the Dashboard/Runs page and watch it animate.
- **Code:** `components/live-run-simulator.tsx`, `/api/runs/simulate`, `/api/runs/[id]/stream` (SSE push) + `/api/runs/[id]/advance` (poll fallback), `lib/run-driver.ts` (shared tick), `engine/run-simulator.ts`.
- **How it streams:** the browser opens an `EventSource` to `/stream`; the server drives the run and **pushes** each step update live (Server-Sent Events). If the stream can't connect it transparently falls back to polling `/advance`.
- **Why simulated:** a *real* run needs the workflow committed to GitHub and a GitHub Actions machine to execute it. We simulate the execution locally so you can demo without that — but every run is really saved to the database.
- **Real path (when configured):** the **repository detail page** has a **Commit to GitHub** button and a **Live GitHub Actions** panel. With `GITHUB_TOKEN` set, the button (`POST /api/pipelines/commit`) opens a PR adding `.github/workflows/flowci.yml`; once merged, GitHub Actions runs it for real. The panel (`GET /api/repos/[id]/actions`) reads live status, and `POST /api/webhooks/github` (HMAC-verified with `GITHUB_WEBHOOK_SECRET`) ingests `workflow_run` events into the run history. Code: `integrations/github-actions.ts`, `components/pipeline-github.tsx`.

### 5) AI Failure Explainer 🟢 REAL
- **What:** Reads failure logs and explains the root cause + fix in plain English.
- **You:** When a run fails, click **Analyze with AI** (or it auto-runs) → get category, root cause, explanation, suggested fix, confidence, and the sources it used.
- **Code:** `engine/failure-explainer.ts`, `components/ai-explain-panel.tsx`, `/api/explain`.

### 6) Self-Healing Agent 🟡 REAL logic, gated PR
- **What:** Turns the fix into a code patch, **validates it's safe**, and opens a pull request. **Never auto-merges.**
- **You:** Click **Open fix PR** → see a PR with passing validation checks.
- **Code:** `engine/patch-validator.ts`, `integrations/github.ts`, `/api/fix-pr`.
- **Why gated:** opening a *real* PR needs a `GITHUB_TOKEN`. With one, FlowCI commits the validated diff onto a branch via the Git Data API (`commitChanges`: tree → commit → ref, under `.flowci/fixes/`) and opens a real PR; without one it creates a realistic simulated PR. A live error degrades to a simulated PR (saved as a retryable `draft`) so the loop never breaks.

### 7) Deployment Intelligence 🟡 REAL recommendation, gated deploy
- **What:** Recommends a host (Vercel/Railway/Render) from the stack, triggers a deploy, and tracks deployments.
- **You:** Use the **Deploy** button on the Deployment Center (pick a repo + provider); see live URLs and rollback options.
- **Code:** Deployment Center page + `components/deploy-trigger.tsx`, `integrations/deploy.ts`, `/api/deployments/trigger`, `Deployment` model.
- **Why gated:** a *real* deploy needs the provider token + target id (e.g. `VERCEL_TOKEN`+`VERCEL_PROJECT_ID`). Without them it records a realistic simulated deployment.

### 7b) GitHub sign-in 🟡 gated OAuth (self-contained)
- **What:** Real "Sign in with GitHub" (authorization-code + CSRF `state` + HMAC-signed session cookie) replacing the seeded demo user.
- **You:** With `GITHUB_CLIENT_ID/SECRET` + `AUTH_SECRET` set, a Sign in / Sign out control appears in the app header; analyses are attributed to the signed-in user.
- **Code:** `lib/auth.ts`, `/api/auth/github/{login,callback}`, `/api/auth/logout`.
- **Why gated:** needs a GitHub OAuth app. Fails closed without `AUTH_SECRET` (never signs sessions with a dev fallback). Without OAuth, the app uses the seeded demo user.

### 8) Predictive Failure Analysis 🟢 REAL
- **What:** Predicts how likely your *next* run is to fail, with reasons.
- **You:** See a risk dial + the factors driving it on each repo page.
- **Code:** `engine/predict.ts`, `components/risk-widget.tsx`, `/api/predict`. It's a transparent weighted model (you can see every factor), not a black box.

### 9) AI DevOps Assistant 🟢 REAL
- **What:** A chatbot that knows about your repos, runs, and deployments.
- **You:** Go to **AI Assistant**, ask "why did my last run fail?" — it answers using your real data.
- **Code:** `ai/assistant.ts`, `/api/chat`, `app/(app)/assistant/page.tsx`.

### 10) Learning Knowledge Base 🟢 REAL
- **What:** A searchable library of failures + fixes that grows over time.
- **You:** It works behind the scenes (the explainer searches it). Confirmed fixes get added back (`learnFromFix`).
- **Code:** `ai/knowledge-base.ts`, `ai/knowledge-base-data.ts`, `ai/embeddings.ts`, `/api/knowledge/search`.

---

## 5. File-by-file map (the parts that matter)

```
src/lib/engine/         ← THE BRAIN (pure logic, no UI, fully testable)
  stack-detector.ts       detect framework/language/runtime from files
  pipeline-compiler.ts    visual graph → GitHub Actions YAML (+ validation, topo-sort)
  failure-explainer.ts    logs → root cause + fix (RAG + rules/LLM)
  predict.ts              risk score for the next run
  patch-validator.ts      is this AI code-change safe to PR?
  run-simulator.ts        drive a fake-but-realistic run

src/lib/ai/             ← THE AI PLUMBING
  llm.ts                  pick + call the AI model (mock/ollama/openai/anthropic)
  embeddings.ts           turn text into vectors for similarity search
  knowledge-base.ts       search the failure library (RAG)
  knowledge-base-data.ts  the curated failures + fixes
  assistant.ts            the chat assistant logic

src/lib/integrations/   ← THE OUTSIDE WORLD
  github-fetch.ts         read a real public repo
  github.ts               open a fix pull request

src/lib/                ← SHARED
  db.ts                   database connection (Prisma)
  queries.ts              reusable database reads for pages
  types.ts                shared TypeScript shapes
  constants.ts            allowed values (statuses, node types…)
  utils.ts                small helpers (formatting, cn)

src/app/api/            ← THE ENDPOINTS (backend)
  github/analyze, detect, compile, explain, predict, chat,
  knowledge/search, runs/simulate, runs/[id]/stream, runs/[id]/advance, fix-pr, ...

src/app/(app)/          ← THE PAGES (frontend, behind the sidebar)
  dashboard, repositories, builder, runs, pull-requests,
  deployments, analytics, assistant, settings

src/components/         ← REUSABLE UI
  connect-repo, live-run-simulator, ai-explain-panel, risk-widget,
  charts, code-block, status-badge, app-sidebar, ui/*

prisma/                 ← DATA
  schema.prisma           the 11 database tables
  seed.ts                 demo data + the knowledge base

scripts/                ← PROOF IT WORKS
  test-engines.ts         smoke test the core algorithms
  test-explain.ts         test the failure explainer
  test-github.ts          test real repo analysis
```

---

## 6. How the AI actually works (plain language)

The clever part is the **Failure Explainer**. Here's the pipeline, in order:

1. **Parse the logs** (`parseLogs`) — find the step that failed and the exact error,
   and throw away the noise (we keep only a small "error window").
2. **Make a signature** — clean up the error text (remove file paths, random IDs) so
   similar errors look the same.
3. **RAG search** (`searchKnowledgeBase`) — *RAG = Retrieval-Augmented Generation.* We
   turn the signature into a list of numbers (an **embedding**, via `embed()`), and
   compare it to every known failure's numbers using **cosine similarity**. The closest
   matches are the "most similar past failures."
4. **Reason about it:**
   - If no AI model is configured (`LLM_PROVIDER=mock`, the default): we use **rules** —
     high-precision pattern matching (e.g. "cannot find module" → dependency problem)
     plus the best knowledge-base match. Deterministic, instant, free.
   - If a real model *is* configured (Ollama/OpenAI/Anthropic): we build a tight prompt
     (the error window + stack + similar failures) and ask the model for a JSON answer.
5. **Validate** the answer against a strict schema (with **zod**) so the UI never gets
   garbage. If the model is unreachable, we **fall back to the rules** automatically.

> **Why "mock" isn't fake:** the default explainer is rule-based, not random. It really
> analyzes the logs and really searches the knowledge base — it just doesn't use a large
> language model unless you turn one on. You have **Ollama installed**, so set
> `LLM_PROVIDER=ollama` in `.env` for full conversational AI, still 100% free and local.

---

## 7. The database — what's stored and why

11 tables (see `prisma/schema.prisma` and [DATABASE.md](DATABASE.md)). The short version:

| Table | Holds | Plain meaning |
|---|---|---|
| `users` | accounts | who you are |
| `repositories` | repos + detected stack | the projects you connected |
| `pipelines` / `pipeline_nodes` | the visual graph + compiled YAML | your build recipe |
| `runs` / `run_steps` | each execution + per-step status/logs | the history of builds |
| `explanations` | AI failure analysis | why a build broke |
| `fix_prs` | the proposed pull requests | the AI's suggested fixes |
| `deployments` | host, URL, status | where your app went live |
| `knowledge_base` / `embeddings` | failures+fixes and their vectors | the AI's memory |

---

## 8. The life of one run (cradle to grave)

```
You hit "Trigger run"
   └─ /api/runs/simulate creates a `run` (status: in_progress) + queued `run_steps`
        └─ the UI opens an EventSource to /api/runs/[id]/stream (SSE)
             └─ the server advances the run every 0.65s and PUSHES each snapshot
                  ├─ each tick starts or finishes one step (green ✓ or red ✗)
                  └─ if a step fails → run.status = "failed", logs pushed, stream closes
                       └─ the AI panel auto-calls /api/explain
   (if the stream can't connect, the UI falls back to polling /api/runs/[id]/advance)
                       ├─ parse logs → RAG search → reason → save an `explanation`
                       └─ run.status = "explained"
                            └─ you click "Open fix PR" → /api/fix-pr
                                 ├─ validate the patch (patch-validator)
                                 ├─ create a `fix_pr` (real or simulated)
                                 └─ run.status = "fix_proposed"
```

Every arrow above is real code that really writes to the database.

---

## 9. How to use each feature (click-by-click)

1. **Start it:** `npm run dev` in `D:\flowci-x` → open http://localhost:3003.
2. **Connect a real repo:** Sidebar → **Repositories** → paste `tiangolo/fastapi` → **Analyze**.
   You'll see the real detected stack + generated YAML, and it's saved to your list.
3. **Edit a pipeline:** Sidebar → **Builder** → add/connect nodes → **Compile** → read the YAML.
4. **Run one live:** **Dashboard** or **Runs** → pick a repo → **▶ Trigger run** → watch it.
5. **See the AI explain a failure:** wait for a failed run (or force "fail"), then read the AI panel; click **Open fix PR**.
6. **Check risk:** open any repo → the risk dial predicts the next run.
7. **Chat:** Sidebar → **AI Assistant** → "which repo fails most?"
8. **Analytics:** Sidebar → **Analytics** for success rates and trends.

---

## 10. Real vs simulated (the honest table)

| Feature | Real? | What "real" would need |
|---|---|---|
| Stack detection on real repos | 🟢 Real | — (works now) |
| Pipeline compile → YAML | 🟢 Real | — |
| Failure explanation + RAG | 🟢 Real | — (set `LLM_PROVIDER=ollama` for LLM-grade answers) |
| Risk prediction | 🟢 Real | — |
| Patch validation | 🟢 Real | — |
| Database persistence | 🟢 Real | — |
| Live run streaming (SSE) | 🟢 Real | — (server-pushed, no polling) |
| Pipeline *execution* on Actions | 🟡 Gated | `GITHUB_TOKEN` + `GITHUB_WEBHOOK_SECRET` (commit workflow + webhook) |
| Fix *pull request* (real commit) | 🟡 Gated | a `GITHUB_TOKEN` (then it commits the diff + opens a real PR) |
| *Deployments* | 🟡 Gated | provider token + target id (e.g. `VERCEL_TOKEN`+`VERCEL_PROJECT_ID`) |
| GitHub login | 🟡 Gated | a GitHub OAuth app + `AUTH_SECRET` |
| Qdrant vectors / Redis cache / Postgres | 🟡 Gated | `QDRANT_URL` / `UPSTASH_*` / `DATABASE_URL` |

---

## 11. Glossary (for the viva)

- **CI/CD** — Continuous Integration / Continuous Deployment. Automatically building,
  testing, and shipping code when you push it.
- **Pipeline** — the ordered list of steps (build, test, deploy…) that runs on each push.
- **GitHub Actions** — GitHub's system that runs pipelines, configured by YAML files.
- **YAML** — the text format those pipeline files are written in.
- **DAG / topological sort** — a graph of steps with dependencies; topological sort puts
  them in a valid run order (e.g. you can't Test before you Build).
- **LLM** — Large Language Model (the AI that reads/writes text, e.g. Llama, GPT, Claude).
- **RAG** — Retrieval-Augmented Generation: look up relevant info *first*, then let the AI
  answer using it. Makes answers accurate and grounded.
- **Embedding** — a list of numbers representing a piece of text, so a computer can measure
  how "similar" two texts are.
- **Cosine similarity** — the math that compares two embeddings (1 = identical, 0 = unrelated).
- **ORM (Prisma)** — lets you use the database with normal code instead of raw SQL.
- **Pull Request (PR)** — a proposed code change that a human reviews before merging.

---

### Want to go deeper?
- System diagrams & scaling → [ARCHITECTURE.md](ARCHITECTURE.md)
- Every API endpoint → [API.md](API.md)
- Database details → [DATABASE.md](DATABASE.md)
- UI/colors/components → [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)
- Roadmap & what's built → [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)
- Run/deploy it → [DEPLOYMENT.md](DEPLOYMENT.md)
