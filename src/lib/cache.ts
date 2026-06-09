// Tiny cache abstraction.
//
// Default: an in-process Map with per-key TTL — zero config, perfect for a
// single-instance dev/demo deploy. Production: set UPSTASH_REDIS_REST_URL +
// UPSTASH_REDIS_REST_TOKEN to use Upstash Redis over its REST API (no client
// dependency, works on serverless). Any Redis error degrades to the in-memory
// store, so callers never have to handle cache failures.

interface Entry {
  value: string;
  expires: number; // epoch ms
}

const mem = new Map<string, Entry>();

export function cacheBackend(): "redis" | "memory" {
  return upstashConfigured() ? "redis" : "memory";
}

function upstashConfigured(): boolean {
  return !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export async function cacheGet(key: string): Promise<string | null> {
  if (upstashConfigured()) {
    try {
      return (await upstash(["GET", key])) as string | null;
    } catch {
      // fall through to memory
    }
  }
  const e = mem.get(key);
  if (!e) return null;
  if (e.expires < Date.now()) {
    mem.delete(key);
    return null;
  }
  return e.value;
}

export async function cacheSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  if (upstashConfigured()) {
    try {
      await upstash(["SET", key, value, "EX", ttlSeconds]);
      return;
    } catch {
      // fall through to memory
    }
  }
  mem.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
}

export async function cacheGetJSON<T>(key: string): Promise<T | null> {
  const raw = await cacheGet(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function cacheSetJSON(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  await cacheSet(key, JSON.stringify(value), ttlSeconds);
}

async function upstash(command: (string | number)[]): Promise<unknown> {
  const res = await fetch(process.env.UPSTASH_REDIS_REST_URL!, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`Upstash Redis error ${res.status}`);
  const data = (await res.json()) as { result?: unknown };
  return data.result ?? null;
}
