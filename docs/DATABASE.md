# FlowCI X — Database Design

Defined in [`prisma/schema.prisma`](../prisma/schema.prisma). SQLite for local dev,
PostgreSQL for production (change one line in the datasource block).

> **SQLite notes:** SQLite has no native `ENUM` or `JSON` types. Status/category
> columns are `String` with documented unions (see `src/lib/constants.ts`); structured
> data (graphs, logs, vectors, validation) is stored as JSON in `String` columns and
> parsed in the app layer. On PostgreSQL these can be migrated to native `jsonb`/enums.

---

## Entity-relationship diagram

```mermaid
erDiagram
    User ||--o{ Repository : owns
    Repository ||--o{ Pipeline : has
    Repository ||--o{ Run : has
    Repository ||--o{ Deployment : has
    Repository ||--o{ KnowledgeBase : "learns from"
    Pipeline ||--o{ PipelineNode : contains
    Pipeline ||--o{ Run : executes
    Run ||--o{ RunStep : "step results"
    Run ||--o{ Explanation : "AI analysis"
    Run ||--o{ Deployment : "produces"
    Explanation ||--o| FixPr : "proposes"
    KnowledgeBase ||--o| Embedding : "vector"

    User { string id PK }
    Repository { string id PK  string stackProfile "JSON" }
    Pipeline { string id PK  string graph "JSON"  string compiledYaml }
    PipelineNode { string id PK  string type  float positionX }
    Run { string id PK  string status  float riskScore }
    RunStep { string id PK  string status  string logs }
    Explanation { string id PK  string category  float confidence }
    FixPr { string id PK  string status  string validation "JSON" }
    Deployment { string id PK  string provider  string status }
    KnowledgeBase { string id PK  string signature }
    Embedding { string id PK  string vector "JSON floats" }
```

---

## Tables

| Table | Purpose | Notable fields |
|---|---|---|
| **users** | GitHub identity + encrypted access token | `login`, `githubId`, `accessToken` |
| **repositories** | Connected repo + detected stack | `fullName`, `stackProfile` (JSON), `framework`, `language` |
| **pipelines** | Visual graph + last compiled YAML | `graph` (JSON React-Flow), `compiledYaml`, `version` |
| **pipeline_nodes** | Per-node record of a pipeline | `type`, `label`, `config` (JSON), `positionX/Y` |
| **runs** | A pipeline execution | `status` (state machine), `riskScore`, `commitSha`, `durationMs` |
| **run_steps** | Per-node job status + logs | `nodeType`, `status`, `exitCode`, `logs` |
| **explanations** | AI failure analysis output | `category`, `rootCause`, `explanation`, `patch`, `confidence`, `provider` |
| **fix_prs** | Auto-fix PR lifecycle | `status`, `branch`, `diff`, `prNumber`, `validation` (JSON) |
| **deployments** | Provider, URL, status | `provider`, `environment`, `status`, `url` |
| **knowledge_base** | Reusable failure patterns | `signature`, `symptom`, `rootCause`, `fix`, `source` (curated/learned) |
| **embeddings** | Vector for a KB entry | `vector` (JSON floats), `dim`, `model` |

---

## Relationships & integrity

- Deleting a `User` cascades to their repositories and everything beneath.
- Deleting a `Repository` cascades to pipelines, runs, deployments.
- `Run → Explanation → FixPr` is a 1-to-many-to-one chain (one PR per explanation).
- `KnowledgeBase → Embedding` is 1-to-1; embeddings are generated at seed time and on every `learnFromFix()`.
- `Deployment.runId` and `Run.pipelineId` use `SetNull` on delete so history survives pipeline edits.

---

## Seed data

`npm run db:seed` ([`prisma/seed.ts`](../prisma/seed.ts)) creates a realistic demo:

- 1 user, 3 repositories (Next.js / FastAPI / NestJS) each with a real stack profile
- A default pipeline per repo, compiled through the **actual** `pipeline-compiler`
- 19 runs across the repos with success/failure history (drives the analytics charts)
- A failed Next.js run with a persisted AI **Explanation** + an opened **FixPr**
- Live **Deployments** per repo
- 10 curated **KnowledgeBase** entries, each with a generated **Embedding**

---

## Switching to PostgreSQL

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")   // postgresql://user:pass@host:5432/flowci
}
```
Then `npm run db:push` (or `prisma migrate dev` for migrations) and re-seed. The models
are portable as written — only the provider string and `DATABASE_URL` change.
