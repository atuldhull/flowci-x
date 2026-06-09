# CLAUDE.md — FlowCI X project context & handoff

> This file is auto-loaded by Claude Code when working in `D:\flowci-x`. It's the
> single source of truth for what this project is, its current state, and how to work
> on it. Read [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) for the full plain-language guide.

---

## What this is

**FlowCI X** — "AI-Powered Self-Healing CI/CD & Deployment Copilot." It connects to a
GitHub repo, detects the stack, builds a CI/CD pipeline visually, compiles it to GitHub
Actions YAML, runs it (live), explains failures in plain English (RAG + LLM), and proposes
fixes as pull requests.

It's a **college project** (BMS Institute, 4th sem AI, course BAI402) based on the original
"FlowCI" report. Team: Shashank G, Mohit Raj, Ayush Saklani, Mohan Raj.

The user prefers **beginner-friendly, step-by-step explanations** and **free/local** tooling.
Explain things simply. Don't assume deep DevOps knowledge.

---

## Current status — COMPLETE, runnable, verified

A full runnable MVP + docs. Last verified: `tsc --noEmit` clean, `npm run build` clean,
`npm run test:engines` 17/17 pass, all pages 200, full self-healing loop works, and **real
GitHub repo analysis works live** (tested against fastapi, ai-chatbot, gin).

**All 10 features implemented.** Every credential-gated feature now has a REAL path
that activates when its env var is set, and a graceful simulated/local fallback so the
app still boots with zero keys. What's genuinely real vs gated:

| Real 🟢 (always) | Real when configured 🟢→🔑 (else simulated) |
|---|---|
| Stack detection (on real repos) | Pipeline *execution* on GitHub Actions (commit workflow PR + read run status + webhook) — needs `GITHUB_TOKEN`/`GITHUB_WEBHOOK_SECRET` |
| Pipeline compiler → valid YAML | Fix *PR* with a real commit via Git Data — needs `GITHUB_TOKEN` |
| AI failure explainer + RAG | Live run streaming over **SSE** (no polling) — always on |
| Predictive risk, patch validator | Deployments to Vercel/Railway/Render — needs the provider token + target id |
| Real GitHub repo fetch + analysis | GitHub OAuth login (self-contained flow) — needs `GITHUB_CLIENT_ID/SECRET` |
| Prisma/SQLite persistence | Vector search via Qdrant (`QDRANT_URL`) / cache via Redis (`UPSTASH_*`) / Postgres (`DATABASE_URL`) |
| | LLM via `ollama`/`openai`/`anthropic` (default `mock` rule-based) |

---

## How to run

```bash
npm install            # if node_modules missing
npm run setup          # prisma generate + db push + seed  (run ONLY when no dev server is up)
npm run dev            # http://localhost:3003
```

**Windows gotcha:** if `prisma generate` throws `EPERM ... query_engine-windows.dll.node`,
a `next dev`/`next start` is running and locking the engine file. Stop all node first:
`taskkill //F //IM node.exe` (Git Bash) — then re-run. You usually don't need `setup` again;
the DB persists in `prisma/dev.db`.

**Verify anything:**
```bash
npm run test:engines     # core algorithms (stack detect, compiler, RAG, risk, patch)
npm run test:explain     # failure explainer across cases
npx tsx scripts/test-github.ts   # real GitHub repo analysis (uses live network)
npm run typecheck && npm run build
```

---

## Architecture (one Next.js 15 app = web + API)

- **Frontend pages:** `src/app/(app)/*` (sidebar shell) + `src/app/page.tsx` (landing).
- **Backend API:** `src/app/api/*` route handlers (Node runtime).
- **The brain (pure logic, no I/O):** `src/lib/engine/*` — keep these framework-free and unit-testable.
- **AI plumbing:** `src/lib/ai/*` (llm, embeddings, knowledge-base, assistant).
- **Outside world:** `src/lib/integrations/*` (github-fetch, github PR).
- **Data:** `prisma/schema.prisma` (11 tables, SQLite), `src/lib/db.ts`, `src/lib/queries.ts`.

Full map + what each file does: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) §5.

---

## Conventions (follow these when editing)

