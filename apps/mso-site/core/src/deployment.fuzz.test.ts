import * as fc from "fast-check";
import { expect, it } from "vitest";
import {
  assertProductionReady,
  isPreviewMode,
  resolveContactMode,
  usesLiveServices,
} from "./deployment";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const names = [
  "SITE_PREVIEW_MODE",
  "SITE_PREVIEW_LIVE_SERVICES",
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

/** Complete, so that only the flags can keep the form from going live. */
const credentials = fc.record({
  DATABASE_URL: fc.constant("postgresql://user:pass@db.example/site"),
  RESEND_API_KEY: fc.stringMatching(/^re_\w+$/),
  CONTACT_RECIPIENT_EMAIL: fc.constant("leads@malusi.example"),
  CONTACT_FROM_EMAIL: fc.constant("website@malusi.example"),
  CONTACT_HASH_SECRET: fc.stringMatching(/^\w{32,40}$/),
  CRON_SECRET: fc.stringMatching(/^\w{16,24}$/),
});

it("a Vercel preview goes live on an exact opt-in and nothing else", async () => {
  await fc.assert(
    fc.property(credentials, value, value, value, (keys, optIn, demo, NODE_ENV) => {
      const env = {
        ...keys,
        NODE_ENV,
        VERCEL_ENV: "preview",
        SITE_PREVIEW_LIVE_SERVICES: optIn,
        SITE_PREVIEW_MODE: demo,
      };
      const expected = optIn === "1" && demo !== "1";
      expect(usesLiveServices(env)).toBe(expected);
      expect(resolveContactMode(env).kind === "live").toBe(expected);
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
