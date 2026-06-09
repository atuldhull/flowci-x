import Link from "next/link";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { Github, Plus, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { authConfigured, getSessionUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const oauth = authConfigured();
  const sessionUser = oauth ? await getSessionUser() : null;

  return (
    <div className="flex h-screen overflow-hidden">
      <AppSidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4 md:px-6">
          <div className="md:hidden font-semibold">
            FlowCI <span className="gradient-text">X</span>
          </div>
          <div className="hidden md:block text-sm text-muted-foreground">
            Workspace · <span className="text-foreground">{sessionUser?.login ?? "demo-builder"}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/repositories"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <Github className="size-4" /> Connect Repo
            </Link>
            <Link href="/builder" className={cn(buttonVariants({ size: "sm" }))}>
              <Plus className="size-4" /> New Pipeline
            </Link>
            {/* OAuth control — only shown when GitHub sign-in is configured. */}
            {oauth && (
              sessionUser ? (
                <a href="/api/auth/logout" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
                  <LogOut className="size-4" /> Sign out
                </a>
              ) : (
                <a href="/api/auth/github/login" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                  <Github className="size-4" /> Sign in
                </a>
              )
            )}
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
