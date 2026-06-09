# FlowCI X — Architecture

FlowCI X is a layered, clean-architecture application. The web app, API, and AI
engines ship as a **single deployable Next.js process** for zero-friction local dev,
but the boundaries are drawn so each layer can be extracted into its own service
(NestJS, workers, vector DB) without touching business logic.

---

## 1. High-level architecture

```mermaid
flowchart TB
    subgraph Presentation["🖥️ Presentation Layer — Next.js App Router"]
        UI[Dashboard · Pipeline Builder · Run Monitor · AI Panels · Chat]
    end
    subgraph API["🔌 API Layer — Route Handlers (Node runtime)"]
        R[detect · compile · explain · predict · chat · knowledge/search · projects · runs · analytics]
    end
    subgraph Core["⚙️ Core Engines (pure, testable, framework-free)"]
        SD[Stack Detector]
        PC[Pipeline Compiler]
        FE[Failure Explainer]
        PR[Predictor]
        PV[Patch Validator]
    end
    subgraph AI["🧠 AI Layer"]
        LLM[LLM Provider Abstraction\nmock · ollama · openai · anthropic]
        EMB[Embeddings + RAG]
        KB[Knowledge Base]
        AS[Assistant]
    end
    subgraph Data["🗄️ Data Layer — Prisma"]
        DB[(SQLite / PostgreSQL)]
    end
    subgraph Ext["🌐 External Integrations (adapter-ready)"]
        GH[GitHub API / Actions / Webhooks]
        DEP[Vercel · Railway · Render]
    end

    UI --> R
    R --> SD & PC & FE & PR & PV
    FE --> LLM & EMB & KB
    AS --> LLM & KB
    EMB --> DB
    KB --> DB
    R --> DB
    R -.adapter.-> GH
    R -.adapter.-> DEP
```

### Layer responsibilities

| Layer | Responsibility | Key files |
|---|---|---|
| **Presentation** | Rendering, interaction, real-time UI | `src/app/**`, `src/components/**` |
| **API** | Validation (zod), orchestration, persistence | `src/app/api/**` |
| **Core engines** | Deterministic algorithms — no I/O, fully unit-testable | `src/lib/engine/**` |
| **AI** | LLM calls, embeddings, retrieval, chat | `src/lib/ai/**` |
| **Data** | Schema, queries, single Prisma client | `src/lib/db.ts`, `queries.ts`, `prisma/**` |
| **Integrations** | GitHub + deploy providers (adapter pattern) | `src/lib/ai/llm.ts` (live), provider tokens in env |

---

## 2. Module interaction

```mermaid
flowchart LR
    GH[GitHub OAuth\n& Repo Access] --- CORE((FlowCI X Core\nState Machine + API))
    STK[Stack Detection\nHeuristic + LLM] --- CORE
    VPB[Visual Pipeline\nBuilder] --- CORE
    WHI[Webhook Ingest\nRun Updates] --- CORE
    AIE[AI Failure\nExplainer] --- CORE
    DEP[Deploy\nOrchestrator] --- CORE
    PRED[Predictive\nFailure Analysis] --- CORE
    HEAL[Self-Healing\nAgent] --- CORE
```

The 10 product modules map to code as follows:

| # | Module | Implementation |
|---|---|---|
| 1 | Repository Intelligence | `engine/stack-detector.ts` + `/api/detect` |
| 2 | Visual Pipeline Builder | `app/(app)/builder` + `components/pipeline/flow-node.tsx` |
| 3 | Pipeline Compiler | `engine/pipeline-compiler.ts` + `/api/compile` |
| 4 | Live Execution Engine | `runs` pages + `RunStep` model (WebSocket-ready) |
| 5 | AI Failure Explainer | `engine/failure-explainer.ts` + `/api/explain` |
| 6 | Self-Healing Agent | `engine/patch-validator.ts` + `FixPr` flow |
| 7 | Deployment Intelligence | `deployments` + `Deployment` model |
| 8 | Predictive Failure Analysis | `engine/predict.ts` + `/api/predict` + `RiskWidget` |
| 9 | AI DevOps Assistant | `ai/assistant.ts` + `/api/chat` |
| 10 | Learning Knowledge Base | `ai/knowledge-base.ts` + `ai/embeddings.ts` |

---

