import { Effect, Either } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeStrict } from "./decode";
import { AnnotationDraft, AnnotationUpdate, isRepoRelativePath } from "./schema";
import { parseSourceAttribute } from "./source";
import { validDraft } from "./testing";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const decodeDraft = (input: unknown) =>
  Effect.runSync(Effect.either(decodeStrict(AnnotationDraft)(input)));

/** JSON values, with prototype-pollution keys mixed into the key space. */
const hostileKey = fc.oneof(
  fc.constantFrom("__proto__", "constructor", "prototype", "toString", "hasOwnProperty"),
  fc.string({ maxLength: 12 }),
);
const hostileJson = fc.letrec((tie) => ({
  value: fc.oneof(
    { depthSize: "small" },
    fc.string({ maxLength: 40 }),
    fc.double(),
    fc.boolean(),
    fc.constant(null),
    fc.array(tie("value"), { maxLength: 4 }),
    fc.dictionary(hostileKey, tie("value"), { maxKeys: 5 }),
  ),
})).value;

describe("AnnotationDraft (fuzz)", () => {
  it("never throws on arbitrary JSON, and never pollutes Object.prototype", () => {
    fc.assert(
      fc.property(hostileJson, (value) => {
        // Round-trip through JSON so __proto__ arrives as an own key, as it would over HTTP.
        const parsed: unknown = JSON.parse(JSON.stringify(value) ?? "null");
        expect(() => decodeDraft(parsed)).not.toThrow();
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      }),
    );
  });

  it("rejects any valid draft carrying one extra key", () => {
    fc.assert(
      fc.property(
        fc
          .string({ minLength: 1, maxLength: 20 })
          .filter(
            (key) =>
              ![
                "surface",
                "route",
                "locator",
                "source",
                "boundingBox",
                "viewport",
                "screenshot",
                "comment",
                "author",
              ].includes(key),
          ),
        fc.jsonValue(),
        (key, value) => {
          const draft = JSON.parse(
            JSON.stringify({ ...validDraft(), [key]: value ?? null }),
          ) as unknown;
          expect(Either.isLeft(decodeDraft(draft))).toBe(true);
        },
      ),
    );
  });

  it("accepts any non-blank comment within the limit, in any script", () => {
    fc.assert(
      fc.property(
        fc
          .string({ unit: "grapheme", minLength: 1, maxLength: 300 })
          .filter((text) => text.trim().length > 0),
        (comment) => {
          const result = decodeDraft(validDraft({ comment }));
          expect(Either.isRight(result)).toBe(true);
          if (Either.isRight(result)) expect(result.right.comment).toBe(comment.trim());
        },
      ),
    );
  });
});

describe("AnnotationUpdate (fuzz)", () => {
  it("rejects every id that is not a UUID", () => {
    fc.assert(
      fc.property(
        fc
          .string({ maxLength: 60 })
          .filter(
            (id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
          ),
        (id) => {
          const result = Effect.runSync(
            Effect.either(decodeStrict(AnnotationUpdate)({ id, status: "resolved" })),
          );
          expect(Either.isLeft(result)).toBe(true);
        },
      ),
    );
  });
});

describe("source paths (fuzz)", () => {
  const segment = fc.oneof(
    fc.constantFrom("..", ".", "", "apps", "src", "page.tsx", "(tabs)", "[id].tsx"),
    fc.string({ minLength: 1, maxLength: 8 }),
  );

  it("never accepts a path that resolves above its root", () => {
    fc.assert(
      fc.property(fc.array(segment, { minLength: 1, maxLength: 8 }), (segments) => {
        const path = segments.join("/");
        if (!isRepoRelativePath(path)) return;
        let depth = 0;
        for (const part of path.split("/")) {
          depth += part === ".." ? -1 : 1;
          expect(depth).toBeGreaterThan(0);
        }
      }),
    );
  });

  it("parseSourceAttribute never throws and only yields safe paths", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), (value) => {
        const source = parseSourceAttribute(value);
        if (source) {
          expect(isRepoRelativePath(source.file)).toBe(true);
          expect(Number.isInteger(source.line) && source.line >= 1).toBe(true);
        }
      }),
    );
  });
});
