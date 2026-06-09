import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2, XCircle, Loader2, Clock, Sparkles, GitPullRequest, Ban,
} from "lucide-react";
import type { BadgeProps } from "@/components/ui/badge";

const MAP: Record<
  string,
  { label: string; variant: BadgeProps["variant"]; icon: React.ElementType; spin?: boolean }
> = {
  success: { label: "Success", variant: "success", icon: CheckCircle2 },
  live: { label: "Live", variant: "success", icon: CheckCircle2 },
  failed: { label: "Failed", variant: "destructive", icon: XCircle },
  in_progress: { label: "Running", variant: "warning", icon: Loader2, spin: true },
  building: { label: "Building", variant: "warning", icon: Loader2, spin: true },
  queued: { label: "Queued", variant: "secondary", icon: Clock },
  pending: { label: "Pending", variant: "secondary", icon: Clock },
  ai_analyzing: { label: "AI Analyzing", variant: "default", icon: Sparkles, spin: true },
  explained: { label: "Explained", variant: "default", icon: Sparkles },
  fix_proposed: { label: "Fix Proposed", variant: "default", icon: GitPullRequest },
  rolled_back: { label: "Rolled Back", variant: "warning", icon: Ban },
  cancelled: { label: "Cancelled", variant: "secondary", icon: Ban },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = MAP[status] ?? { label: status, variant: "secondary" as const, icon: Clock };
  const Icon = cfg.icon;
  return (
    <Badge variant={cfg.variant}>
      <Icon className={`size-3 ${cfg.spin ? "animate-spin" : ""}`} />
      {cfg.label}
    </Badge>
  );
}

export function RiskBadge({ level, score }: { level: string; score: number }) {
  const variant =
    level === "high" ? "destructive" : level === "medium" ? "warning" : "success";
  return (
    <Badge variant={variant as BadgeProps["variant"]}>
      {Math.round(score * 100)}% risk · {level}
    </Badge>
  );
}
