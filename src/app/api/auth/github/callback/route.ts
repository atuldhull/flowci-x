import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  authConfigured, exchangeCodeForToken, fetchGithubProfile, upsertGithubUser,
  createSessionToken, SESSION_COOKIE, STATE_COOKIE,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GitHub OAuth callback: validate state, exchange the code, upsert the user,
// set the session cookie.
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const base = process.env.NEXT_PUBLIC_APP_URL || origin;
  if (!authConfigured()) return NextResponse.redirect(`${base}/settings?auth=unconfigured`);

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expectedState = jar.get(STATE_COOKIE)?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(`${base}/settings?auth=error`);
  }

  try {
    const token = await exchangeCodeForToken(code, origin);
    const profile = await fetchGithubProfile(token);
    const user = await upsertGithubUser(profile, token);
    const session = createSessionToken({ uid: user.id, login: user.login });

    const res = NextResponse.redirect(`${base}/dashboard`);
    res.cookies.set(SESSION_COOKIE, session, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    res.cookies.set(STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch {
    return NextResponse.redirect(`${base}/settings?auth=error`);
  }
}
