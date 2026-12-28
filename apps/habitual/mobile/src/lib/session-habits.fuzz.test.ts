import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  habitNameForCreate,
  MAX_SESSION_HABITS,
  recordHabit,
  type SessionHabit,
} from "./session-habits";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/** Any string a user can type or paste: emoji, RTL, combining marks, control chars. */
const anyName = fc.string({ unit: "grapheme", maxLength: 500 });

const sessionHabit = fc.record({
  key: fc.string({ minLength: 1, maxLength: 8 }),
  name: anyName,
  color: fc.constant("#C8F135"),
  status: fc.constantFrom("saved" as const, "not-synced" as const),
});

describe("habitNameForCreate (fuzz)", () => {
  it("never submits a blank or padded name, and never alters the inside", async () => {
    await fc.assert(
      fc.property(anyName, (raw) => {
        const name = habitNameForCreate(raw);
        if (name === null) {
          expect(raw.trim()).toBe("");
          return;
        }
        expect(name.length).toBeGreaterThan(0);
        expect(name).toBe(name.trim());
        expect(raw).toContain(name);
      }),
    );
  });

  it("is idempotent", async () => {
    await fc.assert(
      fc.property(anyName, (raw) => {
        const once = habitNameForCreate(raw);
        expect(once === null ? null : habitNameForCreate(once)).toBe(once);
      }),
    );
  });
});

describe("recordHabit (fuzz)", () => {
  it("stays bounded, unique by key, and newest first for any sequence of creates", async () => {
    await fc.assert(
      fc.property(fc.array(sessionHabit, { maxLength: 60 }), (creates) => {
        let list: readonly SessionHabit[] = [];
        for (const h of creates) list = recordHabit(list, h);

        expect(list.length).toBeLessThanOrEqual(MAX_SESSION_HABITS);
        expect(new Set(list.map((h) => h.key)).size).toBe(list.length);
        if (creates.length > 0) expect(list[0]).toEqual(creates.at(-1));
      }),
    );
  });
});
