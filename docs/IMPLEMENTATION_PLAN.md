# FlowCI X — Implementation Plan

How this repository was built, and how it grows from a runnable MVP into a
commercial product. Each phase is independently shippable.

---

## Status legend
- ✅ Implemented in this repo
- 🔜 Designed for, with a clear extension point
- 🧭 Roadmap

---

## Phase 0 — Foundations ✅
- Single Next.js 15 (App Router) app — web + API in one deployable process.
- Prisma + SQLite; 11 models; seeded demo data.
- Tailwind + shadcn-style design system, dark-first.
- Clean architecture: **pure engines** (`src/lib/engine`) decoupled from I/O.
- Offline-first AI: deterministic explainer + provider abstraction with fallback.
- CI-quality gates: `typecheck`, `test:engines` (17 assertions), production build.

## Phase 1 — Repository Intelligence ✅
- Deterministic file-signal stack detection (Node/Python/Go/Rust, package managers, runtimes).
- Confidence scoring; `needsLlm` flag triggers AI verification for ambiguous repos.
- ✅ **Real GitHub connection** — `/api/github/analyze` + `src/lib/integrations/github-fetch.ts` fetch a live public repo (raw-first, works unauthenticated), run the real detector, generate + persist a pipeline. The "Connect a real GitHub repository" box on the Repositories page does this in-app. Verified live against fastapi, ai-chatbot, gin.
- `/api/detect` for file-list detection + stack-profile UI on the repo page.

## Phase 2 — Visual Pipeline Builder + Compiler ✅
- React Flow drag-and-drop canvas; 9 node types; live add + connect.
- Deterministic compiler: validation → topological sort (Kahn) → GitHub Actions YAML.
- Cycle detection, missing-trigger detection, dependency warnings.
- `/api/compile` persists compiled YAML to the pipeline.

## Phase 3 — Live Execution Engine ✅
- ✅ Run + RunStep model, run history, DAG strip, per-step logs, status state machine.
- ✅ **Live run simulator** — `/api/runs/simulate` drives a run through its steps in real time with an animated DAG (dashboard + Runs page), persisting to history. Failures auto-trigger the explainer inline.
- ✅ **Server-pushed streaming (SSE)** — `/api/runs/[id]/stream` pushes each step update over Server-Sent Events (no client polling); `lib/run-driver.ts` holds the shared tick logic; `/advance` remains as a polling fallback.
- ✅ **Real GitHub Actions execution** — `/api/pipelines/commit` commits the workflow via PR, `/api/repos/[id]/actions` reads live run status, and `/api/webhooks/github` ingests signature-verified `workflow_run` events (`integrations/github-actions.ts`). Falls back to the simulator with no token.

## Phase 4 — AI Failure Explainer ✅
- Structural log parse → error-window → signature → RAG retrieval → reasoning → zod-validated JSON.
- Rule-based (offline) **and** LLM paths; LLM failures degrade gracefully.
- High-precision literal classification overrides fuzzy retrieval.
- `/api/explain`, persists `Explanation`, advances run state.

## Phase 5 — Self-Healing Agent ✅
- ✅ Patch validation gate (diff syntax, apply check, **scope**, bracket balance).
- ✅ FixPr lifecycle model + Pull Request Center UI; never auto-merges.
- ✅ `/api/fix-pr` + GitHub adapter (`src/lib/integrations/github.ts`): opens a **real** PR when `GITHUB_TOKEN` is set, a realistic **simulated** PR otherwise. Idempotent; advances the run to `fix_proposed`. Wired to the "Open fix PR" button.
- ✅ **Git Data commit flow** (`commitChanges`: tree → commit → ref) commits the validated diff under `.flowci/fixes/` onto the branch before the `pulls` call; degrades gracefully to a simulated PR (with `warning`) on any live error.

## Phase 6 — Predictive Failure Analysis ✅
- Transparent weighted risk model (failure rate, streaks, changeset size, risky files, safety nets, detection confidence).
- `/api/predict` (history-derived or signal-driven) + animated `RiskWidget`.

## Phase 7 — AI DevOps Assistant ✅
- Context-grounded chat over repos/runs/deployments + KB retrieval.
- `/api/chat`; offline templated answers, live LLM when configured.

## Phase 8 — Learning Knowledge Base ✅
- Curated corpus embedded at seed time; cosine vector search.
- `learnFromFix()` appends confirmed fixes (`source: "learned"`) with fresh embeddings.
- 🔜 Swap local embeddings → Qdrant + sentence-transformers as the corpus grows.

## Phase 9 — Deployment Intelligence ✅ / 🔜
- ✅ Provider recommendation from stack; Deployment model + center; rollback affordance.
- 🔜 Live deploys via Vercel/Railway/Render adapters (tokens in env), env-var sync, status polling.

## Phase 10 — Auth & multi-tenant 🧭
- GitHub OAuth (Auth.js), encrypted token storage, org/team workspaces, RBAC.
- Webhook signature verification (`GITHUB_WEBHOOK_SECRET`).

---

## Production hardening roadmap 🧭

| Area | Plan |
|---|---|
| Data | PostgreSQL + Prisma migrations; Redis cache/queue (BullMQ) |
| Vectors | Qdrant collection per workspace; batched embedding |
| AI orchestration | LangGraph graph: `parse → retrieve → explain → propose-fix → validate` nodes with retries |
| Realtime | WebSocket gateway; optimistic UI on run transitions |
| Observability | OpenTelemetry traces; Grafana dashboards; structured logs |
| Security | Secret isolation, audit log, rate limiting, dependency + secret scanning in the Security node |
| Scale | Extract engines into a NestJS service; queue webhook ingest; horizontal workers |

---

## Testing strategy

- **Engines (unit):** `npm run test:engines` — pure, fast, no I/O (17 assertions).
- **Explainer (integration):** `tsx scripts/test-explain.ts` — across dependency/env/version/build cases.
- **Build gate:** `npm run typecheck` + `npm run build` must pass.
- 🧭 Add: Playwright E2E for the builder→compile→explain flow; contract tests on API zod schemas.
