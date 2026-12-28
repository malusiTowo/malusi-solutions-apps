import type {
  ComponentScore,
  Confidence,
  EvidenceLink,
  OpportunityScore,
  RawSignal,
  ScoreComponent,
  SignalExtraction,
} from "../models/discovery";
import { QUOTE_MAX, truncate } from "../sources/text";

/**
 * The versioned opportunity rubric. Everything here is deterministic code over
 * extracted features — a model never produces a score, so text that tries to talk
 * its way up the ranking has nothing to talk to.
 *
 * Total = (0.30 × PainFrequency + 0.25 × WillingnessToPay + 0.25 × CompetitionGap
 *          + 0.20 × Buildability) × confidence factor.
 */

export const RUBRIC_VERSION = "proto-2026-12-28";

export const WEIGHTS: Readonly<Record<ScoreComponent, number>> = {
  pain_frequency: 0.3,
  willingness_to_pay: 0.25,
  competition_gap: 0.25,
  buildability: 0.2,
};

export const CONFIDENCE_FACTORS: Readonly<Record<Confidence, number>> = {
  high: 1,
  medium: 0.85,
  low: 0.7,
};

export const NEUTRAL_SCORE = 50;
const RECENT_DAYS = 90;
const MAX_EVIDENCE_PER_COMPONENT = 6;

export interface ScoringMember {
  readonly signal: RawSignal;
  readonly extraction: SignalExtraction;
}

export interface BuildabilityProposal {
  readonly stackReuse: number;
  readonly integrationSimplicity: number;
  readonly regulatorySimplicity: number;
  readonly mvpSize: number;
  /** Signals whose text drove a buildability flag (regulated domain, hard integration…). */
  readonly flaggedSignalIds: ReadonlyArray<string>;
}

