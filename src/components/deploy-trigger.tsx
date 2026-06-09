"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Rocket, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DeployRepo {
  id: string;
  name: string;
  deployTarget?: string | null;
}

const PROVIDERS = ["vercel", "railway", "render"] as const;

// Triggers a deployment via /api/deployments/trigger. Real when the provider's
// token is configured, simulated otherwise — either way a Deployment row is
// created and the page refreshes to show it.
export function DeployTrigger({ repos }: { repos: DeployRepo[] }) {
  const router = useRouter();
  const [repoId, setRepoId] = useState(repos[0]?.id ?? "");
  const [provider, setProvider] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const deploy = async () => {
    if (!repoId) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/deployments/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId: repoId, provider: provider || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Deploy failed");
      setNote(
        data.simulated
          ? `Simulated ${data.deployment.provider} deploy created (set the provider token to go live).`
          : `Live ${data.deployment.provider} deploy triggered.`,
      );
      router.refresh();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Deploy failed");
    } finally {
      setBusy(false);
    }
  };

  if (repos.length === 0) return null;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <select
          value={repoId}
          onChange={(e) => setRepoId(e.target.value)}
          disabled={busy}
          className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none disabled:opacity-50"
        >
          {repos.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          disabled={busy}
          className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none disabled:opacity-50"
        >
          <option value="">Auto (from stack)</option>
          {PROVIDERS.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <Button size="sm" onClick={deploy} disabled={busy || !repoId}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
          Deploy
        </Button>
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
