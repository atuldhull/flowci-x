import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getProvider } from "@/lib/ai/llm";
import { vectorBackend } from "@/lib/ai/vector-store";
import { cacheBackend } from "@/lib/cache";
import { authConfigured } from "@/lib/auth";
import { Github, Brain, Database, Rocket, KeyRound } from "lucide-react";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const provider = getProvider();
  const isPostgres = (process.env.DATABASE_URL ?? "").startsWith("postgres");
  const dbLabel = isPostgres ? "PostgreSQL" : "SQLite (dev)";
  const vectorLabel = vectorBackend() === "qdrant" ? "Qdrant" : "Local embeddings";
  const cacheLabel = cacheBackend() === "redis" ? "Redis (Upstash)" : "In-process";
  // "Connected" only when OAuth is truly usable (client id/secret + AUTH_SECRET).
  const githubStatus = authConfigured()
    ? "Connected"
    : process.env.GITHUB_CLIENT_ID
      ? "Needs AUTH_SECRET"
      : "Demo mode";

  const integrations = [
    { icon: Github, name: "GitHub", desc: "OAuth, repo access & webhooks", status: githubStatus },
    { icon: Rocket, name: "Vercel", desc: "Frontend deployments", status: process.env.VERCEL_TOKEN ? "Connected" : "Not configured" },
    { icon: Rocket, name: "Railway", desc: "Backend / service deployments", status: process.env.RAILWAY_TOKEN ? "Connected" : "Not configured" },
    { icon: Rocket, name: "Render", desc: "Python / worker deployments", status: process.env.RENDER_API_KEY ? "Connected" : "Not configured" },
  ];

  return (
    <div>
      <PageHeader title="Settings" description="Workspace configuration, AI provider and integrations." />
      <div className="grid gap-6 p-4 md:p-8 lg:grid-cols-2">
        {/* AI provider */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Brain className="size-4 text-primary" /> AI Provider</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Active provider</span>
              <Badge variant={provider === "mock" ? "secondary" : "success"}>{provider}</Badge>
            </div>
            <p className="text-muted-foreground">
              {provider === "mock"
                ? "Running the deterministic offline explainer — zero cost, no keys. Set LLM_PROVIDER=ollama for free local LLM reasoning."
                : `Using ${provider} for failure explanation and chat.`}
            </p>
            <div className="rounded-lg border border-border bg-muted/30 p-3 font-mono text-xs">
              LLM_PROVIDER={provider}<br />
              OLLAMA_MODEL={process.env.OLLAMA_MODEL ?? "llama3.1"}
            </div>
          </CardContent>
        </Card>

        {/* Database */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Database className="size-4 text-primary" /> Data Layer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between"><span className="text-muted-foreground">Database</span><Badge variant={isPostgres ? "success" : "secondary"}>{dbLabel}</Badge></div>
            <div className="flex items-center justify-between"><span className="text-muted-foreground">Vector search</span><Badge variant={vectorLabel === "Qdrant" ? "success" : "secondary"}>{vectorLabel}</Badge></div>
            <div className="flex items-center justify-between"><span className="text-muted-foreground">Cache / Queue</span><Badge variant={cacheLabel.startsWith("Redis") ? "success" : "secondary"}>{cacheLabel}</Badge></div>
            <p className="pt-1 text-muted-foreground">Swap to PostgreSQL + Qdrant + Redis via env vars for production scale.</p>
          </CardContent>
        </Card>

        {/* Integrations */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-primary" /> Integrations</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {integrations.map((it) => {
              const Icon = it.icon;
              const connected = it.status === "Connected";
              return (
                <div key={it.name} className="flex items-center justify-between rounded-lg border border-border p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-foreground"><Icon className="size-4" /></div>
                    <div>
                      <div className="text-sm font-medium">{it.name}</div>
                      <div className="text-xs text-muted-foreground">{it.desc}</div>
                    </div>
                  </div>
                  <Badge variant={connected ? "success" : "secondary"}>{it.status}</Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
