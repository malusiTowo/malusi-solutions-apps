"use client";

import {
  DismissReasonLabels,
  type EvidenceLink,
  ScoreComponentLabels,
  ScoreComponents,
  type TriageDecision,
} from "@idea-discovery/core/models";
import { cn } from "@repo/ui";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { api } from "~/lib/api-client";
import {
  Badge,
  componentColor,
  ConfidenceBadge,
  DemoBadge,
  formatRelative,
  PageHeader,
  Panel,
  STATUS_LABEL,
} from "../ui";
import { Excerpt } from "./excerpt";
import { ExtractionNote } from "./session-view";
import { TriageBar } from "./triage-bar";
import { useSessionRun } from "./use-session-run";

const EVENT_LABEL: Record<TriageDecision["event"], string> = {
  REVIEW: "Opened for review",
  SAVE: "Saved",
  DISMISS: "Dismissed",
  UNDO: "Undone",
};

export function OpportunityDetail({
  sessionId,
  opportunityId,
}: {
  sessionId: string;
  opportunityId: string;
}) {
  const { session, sync, error } = useSessionRun(sessionId);
  const opp = session?.opportunities.find((o) => o.id === opportunityId);
  const reviewed = useRef(false);

  useEffect(() => {
    if (!opp || reviewed.current) return;
    reviewed.current = true;
    if (opp.status === "new")
      api.decide(sessionId, opp.id, { type: "REVIEW" }).then(sync, () => undefined);
  }, [opp, sessionId, sync]);

  if (!session) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-96 animate-pulse rounded bg-surface-muted" />
        <div className="h-64 animate-pulse rounded-card bg-surface" />
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    );
  }
  if (!opp)
    return (
      <p className="text-sm text-muted-foreground">
        This opportunity doesn't exist in this session.
      </p>
    );

  const signals = new Map(session.signals.map((s) => [s.id, s]));
  const cluster = session.clusters.find((c) => c.id === opp.clusterId);
  const byComponent = new Map<string, EvidenceLink[]>();
  for (const e of opp.evidence)
    byComponent.set(e.component, [...(byComponent.get(e.component) ?? []), e]);
  const { score } = opp;

  return (
    <div className="space-y-6">
      <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Link
          href={`/sessions/${sessionId}`}
          className="inline-flex items-center gap-1.5 hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden /> {session.topic}
        </Link>
        <span className="text-subtle">/</span>
        <span className="truncate">{cluster?.label}</span>
      </nav>

      <PageHeader
        title={opp.title}
        meta={
          <>
            <ConfidenceBadge confidence={score.confidence} />
            <Badge tone="outline">
              {opp.synthesisMethod === "ai" ? "AI draft" : "Heuristic draft"}
            </Badge>
            {session.mode === "demo" && <DemoBadge />}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Panel className="grid gap-6 p-6 md:grid-cols-3">
            {(
              [
                ["Problem", opp.problemStatement],
                ["Target user", opp.targetUser],
                ["Proposed solution", opp.proposedSolution],
              ] as const
            ).map(([label, text]) => (
              <div key={label} className="space-y-1.5">
                <h2 className="text-sm text-muted-foreground">{label}</h2>
                <p className="text-sm leading-relaxed">{text}</p>
              </div>
            ))}
          </Panel>

          <section className="space-y-4">
            <h2 className="text-xl">Evidence by score component</h2>
            {ScoreComponents.map((c) => {
              const part = score.components[c];
              const items = byComponent.get(c) ?? [];
              return (
                <Panel key={c} className="p-6" id={`evidence-${c}`}>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="flex items-center gap-2 text-base">
                      <span
                        className={cn("size-2.5 rounded-full", componentColor(c))}
                        aria-hidden
                      />
                      {ScoreComponentLabels[c]}
                      <span className="tabular text-muted-foreground">
                        {Math.round(part.value)}
                      </span>
                    </h3>
                    <Badge
                      tone={
                        part.status === "evidence"
                          ? "success"
                          : part.status === "estimated"
                            ? "outline"
                            : "warning"
                      }
                    >
                      {STATUS_LABEL[part.status]}
                      {items.length > 0 && ` · ${items.length}`}
                    </Badge>
                  </div>
                  <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
                    {part.rationale}
                  </p>
                  {items.length > 0 ? (
                    <div className="grid gap-5 md:grid-cols-2">
                      {items.map((e) => (
                        <Excerpt
                          key={`${c}-${e.signalId}`}
                          text={e.quote}
                          source={e.sourceKey}
                          url={e.url}
                          urlLabel={e.urlLabel}
                          demo={e.demo}
                          signal={signals.get(e.signalId)}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-subtle">
                      {part.status === "estimated"
                        ? "Proposed from the opportunity as a whole; no specific signal flagged a constraint. Counts as no evidence for confidence."
                        : "No supporting signals, so this component is scored at a neutral 50 and lowers confidence."}
                    </p>
                  )}
                </Panel>
              );
            })}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20">
          <Panel className="p-6">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Opportunity score</p>
                <p className="tabular mt-1 text-5xl leading-tight tracking-tight">
                  {score.total.toFixed(1)}
                </p>
              </div>
              <p className="tabular pb-1 text-right text-xs text-muted-foreground">
                raw {score.raw.toFixed(1)}
                <br />× {score.confidenceFactor} confidence
              </p>
            </div>
            <ul className="mt-6 space-y-3.5">
              {ScoreComponents.map((c) => {
                const part = score.components[c];
                return (
                  <li key={c}>
                    <a href={`#evidence-${c}`} className="group block">
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="group-hover:underline">{ScoreComponentLabels[c]}</span>
                        <span className="tabular">
                          {Math.round(part.value)}{" "}
                          <span className="text-xs text-subtle">× {part.weight}</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            componentColor(c),
                            part.status === "insufficient_evidence" && "opacity-35",
                          )}
                          style={{ width: `${part.value}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {STATUS_LABEL[part.status]}
                      </p>
                    </a>
                  </li>
                );
              })}
            </ul>
            <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
              {score.confidenceReason}
            </p>
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer select-none text-muted-foreground hover:text-foreground">
                How this was computed
              </summary>
              <div className="mt-3 space-y-3">
                {ScoreComponents.map((c) => (
                  <div key={c}>
                    <p className="font-medium">{ScoreComponentLabels[c]}</p>
                    <dl className="tabular mt-1 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-[11px] text-muted-foreground">
                      {Object.entries(score.components[c].inputs).map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt>{k}</dt>
                          <dd className="text-right">{v.toFixed(2)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
                <p className="text-[11px] text-subtle">
                  Rubric {score.rubricVersion}. Total = (0.30·pain + 0.25·WTP + 0.25·gap +
                  0.20·buildability) × confidence factor (1.0 / 0.85 / 0.70).
                </p>
              </div>
            </details>
          </Panel>

          <Panel className="p-6">
            <TriageBar
              key={`${opp.status}-${opp.decisions.length}`}
              sessionId={sessionId}
              opportunity={opp}
              onSession={sync}
            />
            {opp.decisions.length > 0 && (
              <ol className="mt-5 space-y-2 border-t border-border pt-4">
                {[...opp.decisions].reverse().map((d) => (
                  <li key={d.id} className="text-xs">
                    <p className="flex justify-between gap-2">
                      <span className="font-medium">{EVENT_LABEL[d.event]}</span>
                      <span className="text-subtle">{formatRelative(d.at)}</span>
                    </p>
                    <p className="text-muted-foreground">
                      {d.from} → {d.to}
                      {d.reason && ` · ${DismissReasonLabels[d.reason]}`}
                    </p>
                    {d.note && <p className="mt-0.5 text-muted-foreground">“{d.note}”</p>}
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel className="space-y-2 p-6">
            <h2 className="text-sm">Buildability notes</h2>
            <p className="text-xs leading-relaxed text-muted-foreground">{opp.buildabilityNotes}</p>
          </Panel>

          <ExtractionNote method={session.extractionMethod} note={session.extractionNote} />
        </aside>
      </div>
    </div>
  );
}
