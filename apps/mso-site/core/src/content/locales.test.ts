import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  localeFromStored,
  normalizeSubmittedLocale,
  parseLocale,
} from "./locales";

describe("localeFromStored", () => {
  it("reads pre-migration null leads as English", () => {
    expect(localeFromStored(null)).toBe(DEFAULT_LOCALE);
    expect(localeFromStored(undefined)).toBe(DEFAULT_LOCALE);
  });

  it("keeps known stored locales", () => {
    expect(localeFromStored("zh")).toBe("zh");
    expect(localeFromStored("fr")).toBe("fr");
  });

  it("falls back for unexpected stored strings", () => {
    expect(localeFromStored("zh-TW")).toBe(DEFAULT_LOCALE);
    expect(localeFromStored("")).toBe(DEFAULT_LOCALE);
  });
});

describe("normalizeSubmittedLocale", () => {
  it.each([
    ["FR", DEFAULT_LOCALE],
    ["zh-TW", DEFAULT_LOCALE],
    ["zh-Hant", DEFAULT_LOCALE],
    ["../", DEFAULT_LOCALE],
    ["%2e%2e", DEFAULT_LOCALE],
    ["", DEFAULT_LOCALE],
    [null, DEFAULT_LOCALE],
    ["en", "en"],
    ["fr", "fr"],
  ] as const)("maps %j to %j", (input, expected) => {
    expect(normalizeSubmittedLocale(input)).toBe(expected);
  });
});

describe("parseLocale", () => {
  it("rejects mixed-case and encoded lookalikes", () => {
    expect(parseLocale("FR")).toBeUndefined();
    expect(parseLocale("%66%72")).toBeUndefined();
    expect(parseLocale("en ")).toBeUndefined();
  });
});
