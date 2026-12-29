import { describe, expect, it } from "vitest";
import {
  assertProductionReady,
  type DeploymentEnv,
  isIndexable,
  isPreviewMode,
  resolveContactMode,
  usesLiveServices,
} from "./deployment";

const live = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SITE_URL: "https://malusi.example",
  DATABASE_URL: "postgresql://user:pass@db.example/site",
  RESEND_API_KEY: "re_live",
  CONTACT_RECIPIENT_EMAIL: "leads@malusi.example",
  CONTACT_FROM_EMAIL: "Malusi Solutions <website@malusi.example>",
  CONTACT_HASH_SECRET: "x".repeat(32),
  CRON_SECRET: "y".repeat(16),
} satisfies DeploymentEnv;

const required = [
  "DATABASE_URL",
  "RESEND_API_KEY",
  "CONTACT_RECIPIENT_EMAIL",
  "CONTACT_FROM_EMAIL",
  "CONTACT_HASH_SECRET",
  "CRON_SECRET",
] as const;

describe("preview mode", () => {
  it.each<[string, DeploymentEnv, boolean]>([
    ["a flagged Vercel preview", { SITE_PREVIEW_MODE: "1", VERCEL_ENV: "preview" }, true],
    ["a flagged dev server", { SITE_PREVIEW_MODE: "1", NODE_ENV: "development" }, true],
    ["an unflagged Vercel preview", { VERCEL_ENV: "preview" }, false],
    ["a loosely flagged preview", { SITE_PREVIEW_MODE: "true", VERCEL_ENV: "preview" }, false],
    ["flagged production", { SITE_PREVIEW_MODE: "1", VERCEL_ENV: "production" }, false],
    [
      "flagged production with a development NODE_ENV",
      { SITE_PREVIEW_MODE: "1", VERCEL_ENV: "production", NODE_ENV: "development" },
      false,
    ],
    [
      "a flagged production build off Vercel",
      { SITE_PREVIEW_MODE: "1", NODE_ENV: "production" },
      false,
    ],
    ["nothing but the flag", { SITE_PREVIEW_MODE: "1" }, false],
  ])("%s", (_, env, expected) => {
    expect(isPreviewMode(env)).toBe(expected);
    expect(resolveContactMode(env).kind === "preview").toBe(expected);
  });
});

describe("a Vercel preview with every live credential", () => {
  const preview = { ...live, VERCEL_ENV: "preview" };

  it.each([undefined, "", "0", "true", " 1"])("uses none of them when opted in with %j", (flag) => {
    const env = { ...preview, SITE_PREVIEW_LIVE_SERVICES: flag };
    expect(usesLiveServices(env)).toBe(false);
    expect(resolveContactMode(env)).toEqual({ kind: "disabled" });
  });

  it("uses them once opted in, and says what is missing", () => {
    const env = { ...preview, SITE_PREVIEW_LIVE_SERVICES: "1" };
    expect(usesLiveServices(env)).toBe(true);
    expect(resolveContactMode(env).kind).toBe("live");
    expect(resolveContactMode({ ...env, DATABASE_URL: "" })).toEqual({
      kind: "misconfigured",
      problems: ["DATABASE_URL"],
    });
  });

  it("stays a demo when both flags are set", () => {
    const env = { ...preview, SITE_PREVIEW_LIVE_SERVICES: "1", SITE_PREVIEW_MODE: "1" };
    expect(usesLiveServices(env)).toBe(false);
    expect(resolveContactMode(env)).toEqual({ kind: "preview" });
  });
});

describe("the production guard", () => {
  it("resolves complete configuration to the live form", () => {
    expect(resolveContactMode(live)).toEqual({
      kind: "live",
      config: {
        databaseUrl: live.DATABASE_URL,
        resendApiKey: "re_live",
        recipient: "leads@malusi.example",
        sender: "Malusi Solutions <website@malusi.example>",
        hashSecret: "x".repeat(32),
        sendConfirmation: false,
        turnstile: undefined,
      },
    });
    expect(() => assertProductionReady(live)).not.toThrow();
  });

  it.each(required)("fails the build and never falls back to a demo without %s", (name) => {
    for (const value of [undefined, "", "   "]) {
      const env = { ...live, SITE_PREVIEW_MODE: "1", [name]: value };
      expect(resolveContactMode(env)).toEqual({ kind: "misconfigured", problems: [name] });
      expect(() => assertProductionReady(env)).toThrow(name);
    }
  });

  it("fails the build when everything is missing, preview flag or not", () => {
    const env = { VERCEL_ENV: "production", SITE_PREVIEW_MODE: "1", SKIP_ENV_VALIDATION: "1" };
    expect(() => assertProductionReady(env)).toThrow(/NEXT_PUBLIC_SITE_URL.*DATABASE_URL/);
  });

  it("names variables without repeating their values", () => {
    const env = { ...live, DATABASE_URL: "mysql://user:hunter2@db/site" };
    expect(() => assertProductionReady(env)).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("hunter2") }),
    );
  });

  it.each([
    [{ CONTACT_RECIPIENT_EMAIL: "leads" }, "CONTACT_RECIPIENT_EMAIL"],
    [{ CONTACT_FROM_EMAIL: "Malusi <nope>" }, "CONTACT_FROM_EMAIL"],
    [{ CONTACT_HASH_SECRET: "short" }, "CONTACT_HASH_SECRET"],
    [{ NEXT_PUBLIC_SITE_URL: "http://malusi.example" }, "NEXT_PUBLIC_SITE_URL"],
    [{ TURNSTILE_SECRET_KEY: "only-one" }, "NEXT_PUBLIC_TURNSTILE_SITE_KEY"],
    [{ NEXT_PUBLIC_TURNSTILE_SITE_KEY: "only-one" }, "TURNSTILE_SECRET_KEY"],
  ])("refuses %j", (patch, name) => {
    expect(() => assertProductionReady({ ...live, ...patch })).toThrow(name);
  });

  it("lets the form be switched off, which leaves only the site's address required", () => {
    const off = { VERCEL_ENV: "production", CONTACT_FORM_ENABLED: "0" };
    expect(resolveContactMode(off)).toEqual({ kind: "disabled" });
    expect(() => assertProductionReady(off)).toThrow("NEXT_PUBLIC_SITE_URL");
    expect(() =>
      assertProductionReady({ ...off, NEXT_PUBLIC_SITE_URL: "https://malusi.example" }),
    ).not.toThrow();
  });

  it("asks nothing of a preview build", () => {
    expect(() =>
      assertProductionReady({ VERCEL_ENV: "preview", SITE_PREVIEW_MODE: "1" }),
    ).not.toThrow();
  });
});

it("lets only production into search indexes", () => {
  expect(isIndexable({ VERCEL_ENV: "production" })).toBe(true);
  for (const VERCEL_ENV of ["preview", "development", undefined]) {
    expect(isIndexable({ VERCEL_ENV })).toBe(false);
  }
});
