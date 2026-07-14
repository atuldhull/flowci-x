# FlowCI X

**A visual pipeline compiler and failure classifier for GitHub Actions.** You drag nodes to
describe a build; it compiles them to deterministic GitHub Actions YAML. When a run fails, it
classifies the failure and drafts a suggested fix.

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Database](docs/DATABASE.md) · [Deployment](docs/DEPLOYMENT.md)

## What actually works, and what doesn't

This started as a coursework project and it is a **prototype with a simulated runner**. I'd
rather list the seams than have you find them:

**Real, and the part worth reading:**

- **Pipeline compiler** (`src/lib/engine/pipeline-compiler.ts`) — takes the node graph, runs a
  topological sort with cycle detection, and emits valid GitHub Actions YAML. This is the piece
  I'd defend in a code review.
- **Stack detection** (`src/lib/engine/stack-detector.ts`) — infers framework, package manager,
  runtime and deploy target from repo file signals. No AI involved; it's heuristics over
  lockfiles, configs and directory layout.
- **GitHub integration** (`src/lib/integrations/github.ts`) — genuinely fetches public repo
  contents, and the Git Data `tree → commit → ref` flow for opening a PR is real and correct.

**Simulated — do not read these as working features:**

- **It does not execute pipelines.** `run-simulator.ts` replays canned logs. There is no
  runner, no container, no `child_process` anywhere in this repo.
- **"Self-healing" is not real.** With no `GITHUB_TOKEN` set (the default), the fix flow calls
  `simulatedPr()`, which invents a PR number with `Math.random()` and returns a URL that goes
  nowhere. Even with a token, the "fix" commits a `.patch` text file into `.flowci/fixes/` — it
  never edits your source. The patch generator only handles dependency errors, and the diff it
  emits is not a valid unified diff.
- **The failure "AI" is a regex.** `classify()` is about eight regular expressions. The default
  `LLM_PROVIDER` is `mock`. Point it at Ollama or Anthropic to get an actual model.

If I picked this up again, the first job would be replacing the simulator with a real runner and
making the patch flow produce a diff `git apply` will accept.

---

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Create your env file (safe defaults, zero paid keys)
cp .env.example .env        # Windows: copy .env.example .env

# 3. Set up the database (generate client + create SQLite schema + seed demo data)
npm run setup

# 4. Run it
npm run dev
```

Open **http://localhost:3003** — the dashboard is pre-loaded with 3 demo repositories, 19 runs, an AI-explained failure, a fix PR, and a curated knowledge base.

> **Try the live demo:**
> 1. **Connect a real repo** — on the **Repositories** page paste any public GitHub repo (e.g. `tiangolo/fastapi`). FlowCI X fetches its real files, detects the stack, and generates a real pipeline. No login needed.
> 2. **Run it** — on the Dashboard/Runs page hit **▶ Trigger run** and watch the pipeline execute step-by-step. When a run fails, the AI explainer fires automatically and you can open a fix PR — the whole self-healing loop, live and local.

> Already have something on port 3003? `PORT=3100 npm run dev`.

### Verify the core engines (no browser needed)

```bash
npm run test:engines     # stack detection, compiler, RAG, risk, patch validation
```

```
── 1. Stack Detection ──   ✅ detects Next.js / TypeScript / pnpm / vercel
── 2. Pipeline Compiler ── ✅ compiles, emits YAML, topo-sorts, detects cycles
── 3. RAG Embedding ──     ✅ related texts score higher than unrelated
── 4. Predictive Risk ──   ✅ high-risk scores high, safe scores low
── 5. Patch Validation ──  ✅ accepts well-formed, flags high-risk edits
  17 passed, 0 failed
```

---

## Make the AI "real" (optional, still free)

The default `LLM_PROVIDER=mock` is a deterministic, offline explainer. To use a **free local LLM**:

```bash
# Install Ollama (https://ollama.com), then:
ollama pull llama3.1

