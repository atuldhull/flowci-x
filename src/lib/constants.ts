// Centralised string-union constants. SQLite has no enums, so these
// document the allowed values for the String columns in schema.prisma.

export const NODE_TYPES = [
  "trigger",
  "setup",
  "build",
  "test",
  "lint",
  "security",
  "deploy",
  "notify",
  "custom",
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export const RUN_STATUSES = [
  "queued",
  "in_progress",
  "success",
  "failed",
  "ai_analyzing",
  "explained",
  "fix_proposed",
  "cancelled",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const FAILURE_CATEGORIES = [
  "dependency",
  "syntax",
  "env",
  "version",
  "test",
  "build",
  "deploy",
  "network",
  "unknown",
] as const;
export type FailureCategory = (typeof FAILURE_CATEGORIES)[number];

export const FIX_PR_STATUSES = [
  "draft",
  "validated",
  "opened",
  "merged",
  "closed",
  "rejected",
] as const;
export type FixPrStatus = (typeof FIX_PR_STATUSES)[number];

export const DEPLOY_PROVIDERS = ["vercel", "railway", "render"] as const;
export type DeployProvider = (typeof DEPLOY_PROVIDERS)[number];

export const DEPLOY_STATUSES = [
  "pending",
  "building",
  "live",
  "failed",
  "rolled_back",
] as const;
export type DeployStatus = (typeof DEPLOY_STATUSES)[number];

// UI metadata for node types (icon names map to lucide-react in the UI).
export const NODE_META: Record<
  NodeType,
  { label: string; color: string; icon: string; description: string }
> = {
  trigger: { label: "Trigger", color: "#3b82f6", icon: "GitBranch", description: "Push / PR / manual start" },
  setup: { label: "Setup", color: "#22c55e", icon: "Package", description: "Checkout + install deps" },
  build: { label: "Build", color: "#f97316", icon: "Hammer", description: "Compile / bundle" },
  test: { label: "Test", color: "#eab308", icon: "FlaskConical", description: "Unit + integration tests" },
  lint: { label: "Lint", color: "#14b8a6", icon: "SearchCheck", description: "Static analysis & format" },
  security: { label: "Security Scan", color: "#ec4899", icon: "ShieldCheck", description: "Dependency & secret audit" },
  deploy: { label: "Deploy", color: "#8b5cf6", icon: "Rocket", description: "Ship to a provider" },
  notify: { label: "Notify", color: "#06b6d4", icon: "Bell", description: "Slack / email / status" },
  custom: { label: "Custom Step", color: "#64748b", icon: "Terminal", description: "Run any shell command" },
};
