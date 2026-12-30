import { describe, expect, it } from "vitest";
import { localizedPath, stripLocalePrefix, switchLocalePath } from "./i18n";

describe("switchLocalePath", () => {
  it("keeps the page and query when switching locale", () => {
    expect(switchLocalePath("zh", "/es/services/mobile-apps", "?service=x")).toBe(
      "/zh/services/mobile-apps?service=x",
    );
    expect(switchLocalePath("en", "/fr/contact", "?service=web-apps")).toBe(
      "/contact?service=web-apps",
    );
  });

  it("never follows open-redirect style pathnames", () => {
    expect(switchLocalePath("fr", "//evil.example", "")).toBe("/fr");
    expect(switchLocalePath("fr", "/\\evil.example", "")).toBe("/fr");
    expect(switchLocalePath("es", "https://evil.example/phish", "")).toBe("/es");
    expect(switchLocalePath("zh", "/fr/services/mobile-apps", "")).toBe(
      "/zh/services/mobile-apps",
    );
  });

  it("normalises trailing slashes and empty segments without leaving the site", () => {
    expect(switchLocalePath("en", "/fr/services/", "")).toBe("/services");
    expect(localizedPath("fr", "/")).toBe("/fr");
    expect(stripLocalePrefix("/zh")).toBe("/");
  });
});