export interface ScoringContext {
  /** Largest cluster in the session — volume is normalised against it. */
  readonly maxClusterSize: number;
  readonly now: Date;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
/** A share that earns full marks once it reaches `full`. */
const saturate = (share: number, full: number) => clamp01(share / full);
const combine = (parts: ReadonlyArray<readonly [number, number]>) =>
  round1(100 * parts.reduce((acc, [w, v]) => acc + w * clamp01(v), 0));

const PRICE =
  /\b(pric\w*|expensive|overpriced|subscription|fees?|paywall|cost\w*|refund|charg\w*|money)\b/i;
const BUSINESS =
  /\b(business\w*|clients?|customers?|team|staff|employees?|revenue|invoic\w*|compan\w*|restaurants?|shops?|agenc\w*|b2b|owners?|managers?)\b/i;
const UNMET =
  /\b(missing|wish|no way to|doesn'?t support|can'?t|lacks?|please add|confusing|clunky|hard to use|should (have|add)|is there (a|any))\b/i;

const textOf = (m: ScoringMember) => `${m.signal.title ?? ""} ${m.signal.excerpt}`;

const competitorsOf = (m: ScoringMember): ReadonlyArray<string> => [
  ...new Set([...m.extraction.competitors, ...(m.signal.competitor ? [m.signal.competitor] : [])]),
];

const toEvidence = (
  component: ScoreComponent,
  members: ReadonlyArray<ScoringMember>,
): EvidenceLink[] =>
  members.slice(0, MAX_EVIDENCE_PER_COMPONENT).map((m) => ({
    signalId: m.signal.id,
    component,
    quote: truncate(m.signal.excerpt, QUOTE_MAX),
    url: m.signal.url,
    urlLabel: m.signal.urlLabel,
    sourceKey: m.signal.sourceKey,
    demo: m.signal.demo,
  }));

const neutral = (
  component: ScoreComponent,
  rationale: string,
  inputs: Record<string, number> = {},
): ComponentScore => ({
  component,
  value: NEUTRAL_SCORE,
  status: "insufficient_evidence",
  weight: WEIGHTS[component],
  inputs,
  rationale,
});

export const scorePainFrequency = (members: ReadonlyArray<ScoringMember>, ctx: ScoringContext) => {
  const pain = members.filter(
    (m) =>
      ["pain", "feature_request", "workaround"].includes(m.extraction.kind) ||
      m.extraction.painIntensity >= 0.4,
  );
  if (pain.length === 0) {
    return {
      score: neutral("pain_frequency", "No pain or feature-request signals in this cluster."),
      evidence: [],
    };
  }
  const volume = Math.log1p(pain.length) / Math.log1p(Math.max(ctx.maxClusterSize, pain.length, 1));
  const sources = new Set(pain.map((m) => m.signal.sourceKey)).size;
  const threads = new Set(pain.map((m) => m.signal.threadId ?? m.signal.id)).size;
  const breadth = 0.5 * clamp01(sources / 2) + 0.5 * clamp01(threads / 8);
  const dated = pain.filter((m) => m.signal.publishedAt);
  const cutoff = ctx.now.getTime() - RECENT_DAYS * 86_400_000;
  const recency = dated.length
    ? dated.filter((m) => Date.parse(m.signal.publishedAt ?? "") >= cutoff).length / dated.length
    : 0.5;
  const intensity = pain.reduce((acc, m) => acc + m.extraction.painIntensity, 0) / pain.length;
  const inputs = {
    volume: round2(volume),
    breadth: round2(breadth),
    recency: round2(recency),
    intensity: round2(intensity),
  };
  const sorted = [...pain].sort((a, b) => b.extraction.painIntensity - a.extraction.painIntensity);
  return {
    score: {
      component: "pain_frequency" as const,
      value: combine([
        [0.4, volume],
        [0.25, breadth],
        [0.2, recency],
        [0.15, intensity],
      ]),
      status: "evidence" as const,
      weight: WEIGHTS.pain_frequency,
      inputs,
      rationale:
        `${pain.length} pain/request signals across ${threads} thread${threads === 1 ? "" : "s"} and ` +
        `${sources} source${sources === 1 ? "" : "s"}; ${Math.round(recency * 100)}% from the last ${RECENT_DAYS} days; ` +
        `average intensity ${intensity.toFixed(2)}.`,
    },
    evidence: toEvidence("pain_frequency", sorted),
  };
};

export const scoreWillingnessToPay = (members: ReadonlyArray<ScoringMember>) => {
  const n = members.length || 1;
  const cues = members.filter(
    (m) => m.extraction.wtpCues.length > 0 || m.extraction.kind === "willingness_to_pay",
  );
  const paid = members.filter((m) => competitorsOf(m).length > 0 && PRICE.test(textOf(m)));
  const business = members.filter((m) => BUSINESS.test(textOf(m)));
  const inputs = {
    wtpCueShare: round2(cues.length / n),
    paidCompetitorShare: round2(paid.length / n),
    businessContextShare: round2(business.length / n),
  };
  if (cues.length === 0 && paid.length === 0) {
    return {
      score: neutral(
        "willingness_to_pay",
        "No explicit willingness-to-pay cues or paid-competitor complaints.",
        inputs,
      ),
      evidence: [],
    };
  }
  const evidenceMembers = [...new Set([...cues, ...paid])];
  return {
    score: {
      component: "willingness_to_pay" as const,
      value: combine([
        [0.5, saturate(cues.length / n, 0.4)],
        [0.3, saturate(paid.length / n, 0.3)],
        [0.2, saturate(business.length / n, 0.5)],
      ]),
      status: "evidence" as const,
      weight: WEIGHTS.willingness_to_pay,
      inputs,
      rationale:
        `${cues.length} signal${cues.length === 1 ? "" : "s"} with explicit pay cues, ${paid.length} complaining about a ` +
        `paid competitor's price or value, ${business.length} in a business context. Shares saturate at 40% / 30% / 50%.`,
    },
    evidence: toEvidence("willingness_to_pay", evidenceMembers),
  };
};

export const scoreCompetitionGap = (members: ReadonlyArray<ScoringMember>) => {
  const n = members.length || 1;
  const unmet = members.filter(
    (m) => m.extraction.kind === "feature_request" || UNMET.test(textOf(m)),
  );
  const mentions = members.flatMap(competitorsOf);
  const withCompetitor = members.filter((m) => competitorsOf(m).length > 0);
  const rated = members.filter((m) => m.signal.rating !== null);

  if (unmet.length === 0 && mentions.length === 0) {
    return {
      score: neutral("competition_gap", "No unmet-need signals and no competitor mentions."),
      evidence: [],
    };
  }

  const dissatisfaction = rated.length
    ? 1 - (rated.reduce((acc, m) => acc + (m.signal.rating ?? 3), 0) / rated.length - 1) / 4
    : withCompetitor.length
      ? withCompetitor.filter((m) => m.extraction.kind !== "praise").length / withCompetitor.length
      : 0.5;
  const counts = new Map<string, number>();
  for (const c of mentions) counts.set(c, (counts.get(c) ?? 0) + 1);
  const dominantShare = mentions.length ? Math.max(...counts.values()) / mentions.length : 0;
  const lowSaturation = mentions.length ? 1 - 0.6 * dominantShare : 0.7;
  const unmetShare = unmet.length / n;
  const inputs = {
    unmetNeedShare: round2(unmetShare),
    competitorDissatisfaction: round2(dissatisfaction),
    lowSaturation: round2(lowSaturation),
  };
  const dominant = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    score: {
      component: "competition_gap" as const,
      value: combine([
        [0.4, saturate(unmetShare, 0.5)],
        [0.3, dissatisfaction],
        [0.3, lowSaturation],
      ]),
      status: "evidence" as const,
      weight: WEIGHTS.competition_gap,
      inputs,
      rationale:
        `${unmet.length} signal${unmet.length === 1 ? "" : "s"} describe a missing feature or poor UX. ` +
        (rated.length
          ? `Average competitor review rating ${(rated.reduce((a, m) => a + (m.signal.rating ?? 0), 0) / rated.length).toFixed(1)}★. `
          : "") +
        (dominant
          ? `${counts.size} competitor${counts.size === 1 ? "" : "s"} mentioned; ${dominant[0]} has ${Math.round(dominantShare * 100)}% of mentions.`
          : "No incumbent named."),
    },
    evidence: toEvidence("competition_gap", [...new Set([...unmet, ...withCompetitor])]),
  };
};

