import { AiEngine } from "@repo/ai";
import { Context, Effect, Layer, Schema } from "effect";
import {
  AI_MODEL,
  AI_PROMPT_VERSION,
  ClusterLabelOutput,
  OpportunitySynthesisOutput,
  SignalExtractionOutput,
} from "../ai";
import { extractHeuristic } from "../extraction/heuristic";
import type { PainCluster, RawSignal, SignalExtraction } from "../models/discovery";
import type { BuildabilityProposal } from "../scoring/rubric";
import { truncate } from "../sources/text";
import { heuristicBuildability, heuristicSynthesis } from "../synthesis/heuristic";

/**
 * The analysis steps that may use a model: extraction, cluster labelling and
 * opportunity synthesis. With AI enabled each batch goes through `@repo/ai` and
 * its output is decoded with Effect Schema; a batch that fails (provider error or
 * invalid output) falls back to the heuristic for just that batch, and the run
 * records how many did.
 */

export interface Synthesis {
  readonly title: string;
  readonly problemStatement: string;
  readonly targetUser: string;
  readonly proposedSolution: string;
  readonly proposal: BuildabilityProposal;
  readonly notes: string;
  readonly method: "ai" | "heuristic";
}

export interface AnalysisReport<A> {
  readonly value: A;
  readonly aiBatches: number;
  readonly fallbackBatches: number;
}

export class AiAvailability extends Context.Tag("@idea-discovery/core/AiAvailability")<
  AiAvailability,
  { readonly available: boolean }
>() {}

/** Reads the key's presence at construction time, never at import time. */
export const AiAvailabilityLive = Layer.sync(AiAvailability, () => ({
  available: (process.env.ANTHROPIC_API_KEY ?? "").trim().length > 0,
}));

export class Analyst extends Context.Tag("@idea-discovery/core/Analyst")<
  Analyst,
  {
    readonly extract: (
      signals: ReadonlyArray<RawSignal>,
      opts: { topic: string; useAi: boolean },
    ) => Effect.Effect<AnalysisReport<SignalExtraction[]>>;
    readonly label: (
      clusters: ReadonlyArray<PainCluster>,
      signals: ReadonlyMap<string, RawSignal>,
      opts: { topic: string; useAi: boolean },
    ) => Effect.Effect<AnalysisReport<PainCluster[]>>;
    readonly synthesize: (
      clusters: ReadonlyArray<PainCluster>,
      signals: ReadonlyMap<string, RawSignal>,
      opts: { topic: string; icp: string | null; useAi: boolean },
    ) => Effect.Effect<AnalysisReport<Map<string, Synthesis>>>;
  }
>() {}

const EXTRACTION_BATCH = 12;
const EXCERPTS_PER_CLUSTER = 5;

