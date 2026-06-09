# FlowCI X — Deployment Guide

Four ways to run it, from a laptop to production.

---

## 1. Local (fastest)

```bash
npm install
cp .env.example .env          # Windows: copy .env.example .env
npm run setup                 # prisma generate + db push + seed
npm run dev                   # http://localhost:3003
```

Zero external services, zero paid keys. Default `LLM_PROVIDER=mock`.

---

## 2. Docker (single container)

```bash
docker compose up --build
# → http://localhost:3003
```

The container creates the SQLite schema, seeds demo data, and starts the server.
The DB persists in the `flowci_db` volume.

To use a **free local LLM** with Docker, bring up Ollama too:

```bash
docker compose --profile prod up --build ollama app
docker compose exec ollama ollama pull llama3.1
# then set LLM_PROVIDER=ollama (compose passes OLLAMA_BASE_URL=http://ollama:11434)
LLM_PROVIDER=ollama docker compose up --build
```

---

## 3. Vercel (managed, recommended for the web app)

FlowCI X is a standard Next.js app, so it deploys to Vercel directly.

1. Push the repo to GitHub and **Import** it in Vercel.
2. Set environment variables (Vercel → Project → Settings → Environment Variables):
   - `DATABASE_URL` → a hosted Postgres URL (Neon, Supabase, Vercel Postgres). **Do not use SQLite on Vercel** — its filesystem is read-only/ephemeral.
   - `LLM_PROVIDER` → `openai` or `anthropic` (+ the matching key), or `mock`.
   - GitHub / deploy-provider tokens as needed.
3. Set the **Build Command** to `prisma generate && next build` and add a
   post-deploy `prisma db push` (or run migrations) against the hosted DB.
4. Deploy. Seed once: `DATABASE_URL=... npx tsx prisma/seed.ts` (optional).

> Switch the datasource to PostgreSQL first — see [DATABASE.md](DATABASE.md).

---

## 4. Production (self-hosted, full stack)

```bash
docker compose --profile prod up --build
```

Brings up **app + Postgres + Redis + Qdrant + Ollama**. Then:

1. Point `DATABASE_URL` at Postgres:
   `postgresql://flowci:flowci@postgres:5432/flowci`
2. Change `prisma/schema.prisma` datasource `provider` to `postgresql`, then
   `npx prisma migrate deploy`.
3. (Optional) migrate vector search from local embeddings to Qdrant
   (`http://qdrant:6333`) — see the production swap table in [ARCHITECTURE.md](ARCHITECTURE.md#6-production-scaling-map).
4. Front with a reverse proxy (Caddy/Nginx) for TLS.

### Production checklist
- [ ] `DATABASE_URL` → managed Postgres; migrations applied (`prisma migrate deploy`)
- [ ] Secrets in a vault, not `.env`; `GITHUB_WEBHOOK_SECRET` set + signatures verified
- [ ] `LLM_PROVIDER` chosen; rate limits + timeouts tuned
- [ ] Redis for cache/queue; webhook ingest queued
- [ ] OpenTelemetry + Grafana wired for traces/metrics
- [ ] Health probe → `GET /api/health`
- [ ] Backups for Postgres + Qdrant volumes

---

## Environment variables

See [`.env.example`](../.env.example) for the full list. Essentials:

| Var | Default | Notes |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | SQLite locally; Postgres URL in prod |
| `LLM_PROVIDER` | `mock` | `mock` · `ollama` · `openai` · `anthropic` |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | `localhost:11434` / `llama3.1` | Free local LLM |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | — | Only if using those providers |
| `GITHUB_CLIENT_ID/SECRET/WEBHOOK_SECRET` | — | OAuth + webhook verification |
| `VERCEL_TOKEN` / `RAILWAY_TOKEN` / `RENDER_API_KEY` | — | Live deploys |

---

## Activating each REAL path (what to set)

Every feature works simulated/local with zero keys. Set these to switch on the live path:

| Feature | Env to set | What turns on |
|---|---|---|
| **GitHub sign-in** (#1) | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, **`AUTH_SECRET`** (required) | Real OAuth replaces the demo user. OAuth callback URL: `<NEXT_PUBLIC_APP_URL>/api/auth/github/callback`. Fails closed without `AUTH_SECRET`. |
| **Real fix PRs** (#2) | `GITHUB_TOKEN` | `fix-pr` commits the diff via the Git Data API and opens a real PR (else simulated). |
| **Real pipeline runs** (#3) | `GITHUB_TOKEN` + `GITHUB_WEBHOOK_SECRET` | `POST /api/pipelines/commit` opens a workflow PR; `GET /api/repos/[id]/actions` reads live status; point a GitHub webhook (workflow_run) at `POST /api/webhooks/github`. |
| **Live deploys** (#5) | `VERCEL_TOKEN`+`VERCEL_PROJECT_ID` · `RAILWAY_TOKEN`+`RAILWAY_SERVICE_ID`+`RAILWAY_ENVIRONMENT_ID` · `RENDER_API_KEY`+`RENDER_SERVICE_ID` | `POST /api/deployments/trigger` calls the real provider (else simulated). |
| **Qdrant vectors** (#6) | `QDRANT_URL` (+`QDRANT_API_KEY`) | RAG search hits Qdrant instead of the local scan (auto-falls back on error). |
| **Redis cache** (#6) | `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Shared Redis cache instead of in-process (auto-falls back). |
| **PostgreSQL** (#6) | `DATABASE_URL=postgres://…` | Set datasource `provider="postgresql"` in `prisma/schema.prisma`, then `npm run db:generate && npm run db:migrate`. |

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Port 3003 in use` | `PORT=3100 npm run dev` |
| `PrismaClient is unable to run` | `npm run db:generate` (regenerate client) |
| No data on dashboard | `npm run db:seed` |
| AI answers look templated | That's the offline `mock` fallback — set `LLM_PROVIDER=ollama` and pull a model |
| Ollama errors | Ensure `ollama serve` is running and the model is pulled; FlowCI X auto-falls back to mock |
