import type { DeployProvider } from "../constants";

// Deployment provider adapters (Vercel / Railway / Render).
//
// Mirrors the LLM provider pattern: each adapter makes a REAL API call when
// its token AND the project/service id it needs are configured, and otherwise
// degrades to a realistic simulated deployment so the Deployment Center always
// works offline with zero keys. A live-call failure also falls back (with a
// surfaced warning) so a misconfig never hard-breaks the flow.
//
// Required env per provider (token + target id):
//   vercel  → VERCEL_TOKEN   + VERCEL_PROJECT_ID
//   railway → RAILWAY_TOKEN  + RAILWAY_SERVICE_ID  (+ RAILWAY_ENVIRONMENT_ID)
//   render  → RENDER_API_KEY + RENDER_SERVICE_ID

export interface DeployParams {
  provider: DeployProvider;
  repoFullName: string;
  commitSha?: string;
  branch?: string;
  environment?: string;
}

export interface DeployResult {
  provider: DeployProvider;
  status: string; // building | live | failed
  url: string | null;
  simulated: boolean;
  externalId?: string;
  warning?: string;
}

export function deployTokenFor(provider: DeployProvider): string | undefined {
  switch (provider) {
    case "vercel": return process.env.VERCEL_TOKEN;
    case "railway": return process.env.RAILWAY_TOKEN;
    case "render": return process.env.RENDER_API_KEY;
  }
}

export function deployConfigured(provider: DeployProvider): boolean {
  return !!deployTokenFor(provider);
}

export async function triggerDeployment(params: DeployParams): Promise<DeployResult> {
  if (!deployConfigured(params.provider)) return simulatedDeploy(params);
  try {
    switch (params.provider) {
      case "vercel": return await deployVercel(params);
      case "railway": return await deployRailway(params);
      case "render": return await deployRender(params);
    }
  } catch (err) {
    return {
      ...simulatedDeploy(params),
      warning: err instanceof Error ? err.message : "Deploy provider call failed; returned a simulated deployment.",
    };
  }
}

// ── Vercel: create a deployment from the connected git source ──
async function deployVercel(params: DeployParams): Promise<DeployResult> {
  const project = process.env.VERCEL_PROJECT_ID;
  if (!project) throw new Error("VERCEL_PROJECT_ID not set");
  const res = await fetch("https://api.vercel.com/v13/deployments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.VERCEL_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: params.repoFullName.split("/")[1],
      project,
      gitSource: { type: "github", repo: params.repoFullName, ref: params.commitSha ?? params.branch ?? "main" },
      target: params.environment === "production" ? "production" : "preview",
    }),
  });
  if (!res.ok) throw new Error(`Vercel deploy failed (${res.status})`);
  const d = (await res.json()) as { id: string; url?: string; readyState?: string };
  return {
    provider: "vercel",
    status: d.readyState === "READY" ? "live" : "building",
    url: d.url ? `https://${d.url}` : null,
    simulated: false,
    externalId: d.id,
  };
}

// ── Render: trigger a deploy on an existing service ──
async function deployRender(params: DeployParams): Promise<DeployResult> {
  const service = process.env.RENDER_SERVICE_ID;
  if (!service) throw new Error("RENDER_SERVICE_ID not set");
  const res = await fetch(`https://api.render.com/v1/services/${service}/deploys`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RENDER_API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(params.commitSha ? { commitId: params.commitSha } : {}),
  });
  if (!res.ok) throw new Error(`Render deploy failed (${res.status})`);
  const d = (await res.json()) as { id: string; status?: string };
  return {
    provider: "render",
    status: d.status === "live" ? "live" : "building",
    url: process.env.RENDER_SERVICE_URL ?? null,
    simulated: false,
    externalId: d.id,
  };
}

// ── Railway: trigger a redeploy via the GraphQL API ──
async function deployRailway(params: DeployParams): Promise<DeployResult> {
  const serviceId = process.env.RAILWAY_SERVICE_ID;
  const environmentId = process.env.RAILWAY_ENVIRONMENT_ID;
  if (!serviceId || !environmentId) throw new Error("RAILWAY_SERVICE_ID / RAILWAY_ENVIRONMENT_ID not set");
  const res = await fetch("https://backboard.railway.app/graphql/v2", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RAILWAY_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: `mutation Redeploy($serviceId: String!, $environmentId: String!) {
        serviceInstanceRedeploy(serviceId: $serviceId, environmentId: $environmentId)
      }`,
      variables: { serviceId, environmentId },
    }),
  });
  if (!res.ok) throw new Error(`Railway deploy failed (${res.status})`);
  const json = (await res.json()) as { errors?: { message: string }[] };
  if (json.errors?.length) throw new Error(`Railway: ${json.errors[0].message}`);
  return {
    provider: "railway",
    status: "building",
    url: process.env.RAILWAY_SERVICE_URL ?? null,
    simulated: false,
    externalId: serviceId,
  };
}

function simulatedDeploy(params: DeployParams): DeployResult {
  const host = params.repoFullName.split("/")[1] ?? "app";
  const domain =
    params.provider === "vercel" ? `${host}.vercel.app`
      : params.provider === "railway" ? `${host}.up.railway.app`
      : `${host}.onrender.com`;
  return { provider: params.provider, status: "live", url: `https://${domain}`, simulated: true };
}
