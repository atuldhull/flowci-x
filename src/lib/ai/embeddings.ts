// Local, dependency-free embedding so RAG works fully offline.
//
// In production this is where you'd swap in sentence-transformers /
// OpenAI embeddings stored in Qdrant. Here we use a deterministic
// hashed bag-of-words projection into a fixed-dimension unit vector.
// It's good enough to rank similar failure signatures by cosine
// similarity, and it costs nothing and needs no server.

export const EMBED_DIM = 64;

const STOP = new Set([
  "the", "a", "an", "to", "of", "in", "on", "is", "are", "was", "were",
  "and", "or", "for", "at", "by", "with", "this", "that", "it", "be",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_./:-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

// Simple stable string hash (FNV-1a).
function hash(token: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Project text into a normalised EMBED_DIM vector. */
export function embed(text: string): number[] {
  const vec = new Array(EMBED_DIM).fill(0);
  const tokens = tokenize(text);
  for (const tok of tokens) {
    const idx = hash(tok) % EMBED_DIM;
    const sign = (hash(tok + "#") & 1) === 0 ? 1 : -1;
    vec[idx] += sign;
  }
  // L2 normalise
  const mag = Math.sqrt(vec.reduce((s, x) => s + x * x, 0)) || 1;
  return vec.map((x) => x / mag);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot; // both vectors are unit-normalised
}

export function serializeVector(vec: number[]): string {
  return JSON.stringify(vec);
}

export function deserializeVector(s: string): number[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
