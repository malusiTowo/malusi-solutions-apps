import { afterEach, expect, it, vi } from "vitest";
import { confirmationEmailCopy } from "./confirmation-email";
import type { Locale } from "./locales";
import { logMissingTranslation, setMissingTranslationReporter } from "./missing-translation";

afterEach(() => {
  setMissingTranslationReporter(logMissingTranslation);
});

it("reports a missing confirmation-email locale through the shared reporter", () => {
  const reported: { locale: string; key: string }[] = [];
  setMissingTranslationReporter((locale, key) => {
    reported.push({ locale, key });
  });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  expect(confirmationEmailCopy("de" as Locale).subject).toBe(confirmationEmailCopy("en").subject);
  expect(reported).toEqual([{ locale: "de", key: "confirmationEmail" }]);
  expect(warn).not.toHaveBeenCalled();
});
