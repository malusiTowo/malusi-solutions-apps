/**
 * The discovery domain: sources, signals, extractions, clusters, scored
 * opportunities and triage decisions. Plain data, serialisable as JSON, so the same
 * shapes travel from the store to the dashboard unchanged.
 */

export const SourceKeys = ["hn", "apple_app_store", "paste"] as const;
export type SourceKey = (typeof SourceKeys)[number];

export const AccessModes = [
  "official_api",
  "public_feed",
  "licensed_provider",
  "manual_import",
] as const;
export type AccessMode = (typeof AccessModes)[number];

export const TermsStatuses = ["permitted", "approval_required", "unknown"] as const;
export type TermsStatus = (typeof TermsStatuses)[number];

export interface SourceInfo {
  readonly key: string;
  readonly label: string;
  readonly accessMode: AccessMode;
  readonly termsStatus: TermsStatus;
  /** Only `permitted` sources can run automatically. */
  readonly automated: boolean;
  readonly note: string;
}

/** The sources this prototype can run, plus the ones it deliberately cannot. */
export const SourceCatalog: ReadonlyArray<SourceInfo> = [
  {
    key: "hn",
    label: "Hacker News",
    accessMode: "official_api",
    termsStatus: "permitted",
    automated: true,
    note: "Official Firebase API and HN Search by Algolia. No key needed.",
  },
  {
    key: "apple_app_store",
    label: "Apple App Store reviews",
    accessMode: "public_feed",
    termsStatus: "permitted",
    automated: true,
    note: "Public customer-reviews feed for app ids you supply. Reviewer names are dropped.",
  },
  {
    key: "paste",
    label: "Pasted text",
    accessMode: "manual_import",
    termsStatus: "permitted",
    automated: false,
    note: "Notes you collected yourself. One signal per paragraph.",
  },
  {
    key: "reddit",
    label: "Reddit",
    accessMode: "manual_import",
    termsStatus: "approval_required",
    automated: false,
    note: "Data API needs Reddit's written approval for commercial use. Paste threads instead.",
  },
  {
    key: "product_hunt",
    label: "Product Hunt",
    accessMode: "manual_import",
    termsStatus: "approval_required",
    automated: false,
    note: "API v2 is non-commercial without permission. Paste launch notes instead.",
  },
  {
    key: "google_trends",
    label: "Google Trends",
    accessMode: "manual_import",
    termsStatus: "approval_required",
    automated: false,
    note: "The official API is an alpha that requires an application.",
  },
  {
    key: "google_play",
    label: "Google Play reviews",
    accessMode: "manual_import",
    termsStatus: "approval_required",
    automated: false,
    note: "The reviews API only covers apps you publish. Paste competitor reviews instead.",
  },
];

export const sourceLabel = (key: SourceKey): string =>
  SourceCatalog.find((s) => s.key === key)?.label ?? key;

export interface RawSignal {
  readonly id: string;
  readonly sourceKey: SourceKey;
  readonly externalId: string;
  /** Link back to the original. `null` for synthetic demo signals and pasted text. */
  readonly url: string | null;
  readonly urlLabel: string;
  readonly title: string | null;
  /** Short, plain-text excerpt. Never the full thread, never an author name. */
  readonly excerpt: string;
  readonly rating: number | null;
  readonly publishedAt: string | null;
  readonly points: number | null;
  readonly comments: number | null;
  /** Thread (HN story) or app the signal belongs to, for breadth. */
  readonly threadId: string | null;
  /** The competitor product this signal is about, when the source says so. */
  readonly competitor: string | null;
  readonly contentHash: string;
  /** Synthetic fixture data, labelled as such everywhere it is shown. */
  readonly demo: boolean;
}

export const SignalKinds = [
  "pain",
  "feature_request",
  "willingness_to_pay",
  "workaround",
  "praise",
] as const;
export type SignalKind = (typeof SignalKinds)[number];

export const ExtractionMethods = ["ai", "heuristic"] as const;
export type ExtractionMethod = (typeof ExtractionMethods)[number];

export interface SignalExtraction {
  readonly signalId: string;
  readonly kind: SignalKind;
  readonly summary: string;
  /** 0–1. */
  readonly painIntensity: number;
  readonly wtpCues: ReadonlyArray<string>;
  readonly competitors: ReadonlyArray<string>;
  /** Short theme labels used for embedding-free grouping. */
  readonly themes: ReadonlyArray<string>;
  readonly method: ExtractionMethod;
  readonly model: string | null;
  readonly promptVersion: string;
}

export interface PainCluster {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly signalIds: ReadonlyArray<string>;
  readonly sources: ReadonlyArray<SourceKey>;
  readonly keywords: ReadonlyArray<string>;
  readonly firstSeen: string | null;
  readonly lastSeen: string | null;
  readonly labelMethod: ExtractionMethod;
}

export const ScoreComponents = [
  "pain_frequency",
  "willingness_to_pay",
  "competition_gap",
  "buildability",
] as const;
export type ScoreComponent = (typeof ScoreComponents)[number];

export const ScoreComponentLabels: Record<ScoreComponent, string> = {
  pain_frequency: "Pain frequency",
  willingness_to_pay: "Willingness to pay",
  competition_gap: "Competition gap",
  buildability: "Buildability",
};

/**
 * `evidence` — backed by linked signals. `estimated` — buildability proposed from the
 * opportunity text with no specific signal behind it. `insufficient_evidence` —
 * nothing to go on, scored at a neutral 50.
 */
export const ComponentStatuses = ["evidence", "estimated", "insufficient_evidence"] as const;
export type ComponentStatus = (typeof ComponentStatuses)[number];

