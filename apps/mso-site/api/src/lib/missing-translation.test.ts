import {
  confirmationEmailCopy,
  logMissingTranslation,
  setMissingTranslationReporter,
  type Locale,
} from "@mso-site/core/content";
import * as Sentry from "@sentry/nextjs";
import { afterEach, expect, it, vi } from "vitest";
import { reportMissingTranslation } from "./missing-translation";

vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn() }));
afterEach(() => {
  setMissingTranslationReporter(logMissingTranslation);
  vi.restoreAllMocks();
});

it("warns with locale and key only, fingerprinted by both", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  reportMissingTranslation("fr", "hero.headline");

  expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({
    event: "missing_translation",
    locale: "fr",
    key: "hero.headline",
  });

  await vi.waitFor(() => {
    expect(Sentry.captureMessage).toHaveBeenCalledWith(
      "Missing translation: fr.hero.headline",
      expect.objectContaining({
        level: "warning",
        fingerprint: ["missing-translation", "fr", "hero.headline"],
        tags: { locale: "fr", translationKey: "hero.headline" },
      }),
    );
  });
});

it("sends a missing confirmation-email translation to Sentry with locale and key only", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  setMissingTranslationReporter(reportMissingTranslation);
  confirmationEmailCopy("de" as Locale);

  expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({
    event: "missing_translation",
    locale: "de",
    key: "confirmationEmail",
  });

  await vi.waitFor(() => {
    expect(Sentry.captureMessage).toHaveBeenCalledWith(
      "Missing translation: de.confirmationEmail",
      expect.objectContaining({
        level: "warning",
        fingerprint: ["missing-translation", "de", "confirmationEmail"],
        tags: { locale: "de", translationKey: "confirmationEmail" },
      }),
    );
  });
});
