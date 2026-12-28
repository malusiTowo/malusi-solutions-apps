import { Effect, Exit } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeHabit, encodeHabit, Habit, HabitColors } from "../models/habit";
import { toHabit } from "./mappers";
import type { HabitRow } from "./schema";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/**
 * Generalises `mappers.test.ts` from one fixture to the whole row space: any row
 * Postgres can hand back must map into a Habit that survives the wire round-trip,
 * and the decoder must reject — never crash on — whatever a client sends instead.
 */

const date = fc.date({ noInvalidDate: true });
const nullableText = fc.option(fc.string(), { nil: null });

const habitRow: fc.Arbitrary<HabitRow> = fc.record({
  id: fc.uuid(),
  userId: fc.string({ minLength: 1 }),
  name: fc.string({ minLength: 1 }),
  color: fc.constantFrom(...HabitColors),
  repeatDays: fc.array(fc.integer({ min: 0, max: 6 }), { maxLength: 7 }),
  reminderAt: nullableText,
  dailyGoal: nullableText,
  streak: fc.integer({ min: 0, max: 2 ** 31 - 1 }),
  createdAt: date,
  updatedAt: date,
});

describe("toHabit (fuzz)", () => {
  it("maps every row into a Habit that round-trips through encode and decode", async () => {
    await fc.assert(
      fc.property(habitRow, (row) => {
        const habit = toHabit(row);
        const roundTripped = Effect.runSync(Effect.flatMap(encodeHabit(habit), decodeHabit));
        expect(roundTripped).toBeInstanceOf(Habit);
        expect({ ...roundTripped }).toEqual({ ...habit });
      }),
    );
  });
});

describe("decodeHabit (fuzz)", () => {
  it("fails cleanly, never with a defect, on arbitrary input", async () => {
    await fc.assert(
      fc.property(
        fc.anything({ withNullPrototype: true, withDate: true, withMap: true }),
        (junk) => {
          const exit = Effect.runSyncExit(decodeHabit(junk));
          if (Exit.isFailure(exit)) expect(exit.cause._tag).toBe("Fail");
        },
      ),
    );
  });

  it("rejects any color outside the declared palette", async () => {
    await fc.assert(
      fc.property(
        habitRow,
        fc.string().filter((c) => !(HabitColors as ReadonlyArray<string>).includes(c)),
        (row, color) => {
          const exit = Effect.runSyncExit(decodeHabit({ ...row, color }));
          expect(Exit.isFailure(exit)).toBe(true);
        },
      ),
    );
  });
});
