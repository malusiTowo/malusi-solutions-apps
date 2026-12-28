import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  hostnameFromHostHeader,
  isAllowedDevHost,
  isDevApiEnabled,
  isSourceTaggingAllowed,
  parseDevHosts,
} from "./gate";

describe("isDevApiEnabled (fails closed)", () => {
  it("is on under next dev", () => {
    expect(isDevApiEnabled({ NODE_ENV: "development" })).toBe(true);
  });

  it("is off in production, whatever the flag says", () => {
    expect(isDevApiEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(isDevApiEnabled({ NODE_ENV: "production", ANNOTATE_DEV_API: "1" })).toBe(false);
  });

  it("is off on Vercel, whatever NODE_ENV or the flag says", () => {
    for (const NODE_ENV of ["development", "test", "production", undefined]) {
      expect(isDevApiEnabled({ NODE_ENV, VERCEL: "1", ANNOTATE_DEV_API: "1" })).toBe(false);
      expect(isDevApiEnabled({ NODE_ENV, VERCEL_ENV: "preview", ANNOTATE_DEV_API: "1" })).toBe(
        false,
      );
    }
  });

  it("is off when NODE_ENV is missing, even with the flag", () => {
    expect(isDevApiEnabled({})).toBe(false);
    expect(isDevApiEnabled({ NODE_ENV: "", ANNOTATE_DEV_API: "1" })).toBe(false);
  });

  it("needs the explicit flag under other environments", () => {
    expect(isDevApiEnabled({ NODE_ENV: "test" })).toBe(false);
    expect(isDevApiEnabled({ NODE_ENV: "test", ANNOTATE_DEV_API: "1" })).toBe(true);
    expect(isDevApiEnabled({ NODE_ENV: "test", ANNOTATE_DEV_API: "true" })).toBe(false);
  });

  it("can be switched off in development", () => {
    expect(isDevApiEnabled({ NODE_ENV: "development", ANNOTATE_DEV_API: "0" })).toBe(false);
  });

  it("is never on for any flag value in production or on Vercel (fuzz)", () => {
    fc.assert(
      fc.property(fc.option(fc.string()), fc.option(fc.string()), (flag, nodeEnv) => {
        const env = { ANNOTATE_DEV_API: flag ?? undefined, NODE_ENV: nodeEnv ?? undefined };
        expect(isDevApiEnabled({ ...env, NODE_ENV: "production" })).toBe(false);
        expect(isDevApiEnabled({ ...env, VERCEL: "1" })).toBe(false);
      }),
    );
  });
});

describe("isSourceTaggingAllowed", () => {
  it("refuses production and Vercel", () => {
    expect(isSourceTaggingAllowed({ NODE_ENV: "development" })).toBe(true);
    expect(isSourceTaggingAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(isSourceTaggingAllowed({ NODE_ENV: "development", VERCEL: "1" })).toBe(false);
  });
});

describe("isAllowedDevHost", () => {
  it("accepts loopback, *.localhost, mDNS and private addresses", () => {
    for (const host of [
      "localhost:3000",
      "LOCALHOST",
      "app.localhost:3001",
      "127.0.0.1:3000",
      "127.8.9.10",
      "[::1]:3000",
      "10.0.0.5:3000",
      "172.16.0.1",
      "172.31.255.255:3000",
      "192.168.1.20:3000",
      "169.254.10.10",
      "[fd12:3456::1]:3000",
      "[fe80::1]",
      "macbook.local:3000",
    ]) {
      expect(isAllowedDevHost(host), host).toBe(true);
    }
  });

  it("refuses public hosts — the DNS rebinding case", () => {
    for (const host of [
      "evil.example",
      "evil.example:3000",
      "localhost.evil.example",
      "127.0.0.1.nip.io",
      "8.8.8.8",
      "172.32.0.1",
      "192.169.1.1",
      "999.1.1.1",
      "[2001:db8::1]",
      ".local",
      "",
      "localhost:3000:3000",
      "[::1",
      "local host",
    ]) {
      expect(isAllowedDevHost(host), host).toBe(false);
    }
    expect(isAllowedDevHost(null)).toBe(false);
    expect(isAllowedDevHost(undefined)).toBe(false);
  });

  it("accepts configured extra hosts exactly", () => {
    const extra = parseDevHosts(" Dev-Box.lan , other.lan ,, ");
    expect(extra).toEqual(["dev-box.lan", "other.lan"]);
    expect(isAllowedDevHost("dev-box.lan:3000", extra)).toBe(true);
    expect(isAllowedDevHost("sub.dev-box.lan", extra)).toBe(false);
  });

  it("never throws, and only accepts what it can parse (fuzz)", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (header) => {
        const allowed = isAllowedDevHost(header);
        if (allowed) expect(hostnameFromHostHeader(header)).toBeDefined();
      }),
    );
  });
});
