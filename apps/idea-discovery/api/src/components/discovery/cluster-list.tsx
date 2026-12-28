import type { DiscoverySession } from "@idea-discovery/core/models";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Badge, formatDate, Panel, SourceBadge } from "../ui";
import { Excerpt } from "./excerpt";

const REPRESENTATIVE = 3;

export function ClusterList({ session }: { session: DiscoverySession }) {
  const signals = new Map(session.signals.map((s) => [s.id, s]));
  const extractions = new Map(session.extractions.map((e) => [e.signalId, e]));
  const clustered = new Set(session.clusters.flatMap((c) => c.signalIds));
  const unclustered = session.extractions.filter(
    (e) => e.kind !== "praise" && !clustered.has(e.signalId),
  ).length;

  return (
    <div className="space-y-4">
      {session.clusters.map((c) => {
        const opp = session.opportunities.find((o) => o.clusterId === c.id);
        const representative = [...c.signalIds]
          .sort(
            (a, b) =>
              (extractions.get(b)?.painIntensity ?? 0) - (extractions.get(a)?.painIntensity ?? 0),
          )
          .slice(0, REPRESENTATIVE)
          .map((id) => signals.get(id))
          .filter((s) => s !== undefined);
        return (
          <Panel key={c.id} className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 max-w-[48rem] space-y-1.5">
                <h3 className="text-lg">{c.label}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{c.description}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                <p className="tabular text-2xl leading-none text-foreground">
                  {c.signalIds.length}
                </p>
                <p className="text-xs text-muted-foreground">signals</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {c.sources.map((s) => (
                <SourceBadge key={s} source={s} full />
              ))}
              {c.firstSeen && (
                <span>
                  {formatDate(c.firstSeen)} – {formatDate(c.lastSeen)}
                </span>
              )}
              <Badge tone="outline">{c.labelMethod === "ai" ? "AI label" : "Keyword label"}</Badge>
              {c.keywords.slice(0, 5).map((k) => (
                <span key={k} className="rounded-control bg-surface-muted px-1.5 py-0.5">
                  {k}
                </span>
              ))}
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-3">
              {representative.map((s) => (
                <Excerpt
                  key={s.id}
                  text={s.excerpt}
                  source={s.sourceKey}
                  url={s.url}
                  urlLabel={s.urlLabel}
                  demo={s.demo}
                  signal={s}
                />
              ))}
            </div>

            {opp && (
              <div className="mt-5 flex justify-end">
                <Link
                  href={`/sessions/${session.id}/opportunities/${opp.id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-accent"
                >
                  Opportunity · {opp.score.total.toFixed(1)}{" "}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            )}
          </Panel>
        );
      })}
      {unclustered > 0 && (
        <p className="px-1 text-xs text-muted-foreground">
          {unclustered} signal{unclustered === 1 ? "" : "s"} didn't share a theme with anything else
          and are left unclustered. Praise is excluded.
        </p>
      )}
    </div>
  );
}
