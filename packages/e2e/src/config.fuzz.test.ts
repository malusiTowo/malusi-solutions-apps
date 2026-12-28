import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parsePort } from "../playwright.config";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

describe("E2E_PORT parsing", () => {
  it("either refuses a value or yields an unprivileged TCP port", async () => {
    await fc.assert(
      fc.property(
        fc.oneof(fc.string(), fc.integer().map(String), fc.double().map(String)),
        (raw) => {
          let port: number;
          try {
            port = parsePort(raw, 3100);
          } catch (error) {
            expect((error as Error).message).toMatch(/E2E_PORT/);
            return;
          }
          expect(Number.isInteger(port)).toBe(true);
          expect(port).toBeGreaterThanOrEqual(1024);
          expect(port).toBeLessThanOrEqual(65535);
        },
      ),
    );
  });
});
