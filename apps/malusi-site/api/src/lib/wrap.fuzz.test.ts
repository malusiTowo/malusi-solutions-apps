import * as fc from "fast-check";
import { expect, it } from "vitest";
import { wrap } from "./wrap";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

it("always lands on an entry, and a step back undoes a step forward (fuzz)", async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 50 }),
      fc.array(fc.constantFrom(-1, 1)),
      (count, steps) => {
        let front = Math.floor(count / 2);
        for (const step of steps) {
          const moved = wrap(front + step, count);
          expect(moved).toBeGreaterThanOrEqual(0);
          expect(moved).toBeLessThan(count);
          expect(wrap(moved - step, count)).toBe(front);
          front = moved;
        }
      },
    ),
  );
});