const chunk = <A>(xs: ReadonlyArray<A>, size: number): A[][] => {
  const out: A[][] = [];
  for (let i = 0; i < xs.length; i += size) out.push(xs.slice(i, i + size));
  return out;
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export const makeAnalyst = (
  engine: Context.Tag.Service<typeof AiEngine> | null,
): Context.Tag.Service<typeof Analyst> => {
  const ai = engine;

  const extract: Context.Tag.Service<typeof Analyst>["extract"] = (signals, opts) =>
    Effect.gen(function* () {
      if (!ai || !opts.useAi) {
        return { value: signals.map(extractHeuristic), aiBatches: 0, fallbackBatches: 0 };
      }
      let aiBatches = 0;
      let fallbackBatches = 0;
      const batches = yield* Effect.forEach(
        chunk(signals, EXTRACTION_BATCH),
        (batch) =>
          ai
            .run("signalExtraction", {
              topic: opts.topic,
              signals: batch.map((s, i) => ({
                ref: `s${i}`,
                text: truncate(`${s.title ?? ""}\n${s.excerpt}`, 900),
              })),
            })
            .pipe(
              Effect.flatMap(Schema.decodeUnknown(SignalExtractionOutput)),
              Effect.map((out) => {
                const byRef = new Map(out.items.map((it) => [it.ref, it]));
                aiBatches++;
                return batch.map((s, i): SignalExtraction => {
                  const it = byRef.get(`s${i}`);
                  if (!it) return extractHeuristic(s);
                  return {
                    signalId: s.id,
                    kind: it.kind,
                    summary: it.summary,
                    painIntensity: clamp01(it.painIntensity),
                    wtpCues: it.wtpCues,
                    competitors: [
                      ...new Set([...it.competitors, ...(s.competitor ? [s.competitor] : [])]),
                    ].slice(0, 5),
                    themes: it.themes,
                    method: "ai",
                    model: AI_MODEL.model,
                    promptVersion: AI_PROMPT_VERSION,
                  };
                });
              }),
              Effect.timeout("60 seconds"),
              Effect.catchAll(() =>
                Effect.sync(() => (fallbackBatches++, batch.map(extractHeuristic))),
              ),
            ),
        { concurrency: 3 },
      );
      return { value: batches.flat(), aiBatches, fallbackBatches };
    });

  const label: Context.Tag.Service<typeof Analyst>["label"] = (clusters, signals, opts) =>
    Effect.gen(function* () {
      if (!ai || !opts.useAi || clusters.length === 0)
        return { value: [...clusters], aiBatches: 0, fallbackBatches: 0 };
      const result = yield* ai
        .run("clusterLabel", {
          topic: opts.topic,
          clusters: clusters.map((c) => ({
            ref: c.id,
            keywords: [...c.keywords],
            excerpts: c.signalIds
              .slice(0, EXCERPTS_PER_CLUSTER)
              .map((id) => truncate(signals.get(id)?.excerpt ?? "", 400)),
          })),
        })
        .pipe(
          Effect.flatMap(Schema.decodeUnknown(ClusterLabelOutput)),
          Effect.timeout("60 seconds"),
          Effect.option,
        );
      if (result._tag === "None") return { value: [...clusters], aiBatches: 0, fallbackBatches: 1 };
      const byRef = new Map(result.value.labels.map((l) => [l.ref, l]));
      return {
        value: clusters.map((c) => {
          const l = byRef.get(c.id);
          return l
            ? { ...c, label: l.label, description: l.description, labelMethod: "ai" as const }
            : c;
        }),
        aiBatches: 1,
        fallbackBatches: 0,
      };
    });

  const synthesize: Context.Tag.Service<typeof Analyst>["synthesize"] = (clusters, signals, opts) =>
    Effect.gen(function* () {
      const out = new Map<string, Synthesis>();
      const membersOf = (c: PainCluster) =>
        c.signalIds.map((id) => signals.get(id)).filter((s): s is RawSignal => !!s);
      for (const c of clusters) {
        const members = membersOf(c);
        const { proposal, notes } = heuristicBuildability(c, members, opts.topic);
        out.set(c.id, {
          ...heuristicSynthesis(c, members, opts),
          proposal,
          notes,
          method: "heuristic",
        });
      }
      if (!ai || !opts.useAi || clusters.length === 0)
        return { value: out, aiBatches: 0, fallbackBatches: 0 };

      const result = yield* ai
        .run("opportunitySynthesis", {
          topic: opts.topic,
          icp: opts.icp,
          clusters: clusters.map((c) => ({
            ref: c.id,
            label: c.label,
            description: c.description,
            excerpts: c.signalIds
              .slice(0, EXCERPTS_PER_CLUSTER)
              .map((id) => truncate(signals.get(id)?.excerpt ?? "", 400)),
          })),
        })
        .pipe(
          Effect.flatMap(Schema.decodeUnknown(OpportunitySynthesisOutput)),
          Effect.timeout("90 seconds"),
          Effect.option,
        );
      if (result._tag === "None") return { value: out, aiBatches: 0, fallbackBatches: 1 };
      for (const o of result.value.opportunities) {
        const base = out.get(o.ref);
        if (!base) continue;
        out.set(o.ref, {
          title: o.title,
          problemStatement: o.problemStatement,
          targetUser: o.targetUser,
          proposedSolution: o.proposedSolution,
          proposal: {
            stackReuse: o.buildability.stackReuse,
            integrationSimplicity: o.buildability.integrationSimplicity,
            regulatorySimplicity: o.buildability.regulatorySimplicity,
            mvpSize: o.buildability.mvpSize,
            flaggedSignalIds: base.proposal.flaggedSignalIds,
          },
          notes: `AI proposal: ${o.buildability.notes}`,
          method: "ai",
        });
      }
      return { value: out, aiBatches: 1, fallbackBatches: 0 };
    });

  return { extract, label, synthesize };
};

export const AnalystLive: Layer.Layer<Analyst, never, AiEngine | AiAvailability> = Layer.effect(
  Analyst,
  Effect.gen(function* () {
    const { available } = yield* AiAvailability;
    const engine = yield* AiEngine;
    return makeAnalyst(available ? engine : null);
  }),
);
