import { describe, expect, it } from "vitest";
import { Locales, uiFor } from "./index";
import { copyText, placeholder, placeholderText } from "./placeholder";

describe("placeholder text", () => {
  it.each(Locales)("uses the %s suffix rather than a hard-coded English one", (locale) => {
    const value = placeholder("Email");
    const suffix = uiFor(locale).copy.placeholderSuffix;
    expect(placeholderText(value, locale)).toBe(`[Email — ${suffix}]`);
    expect(copyText(value, locale)).toBe(`[Email — ${suffix}]`);
    if (locale !== "en") {
      expect(placeholderText(value, locale)).not.toContain("to be supplied");
    }
  });
});
