"use client";

import { type DiscoverySession, type SourceKey, sourceLabel } from "@idea-discovery/core/models";
import { cn } from "@repo/ui";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ComponentBars,
  ComponentLegend,
  ConfidenceBadge,
  inputClass,
  Panel,
  TriageBadge,
} from "../ui";

type StatusFilter = "open" | "saved" | "dismissed" | "all";
type SortKey = "score" | "confidence" | "signals";

const FILTERS: ReadonlyArray<{ key: StatusFilter; label: string }> = [
  { key: "open", label: "Open" },
  { key: "saved", label: "Saved" },
  { key: "dismissed", label: "Dismissed" },
  { key: "all", label: "All" },
];

const CONF_RANK = { high: 2, medium: 1, low: 0 } as const;

export function OpportunityTable({ session }: { session: DiscoverySession }) {
  const [status, setStatus] = useState<StatusFilter>("open");
  const [source, setSource] = useState<SourceKey | "all">("all");
  const [sort, setSort] = useState<SortKey>("score");

  const clusters = useMemo(
    () => new Map(session.clusters.map((c) => [c.id, c])),
    [session.clusters],
  );
  const sources = [...new Set(session.clusters.flatMap((c) => c.sources))];
  const rank = new Map(session.opportunities.map((o, i) => [o.id, i + 1]));

  const counts = {
    open: session.opportunities.filter((o) => o.status === "new" || o.status === "reviewing")
      .length,
    saved: session.opportunities.filter((o) => o.status === "saved").length,
    dismissed: session.opportunities.filter((o) => o.status === "dismissed").length,
    all: session.opportunities.length,
  };

  const rows = [...session.opportunities]
    .filter((o) =>
      status === "all"
        ? true
        : status === "open"
          ? o.status === "new" || o.status === "reviewing"
          : o.status === status,
    )
    .filter((o) => source === "all" || clusters.get(o.clusterId)?.sources.includes(source))
    .sort((a, b) =>
      sort === "score"
        ? b.score.total - a.score.total
        : sort === "confidence"
          ? CONF_RANK[b.score.confidence] - CONF_RANK[a.score.confidence] ||
            b.score.total - a.score.total
          : b.score.signalCount - a.score.signalCount,
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Status"
          className="flex items-center gap-1 rounded-control border border-border bg-surface p-1"
        >
          {FILTERS.map((f) => (
            <button
              key={f.key}
              role="tab"
              type="button"
              aria-selected={status === f.key}
              onClick={() => setStatus(f.key)}
              className={cn(
                "rounded-control px-3 py-1 text-xs font-medium transition-colors",
                status === f.key
                  ? "bg-surface-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="tabular ml-0.5 text-subtle">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="source-filter">
            Source
          </label>
          <select
            id="source-filter"
            value={source}
            onChange={(e) => setSource(e.target.value as SourceKey | "all")}
            className={cn(inputClass, "w-auto py-1.5 text-xs")}
          >
            <option value="all">All sources</option>
            {sources.map((s) => (
              <option key={s} value={s}>
                {sourceLabel(s)}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="sort">
            Sort
          </label>
          <select
            id="sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className={cn(inputClass, "w-auto py-1.5 text-xs")}
          >
            <option value="score">Sort by score</option>
            <option value="confidence">Sort by confidence</option>
            <option value="signals">Sort by signals</option>
          </select>
        </div>
      </div>

      <Panel className="overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="w-12 px-5 py-3 font-medium">#</th>
              <th className="px-3 py-3 font-medium">Opportunity</th>
              <th className="px-3 py-3 text-right font-medium">Score</th>
              <th className="px-3 py-3 font-medium">Breakdown</th>
              <th className="px-3 py-3 font-medium">Confidence</th>
              <th className="px-3 py-3 text-right font-medium">Signals</th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-sm text-muted-foreground">
                  {status === "saved"
                    ? "Nothing saved yet. Open an opportunity to save it."
                    : status === "dismissed"
                      ? "Nothing dismissed."
                      : "No opportunities match these filters."}
                </td>
              </tr>
            )}
            {rows.map((o) => {
              const cluster = clusters.get(o.clusterId);
              const low = o.score.confidence === "low";
              return (
                <tr
                  key={o.id}
                  className={cn(
                    "group relative align-top transition-colors hover:bg-surface-elevated",
                    o.status === "dismissed" && "opacity-60",
                  )}
                >
                  <td className="tabular px-5 py-[var(--id-row-py)] text-muted-foreground">
                    {rank.get(o.id)}
                  </td>
                  <td className="w-full min-w-[20rem] px-3 py-[var(--id-row-py)]">
                    <Link
                      href={`/sessions/${session.id}/opportunities/${o.id}`}
                      className="font-medium text-foreground after:absolute after:inset-0"
                    >
                      {o.title}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {cluster?.label} · {o.problemStatement}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-[var(--id-row-py)] text-right">
                    <span
                      className={cn(
                        "tabular text-lg leading-none",
                        low ? "text-muted-foreground" : "text-foreground",
                      )}
                    >
                      {low && (
                        <TriangleAlert
                          className="mr-1 inline size-3.5 -translate-y-0.5 text-warning"
                          aria-label="Low confidence"
                        />
                      )}
                      {o.score.total.toFixed(1)}
                    </span>
                    <span className="tabular mt-1 block text-[11px] text-subtle">
                      {o.score.raw.toFixed(1)} × {o.score.confidenceFactor}
                    </span>
                  </td>
                  <td className="px-3 py-[var(--id-row-py)]">
                    <ComponentBars score={o.score} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-[var(--id-row-py)]">
                    <ConfidenceBadge confidence={o.score.confidence} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-[var(--id-row-py)] text-right">
                    <span className="tabular">{o.score.signalCount}</span>
                    <span className="mt-1 block text-[11px] text-subtle">
                      {o.score.distinctSources} source{o.score.distinctSources === 1 ? "" : "s"}
                    </span>
                  </td>
                  <td className="px-5 py-[var(--id-row-py)]">
                    <TriageBadge status={o.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
      <ComponentLegend className="px-1" />
    </div>
  );
}