1. **Imports inside `src/lib/**` must be RELATIVE** (`../types`, not `@/lib/types`). The
   `tsx` scripts (seed, tests) don't resolve the `@/` alias. Use `@/` only in `src/app` and
   `src/components` (Next-only code).
2. **Engines stay pure.** No DB/network/Next imports in `src/lib/engine/*` — that's why they're
   testable in `scripts/test-engines.ts`.
3. **Every API route validates input with `zod`** and returns `{ error }` + status 400/404 on failure.
4. **DB-reading pages/routes** set `export const dynamic = "force-dynamic"` (avoids build-time DB calls).
5. **SQLite has no enums/JSON** — status fields are `String` (allowed values in `src/lib/constants.ts`);
   structured data is JSON stored in `String` columns, parsed with `safeParse` (`src/lib/utils.ts`).
6. **AI must degrade gracefully** — every LLM path falls back to the deterministic rule-based path.
   Never hard-fail because a model is unreachable.
7. **The app must always boot with zero paid keys.** Default `LLM_PROVIDER=mock`, SQLite, no token.
8. **Never auto-merge fixes.** PRs are always left for human review. Validate patches before creating them.
9. **UI style:** dark-first, Tailwind tokens (no hardcoded colors), shadcn-style primitives in
   `src/components/ui`, lucide icons, status→color via `components/status-badge.tsx`.

---

## Roadmap — ALL items now implemented (gated + graceful fallback)

Every roadmap item is built. Each credential-gated feature has a REAL code path that turns on
when its env var(s) are set, and a simulated/local fallback so the app still boots with zero keys.
Only the live paths still need the user's own accounts to *verify* end-to-end.

1. ✅ **GitHub OAuth login** — self-contained OAuth (authorization-code + CSRF `state` + HMAC-signed
   httpOnly session cookie) in `lib/auth.ts` + `api/auth/github/{login,callback}` + `api/auth/logout`.
   Optional: with no `GITHUB_CLIENT_ID/SECRET` the app uses the seeded demo user. Sign-in/out shows in
   the app header. `analyze` attributes repos to the signed-in user. *(Auth.js is the documented swap.)*
2. ✅ **Real PR creation** — Git Data commit flow (`commitChanges`: tree → commit → ref) in
   `integrations/github.ts`; `fix-pr` commits the validated diff under `.flowci/fixes/` then opens a real
   PR when `GITHUB_TOKEN` is set, else a simulated PR. Degrades gracefully on any live error.
3. ✅ **Real pipeline execution** — `integrations/github-actions.ts`: commit the compiled workflow via a
   PR (`api/pipelines/commit`), read live Actions status (`api/repos/[id]/actions`, 15s cached), and a
   signature-verified webhook (`api/webhooks/github` → `ingestWorkflowRun`). Falls back to the local simulator.
4. ✅ **Streaming live runs** — tick-poll replaced by **Server-Sent Events** (`api/runs/[id]/stream`,
   driven by `lib/run-driver.ts`); `/advance` remains as an automatic polling fallback. SSE over raw
   WebSockets so it needs no custom server and keeps the "runs anywhere" guarantee.
5. ✅ **Live deployments** — `integrations/deploy.ts` Vercel/Railway/Render adapters (gated on token +
   target id), `api/deployments/trigger` route, Deploy button on the Deployment Center. Falls back to a
   simulated deployment.
6. ✅ **Production swaps** — env-switchable: Qdrant vector store (`lib/ai/vector-store.ts`, `QDRANT_URL`),
   Redis cache (`lib/cache.ts`, Upstash REST), Postgres (`DATABASE_URL` + provider swap + `npm run db:migrate`).
   Defaults stay local/in-memory/SQLite. Settings page reflects the active backends.

**What still needs the user:** to *verify* the live paths, supply the relevant credentials —
a GitHub OAuth app, `GITHUB_TOKEN`, `GITHUB_WEBHOOK_SECRET`, deploy provider tokens + target ids,
or Qdrant/Redis/Postgres URLs. Everything works simulated/local without them.

---

## Docs index

- [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) — **start here**: plain-language guide to everything
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — diagrams, state machine, scaling map
- [docs/API.md](docs/API.md) — every endpoint
- [docs/DATABASE.md](docs/DATABASE.md) — schema + ER diagram
- [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — UI tokens & components
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — phased build status
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — local / Docker / Vercel / production
