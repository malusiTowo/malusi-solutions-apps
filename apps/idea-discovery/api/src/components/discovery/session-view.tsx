"use client";

import { ActiveSessionStates, type SessionState } from "@idea-discovery/core/models";
import { Button, cn } from "@repo/ui";
import { ArrowLeft, Ban, Info } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useShell } from "../shell/app-shell";
import { Badge, DemoBadge, PageHeader, SessionStateBadge } from "../ui";
import { ClusterList } from "./cluster-list";
import { OpportunityTable } from "./opportunity-table";
import { RunProgress } from "./run-progress";
import { useSessionRun } from "./use-session-run";

export function ExtractionNote({ method, note }: { method: "ai" | "heuristic"; note: string }) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-field border px-3 py-2 text-xs leading-relaxed",
        method === "ai"
          ? "border-border text-muted-foreground"
          : "border-warning/35 bg-warning/8 text-foreground",
      )}
    >
      <Info
        className={cn(
          "mt-0.5 size-3.5 shrink-0",
          method === "ai" ? "text-muted-foreground" : "text-warning",
        )}
        aria-hidden
      />
      <span>
        <strong className="font-semibold">
          {method === "ai" ? "AI extraction." : "Heuristic fallback."}
        </strong>{" "}
        {note} Scores are always computed by the deterministic rubric.
      </span>
    </p>
  );
}

export function SessionView({ sessionId }: { sessionId: string }) {
  const { stage, session, error, cancel } = useSessionRun(sessionId);
  const { refreshSessions } = useShell();
  const pathname = usePathname();
  const params = useSearchParams();
  const [view, setView] = useState<"opportunities" | "clusters">(
    params.get("view") === "clusters" ? "clusters" : "opportunities",
  );
  const showView = (next: "opportunities" | "clusters") => {
    setView(next);
    window.history.replaceState(
      null,
      "",
      next === "opportunities" ? pathname : `${pathname}?view=${next}`,
    );
  };

  useEffect(refreshSessions, [stage, refreshSessions]);

  if (!session) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-72 animate-pulse rounded bg-surface-muted" />
        <div className="h-40 animate-pulse rounded-card bg-surface" />
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    );
  }

  const state = (
    stage === "loading" || stage === "draft" || stage === "submitting" || stage === "created"
      ? session.state
      : stage
  ) as SessionState;
  const active = ActiveSessionStates.includes(state) || state === "draft";

  return (
    <div className="space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All sessions
      </Link>

      <PageHeader
        title={session.topic}
        description={session.icp ? `Ideal customer: ${session.icp}` : undefined}
        meta={
          <>
            <SessionStateBadge state={state} />
            {session.mode === "demo" && <DemoBadge />}
            <Badge tone="outline">
              {session.extractionMethod === "ai" ? "AI extraction" : "Heuristic extraction"}
            </Badge>
            {session.keywords.map((k) => (
              <Badge key={k} tone="neutral">
                {k}
              </Badge>
            ))}
          </>
        }
        actions={
          active ? (
            <Button variant="outline" size="sm" className="rounded-control" onClick={cancel}>
              <Ban className="size-4" aria-hidden /> Cancel run
            </Button>
          ) : null
        }
      />

      <ExtractionNote method={session.extractionMethod} note={session.extractionNote} />

      {state !== "ready" ? (
        <RunProgress session={session} stage={state} />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border">
            <div role="tablist" aria-label="Session view" className="flex gap-6">
              {(
                [
                  ["opportunities", `Ranked opportunities`, session.opportunities.length],
                  ["clusters", "Pain clusters", session.clusters.length],
                ] as const
              ).map(([key, label, n]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={view === key}
                  onClick={() => showView(key)}
                  className={cn(
                    "-mb-px border-b-2 pb-3 text-sm font-medium transition-colors",
                    view === key
                      ? "border-accent text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label} <span className="tabular text-subtle">{n}</span>
                </button>
              ))}
            </div>
            <p className="pb-3 text-xs text-muted-foreground">
              {session.signals.length} signals ·{" "}
              {session.runs.map((r) => `${r.label} ${r.kept}`).join(" · ")}
            </p>
          </div>
          {view === "opportunities" ? (
            <OpportunityTable session={session} />
          ) : (
            <ClusterList session={session} />
          )}
          <details className="text-sm">
            <summary className="cursor-pointer select-none text-xs text-muted-foreground hover:text-foreground">
              Run details
            </summary>
            <div className="mt-3">
              <RunProgress session={session} stage={state} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
