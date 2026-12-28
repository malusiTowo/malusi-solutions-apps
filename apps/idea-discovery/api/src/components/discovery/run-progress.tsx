import type { DiscoverySession, SessionState } from "@idea-discovery/core/models";
import { cn } from "@repo/ui";
import { Check, CircleX, LoaderCircle } from "lucide-react";
import { Badge, Panel } from "../ui";

const STAGES: ReadonlyArray<{ state: SessionState; label: string }> = [
  { state: "collecting", label: "Collect" },
  { state: "extracting", label: "Extract" },
  { state: "clustering", label: "Cluster" },
  { state: "scoring", label: "Score" },
  { state: "ready", label: "Ready" },
];

const ORDER: SessionState[] = [
  "draft",
  "collecting",
  "extracting",
  "clustering",
  "scoring",
  "ready",
];

const RUN_TONE = {
  queued: "outline",
  fetching: "accent",
  completed: "success",
  partial: "warning",
  failed: "danger",
  skipped: "neutral",
} as const;

export function RunProgress({
  session,
  stage,
}: {
  session: DiscoverySession;
  stage: SessionState;
}) {
  const stoppedAt = stage === "failed" || stage === "cancelled" ? lastActive(session) : null;
  const current = stoppedAt ?? stage;
  const idx = ORDER.indexOf(current);

  return (
    <Panel className="p-6">
      <ol className="mb-6 grid grid-cols-5 gap-2" aria-label="Run progress">
        {STAGES.map((s) => {
          const i = ORDER.indexOf(s.state);
          const done = i < idx || current === "ready";
          const active = i === idx && current !== "ready";
          const broken = active && stoppedAt !== null;
          return (
            <li key={s.state} className="space-y-2">
              <div
                className={cn(
                  "h-1 rounded-full bg-surface-muted",
                  done && "bg-accent",
                  active && !broken && "animate-pulse bg-accent/60",
                  broken && "bg-danger",
                )}
              />
              <p
                className={cn(
                  "flex items-center gap-1.5 text-xs",
                  done || active ? "text-foreground" : "text-subtle",
                )}
              >
                {done && <Check className="size-3.5 text-accent" aria-hidden />}
                {active && !broken && (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
                )}
                {broken && <CircleX className="size-3.5 text-danger" aria-hidden />}
                {s.label}
              </p>
            </li>
          );
        })}
      </ol>

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="pb-2 font-medium">Source</th>
            <th className="pb-2 font-medium">State</th>
            <th className="pb-2 text-right font-medium">Fetched</th>
            <th className="pb-2 text-right font-medium">Kept</th>
            <th className="pb-2 pl-4 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {session.runs.map((r) => (
            <tr key={r.sourceKey}>
              <td className="py-2.5">{r.label}</td>
              <td className="py-2.5">
                <Badge tone={RUN_TONE[r.state]}>
                  {r.state === "fetching" && (
                    <LoaderCircle className="size-3 animate-spin" aria-hidden />
                  )}
                  {r.state}
                </Badge>
              </td>
              <td className="tabular py-2.5 text-right">{r.fetched}</td>
              <td className="tabular py-2.5 text-right">{r.kept}</td>
              <td className="py-2.5 pl-4 text-xs text-muted-foreground">{r.message ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {session.error && <p className="mt-4 text-sm text-danger">{session.error}</p>}

      <details className="mt-4 text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none hover:text-foreground">Run log</summary>
        <ol className="tabular mt-2 space-y-1 text-[11px]">
          {session.log.slice(-12).map((l, i) => (
            <li key={`${l.at}-${i}`}>
              <span className="text-subtle">{new Date(l.at).toLocaleTimeString()}</span> {l.message}
            </li>
          ))}
        </ol>
      </details>
    </Panel>
  );
}

const lastActive = (s: DiscoverySession): SessionState =>
  s.opportunities.length
    ? "scoring"
    : s.clusters.length
      ? "scoring"
      : s.extractions.length
        ? "clustering"
        : s.signals.length
          ? "extracting"
          : "collecting";
