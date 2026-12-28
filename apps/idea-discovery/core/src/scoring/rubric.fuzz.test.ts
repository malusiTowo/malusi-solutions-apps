import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SignalKinds, SourceKeys } from "../models/discovery";
import { excerpt } from "../sources/text";
import { scoreOpportunity, type ScoringMember } from "./rubric";

const runs = Number(process.env.FUZZ_RUNS ?? 100);

const memberArb = fc.record({
  id: fc.uuid(),
  source: fc.constantFrom(...SourceKeys),
  text: fc.string({ maxLength: 300 }),
  rating: fc.option(fc.integer({ min: 1, max: 5 }), { nil: null }),
  kind: fc.constantFrom(...SignalKinds),
  intensity: fc.double({ min: -1, max: 2, noNaN: true }),
  cues: fc.array(fc.string({ maxLength: 20 }), { maxLength: 3 }),
  competitors: fc.array(fc.string({ minLength: 1, maxLength: 12 }), { maxLength: 3 }),
  daysAgo: fc.integer({ min: -30, max: 4000 }),
});

type MemberInput = typeof memberArb extends fc.Arbitrary<infer T> ? T : never;

const toMember = (m: MemberInput): ScoringMember => ({
  signal: {
    id: m.id,
    sourceKey: m.source,
    externalId: m.id,
    url: null,
    urlLabel: "",
    title: null,
    excerpt: m.text,
    rating: m.rating,
    publishedAt: new Date(Date.UTC(2026, 11, 28) - m.daysAgo * 86_400_000).toISOString(),
    points: null,
    comments: null,
    threadId: m.id.slice(0, 2),
    competitor: null,
    contentHash: m.id,
    demo: false,
  },
  extraction: {
    signalId: m.id,
    kind: m.kind,
    summary: "",
    painIntensity: m.intensity,
    wtpCues: m.cues,
    competitors: m.competitors,
    themes: [],
    method: "heuristic",
    model: null,
    promptVersion: "fuzz",
  },
});

describe("rubric (fuzz)", () => {
  it("always produces bounded, internally consistent scores", () => {
    fc.assert(
      fc.property(
        fc.array(memberArb, { maxLength: 40 }),
        fc.record({
          stackReuse: fc.double({ min: -1, max: 2, noNaN: true }),
          integrationSimplicity: fc.double({ min: -1, max: 2, noNaN: true }),
          regulatorySimplicity: fc.double({ min: -1, max: 2, noNaN: true }),
          mvpSize: fc.double({ min: -1, max: 2, noNaN: true }),
        }),
        (raw, p) => {
          const members = raw.map(toMember);
          const { score, evidence } = scoreOpportunity(
            members,
            { ...p, flaggedSignalIds: [] },
            "",
            { maxClusterSize: Math.max(1, members.length), now: new Date(Date.UTC(2026, 11, 28)) },
          );
          for (const c of Object.values(score.components)) {
            expect(c.value).toBeGreaterThanOrEqual(0);
            expect(c.value).toBeLessThanOrEqual(100);
          }
          expect(score.total).toBeLessThanOrEqual(score.raw + 0.05);
          expect(score.total).toBeGreaterThanOrEqual(0);
          const ids = new Set(members.map((m) => m.signal.id));
          expect(evidence.every((e) => ids.has(e.signalId))).toBe(true);
        },
      ),
      { numRuns: runs },
    );
  });

  it("excerpts are bounded plain text", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 2000 }), (s) => {
        const out = excerpt(s, 200);
        expect(out.length).toBeLessThanOrEqual(201);
        // oxlint-disable-next-line no-control-regex
        expect(out).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
      }),
      { numRuns: runs },
    );
  });
});
