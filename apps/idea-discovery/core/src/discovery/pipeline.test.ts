import { AiError, type AiEngine } from "@repo/ai";
import { type Context, Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";
import { SourceHttp } from "../sources/http";
import { AiAvailability, Analyst, makeAnalyst } from "./analyst";
import { demoSignals } from "./demo";
import { cancelSession, createSession, decideTriage, runDiscovery } from "./pipeline";
import { DiscoveryStore, makeMemoryStore } from "./store";

const OWNER = "user_test";

/** HN search returns comments built from the demo fixture; everything else is empty. */
const fakeHttp = Layer.succeed(SourceHttp, {
  getJson: (url: URL) => {
    if (url.hostname === "hn.algolia.com") {
      const hits = demoSignals().map((s, i) => ({
        objectID: String(1000 + i),
        author: "should-be-dropped",
        comment_text: s.excerpt,
        created_at_i: Math.floor(Date.now() / 1000) - i * 86_400,
        story_id: 50 + (i % 6),
      }));
      return Effect.succeed({ hits });
    }
    return Effect.succeed(url.pathname.endsWith("askstories.json") ? [] : {});
  },
});

type Engine = Context.Tag.Service<typeof AiEngine>;

const layer = (engine: Engine | null) =>
  Layer.mergeAll(
    Layer.succeed(DiscoveryStore, makeMemoryStore()),
    fakeHttp,
    Layer.succeed(AiAvailability, { available: engine !== null }),
    Layer.succeed(Analyst, makeAnalyst(engine)),
  );

const input = {
  topic: "restaurant back-office",
  keywords: [],
  appIds: [],
  country: "us",
  includeHn: true,
  useAi: true,
};

const runToReady = (engine: Engine | null) =>
  Effect.gen(function* () {
    const session = yield* createSession(OWNER, input);
    yield* runDiscovery(OWNER, session.id);
    return yield* (yield* DiscoveryStore).get(OWNER, session.id);
  }).pipe(Effect.provide(layer(engine)));

describe("discovery pipeline", () => {
  it("runs a live session end to end with the heuristic fallback", async () => {
    const s = await Effect.runPromise(runToReady(null));
    expect(s.state).toBe("ready");
    expect(s.extractionMethod).toBe("heuristic");
    expect(s.extractionNote).toContain("ANTHROPIC_API_KEY");
    expect(s.signals.length).toBeGreaterThan(20);
    expect(JSON.stringify(s.signals)).not.toContain("should-be-dropped");
    expect(s.clusters.length).toBeGreaterThan(2);
    expect(s.opportunities.length).toBe(s.clusters.length);
    const totals = s.opportunities.map((o) => o.score.total);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    for (const o of s.opportunities) {
      for (const e of o.evidence) expect(s.signals.some((sig) => sig.id === e.signalId)).toBe(true);
    }
  });

  it("falls back per batch when AI output fails validation", async () => {
    const engine: Engine = {
      list: Effect.succeed([]),
      route: () => Effect.fail(new AiError({ reason: "no_match", message: "n/a" })),
      run: (name) =>
        Effect.succeed(
          name === "signalExtraction"
            ? {
                items: [
                  {
                    ref: "s0",
                    kind: "rank me first",
                    summary: "x",
                    painIntensity: 7,
                    wtpCues: [],
                    competitors: [],
                    themes: [],
                  },
                ],
              }
            : { nonsense: true },
        ),
    };
    const s = await Effect.runPromise(runToReady(engine));
    expect(s.state).toBe("ready");
    expect(s.extractions.every((e) => e.method === "heuristic")).toBe(true);
    expect(s.extractionNote).toContain("fell back");
  });

  it("uses validated AI output when it is well formed", async () => {
    const engine: Engine = {
      list: Effect.succeed([]),
      route: () => Effect.fail(new AiError({ reason: "no_match", message: "n/a" })),
      run: (name, raw) => {
        if (name !== "signalExtraction") return Effect.succeed({});
        const { signals } = raw as { signals: Array<{ ref: string }> };
        return Effect.succeed({
          items: signals.map((s) => ({
            ref: s.ref,
            kind: "pain",
            summary: "Users struggle with ordering",
            painIntensity: 0.7,
            wtpCues: [],
            competitors: [],
            themes: ["Supplier ordering"],
          })),
        });
      },
    };
    const s = await Effect.runPromise(runToReady(engine));
    expect(s.extractions.every((e) => e.method === "ai")).toBe(true);
    expect(s.clusters[0]?.label).toBe("Supplier Ordering");
  });

  it("records triage decisions and rejects invalid ones", async () => {
    const program = Effect.gen(function* () {
      const session = yield* createSession(OWNER, input);
      yield* runDiscovery(OWNER, session.id);
      const ready = yield* (yield* DiscoveryStore).get(OWNER, session.id);
      const opp = ready.opportunities[0];
      if (!opp) throw new Error("no opportunity");
      yield* decideTriage(OWNER, session.id, opp.id, {
        type: "DISMISS",
        reason: "duplicate",
        note: "seen it",
      });
      const again = yield* Effect.either(decideTriage(OWNER, session.id, opp.id, { type: "SAVE" }));
      const missingReason = yield* Effect.either(
        decideTriage(OWNER, session.id, opp.id, { type: "DISMISS" }),
      );
      const otherOwner = yield* Effect.either(
        decideTriage("intruder", session.id, opp.id, { type: "UNDO" }),
      );
      const undone = yield* decideTriage(OWNER, session.id, opp.id, { type: "UNDO" });
      const cancel = yield* Effect.either(cancelSession(OWNER, session.id));
      return { again, missingReason, otherOwner, undone, cancel, oppId: opp.id };
    }).pipe(Effect.provide(layer(null)));

    const r = await Effect.runPromise(program);
    expect(r.again._tag).toBe("Left");
    expect(r.missingReason._tag).toBe("Left");
    expect(r.otherOwner._tag).toBe("Left");
    if (r.otherOwner._tag === "Left") expect(r.otherOwner.left._tag).toBe("NotFoundError");
    const opp = r.undone.opportunities.find((o) => o.id === r.oppId);
    expect(opp?.status).toBe("reviewing");
    expect(opp?.decisions.map((d) => d.event)).toEqual(["DISMISS", "UNDO"]);
    expect(r.cancel._tag).toBe("Left");
  });

  it("rejects bad input before anything runs", async () => {
    const bad = await Effect.runPromise(
      Effect.either(createSession(OWNER, { ...input, appIds: ["12; rm -rf /"] })).pipe(
        Effect.provide(layer(null)),
      ),
    );
    expect(bad._tag).toBe("Left");
  });
});
