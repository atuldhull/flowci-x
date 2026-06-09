import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getProvider } from "@/lib/ai/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let db = "down";
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = "up";
  } catch {
    db = "down";
  }
  return NextResponse.json({
    status: "ok",
    service: "flowci-x",
    db,
    llmProvider: getProvider(),
    time: new Date().toISOString(),
  });
}
