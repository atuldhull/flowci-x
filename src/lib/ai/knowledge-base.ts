import { prisma } from "../db";
import { embed } from "./embeddings";
import { vectorSearch, vectorUpsert } from "./vector-store";
import type { KbMatch } from "../types";
import type { FailureCategory } from "../constants";

// Vector search over the knowledge base (offline RAG).
//
// Delegates to the vector-store abstraction: a local in-memory cosine scan by
// default, or Qdrant when QDRANT_URL is set (with graceful fallback). With a
// curated KB of dozens/hundreds of entries the local scan is instant.
export async function searchKnowledgeBase(
  query: string,
  topK = 3,
): Promise<KbMatch[]> {
  return vectorSearch(query, topK);
}

/** Persist a confirmed fix back into the KB so the system learns. */
export async function learnFromFix(params: {
  category: FailureCategory;
  title: string;
  signature: string;
  symptom: string;
  rootCause: string;
  fix: string;
  repositoryId?: string;
}): Promise<void> {
  const created = await prisma.knowledgeBase.create({
    data: { ...params, source: "learned" },
  });
  await prisma.embedding.create({
    data: {
      knowledgeBaseId: created.id,
      vector: JSON.stringify(embed(params.signature)),
    },
  });
  // Keep the configured vector backend in sync so the fix is retrievable there
  // too (no-op on the default local backend).
  await vectorUpsert({
    kbId: created.id,
    signature: params.signature,
    title: params.title,
    category: params.category,
    fix: params.fix,
  });
}