export const scoreBuildability = (
  members: ReadonlyArray<ScoringMember>,
  proposal: BuildabilityProposal,
  notes: string,
) => {
  const inputs = {
    stackReuse: round2(clamp01(proposal.stackReuse)),
    integrationSimplicity: round2(clamp01(proposal.integrationSimplicity)),
    regulatorySimplicity: round2(clamp01(proposal.regulatorySimplicity)),
    mvpSize: round2(clamp01(proposal.mvpSize)),
  };
  const flagged = members.filter((m) => proposal.flaggedSignalIds.includes(m.signal.id));
  return {
    score: {
      component: "buildability" as const,
      value: combine([
        [0.35, inputs.stackReuse],
        [0.25, inputs.integrationSimplicity],
        [0.2, inputs.regulatorySimplicity],
        [0.2, inputs.mvpSize],
      ]),
      status: flagged.length > 0 ? ("evidence" as const) : ("estimated" as const),
      weight: WEIGHTS.buildability,
      inputs,
      rationale: notes,
    },
    evidence: toEvidence("buildability", flagged),
  };
};

export const confidenceFor = (
  signalCount: number,
  distinctSources: number,
  componentsWithEvidence: number,
) => {
  let level: Confidence;
  if (signalCount >= 15 && distinctSources >= 2 && componentsWithEvidence >= 3) level = "high";
  else if (signalCount >= 8 || (distinctSources === 1 && signalCount >= 15)) level = "medium";
  else level = "low";
  if (level === "medium" && componentsWithEvidence < 2) level = "low";
  const reason =
    `${signalCount} signal${signalCount === 1 ? "" : "s"}, ${distinctSources} source${distinctSources === 1 ? "" : "s"}, ` +
    `evidence for ${componentsWithEvidence} of 4 components. ` +
    (level === "high"
      ? "Meets the high bar (≥15 signals, ≥2 sources, ≥3 components)."
      : level === "medium"
        ? "Medium: ≥8 signals but short of the high bar."
        : "Low: too few signals or components without evidence.");
  return { level, reason };
};

export const scoreOpportunity = (
  members: ReadonlyArray<ScoringMember>,
  proposal: BuildabilityProposal,
  buildabilityNotes: string,
  ctx: ScoringContext,
): { score: OpportunityScore; evidence: EvidenceLink[] } => {
  const parts = [
    scorePainFrequency(members, ctx),
    scoreWillingnessToPay(members),
    scoreCompetitionGap(members),
    scoreBuildability(members, proposal, buildabilityNotes),
  ];
  const components = Object.fromEntries(parts.map((p) => [p.score.component, p.score])) as Record<
    ScoreComponent,
    ComponentScore
  >;
  const raw = round1(parts.reduce((acc, p) => acc + p.score.weight * p.score.value, 0));
  const distinctSources = new Set(members.map((m) => m.signal.sourceKey)).size;
  const componentsWithEvidence = parts.filter((p) => p.score.status === "evidence").length;
  const confidence = confidenceFor(members.length, distinctSources, componentsWithEvidence);
  const factor = CONFIDENCE_FACTORS[confidence.level];
  return {
    score: {
      rubricVersion: RUBRIC_VERSION,
      components,
      raw,
      confidence: confidence.level,
      confidenceFactor: factor,
      total: round1(raw * factor),
      signalCount: members.length,
      distinctSources,
      componentsWithEvidence,
      confidenceReason: confidence.reason,
    },
    evidence: parts.flatMap((p) => p.evidence),
  };
};

const CONFIDENCE_RANK: Record<Confidence, number> = { high: 2, medium: 1, low: 0 };

/** Highest total first; confidence breaks ties so a flagged item never edges out a sure one. */
export const compareScores = (a: OpportunityScore, b: OpportunityScore): number =>
  b.total - a.total || CONFIDENCE_RANK[b.confidence] - CONFIDENCE_RANK[a.confidence];
