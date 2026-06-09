"use client";

import { useRef, useState } from "react";
import { Bot, Send, Loader2, User, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface Msg {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
  provider?: string;
}

const SUGGESTIONS = [
  "Why did my last run fail?",
  "Which repo has the lowest success rate?",
  "How do I fix a missing dependency error?",
  "What deploys are live right now?",
];

export default function AssistantPage() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm your FlowCI X DevOps copilot. I can reason over your repositories, runs, logs and deployments. Ask me anything — try a suggestion below.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || loading) return;
    setMessages((m) => [...m, { role: "user", content: message }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await res.json();
      setMessages((m) => [
        ...m,
        { role: "assistant", content: data.answer ?? "Sorry, I couldn't answer that.", sources: data.sources, provider: data.provider },
      ]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Network error — please try again." }]);
    } finally {
      setLoading(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      <div className="flex items-center gap-2 border-b border-border px-4 py-4 md:px-8">
        <div className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <Bot className="size-5" />
        </div>
        <div>
          <div className="font-semibold">AI DevOps Assistant</div>
          <div className="text-xs text-muted-foreground">Grounded in your live project data</div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto p-4 md:p-6">
        <div className="flex-1 space-y-5">
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${m.role === "user" ? "bg-secondary" : "bg-primary/15 text-primary"}`}>
                {m.role === "user" ? <User className="size-4" /> : <Sparkles className="size-4" />}
              </div>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : "border border-border bg-card"}`}>
                <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {m.sources.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex gap-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary"><Sparkles className="size-4" /></div>
              <div className="rounded-2xl border border-border bg-card px-4 py-3"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="mx-auto w-full max-w-3xl px-4 pb-6 md:px-6">
        {messages.length <= 1 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => send(s)} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground">
                {s}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => { e.preventDefault(); send(input); }}
          className="flex items-center gap-2 rounded-xl border border-border bg-card p-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your repos, runs, logs or deployments…"
            className="flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
          />
          <Button type="submit" size="icon" disabled={loading || !input.trim()}>
            <Send className="size-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
