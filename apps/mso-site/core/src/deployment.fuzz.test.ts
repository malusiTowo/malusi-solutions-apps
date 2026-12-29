import * as fc from "fast-check";
import { expect, it } from "vitest";
import { assertProductionReady, isPreviewMode, resolveContactMode } from "./deployment";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const names = [
  "SITE_PREVIEW_MODE",
  "NODE_ENV",
  "CONTACT_FORM_ENABLED",
  "SKIP_ENV_VALIDATION",
  "DATABASE_URL",
  "RESEND_API_KEY",
  "CONTACT_RECIPIENT_EMAIL",
  "CONTACT_FROM_EMAIL",
  "CONTACT_HASH_SECRET",
  "CRON_SECRET",
  "NEXT_PUBLIC_SITE_URL",
] as const;

const value = fc.option(
  fc.oneof(fc.string(), fc.constantFrom("1", "0", "development", "preview", "a@example.com")),
  { nil: undefined },
);
const environment: fc.Arbitrary<Record<string, string | undefined>> = fc.record(
  Object.fromEntries(names.map((name) => [name, value])),
);

it("no combination of variables puts production in preview mode", async () => {
  await fc.assert(
    fc.property(environment, (rest) => {
      const env = { ...rest, VERCEL_ENV: "production" };
      expect(isPreviewMode(env)).toBe(false);
      expect(resolveContactMode(env).kind).not.toBe("preview");
    }),
  );
});

it("a production build passes only with a usable site address and form configuration", async () => {
  await fc.assert(
    fc.property(environment, (rest) => {
      const env = { ...rest, VERCEL_ENV: "production" };
      let passed = true;
      try {
        assertProductionReady(env);
      } catch {
        passed = false;
      }
      if (passed) {
        expect(rest.NEXT_PUBLIC_SITE_URL).toMatch(/^\s*https:/i);
        expect(["live", "disabled"]).toContain(resolveContactMode(env).kind);
      }
    }),
  );
});