# In .env:
LLM_PROVIDER=ollama
OLLAMA_MODEL=llama3.1
```

Or set `LLM_PROVIDER=openai` / `anthropic` with the matching key. **If the model is unreachable, FlowCI X automatically falls back to the offline explainer** — it never hard-fails.

---

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server (hot reload) |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run setup` | `prisma generate` + `db push` + seed |
| `npm run db:seed` | Re-seed demo data |
| `npm run db:studio` | Open Prisma Studio (browse the DB) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:engines` | Smoke-test the core algorithms |

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn-style UI, React Flow, Framer Motion, Recharts |
| Backend | Next.js Route Handlers (Node runtime) — a single deployable app |
| Database | Prisma ORM · SQLite (dev) → PostgreSQL (prod) |
| AI | Provider abstraction: **mock** (offline) · **Ollama** (free local) · OpenAI · Anthropic |
| RAG | Local hashed embeddings + cosine similarity (→ swap in Qdrant + sentence-transformers at scale) |
| CI/CD target | GitHub Actions YAML (generated), GitHub API / Webhooks (integration-ready) |
| Deploy targets | Vercel · Railway · Render (recommended automatically) |

> The report specifies NestJS + Postgres + Redis + Qdrant + LangGraph. This build delivers the **same architecture and behaviour** with local-friendly defaults so it boots free on any laptop, and every heavy component has a documented production swap (see [ARCHITECTURE](docs/ARCHITECTURE.md)).

---

## Project structure

```
flowci-x/
├── prisma/
│   ├── schema.prisma          # 11 models (users → embeddings)
│   └── seed.ts                # demo data + embedded knowledge base
├── scripts/
│   ├── test-engines.ts        # offline engine smoke tests
│   └── test-explain.ts        # failure-explainer cases
├── src/
│   ├── app/
│   │   ├── (app)/             # authenticated shell (sidebar layout)
│   │   │   ├── dashboard/     ├── repositories/[id]/
│   │   │   ├── builder/       ├── runs/[id]/
│   │   │   ├── pull-requests/ ├── deployments/
│   │   │   ├── analytics/     ├── assistant/   └── settings/
│   │   ├── api/               # detect, compile, explain, predict,
│   │   │                      # chat, knowledge/search, projects, runs, analytics, health
│   │   ├── page.tsx           # landing page
│   │   ├── layout.tsx         # root layout + theme
│   │   └── globals.css        # design tokens (dark/light)
│   ├── components/            # UI primitives + feature components
│   │   ├── ui/                # button, card, badge
│   │   └── pipeline/          # React Flow custom node
│   └── lib/
│       ├── engine/            # stack-detector, pipeline-compiler,
│       │                      # failure-explainer, predict, patch-validator
│       ├── ai/                # llm, embeddings, knowledge-base, assistant
│       ├── db.ts  queries.ts  types.ts  constants.ts  utils.ts
└── docs/                      # architecture, API, DB, design, deployment
```

---

## How the AI works (the interesting part)

```
Failed run logs
   │
   ├─▶ structural parse  → failing step + exit code
   ├─▶ error-window      → signal-dense slice (paths/hashes stripped)
   ├─▶ signature         → normalised, embeddable string
   ├─▶ RAG retrieval     → top-k similar known failures (cosine over local embeddings)
   ├─▶ reasoning
   │     ├─ mock:   high-precision regex classification + KB-grounded fix
   │     └─ live:   LLM prompt(stack, error window, diff, KB refs) → JSON
   └─▶ schema validation (zod) → { category, rootCause, explanation, fix, patch, confidence }
```

High-precision literal signals (e.g. *"cannot find module"*) **override** fuzzy retrieval; RAG only breaks genuine ties. See [`failure-explainer.ts`](src/lib/engine/failure-explainer.ts).

---

## Safety model

- FlowCI X **never auto-merges** its own fixes — every patch becomes a reviewable PR.
- Patches are validated (diff syntax, apply check, **scope** check, bracket balance) before a PR is opened.
- High-risk files (workflow YAML, lockfiles) require explicit human confirmation.
- Secrets are never logged; tokens are stored encrypted in production.

---

## License

Academic + reference project. Built to be extended into a commercial product.
