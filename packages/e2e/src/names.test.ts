import { describe, expect, it } from "vitest";
import {
  artifactBaseName,
  BASENAME_MAX,
  claimUniqueName,
  keyScreenFileName,
  slugify,
  videoFileName,
} from "./names";

describe("artifact names", () => {
  it("follows <app>-<flow>-<viewport> for videos and adds <name> for key screens", () => {
    expect(videoFileName({ app: "habitual", flow: "landing", viewport: "desktop" })).toBe(
      "habitual-landing-desktop.webm",
    );
    expect(
      keyScreenFileName({ app: "habitual", flow: "landing", viewport: "mobile", name: "hero" }),
    ).toBe("habitual-landing-mobile-hero.png");
  });

  it.each([
    ["Sign Up / Nav", "sign-up-nav"],
    ["../../etc/passwd", "etc-passwd"],
    ["Ünïcödé façade", "unicode-facade"],
    ["🚀 launch 🚀", "launch"],
    ["...", "untitled"],
    ["", "untitled"],
    ["C:\\Windows\\System32", "c-windows-system32"],
    ["a\u0000b", "a-b"],
  ])("slugifies %j to %j", (input, slug) => {
    expect(slugify(input)).toBe(slug);
  });

  it("caps long names without leaving a trailing hyphen", () => {
    const slug = slugify("word ".repeat(100));
    expect(slug.length).toBeLessThanOrEqual(48);
    expect(slug.endsWith("-")).toBe(false);
    const base = artifactBaseName({
      app: "a".repeat(99),
      flow: "b".repeat(99),
      viewport: "c".repeat(99),
      name: "d",
    });
    expect(base.length).toBeLessThanOrEqual(BASENAME_MAX);
  });

  // CodeQL flagged the old `/^-+|-+$/` trim as polynomial on long runs of "-".
  it("trims a huge run of hyphens in linear time", () => {
    const started = performance.now();
    expect(slugify(`${"-".repeat(200_000)}a${"-".repeat(200_000)}b`)).toBe("a-b");
    expect(slugify("-".repeat(200_000))).toBe("untitled");
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it("suffixes collisions numerically", () => {
    const taken = new Set<string>();
    expect(claimUniqueName("habitual-landing-desktop", ".webm", taken)).toBe(
      "habitual-landing-desktop.webm",
    );
    expect(claimUniqueName("habitual-landing-desktop", ".webm", taken)).toBe(
      "habitual-landing-desktop-2.webm",
    );
    expect(claimUniqueName("habitual-landing-desktop", ".webm", taken)).toBe(
      "habitual-landing-desktop-3.webm",
    );
    expect(claimUniqueName("habitual-landing-desktop", ".png", taken)).toBe(
      "habitual-landing-desktop.png",
    );
  });

  it.each(["webm", ".WEBM", "./x", ".we/bm", ""])("refuses extension %j", (ext) => {
    expect(() => claimUniqueName("x", ext, new Set())).toThrow();
  });
});
