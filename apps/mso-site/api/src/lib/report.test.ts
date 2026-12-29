import * as Sentry from "@sentry/nextjs";
import { afterEach, expect, it, vi } from "vitest";
import { reportAlert } from "./report";

vi.mock("@sentry/nextjs", () => ({ captureEvent: vi.fn(), flush: vi.fn() }));
afterEach(() => vi.restoreAllMocks());

it("logs an alert and sends it to Sentry, grouped by what went wrong", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  reportAlert({ kind: "email_failed", reason: "timeout", reference: "lead-1" });

  expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toEqual({
    event: "contact_alert",
    kind: "email_failed",
    reason: "timeout",
    reference: "lead-1",
  });
  expect(Sentry.captureEvent).toHaveBeenCalledWith(
    expect.objectContaining({
      message: "Contact form: email_failed",
      fingerprint: ["contact-form", "email_failed", "timeout"],
    }),
  );
});
