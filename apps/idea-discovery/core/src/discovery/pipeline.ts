import { Cause, Data, Effect, ParseResult, Schema } from "effect";
import { buildClusters, groupByTheme } from "../clustering/cluster";
import { nextSessionState, nextTriageStatus, type SessionEvent } from "../machines";
import {
  type DiscoverySession,
  type Opportunity,
  type RawSignal,
  type SignalExtraction,
  type SourceRun,
  sourceLabel,
} from "../models/discovery";
import { NewSessionInput, TriageEventInput } from "../models/input";
import { compareScores, scoreOpportunity, type ScoringMember } from "../scoring/rubric";
import { ingestAppStore } from "../sources/apple";
import { ingestHackerNews } from "../sources/hn";
import { parsePastedText } from "../sources/paste";
import { AiAvailability, Analyst } from "./analyst";
import { DEMO_ICP, DEMO_KEYWORDS, DEMO_TOPIC, demoSignals } from "./demo";
import { DiscoveryStore, NotFoundError } from "./store";

export class InvalidTransitionError extends Data.TaggedError("InvalidTransitionError")<{
  readonly reason: "session" | "triage";
  readonly message: string;
}> {}

export class InvalidInputError extends Data.TaggedError("InvalidInputError")<{
  readonly reason: "session_input" | "triage_input";
  readonly message: string;
}> {}

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const log = (s: DiscoverySession, message: string): DiscoverySession => ({
  ...s,
  log: [...s.log, { at: now(), message }].slice(-60),
});

const decode =
  <A, I>(schema: Schema.Schema<A, I>, reason: InvalidInputError["reason"]) =>
  (raw: unknown) =>
    Schema.decodeUnknown(schema, { errors: "first" })(raw).pipe(
      Effect.mapError(
        (e) =>
          new InvalidInputError({
            reason,
            message: ParseResult.ArrayFormatter.formatErrorSync(e)[0]?.message ?? "Invalid input",
          }),
      ),
    );

const extractionPlan = (useAi: boolean, available: boolean, demo: boolean) =>
  demo
    ? {
        method: "heuristic" as const,
        note: "Demo session: the deterministic heuristic extractor runs over synthetic signals. No AI or network calls.",
      }
    : !useAi
      ? {
          method: "heuristic" as const,
          note: "AI was switched off for this session, so the deterministic heuristic extractor was used.",
        }
      : !available
        ? {
            method: "heuristic" as const,
            note: "ANTHROPIC_API_KEY is not set, so the deterministic heuristic extractor was used instead of @repo/ai.",
          }
        : {
            method: "ai" as const,
            note: "Claude via @repo/ai. Every model output is validated with Effect Schema before it is stored.",
          };

const run = (sourceKey: SourceRun["sourceKey"], label: string): SourceRun => ({
  sourceKey,
  label,
  state: "queued",
  fetched: 0,
  kept: 0,
  message: null,
});

export const createSession = (ownerId: string, raw: unknown) =>
  Effect.gen(function* () {
    const input = yield* decode(NewSessionInput, "session_input")(raw);
    if (!input.includeHn && input.appIds.length === 0 && !input.pasteText) {
      return yield* new InvalidInputError({
        reason: "session_input",
        message: "Pick at least one source",
      });
    }
    const { available } = yield* AiAvailability;
    const plan = extractionPlan(input.useAi, available, false);
    const pasted = input.pasteText
      ? parsePastedText(input.pasteText, input.pasteLabel ?? null)
      : [];
    const runs: SourceRun[] = [
      ...(input.includeHn ? [run("hn", "Hacker News")] : []),
      ...(input.appIds.length
        ? [
            run(
              "apple_app_store",
              `App Store · ${input.appIds.length} app${input.appIds.length === 1 ? "" : "s"}`,
            ),
          ]
        : []),
      ...(pasted.length
        ? [run("paste", input.pasteLabel ? `Pasted · ${input.pasteLabel}` : "Pasted text")]
        : []),
    ];
    const session: DiscoverySession = {
      id: newId(),
      ownerId,
      topic: input.topic,
      icp: input.icp || null,
      keywords: input.keywords,
      appIds: input.appIds,
      country: input.country,
      includeHn: input.includeHn,
      pasteLabel: input.pasteLabel || null,
      mode: "live",
      extractionMethod: plan.method,
      extractionNote: plan.note,
      state: "draft",
      error: null,
      createdAt: now(),
      finishedAt: null,
      runs,
      signals: pasted,
      extractions: [],
      clusters: [],
      opportunities: [],
      log: [{ at: now(), message: "Session created" }],
    };
    yield* (yield* DiscoveryStore).put(session);
    return session;
  });

