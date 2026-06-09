"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Hexagon, ArrowRight, BrainCircuit, Workflow, ShieldCheck, Rocket,
  GitPullRequest, Activity, Bot, Sparkles, Gauge, Github,
} from "lucide-react";

const FEATURES = [
  { icon: BrainCircuit, title: "Repository Intelligence", desc: "Detects framework, package manager, runtime & deploy target from your repo — no config." },
  { icon: Workflow, title: "Visual Pipeline Builder", desc: "Drag-and-drop nodes compile to deterministic GitHub Actions YAML. No YAML required." },
  { icon: Activity, title: "Live Execution Engine", desc: "Real-time DAG, run history and streamed logs as your pipeline runs." },
  { icon: Sparkles, title: "AI Failure Explainer", desc: "Plain-English root cause + fix with a confidence score, grounded in a RAG knowledge base." },
  { icon: GitPullRequest, title: "Self-Healing Agent", desc: "Validates a patch and opens a reviewable PR. Never auto-merges — humans stay in control." },
  { icon: Gauge, title: "Predictive Failure Analysis", desc: "Risk score before you ship, with explainable factors and preventive actions." },
  { icon: Rocket, title: "Deployment Intelligence", desc: "Recommends a provider, wires env vars, deploys, and supports rollback." },
  { icon: Bot, title: "AI DevOps Assistant", desc: "Chat with your repos, logs, pipelines and deployments — grounded in real data." },
  { icon: ShieldCheck, title: "Learning Knowledge Base", desc: "Stores historical failures + fixes, retrievable by vector search for next time." },
];

const STEPS = [
  ["Connect", "Sign in with GitHub and pick a repository."],
  ["Detect", "FlowCI X reads your stack and drafts a pipeline."],
  ["Build & Run", "Edit the visual graph; we compile and run it."],
  ["Heal", "On failure, get an explanation + a one-click fix PR."],
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-border/60 glass">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Hexagon className="size-5" />
            </div>
            <span className="font-semibold text-lg">
              FlowCI <span className="gradient-text">X</span>
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#how" className="hover:text-foreground transition-colors">How it works</a>
            <a href="#stack" className="hover:text-foreground transition-colors">Stack</a>
          </nav>
          <Link href="/dashboard" className={cn(buttonVariants({ size: "sm" }))}>
            Open Dashboard <ArrowRight className="size-4" />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 grid-bg opacity-40" />
        <div className="absolute left-1/2 top-0 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-primary/20 blur-[140px]" />
        <div className="container relative py-24 md:py-32 text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" /> AI-Powered · Self-Healing · Free & Local
            </span>
            <h1 className="mx-auto mt-6 max-w-4xl text-4xl md:text-6xl font-bold tracking-tight">
              Your AI DevOps engineer for{" "}
              <span className="gradient-text">CI/CD & deployment</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              FlowCI X understands your repository, builds pipelines visually, explains
              failures in plain English, and proposes fixes as pull requests — so you
              ship without DevOps expertise.
            </p>
            <div className="mt-9 flex items-center justify-center gap-3">
              <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "glow")}>
                Launch the platform <ArrowRight className="size-4" />
              </Link>
              <a
                href="https://github.com"
                className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
              >
                <Github className="size-4" /> Connect GitHub
              </a>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="mx-auto mt-16 max-w-5xl rounded-2xl border border-border bg-card/60 p-2 shadow-2xl glow"
          >
            <div className="rounded-xl border border-border bg-background/80 p-6 text-left">
              <div className="flex items-center gap-2 pb-4">
                <div className="size-3 rounded-full bg-destructive/70" />
                <div className="size-3 rounded-full bg-warning/70" />
                <div className="size-3 rounded-full bg-success/70" />
                <span className="ml-3 text-xs text-muted-foreground">flowci-x · run #142 · test failed</span>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-border p-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Activity className="size-4 text-primary" /> Pipeline DAG
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    {["Trigger", "Setup", "Build", "Test", "Deploy"].map((s, i) => (
                      <span key={s} className="flex items-center gap-2">
                        <span className={cn(
                          "rounded-md border px-2 py-1",
                          s === "Test" ? "border-destructive/50 bg-destructive/10 text-destructive" : "border-border bg-muted/40",
                        )}>{s}</span>
                        {i < 4 && <ArrowRight className="size-3 text-muted-foreground" />}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-primary">
                    <Sparkles className="size-4" /> AI Explanation · 88% confidence
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    The test step failed because <code className="text-foreground">@testing-library/react</code> is
                    missing from package.json. Add it and re-run — a fix PR is ready.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="container py-20">
        <div className="text-center">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Everything to ship reliably</h2>
          <p className="mt-3 text-muted-foreground">Ten modules that act like a senior DevOps engineer.</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: (i % 3) * 0.08 }}
                className="group rounded-xl border border-border bg-card/50 p-6 transition-colors hover:border-primary/40"
              >
                <div className="flex size-10 items-center justify-center rounded-lg bg-primary/15 text-primary transition-transform group-hover:scale-110">
                  <Icon className="size-5" />
                </div>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-border bg-card/30">
        <div className="container py-20">
          <div className="text-center">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">From push to production</h2>
            <p className="mt-3 text-muted-foreground">Four steps. No YAML, no log spelunking.</p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-4">
            {STEPS.map(([title, desc], i) => (
              <div key={title} className="relative rounded-xl border border-border bg-background p-6">
                <div className="text-5xl font-bold text-primary/20">{i + 1}</div>
                <h3 className="mt-2 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stack */}
      <section id="stack" className="container py-20 text-center">
        <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Built on a modern stack</h2>
        <p className="mt-3 text-muted-foreground">Runs 100% free & local — pluggable into paid services when you scale.</p>
        <div className="mx-auto mt-10 flex max-w-3xl flex-wrap justify-center gap-3 text-sm">
          {["Next.js 15", "TypeScript", "Tailwind", "React Flow", "Prisma", "SQLite / Postgres", "Recharts", "Ollama", "RAG + Embeddings", "GitHub Actions"].map((t) => (
            <span key={t} className="rounded-full border border-border bg-card/60 px-4 py-2 text-muted-foreground">{t}</span>
          ))}
        </div>
        <div className="mt-12">
          <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "glow")}>
            Open the dashboard <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="container flex flex-col items-center justify-between gap-4 py-8 text-sm text-muted-foreground md:flex-row">
          <div className="flex items-center gap-2">
            <Hexagon className="size-4 text-primary" /> FlowCI X — AI-Powered Self-Healing CI/CD Copilot
          </div>
          <div>Built as an academic + production-grade reference project.</div>
        </div>
      </footer>
    </div>
  );
}