## 3. Run state machine

Every pipeline run is tracked through an explicit state machine (stored on `Run.status`).

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> in_progress
    in_progress --> success
    in_progress --> failed
    failed --> ai_analyzing : logs sent to explainer
    ai_analyzing --> explained : root cause + fix returned
    explained --> fix_proposed : patch validated, PR opened
    fix_proposed --> queued : re-run after human merge
    success --> [*]
    in_progress --> cancelled
    cancelled --> [*]
```

---

## 4. AI failure-explanation pipeline

```mermaid
flowchart LR
    A[Raw GitHub Actions logs] --> B[Structural parse\nfailing step + exit code]
    B --> C[Error-window extraction\nsignal reduction]
    C --> D[Signature\nnormalise paths/hashes]
    D --> E[RAG retrieval\ntop-k similar failures]
    E --> F{LLM available?}
    F -- no --> G[Rule-based\nregex classify + KB fix]
    F -- yes --> H[LLM JSON\nstack+window+diff+refs]
    H -- invalid/unreachable --> G
    G --> I[zod-validated result]
    H --> I
    I --> J[(persist Explanation)]
```

**Why signal reduction matters:** the LLM only sees the failing step, the error
window, the stack profile, the recent diff, and the most similar known failures —
not the entire log. Smaller, denser prompts are cheaper and more accurate.

---

## 5. Deployment / self-healing flow

```mermaid
flowchart LR
    F[Failed Run] --> X[AI explains root cause]
    X --> P[Patch validated\ndiff · apply · scope · parse]
    P --> PR[Pull Request opened]
    PR --> H{Human review}
    H -- merge --> R[Re-run pipeline]
    R --> OK[Successful build]
    OK --> L[Deploy → live URL]
    H -- reject --> END[Closed, learned]
```

> **Validation checks** run *before* a PR is created: unified-diff syntax,
> `git apply --check` (simulated locally), scope checking (no workflow/lockfile
> edits without confirmation), and bracket-balance parse. **FlowCI X never merges
> its own PRs.**

---

## 6. Production scaling map

The local-friendly defaults each have a documented production swap. **No business
logic changes** — only configuration/adapters.

| Concern | Local default | Production swap |
|---|---|---|
| Database | SQLite (`file:./dev.db`) | PostgreSQL (`DATABASE_URL=postgresql://…`) |
| Vector search | Local hashed embeddings (in-process cosine) | Qdrant + sentence-transformers |
| LLM | `mock` / Ollama | OpenAI / Anthropic / self-hosted |
| Cache / queue | In-process | Redis + BullMQ |
| Backend | Next route handlers | Extract `src/lib/engine` + `ai` into NestJS services |
| Realtime | Poll / RSC | WebSocket gateway on webhook ingest |
| Agents | Single-pass explainer | LangGraph multi-agent (explain → fix → validate nodes) |

```mermaid
flowchart TB
    subgraph Edge["Edge / CDN"]
        NX[Next.js app]
    end
    subgraph Svc["Services"]
        APIG[API Gateway\nauth · rate limit · ws]
        CORE[Core API]
        AIE[AI Engine\nLangGraph]
        WH[Webhook Ingest]
        ORCH[Deploy Orchestrator]
    end
    subgraph Stores["Data & Queue"]
        PG[(PostgreSQL)]
        RDS[(Redis)]
        QD[(Qdrant)]
        OBJ[(Object Storage\nlogs/artifacts)]
    end
    NX --> APIG --> CORE & AIE & WH & ORCH
    CORE --> PG & RDS
    AIE --> QD & PG
    WH --> RDS
    ORCH -.-> Providers[Vercel/Railway/Render]
    WH -.-> GH[GitHub]
```

---

## 7. Design principles

1. **Engines are pure.** `src/lib/engine/**` has no DB/network/Next imports → unit-testable in `scripts/test-engines.ts` and portable to any backend.
2. **Graceful degradation.** Every AI path falls back to a deterministic result. The product works with zero external services.
3. **Deterministic compilation.** The same graph always yields the same YAML (topological sort + validation) — reproducible and reviewable.
4. **Human-in-the-loop.** AI proposes; humans approve. No silent automation on risky surfaces.
5. **Explainability over black boxes.** The risk model surfaces every weighted factor; the explainer cites its sources.
