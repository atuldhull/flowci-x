import { prisma } from "../db";
import { searchKnowledgeBase } from "./knowledge-base";
import { generateText, isLlmAvailable } from "./llm";

// AI DevOps Chat Assistant.
//
// Grounds answers in real data: the user's repositories, recent runs,
// the latest failure explanation, and the knowledge base. Uses a live
// LLM when configured; otherwise returns a data-aware templated answer
// so the assistant is useful even fully offline.

export interface ChatAnswer {
  answer: string;
  provider: string;
  sources: string[];
}

async function buildContext(repoId?: string): Promise<string> {
  const repos = await prisma.repository.findMany({
    where: repoId ? { id: repoId } : undefined,
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 5 },
      deployments: { orderBy: { updatedAt: "desc" }, take: 1 },
    },
    take: 5,
  });

  const lines: string[] = [];
  for (const r of repos) {
    const stack = r.stackProfile ? JSON.parse(r.stackProfile) : null;
    const recent = r.runs.map((run) => `#${run.number}:${run.status}`).join(", ");
    lines.push(
      `Repo ${r.fullName} — ${stack?.framework ?? r.framework ?? "?"} (${stack?.language ?? r.language ?? "?"}). ` +
        `Recent runs: ${recent || "none"}. ` +
        (r.deployments[0] ? `Live at ${r.deployments[0].url}.` : "Not deployed."),
    );
  }
  return lines.join("\n");
}

export async function askAssistant(
  message: string,
  repoId?: string,
): Promise<ChatAnswer> {
  const context = await buildContext(repoId);
  const kb = await searchKnowledgeBase(message, 3);
  const sources = kb.map((m) => m.title);

  if (isLlmAvailable()) {
    try {
      const system =
        "You are FlowCI X, an expert AI DevOps copilot. Answer concisely and practically, " +
        "grounded in the provided project context. If you reference a fix, be specific.";
      const user = [
        `USER QUESTION: ${message}`,
        `PROJECT CONTEXT:\n${context}`,
        kb.length ? `RELEVANT KNOWLEDGE:\n${kb.map((m) => `- ${m.title}: ${m.fix}`).join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");
      const { text, provider } = await generateText(system, user);
      if (text.trim()) return { answer: text.trim(), provider, sources };
    } catch {
      // fall through to templated answer
    }
  }

  // Offline / fallback templated answer
  const top = kb[0];
  const parts: string[] = [];
  parts.push(
    context
      ? `Here's what I can see across your projects:\n\n${context}`
      : "I don't have project context loaded yet — connect a repository to get started.",
  );
  if (top) {
    parts.push(
      `\nBased on your question, the closest known issue is **${top.title}**.\n` +
        `Suggested fix: ${top.fix}`,
    );
  }
  parts.push(
    "\n_(Running in offline mode. Set `LLM_PROVIDER=ollama` and run a local model for full conversational answers.)_",
  );
  return { answer: parts.join("\n"), provider: "mock", sources };
}
