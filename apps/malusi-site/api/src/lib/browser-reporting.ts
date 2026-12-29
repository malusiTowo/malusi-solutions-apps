import { env } from "~/env";

/**
 * Error reporting in the browser. The SDK is a separate chunk, fetched only where a DSN
 * is set, so it never delays the page. Errors before it arrives are held for it.
 */
type Reporter = { readonly captureException: (error: unknown) => unknown };

const load = async (dsn: string): Promise<Reporter> => {
  const [Sentry, { scrubEvent }] = await Promise.all([import("@sentry/nextjs"), import("./scrub")]);
  Sentry.init({
    dsn,
    environment: env.NEXT_PUBLIC_VERCEL_ENV || "local",
    beforeSend: scrubEvent,
  });
  return Sentry;
};

let reporter: Promise<Reporter | undefined> | undefined;

const ready = (): Promise<Reporter | undefined> => {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN;
  // A blocked download leaves the error in the console, where the browser put it.
  reporter ??= dsn ? load(dsn).catch(() => undefined) : Promise.resolve(undefined);
  return reporter;
};

export const reportBrowserError = async (error: unknown): Promise<void> => {
  (await ready())?.captureException(error);
};

export const startBrowserReporting = (): void => {
  if (!env.NEXT_PUBLIC_SENTRY_DSN) return;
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
