import { captureException, init } from "@sentry/nextjs";
import { env } from "~/env";
import { scrubEvent } from "./scrub";

/** Kept apart so that the browser downloads Sentry only once this file is asked for. */
export const startSentry = (dsn: string) => {
  init({
    dsn,
    environment: env.NEXT_PUBLIC_VERCEL_ENV || "local",
    beforeSend: scrubEvent,
    // Sessions would tell Sentry about every visit, broken or not.
    integrations: (defaults) => defaults.filter(({ name }) => name !== "BrowserSession"),
  });
  return { captureException };
};
