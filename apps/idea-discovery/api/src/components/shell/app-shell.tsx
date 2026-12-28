"use client";

import type { SessionSummary } from "@idea-discovery/core/models";
import { cn } from "@repo/ui";
import { FlaskConical, Lock, Plus, Radar, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { api } from "~/lib/api-client";
import { SessionStateBadge } from "../ui";
import { DirectionMeta } from "~/design/directions";
import { DirectionSwitcher, useDirection } from "./direction-switcher";

interface ShellInfo {
  readonly aiAvailable: boolean;
  readonly accessMode: "dev-local" | "clerk";
  readonly refreshSessions: () => void;
}

const ShellContext = createContext<ShellInfo>({
  aiAvailable: false,
  accessMode: "clerk",
  refreshSessions: () => {},
});
export const useShell = () => useContext(ShellContext);

const ACTIVE = new Set(["draft", "collecting", "extracting", "clustering", "scoring"]);

export function AppShell({
  children,
  aiAvailable,
  accessMode,
}: {
  children: ReactNode;
  aiAvailable: boolean;
  accessMode: "dev-local" | "clerk";
}) {
  const pathname = usePathname();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const direction = useDirection();

  const refreshSessions = useCallback(() => {
    api.listSessions().then(setSessions, () => undefined);
  }, []);

  useEffect(refreshSessions, [pathname, refreshSessions]);
  const anyActive = sessions.some((s) => ACTIVE.has(s.state));
  useEffect(() => {
    if (!anyActive) return;
    const t = setInterval(refreshSessions, 2500);
    return () => clearInterval(t);
  }, [anyActive, refreshSessions]);

  return (
    <ShellContext.Provider value={{ aiAvailable, accessMode, refreshSessions }}>
      <div className="flex min-h-screen bg-background text-foreground">
        <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-border bg-surface">
          <div className="flex items-center gap-2.5 px-5 pb-5 pt-6">
            <span className="grid size-8 place-items-center rounded-control bg-accent text-accent-foreground">
              <Radar className="size-4" aria-hidden />
            </span>
            <div className="leading-tight">
              <p className="font-display text-[15px] font-semibold">Idea Discovery</p>
              <p className="text-xs text-muted-foreground">Opportunity finder · prototype</p>
            </div>
          </div>

          <nav className="space-y-0.5 px-3">
            <NavLink href="/" active={pathname === "/"}>
              All sessions
            </NavLink>
            <NavLink href="/sessions/new" active={pathname === "/sessions/new"}>
              <Plus className="size-4" aria-hidden /> New session
            </NavLink>
          </nav>

          <div className="mt-6 flex min-h-0 flex-1 flex-col">
            <p className="px-5 pb-2 text-xs font-medium text-muted-foreground">Recent</p>
            <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
              {sessions.length === 0 && (
                <li className="px-2 py-1.5 text-xs text-subtle">No sessions yet</li>
              )}
              {sessions.slice(0, 12).map((s) => {
                const href = `/sessions/${s.id}`;
                const active = pathname.startsWith(href);
                return (
                  <li key={s.id}>
                    <Link
                      href={href}
                      className={cn(
                        "block rounded-control px-2 py-2 text-sm transition-colors",
                        active
                          ? "bg-surface-muted text-foreground"
                          : "text-muted-foreground hover:bg-surface-elevated hover:text-foreground",
                      )}
                    >
                      <span className="flex items-center gap-1.5">
                        {s.mode === "demo" && (
                          <FlaskConical
                            className="size-3.5 shrink-0 text-warning"
                            aria-label="Demo session"
                          />
                        )}
                        <span className="truncate">{s.topic}</span>
                      </span>
                      {s.state !== "ready" && (
                        <span className="mt-1 block">
                          <SessionStateBadge state={s.state} />
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="space-y-2 border-t border-border px-5 py-4 text-xs">
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Sparkles
                className={cn("size-3.5", aiAvailable ? "text-success" : "text-warning")}
                aria-hidden
              />
              {aiAvailable ? "AI extraction available" : "No AI key · heuristic fallback"}
            </p>
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Lock
                className={cn(
                  "size-3.5",
                  accessMode === "dev-local" ? "text-warning" : "text-success",
                )}
                aria-hidden
              />
              {accessMode === "dev-local" ? "Dev-local mode · no sign-in" : "Clerk · allow-listed"}
            </p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-border bg-background/85 px-8 py-3 backdrop-blur">
            <p className="truncate text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{DirectionMeta[direction].name}</span> —{" "}
              {DirectionMeta[direction].summary}
            </p>
            <DirectionSwitcher />
          </div>
          <main className="mx-auto w-full max-w-[1240px] flex-1 px-8 pb-24 pt-8">{children}</main>
        </div>
      </div>
    </ShellContext.Provider>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-control px-2 py-2 text-sm font-medium transition-colors",
        active
          ? "bg-surface-muted text-foreground"
          : "text-muted-foreground hover:bg-surface-elevated hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
