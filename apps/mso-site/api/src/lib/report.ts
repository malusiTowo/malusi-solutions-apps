import type { ReportAlert } from "@mso-site/core/contact/server";
import * as Sentry from "@sentry/nextjs";

/**
 * Where contact form alerts go: one structured log line, and one Sentry event per
 * kind and reason. An alert holds codes and a reference by design, so both are safe
 * to keep. The original error isn't sent, because it can quote what a visitor typed.
 */
export const reportAlert: ReportAlert = ({ kind, reason, reference, locale, frames }) => {
  console.error(
    JSON.stringify({ event: "contact_alert", kind, reason, reference, locale, frames }),
  );
  Sentry.captureEvent({
    level: "error",
    message: `Contact form: ${kind}`,
    fingerprint: ["contact-form", kind, reason ?? ""],
    tags: { alert: kind, reason, ...(locale ? { locale } : {}) },
    extra: { reference, frames, locale },
  });
};

/** A serverless instance can freeze once it has replied, so wait for queued events. */
export const flushReports = (): Promise<boolean> => Sentry.flush(2000);
