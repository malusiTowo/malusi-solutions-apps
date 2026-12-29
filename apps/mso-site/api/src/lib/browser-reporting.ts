import { env } from "~/env";

/**
 * Error reporting in the browser. The SDK is a separate chunk, fetched only where a
 * DSN is set, so it never delays the page. Errors before it arrives are held for it.
 */
let sdk: Promise<{ captureException: (error: unknown) => unknown } | undefined> | undefined;

const load = async () => {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN;
  if (dsn === undefined) return undefined;
  const [Sentry, { scrubEvent }] = await Promise.all([import("@sentry/nextjs"), import("./scrub")]);
  Sentry.init({ dsn, beforeSend: scrubEvent });
  return Sentry;
};

const ready = () => (sdk ??= load().catch(() => undefined));

export const reportBrowserError = async (error: unknown): Promise<void> => {
  (await ready())?.captureException(error);
};

export const startBrowserReporting = (): void => {
  if (env.NEXT_PUBLIC_SENTRY_DSN === undefined) return;
  const early: unknown[] = [];
  const hold = (event: ErrorEvent | PromiseRejectionEvent) =>
    void early.push("reason" in event ? event.reason : event.error);
  window.addEventListener("error", hold);
  window.addEventListener("unhandledrejection", hold);
  void ready().then((loaded) => {
    window.removeEventListener("error", hold);
    window.removeEventListener("unhandledrejection", hold);
    for (const error of early) loaded?.captureException(error);
  });
};
