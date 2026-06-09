"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, FolderGit2, Workflow, Activity, GitPullRequest,
  Rocket, BarChart3, Bot, Settings, Hexagon,
} from "lucide-react";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/repositories", label: "Repositories", icon: FolderGit2 },
  { href: "/builder", label: "Pipeline Builder", icon: Workflow },
  { href: "/runs", label: "Runs", icon: Activity },
  { href: "/pull-requests", label: "Pull Requests", icon: GitPullRequest },
  { href: "/deployments", label: "Deployments", icon: Rocket },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/assistant", label: "AI Assistant", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-border bg-card/40">
      <div className="flex h-16 items-center gap-2 border-b border-border px-5">
        <div className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <Hexagon className="size-5" />
        </div>
        <div className="leading-tight">
          <div className="font-semibold tracking-tight">
            FlowCI <span className="gradient-text">X</span>
          </div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            DevOps Copilot
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-primary/15 text-primary font-medium"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-lg px-3 py-2">
          <div className="size-8 rounded-full bg-gradient-to-br from-primary to-fuchsia-500" />
          <div className="leading-tight">
            <div className="text-sm font-medium">Demo Builder</div>
            <div className="text-xs text-muted-foreground">Free / Local</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