export const createDemoSession = (ownerId: string) =>
  Effect.gen(function* () {
    const plan = extractionPlan(false, false, true);
    const session: DiscoverySession = {
      id: newId(),
      ownerId,
      topic: DEMO_TOPIC,
      icp: DEMO_ICP,
      keywords: DEMO_KEYWORDS,
      appIds: [],
      country: "us",
      includeHn: true,
      pasteLabel: "Customer interviews",
      mode: "demo",
      extractionMethod: plan.method,
      extractionNote: plan.note,
      state: "draft",
      error: null,
      createdAt: now(),
      finishedAt: null,
      runs: [
        run("hn", "Hacker News (synthetic)"),
        run("apple_app_store", "App Store · 3 fictional apps (synthetic)"),
        run("paste", "Pasted · Customer interviews (synthetic)"),
      ],
      signals: [],
      extractions: [],
      clusters: [],
      opportunities: [],
      log: [{ at: now(), message: "Demo session created from the synthetic fixture" }],
    };
    yield* (yield* DiscoveryStore).put(session);
    return session;
  });

/** Apply a machine event; `false` means the machine rejected it (e.g. the user cancelled). */
const step = (
  ownerId: string,
  id: string,
  event: SessionEvent,
  message: string,
  patch: Partial<DiscoverySession> = {},
) =>
  Effect.gen(function* () {
    const store = yield* DiscoveryStore;
    let accepted = false;
    yield* store.update(ownerId, id, (s) => {
      const next = nextSessionState(s.state, event);
      if (!next) return s;
      accepted = true;
      return log({ ...s, ...patch, state: next }, message);
    });
    return accepted;
  });

const setRun = (
  ownerId: string,
  id: string,
  sourceKey: SourceRun["sourceKey"],
  patch: Partial<SourceRun>,
  message?: string,
) =>
  Effect.flatMap(DiscoveryStore, (store) =>
    store.update(ownerId, id, (s) => {
      const updated = {
        ...s,
        runs: s.runs.map((r) => (r.sourceKey === sourceKey ? { ...r, ...patch } : r)),
      };
      return message ? log(updated, message) : updated;
    }),
  );

const collect = (ownerId: string, session: DiscoverySession, dwell: Effect.Effect<void>) =>
  Effect.gen(function* () {
    const signals: RawSignal[] = [];
    if (session.mode === "demo") {
      const all = demoSignals();
      for (const r of session.runs) {
        yield* setRun(ownerId, session.id, r.sourceKey, { state: "fetching" });
        yield* dwell;
        const kept = all.filter((s) => s.sourceKey === r.sourceKey);
        signals.push(...kept);
        yield* setRun(
          ownerId,
          session.id,
          r.sourceKey,
          { state: "completed", fetched: kept.length, kept: kept.length },
          `${r.label}: ${kept.length} synthetic signals`,
        );
      }
      return signals;
    }
    for (const r of session.runs) {
      yield* setRun(
        ownerId,
        session.id,
        r.sourceKey,
        { state: "fetching" },
        `${r.label}: fetching`,
      );
      if (r.sourceKey === "paste") {
        const pasted = session.signals.filter((s) => s.sourceKey === "paste");
        signals.push(...pasted);
        yield* setRun(ownerId, session.id, "paste", {
          state: "completed",
          fetched: pasted.length,
          kept: pasted.length,
        });
        continue;
      }
      const result =
        r.sourceKey === "hn"
          ? yield* ingestHackerNews({ topic: session.topic, keywords: session.keywords })
          : yield* ingestAppStore({ appIds: session.appIds, country: session.country });
      signals.push(...result.signals);
      const state =
        result.failures === 0 ? "completed" : result.signals.length > 0 ? "partial" : "failed";
      yield* setRun(
        ownerId,
        session.id,
        r.sourceKey,
        {
          state,
          fetched: result.fetched,
          kept: result.signals.length,
          message: result.failures
            ? `${result.failures} request${result.failures === 1 ? "" : "s"} failed after retries`
            : null,
        },
        `${sourceLabel(r.sourceKey)}: ${result.fetched} fetched, ${result.signals.length} kept${result.failures ? `, ${result.failures} failed` : ""}`,
      );
    }
    const seen = new Set<string>();
    return signals.filter((s) =>
      seen.has(s.contentHash) ? false : (seen.add(s.contentHash), true),
    );
  });