export const Confidences = ["high", "medium", "low"] as const;
export type Confidence = (typeof Confidences)[number];

export interface ComponentScore {
  readonly component: ScoreComponent;
  /** 0–100. */
  readonly value: number;
  readonly status: ComponentStatus;
  readonly weight: number;
  /** Normalised 0–1 sub-scores, keyed by rubric input name. */
  readonly inputs: Readonly<Record<string, number>>;
  readonly rationale: string;
}

export interface OpportunityScore {
  readonly rubricVersion: string;
  readonly components: Readonly<Record<ScoreComponent, ComponentScore>>;
  /** Weighted sum before the confidence factor, 0–100. */
  readonly raw: number;
  readonly confidence: Confidence;
  readonly confidenceFactor: number;
  /** 0–100, after the confidence factor. */
  readonly total: number;
  readonly signalCount: number;
  readonly distinctSources: number;
  readonly componentsWithEvidence: number;
  readonly confidenceReason: string;
}

export interface EvidenceLink {
  readonly signalId: string;
  readonly component: ScoreComponent;
  readonly quote: string;
  readonly url: string | null;
  readonly urlLabel: string;
  readonly sourceKey: SourceKey;
  readonly demo: boolean;
}

export const TriageStatuses = ["new", "reviewing", "saved", "dismissed"] as const;
export type TriageStatus = (typeof TriageStatuses)[number];

export const DismissReasons = [
  "not_a_real_pain",
  "too_competitive",
  "not_buildable",
  "out_of_scope",
  "duplicate",
  "other",
] as const;
export type DismissReason = (typeof DismissReasons)[number];

export const DismissReasonLabels: Record<DismissReason, string> = {
  not_a_real_pain: "Not a real pain",
  too_competitive: "Too competitive",
  not_buildable: "Not buildable for us",
  out_of_scope: "Out of scope",
  duplicate: "Duplicate",
  other: "Other",
};

export interface TriageDecision {
  readonly id: string;
  readonly event: "REVIEW" | "SAVE" | "DISMISS" | "UNDO";
  readonly from: TriageStatus;
  readonly to: TriageStatus;
  readonly reason: DismissReason | null;
  readonly note: string | null;
  readonly at: string;
}

export interface Opportunity {
  readonly id: string;
  readonly clusterId: string;
  readonly title: string;
  readonly problemStatement: string;
  readonly targetUser: string;
  readonly proposedSolution: string;
  readonly buildabilityNotes: string;
  readonly synthesisMethod: ExtractionMethod;
  readonly score: OpportunityScore;
  readonly evidence: ReadonlyArray<EvidenceLink>;
  readonly status: TriageStatus;
  readonly decisions: ReadonlyArray<TriageDecision>;
}

export const SessionStates = [
  "draft",
  "collecting",
  "extracting",
  "clustering",
  "scoring",
  "ready",
  "failed",
  "cancelled",
] as const;
export type SessionState = (typeof SessionStates)[number];

export const ActiveSessionStates: ReadonlyArray<SessionState> = [
  "collecting",
  "extracting",
  "clustering",
  "scoring",
];

export const SourceRunStates = [
  "queued",
  "fetching",
  "completed",
  "partial",
  "failed",
  "skipped",
] as const;
export type SourceRunState = (typeof SourceRunStates)[number];

export interface SourceRun {
  readonly sourceKey: SourceKey;
  readonly label: string;
  readonly state: SourceRunState;
  readonly fetched: number;
  readonly kept: number;
  readonly message: string | null;
}

export interface SessionLogLine {
  readonly at: string;
  readonly message: string;
}

export type SessionMode = "live" | "demo";

export interface DiscoverySession {
  readonly id: string;
  readonly ownerId: string;
  readonly topic: string;
  readonly icp: string | null;
  readonly keywords: ReadonlyArray<string>;
  readonly appIds: ReadonlyArray<string>;
  readonly country: string;
  readonly includeHn: boolean;
  readonly pasteLabel: string | null;
  readonly mode: SessionMode;
  readonly extractionMethod: ExtractionMethod;
  /** Why the run used the method it did — shown verbatim in the UI. */
  readonly extractionNote: string;
  readonly state: SessionState;
  readonly error: string | null;
  readonly createdAt: string;
  readonly finishedAt: string | null;
  readonly runs: ReadonlyArray<SourceRun>;
  readonly signals: ReadonlyArray<RawSignal>;
  readonly extractions: ReadonlyArray<SignalExtraction>;
  readonly clusters: ReadonlyArray<PainCluster>;
  readonly opportunities: ReadonlyArray<Opportunity>;
  readonly log: ReadonlyArray<SessionLogLine>;
}

export interface SessionSummary {
  readonly id: string;
  readonly topic: string;
  readonly mode: SessionMode;
  readonly state: SessionState;
  readonly createdAt: string;
  readonly sources: ReadonlyArray<SourceKey>;
  readonly signalCount: number;
  readonly opportunityCount: number;
  readonly topOpportunity: { readonly title: string; readonly total: number } | null;
}

export const summarizeSession = (s: DiscoverySession): SessionSummary => {
  const top = s.opportunities[0];
  return {
    id: s.id,
    topic: s.topic,
    mode: s.mode,
    state: s.state,
    createdAt: s.createdAt,
    sources: s.runs.map((r) => r.sourceKey),
    signalCount: s.signals.length,
    opportunityCount: s.opportunities.length,
    topOpportunity: top ? { title: top.title, total: top.score.total } : null,
  };
};
