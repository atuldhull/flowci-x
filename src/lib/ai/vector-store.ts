import crypto from "node:crypto";
import { prisma } from "../db";
import { embed, cosineSimilarity, deserializeVector } from "./embeddings";
import type { KbMatch } from "../types";
import type { FailureCategory } from "../constants";

// Vector-store abstraction for RAG retrieval.
//
// Default (zero-config): an in-memory cosine scan over the KB rows stored in
// SQLite — instant for a curated KB of dozens/hundreds of entries.
// Production: set QDRANT_URL to query a Qdrant collection over its REST API
// instead (dependency-free). Any Qdrant error degrades gracefully to the
// local scan, so retrieval never hard-fails.

export function vectorBackend(): "qdrant" | "local" {
  return process.env.QDRANT_URL ? "qdrant" : "local";
}

export async function vectorSearch(query: string, topK = 3): Promise<KbMatch[]> {
  if (vectorBackend() === "qdrant") {
    try {
      return await qdrantSearch(query, topK);
    } catch {
      // Fall through to the always-available local scan.
    }
  }
  return localSearch(query, topK);
}

async function localSearch(query: string, topK: number): Promise<KbMatch[]> {
  const qVec = embed(query);
  const rows = await prisma.knowledgeBase.findMany({ include: { embedding: true } });
  return rows
    .map((row) => {
      const vec = row.embedding ? deserializeVector(row.embedding.vector) : embed(row.signature);
      return {
        id: row.id,
        title: row.title,
        category: row.category as FailureCategory,
        fix: row.fix,
        score: cosineSimilarity(qVec, vec),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .filter((m) => m.score > 0.05);
}

/**
 * Upsert one learned KB entry into Qdrant (no-op unless QDRANT_URL is set).
 * Keeps the write side consistent with the read side so fixes learned via
 * learnFromFix become retrievable under the Qdrant backend. Best-effort.
 */
export async function vectorUpsert(doc: {
  kbId: string;
  signature: string;
  title: string;
  category: string;
  fix: string;
}): Promise<void> {
  if (vectorBackend() !== "qdrant") return;
  const url = process.env.QDRANT_URL!.replace(/\/$/, "");
  const collection = process.env.QDRANT_COLLECTION ?? "flowci_kb";
  try {
    await fetch(`${url}/collections/${collection}/points`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.QDRANT_API_KEY ? { "api-key": process.env.QDRANT_API_KEY } : {}),
      },
      body: JSON.stringify({
        points: [
          {
            id: toPointId(doc.kbId), // Qdrant needs a uint or UUID id
            vector: embed(doc.signature),
            payload: { kbId: doc.kbId, title: doc.title, category: doc.category, fix: doc.fix },
          },
        ],
      }),
    });
  } catch {
    // Best-effort — the SQLite KB row is still written by the caller.
  }
}

/** Deterministic UUID-shaped point id derived from a cuid (Qdrant id rule). */
function toPointId(kbId: string): string {
  const h = crypto.createHash("sha1").update(kbId).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

interface QdrantHit {
  score: number;
  payload?: { kbId?: string; title?: string; category?: string; fix?: string };
}

async function qdrantSearch(query: string, topK: number): Promise<KbMatch[]> {
  const url = process.env.QDRANT_URL!;
  const collection = process.env.QDRANT_COLLECTION ?? "flowci_kb";
  const res = await fetch(`${url.replace(/\/$/, "")}/collections/${collection}/points/search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.QDRANT_API_KEY ? { "api-key": process.env.QDRANT_API_KEY } : {}),
    },
    body: JSON.stringify({ vector: embed(query), limit: topK, with_payload: true }),
  });
  if (!res.ok) throw new Error(`Qdrant search failed (${res.status})`);
  const data = (await res.json()) as { result?: QdrantHit[] };
  return (data.result ?? [])
    .map((h) => ({
      id: h.payload?.kbId ?? "",
      title: h.payload?.title ?? "",
      category: (h.payload?.category as FailureCategory) ?? "unknown",
      fix: h.payload?.fix ?? "",
      score: h.score,
    }))
    .filter((m) => m.score > 0.05);
}
