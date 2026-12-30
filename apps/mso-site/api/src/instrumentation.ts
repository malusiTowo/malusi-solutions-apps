import * as Sentry from "@sentry/nextjs";
import { env } from "~/env";
import { scrubEvent } from "~/lib/scrub";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    enabled: env.SENTRY_DSN !== undefined,
    environment: env.VERCEL_ENV ?? "local",
    beforeSend: scrubEvent,
  });
  // Said once at startup, because a form that never opens gets no submissions to fail.
  const [{ contactMode }, { reportAlert }] = await Promise.all([
    import("~/lib/contact"),
    import("~/lib/report"),
  ]);
  if (contactMode.kind === "misconfigured") {
    reportAlert({ kind: "misconfigured", reason: contactMode.problems.join(", ") });
  }
  const [{ setMissingTranslationReporter }, { reportMissingTranslation }] = await Promise.all([
    import("@mso-site/core/content"),
    import("~/lib/missing-translation"),
  ]);
  setMissingTranslationReporter(reportMissingTranslation);
}

export const onRequestError = Sentry.captureRequestError;
