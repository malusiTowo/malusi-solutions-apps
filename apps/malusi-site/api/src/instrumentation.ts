import * as Sentry from "@sentry/nextjs";
import { env } from "~/env";
import { scrubEvent } from "~/lib/scrub";

export function register(): void {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    enabled: !!env.SENTRY_DSN,
    environment: env.VERCEL_ENV || "local",
    beforeSend: scrubEvent,
  });
}

/** Next logs a failed request itself; this also sends it to Sentry. */
export const onRequestError = Sentry.captureRequestError;
