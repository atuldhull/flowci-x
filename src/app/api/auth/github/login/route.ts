import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { authConfigured, githubAuthorizeUrl, STATE_COOKIE } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Start the GitHub OAuth flow: set a CSRF state cookie, redirect to GitHub.
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const base = process.env.NEXT_PUBLIC_APP_URL || origin;
  if (!authConfigured()) {
    return NextResponse.redirect(`${base}/settings?auth=unconfigured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  const res = NextResponse.redirect(githubAuthorizeUrl(state, origin));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
