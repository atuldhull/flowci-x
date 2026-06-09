// Unified LLM provider abstraction.
//
// LLM_PROVIDER env var selects the backend:
//   "mock"      → no model; the failure explainer uses its rule-based path.
//   "ollama"    → free local inference (http://localhost:11434).
//   "openai"    → OpenAI chat completions (needs OPENAI_API_KEY).
//   "anthropic" → Anthropic messages API (needs ANTHROPIC_API_KEY).
//
// generateJSON() asks the model for a JSON object and returns the raw
// text (caller validates with zod). It throws on transport errors so
// callers can fall back to the deterministic path gracefully.

export type LlmProvider = "mock" | "ollama" | "openai" | "anthropic";

export function getProvider(): LlmProvider {
  const p = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();
  if (p === "ollama" || p === "openai" || p === "anthropic") return p;
  return "mock";
}

export function isLlmAvailable(): boolean {
  const p = getProvider();
  if (p === "mock") return false;
  if (p === "openai") return !!process.env.OPENAI_API_KEY;
  if (p === "anthropic") return !!process.env.ANTHROPIC_API_KEY;
  return true; // ollama assumed reachable; errors are caught at call time
}

interface GenerateResult {
  text: string;
  provider: LlmProvider;
}

const TIMEOUT_MS = 30_000;

async function withTimeout<T>(p: Promise<T>): Promise<T> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await p;
  } finally {
    clearTimeout(id);
  }
}

export async function generateJSON(
  system: string,
  user: string,
): Promise<GenerateResult> {
  return generate(system, user, true);
}

export async function generateText(
  system: string,
  user: string,
): Promise<GenerateResult> {
  return generate(system, user, false);
}

async function generate(
  system: string,
  user: string,
  json: boolean,
): Promise<GenerateResult> {
  const provider = getProvider();
  switch (provider) {
    case "ollama":
      return { text: await callOllama(system, user, json), provider };
    case "openai":
      return { text: await callOpenAI(system, user, json), provider };
    case "anthropic":
      return { text: await callAnthropic(system, user, json), provider };
    default:
      throw new Error("No live LLM provider configured (LLM_PROVIDER=mock).");
  }
}

async function callOllama(system: string, user: string, json: boolean): Promise<string> {
  const base = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
  const model = process.env.OLLAMA_MODEL ?? "llama3.1";
  const res = await withTimeout(
    fetch(`${base}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        system,
        prompt: user,
        stream: false,
        ...(json ? { format: "json" } : {}),
        options: { temperature: 0.2 },
      }),
    }),
  );
  if (!res.ok) throw new Error(`Ollama error ${res.status}`);
  const data = (await res.json()) as { response?: string };
  return data.response ?? "";
}

async function callOpenAI(system: string, user: string, json: boolean): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const res = await withTimeout(
    fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        ...(json ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    }),
  );
  if (!res.ok) throw new Error(`OpenAI error ${res.status}`);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content ?? "";
}

async function callAnthropic(system: string, user: string, json: boolean): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL ?? "claude-3-5-haiku-latest";
  const res = await withTimeout(
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key ?? "",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: json ? system + "\nRespond with a single valid JSON object only." : system,
        messages: [{ role: "user", content: user }],
      }),
    }),
  );
  if (!res.ok) throw new Error(`Anthropic error ${res.status}`);
  const data = (await res.json()) as { content?: { text?: string }[] };
  return data.content?.[0]?.text ?? "";
}
