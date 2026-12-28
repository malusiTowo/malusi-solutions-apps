"use client";

import type { SessionSummary } from "@idea-discovery/core/models";
import { Button } from "@repo/ui";
import { ChevronRight, FlaskConical, LoaderCircle, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "~/lib/api-client";
import { Badge, formatRelative, PageHeader, Panel, SessionStateBadge, SourceBadge } from "../ui";

const FLOW = ["Collect signals", "Extract pain", "Cluster", "Score with the rubric", "Triage"];

export function DemoButton({
  variant = "secondary",
}: {
  variant?: "secondary" | "primary" | "outline";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      size="sm"
      className="rounded-control"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const s = await api.createDemo();
          router.push(`/sessions/${s.id}`);
        } catch {
          setBusy(false);
        }
      }}
    >
      {busy ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        <FlaskConical className="size-4" aria-hidden />
      )}
      Load demo session
    </Button>
  );
}

export function SessionsHome() {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listSessions().then(setSessions, (e: Error) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader
        title="Discovery sessions"
        description="Each session gathers pain and demand signals for one topic from permitted sources, groups them into clusters, and ranks the opportunities they suggest."
        actions={
          <>
            <DemoButton />
            <Button asChild size="sm" className="rounded-control">
              <Link href="/sessions/new">
                <Plus className="size-4" aria-hidden /> New session
              </Link>
            </Button>
          </>
        }
      />

      {error && <p className="mb-4 text-sm text-danger">{error}</p>}

      {sessions === null && !error && (
        <Panel className="divide-y divide-border">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-6 px-5 py-5">
              <div className="h-4 w-56 animate-pulse rounded bg-surface-muted" />
              <div className="h-4 w-20 animate-pulse rounded bg-surface-muted" />
              <div className="ml-auto h-4 w-40 animate-pulse rounded bg-surface-muted" />
            </div>
          ))}
        </Panel>
      )}

      {sessions?.length === 0 && (
        <Panel className="px-8 py-10">
          <div className="grid gap-10 md:grid-cols-[1fr_auto] md:items-center">
            <div className="max-w-[36rem] space-y-3">
              <h2 className="text-xl">Start with a topic, or look around first</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                A live session searches Hacker News and the App Store reviews of competitor apps you
                name. The demo session runs the same pipeline over a small synthetic dataset,
                offline, so you can see every screen in a few seconds.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button asChild size="sm" className="rounded-control">
                  <Link href="/sessions/new">
                    <Plus className="size-4" aria-hidden /> New session
                  </Link>
                </Button>
                <DemoButton variant="outline" />
              </div>
            </div>
            <ol className="flex flex-col gap-2 text-sm text-muted-foreground">
              {FLOW.map((step, i) => (
                <li key={step} className="flex items-center gap-3">
                  <span className="tabular grid size-6 place-items-center rounded-full border border-border text-xs">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </Panel>
      )}

      {sessions && sessions.length > 0 && (
        <Panel className="overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Topic</th>
                <th className="px-3 py-3 font-medium">State</th>
                <th className="px-3 py-3 font-medium">Sources</th>
                <th className="px-3 py-3 text-right font-medium">Signals</th>
                <th className="px-3 py-3 font-medium">Top opportunity</th>
                <th className="px-5 py-3 text-right font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sessions.map((s) => (
                <tr
                  key={s.id}
                  className="group relative transition-colors hover:bg-surface-elevated"
                >
                  <td className="px-5 py-[var(--id-row-py)]">
                    <Link
                      href={`/sessions/${s.id}`}
                      className="font-medium text-foreground after:absolute after:inset-0"
                    >
                      {s.topic}
                    </Link>
                    {s.mode === "demo" && (
                      <Badge tone="warning" className="ml-2">
                        Demo
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-[var(--id-row-py)]">
                    <SessionStateBadge state={s.state} />
                  </td>
                  <td className="px-3 py-[var(--id-row-py)]">
                    <span className="flex flex-wrap gap-1">
                      {s.sources.map((k) => (
                        <SourceBadge key={k} source={k} />
                      ))}
                    </span>
                  </td>
                  <td className="tabular px-3 py-[var(--id-row-py)] text-right">{s.signalCount}</td>
                  <td className="max-w-[20rem] px-3 py-[var(--id-row-py)]">
                    {s.topOpportunity ? (
                      <span className="flex items-center gap-2">
                        <span className="tabular text-foreground">
                          {s.topOpportunity.total.toFixed(1)}
                        </span>
                        <span className="truncate text-muted-foreground">
                          {s.topOpportunity.title}
                        </span>
                      </span>
                    ) : (
                      <span className="text-subtle">—</span>
                    )}
                  </td>
                  <td className="px-5 py-[var(--id-row-py)] text-right text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      {formatRelative(s.createdAt)}
                      <ChevronRight
                        className="size-4 opacity-0 transition-opacity group-hover:opacity-100"
                        aria-hidden
                      />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
