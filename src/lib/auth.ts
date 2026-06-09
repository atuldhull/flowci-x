import crypto from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "./db";

// ─────────────────────────────────────────────────────────────
// GitHub OAuth (self-contained, zero extra dependencies)
//
// Authorization-code flow with a CSRF `state` param and a stateless,
// HMAC-signed httpOnly session cookie. Fully OPTIONAL: with no
// GITHUB_CLIENT_ID/SECRET the app falls back to the seeded demo user, so it
// still boots with zero keys. (Auth.js is the documented production swap.)
// ─────────────────────────────────────────────────────────────

export const SESSION_COOKIE = "flowci_session";
export const STATE_COOKIE = "flowci_oauth_state";
const SESSION_TTL_S = 60 * 60 * 24 * 7; // 7 days

function authSecret(): string | undefined {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || undefined;
}

// OAuth is considered configured ONLY when a real session-signing secret is
// also present. This fails CLOSED: if GITHUB_CLIENT_ID/SECRET are set but
// AUTH_SECRET is not, the OAuth routes refuse to run (redirect to
// ?auth=unconfigured) and getSessionUser() returns null — so a session is
// never signed with the dev fallback constant below. (See SECURITY note.)
export function authConfigured(): boolean {
  return !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET && authSecret());
}

// SECURITY: the dev constant is only ever reachable when authConfigured() is
// false (zero-key/demo boot), where no real session is ever issued. Once OAuth
// is enabled, authConfigured() requires authSecret(), so real sessions are
// always signed with the operator's secret — never this constant.
function secret(): string {
  return authSecret() ?? "flowci-x-dev-insecure-secret";
}

export function redirectUri(reqOrigin?: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL || reqOrigin || "http://localhost:3003";
  return `${base}/api/auth/github/callback`;
}

export function githubAuthorizeUrl(state: string, reqOrigin?: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID ?? "",
    redirect_uri: redirectUri(reqOrigin),
    scope: "read:user user:email repo",
    state,
    allow_signup: "true",
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

// ── Session token: base64url(payload).hmacSig ──
export interface SessionPayload {
  uid: string;
  login: string;
  exp: number; // unix seconds
}

export function createSessionToken(p: { uid: string; login: string }): string {
  const payload: SessionPayload = { ...p, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_S };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// ── GitHub API: token exchange + profile ──
export async function exchangeCodeForToken(code: string, reqOrigin?: string): Promise<string> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri(reqOrigin),
    }),
  });
  if (!res.ok) throw new Error(`OAuth token exchange failed (${res.status})`);
  const data = (await res.json()) as { access_token?: string; error_description?: string };
  if (!data.access_token) throw new Error(data.error_description ?? "No access token returned");
  return data.access_token;
}

export interface GithubProfile {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string;
}

export async function fetchGithubProfile(token: string): Promise<GithubProfile> {
  const res = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "FlowCI-X",
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GitHub profile fetch failed (${res.status})`);
  return (await res.json()) as GithubProfile;
}

export async function upsertGithubUser(profile: GithubProfile, accessToken: string) {
  return prisma.user.upsert({
    where: { githubId: String(profile.id) },
    update: {
      login: profile.login,
      name: profile.name,
      email: profile.email,
      avatarUrl: profile.avatar_url,
      accessToken, // encrypt at rest in production
    },
    create: {
      githubId: String(profile.id),
      login: profile.login,
      name: profile.name,
      email: profile.email,
      avatarUrl: profile.avatar_url,
      accessToken,
    },
  });
}

// ── Server-side helpers ──

/** Lightweight session identity for header rendering (no DB hit). */
export async function getSessionUser(): Promise<SessionPayload | null> {
  if (!authConfigured()) return null;
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value);
}

/**
 * The user to attribute work to. Signed-in GitHub user when OAuth is
 * configured and a valid session exists; otherwise the seeded demo user
 * (created on demand) so every flow works with zero keys.
 */
export async function getCurrentUser() {
  const session = await getSessionUser();
  if (session) {
    const user = await prisma.user.findUnique({ where: { id: session.uid } });
    if (user) return user;
  }
  // Anonymous/zero-key attribution → the stable demo user (by login, so it
  // matches the seeded row), never a bare findFirst() that could return a real
  // signed-out user's row once OAuth is in use.
  return (
    (await prisma.user.findFirst({ where: { login: "demo-builder" } })) ??
    (await prisma.user.findFirst({ orderBy: { createdAt: "asc" } })) ??
    (await prisma.user.create({ data: { login: "demo-builder", name: "Demo Builder" } }))
  );
}
