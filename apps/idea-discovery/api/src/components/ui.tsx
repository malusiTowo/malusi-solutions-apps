import {
  type Confidence,
  type ComponentStatus,
  type OpportunityScore,
  ScoreComponentLabels,
  ScoreComponents,
  type SessionState,
  type SourceKey,
  sourceLabel,
  type TriageStatus,
} from "@idea-discovery/core/models";
import { cn } from "@repo/ui";
import { FlaskConical, TriangleAlert } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "outline";

const TONES: Record<Tone, string> = {
  neutral: "bg-surface-muted text-muted-foreground",
  accent: "bg-accent/15 text-foreground ring-1 ring-inset ring-accent/40",
  success: "bg-success/12 text-success ring-1 ring-inset ring-success/30",
  warning: "bg-warning/12 text-warning ring-1 ring-inset ring-warning/35",
  danger: "bg-danger/12 text-danger ring-1 ring-inset ring-danger/30",
  outline: "text-muted-foreground ring-1 ring-inset ring-border",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-control px-2 py-0.5 text-xs font-medium",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

const STATE_TONE: Record<SessionState, Tone> = {
  draft: "outline",
  collecting: "accent",
  extracting: "accent",
  clustering: "accent",
  scoring: "accent",
  ready: "success",
  failed: "danger",
  cancelled: "neutral",
};

export function SessionStateBadge({ state }: { state: SessionState }) {
  const active = STATE_TONE[state] === "accent";
  return (
    <Badge tone={STATE_TONE[state]}>
      {active && <span className="size-1.5 animate-pulse rounded-full bg-accent" aria-hidden />}
      {state === "ready" ? "Ready" : state[0]?.toUpperCase() + state.slice(1)}
    </Badge>
  );
}

const TRIAGE_TONE: Record<TriageStatus, Tone> = {
  new: "outline",
  reviewing: "neutral",
  saved: "success",
  dismissed: "danger",
};

export function TriageBadge({ status }: { status: TriageStatus }) {
  return <Badge tone={TRIAGE_TONE[status]}>{status[0]?.toUpperCase() + status.slice(1)}</Badge>;
}

export function ConfidenceBadge({
  confidence,
  className,
}: {
  confidence: Confidence;
  className?: string;
}) {
  if (confidence === "low") {
    return (
      <Badge
        tone="warning"
        className={className}
        title="Low confidence: few signals or components without evidence"
      >
        <TriangleAlert className="size-3" aria-hidden />
        Low confidence
      </Badge>
    );
  }
  return (
    <Badge tone={confidence === "high" ? "success" : "neutral"} className={className}>
      {confidence === "high" ? "High" : "Medium"} confidence
    </Badge>
  );
}

const SOURCE_SHORT: Record<SourceKey, string> = {
  hn: "HN",
  apple_app_store: "App Store",
  paste: "Pasted",
};

export function SourceBadge({ source, full = false }: { source: SourceKey; full?: boolean }) {
  return <Badge tone="outline">{full ? sourceLabel(source) : SOURCE_SHORT[source]}</Badge>;
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <Badge tone="warning" className={className} title="Invented for the demo. Not real user data.">
      <FlaskConical className="size-3" aria-hidden />
      Synthetic demo data
    </Badge>
  );
}

const COMPONENT_COLOR = {
  pain_frequency: "bg-pain",
  willingness_to_pay: "bg-wtp",
  competition_gap: "bg-gap",
  buildability: "bg-build",
} as const;

export const componentColor = (c: keyof typeof COMPONENT_COLOR) => COMPONENT_COLOR[c];

export const STATUS_LABEL: Record<ComponentStatus, string> = {
  evidence: "Evidence",
  estimated: "Estimated",
  insufficient_evidence: "Insufficient evidence",
};

/** Four compact bars, one per rubric component, hatched when there is no evidence. */
export function ComponentBars({
  score,
  className,
}: {
  score: OpportunityScore;
  className?: string;
}) {
  return (
    <div className={cn("grid w-36 gap-1", className)}>
      {ScoreComponents.map((c) => {
        const part = score.components[c];
        return (
          <div
            key={c}
            className="flex items-center gap-2"
            title={`${ScoreComponentLabels[c]}: ${Math.round(part.value)} (${STATUS_LABEL[part.status]})`}
          >
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
              <div
                className={cn(
                  "h-full rounded-full",
                  componentColor(c),
                  part.status === "insufficient_evidence" && "opacity-35",
                )}
                style={{ width: `${part.value}%` }}
              />
            </div>
            <span className="tabular w-6 text-right text-[11px] text-muted-foreground">
              {Math.round(part.value)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ComponentLegend({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground",
        className,
      )}
    >
      {ScoreComponents.map((c) => (
        <span key={c} className="inline-flex items-center gap-1.5">
          <span className={cn("size-2 rounded-full", componentColor(c))} aria-hidden />
          {ScoreComponentLabels[c]}
        </span>
      ))}
    </div>
  );
}

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-card border border-border bg-surface shadow-[var(--id-shadow)]",
        className,
      )}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  actions,
  meta,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-6">
      <div className="min-w-0 max-w-[48rem] flex-1 basis-[32rem] space-y-2">
        <h1 className="text-3xl leading-tight text-foreground">{title}</h1>
        {description && (
          <p className="max-w-[68ch] text-[15px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
        {meta && <div className="flex flex-wrap items-center gap-2 pt-1">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export const inputClass =
  "w-full rounded-field border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-subtle transition-colors focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-60";

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export const formatRelative = (iso: string) => {
  const diff = (Date.now() - Date.parse(iso)) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)} h ago`;
  return formatDate(iso);
};