/** Run a session end to end. Never fails: problems land in the session as `failed`. */
export const runDiscovery = (ownerId: string, id: string) => {
  const program = Effect.gen(function* () {
    const store = yield* DiscoveryStore;
    const analyst = yield* Analyst;
    const session = yield* store.get(ownerId, id);
    const useAi = session.extractionMethod === "ai";
    const dwell = session.mode === "demo" ? Effect.sleep("700 millis") : Effect.void;

    if (!(yield* step(ownerId, id, { type: "START" }, "Collecting signals"))) return;
    const signals = yield* collect(ownerId, session, dwell);
    if (signals.length === 0) {
      yield* step(ownerId, id, { type: "FAIL" }, "No signals found", {
        error:
          "No signals were found for this topic. Try broader keywords or add App Store app ids.",
        finishedAt: now(),
      });
      return;
    }

    if (
      !(yield* step(
        ownerId,
        id,
        { type: "ADVANCE" },
        `Extracting pain points from ${signals.length} signals`,
        { signals },
      ))
    )
      return;
    yield* dwell;
    const extracted = yield* analyst.extract(signals, { topic: session.topic, useAi });
    const fellBack = extracted.fallbackBatches;
    const extractionPatch: Partial<DiscoverySession> =
      useAi && fellBack > 0
        ? {
            extractionMethod: extracted.aiBatches > 0 ? "ai" : "heuristic",
            extractionNote: `${session.extractionNote} ${fellBack} of ${fellBack + extracted.aiBatches} batches fell back to the heuristic extractor (provider error or output that failed validation).`,
          }
        : {};

    if (
      !(yield* step(ownerId, id, { type: "ADVANCE" }, "Clustering", {
        extractions: extracted.value,
        ...extractionPatch,
      }))
    )
      return;
    yield* dwell;
    const signalMap = new Map(signals.map((s) => [s.id, s]));
    const extractionMap = new Map<string, SignalExtraction>(
      extracted.value.map((e) => [e.signalId, e]),
    );
    const { drafts, unclustered } = groupByTheme(extracted.value);
    const labelled = yield* analyst.label(
      buildClusters(drafts, signalMap, extractionMap),
      signalMap,
      { topic: session.topic, useAi },
    );
    const clusters = labelled.value;

    if (
      !(yield* step(
        ownerId,
        id,
        { type: "ADVANCE" },
        `Scoring ${clusters.length} clusters (${unclustered.length} signals unclustered)`,
        { clusters },
      ))
    )
      return;
    yield* dwell;
    const synth = yield* analyst.synthesize(clusters, signalMap, {
      topic: session.topic,
      icp: session.icp,
      useAi,
    });
    const maxClusterSize = Math.max(1, ...clusters.map((c) => c.signalIds.length));
    const at = new Date();
    const opportunities: Opportunity[] = clusters
      .map((c) => {
        const members: ScoringMember[] = c.signalIds.flatMap((sid) => {
          const signal = signalMap.get(sid);
          const extraction = extractionMap.get(sid);
          return signal && extraction ? [{ signal, extraction }] : [];
        });
        const s = synth.value.get(c.id);
        if (!s) return null;
        const { score, evidence } = scoreOpportunity(members, s.proposal, s.notes, {
          maxClusterSize,
          now: at,
        });
        return {
          id: `o-${c.id}`,
          clusterId: c.id,
          title: s.title,
          problemStatement: s.problemStatement,
          targetUser: s.targetUser,
          proposedSolution: s.proposedSolution,
          buildabilityNotes: s.notes,
          synthesisMethod: s.method,
          score,
          evidence,
          status: "new" as const,
          decisions: [],
        };
      })
      .filter((o): o is NonNullable<typeof o> => o !== null)
      .sort((a, b) => compareScores(a.score, b.score));

    yield* step(
      ownerId,
      id,
      { type: "ADVANCE" },
      `Ready: ${opportunities.length} opportunities ranked`,
      {
        opportunities,
        finishedAt: now(),
      },
    );
  });

  return program.pipe(
    Effect.catchAllCause((cause) =>
      Cause.isInterruptedOnly(cause)
        ? Effect.void
        : step(ownerId, id, { type: "FAIL" }, "Run failed", {
            error: "The run failed unexpectedly. Signals collected so far are kept.",
            finishedAt: now(),
          }).pipe(Effect.ignore),
    ),
  );
};

export const cancelSession = (ownerId: string, id: string) =>
  Effect.gen(function* () {
    const accepted = yield* step(ownerId, id, { type: "CANCEL" }, "Cancelled by user", {
      finishedAt: now(),
    });
    if (!accepted) {
      return yield* new InvalidTransitionError({
        reason: "session",
        message: "This session can no longer be cancelled",
      });
    }
    return yield* (yield* DiscoveryStore).get(ownerId, id);
  });

export const decideTriage = (
  ownerId: string,
  sessionId: string,
  opportunityId: string,
  raw: unknown,
) =>
  Effect.gen(function* () {
    const event = yield* decode(TriageEventInput, "triage_input")(raw);
    const store = yield* DiscoveryStore;
    let outcome: "ok" | "missing" | "rejected" = "missing";
    const session = yield* store.update(ownerId, sessionId, (s) => {
      const opp = s.opportunities.find((o) => o.id === opportunityId);
      if (!opp) return s;
      const to = nextTriageStatus(opp.status, event);
      if (!to) {
        outcome = "rejected";
        return s;
      }
      outcome = "ok";
      const decision = {
        id: newId(),
        event: event.type,
        from: opp.status,
        to,
        reason: event.type === "DISMISS" ? event.reason : null,
        note: event.type === "DISMISS" ? (event.note ?? null) : null,
        at: now(),
      };
      return {
        ...s,
        opportunities: s.opportunities.map((o) =>
          o.id === opportunityId ? { ...o, status: to, decisions: [...o.decisions, decision] } : o,
        ),
      };
    });
    if (outcome === "missing")
      return yield* new NotFoundError({ reason: "opportunity", message: "Opportunity not found" });
    if (outcome === "rejected") {
      return yield* new InvalidTransitionError({
        reason: "triage",
        message: `Cannot ${event.type.toLowerCase()} from its current status`,
      });
    }
    return session;
  });
