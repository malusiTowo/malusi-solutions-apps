import type { MsoSiteEvents } from "@mso-site/core/analytics";
import { type AnalyticsClient, noopAnalytics } from "@repo/analytics";
import { env } from "~/env";

/**
 * Analytics load only after a visitor agrees, and only where a key is set. Until
 * then `analytics()` does nothing, and nothing is kept back to send later.
 */
export const analyticsAvailable = env.NEXT_PUBLIC_POSTHOG_KEY !== undefined;

export type AnalyticsChoice = "granted" | "denied";

const STORAGE_KEY = "analytics-choice";
const CHANGED = "analytics-choice-changed";

/** The visitor's answer, or `null` while they haven't given one. */
export const readChoice = (): AnalyticsChoice | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "granted" || stored === "denied" ? stored : null;
  } catch {
    // Storage is blocked, so an answer couldn't be remembered. Take it as a no.
    return "denied";
  }
};

/** Save an answer, or `null` to be asked again. */
export const saveChoice = (choice: AnalyticsChoice | null): void => {
  if (choice === null) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, choice);
  window.dispatchEvent(new Event(CHANGED));
};

export const onChoiceChange = (listener: () => void): (() => void) => {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
};

const silent = noopAnalytics<MsoSiteEvents>();
let client: AnalyticsClient<MsoSiteEvents> | undefined;
let active = false;

export const applyChoice = async (choice: AnalyticsChoice | null): Promise<void> => {
  active = choice === "granted";
  if (!active && client === undefined) return;
  const { initWebAnalytics, posthog } = await import("@repo/analytics/web");
  // The answer may have changed while the library loaded.
  if (!active) return posthog.opt_out_capturing();
  client ??= initWebAnalytics<MsoSiteEvents>({
    apiKey: env.NEXT_PUBLIC_POSTHOG_KEY ?? "",
    ...(env.NEXT_PUBLIC_POSTHOG_HOST === undefined ? {} : { host: env.NEXT_PUBLIC_POSTHOG_HOST }),
  });
  if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing();
};

export const analytics = (): AnalyticsClient<MsoSiteEvents> =>
  active && client !== undefined ? client : silent;
