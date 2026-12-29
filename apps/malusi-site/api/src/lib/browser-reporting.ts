import { env } from "~/env";

/**
 * Error reporting in the browser. Sentry is a separate download, fetched only where a DSN
 * is set and once the page has loaded, so it never delays anyone. An error before then is
 * held for it.
 */
type Reporter = { readonly captureException: (error: unknown) => unknown };

let reporter: Promise<Reporter | undefined> | undefined;

const ready = (): Promise<Reporter | undefined> => {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN;
  reporter ??= dsn
    ? import("./sentry-browser")
        .then(({ startSentry }) => startSentry(dsn))
        // A blocked download leaves the error in the console, where the browser put it.
        .catch(() => undefined)
    : Promise.resolve(undefined);
  return reporter;
};

export const reportBrowserError = async (error: unknown): Promise<void> => {
  (await ready())?.captureException(error);
};

const pageLoaded = (): Promise<unknown> =>
  document.readyState === "complete"
    ? Promise.resolve()
    : new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));

export const startBrowserReporting = async (): Promise<void> => {
  if (!env.NEXT_PUBLIC_SENTRY_DSN) return;
  const early: unknown[] = [];
  const hold = (event: ErrorEvent | PromiseRejectionEvent) =>
    void early.push("reason" in event ? event.reason : event.error);
  window.addEventListener("error", hold);
  window.addEventListener("unhandledrejection", hold);

  await pageLoaded();
  const loaded = await ready();
  window.removeEventListener("error", hold);
  window.removeEventListener("unhandledrejection", hold);
  for (const error of early) loaded?.captureException(error);
};
