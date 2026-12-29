"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import {
  analytics,
  analyticsAvailable,
  applyChoice,
  onChoiceChange,
  readChoice,
  saveChoice,
} from "~/lib/analytics";
import styles from "./analytics-consent.module.css";

/** Asks once, with both answers equally easy, and counts pages after a yes. */
export function AnalyticsConsent() {
  return analyticsAvailable ? <Question /> : null;
}

function Question() {
  const choice = useSyncExternalStore(onChoiceChange, readChoice, () => "denied" as const);
  const path = usePathname();

  useEffect(() => {
    applyChoice(choice)
      .then(() => analytics().capture("page_viewed", { path }))
      // A blocked download only means no count, which is no reason to bother anyone.
      .catch(() => {});
  }, [choice, path]);

  if (choice !== null) return null;
  return (
    <section className={styles.question} aria-label="Analytics">
      <p>
        May this site count which pages you open? A yes loads PostHog and stores an ID in this
        browser. Nothing loads otherwise.
      </p>
      <div>
        <button type="button" onClick={() => saveChoice("granted")}>
          Yes, count me
        </button>
        <button type="button" onClick={() => saveChoice("denied")}>
          No thanks
        </button>
      </div>
    </section>
  );
}

/** Footer entry that brings the question back. */
export function AnalyticsSettings() {
  if (!analyticsAvailable) return null;
  return (
    <li>
      <button type="button" onClick={() => saveChoice(null)}>
        Analytics choice
      </button>
    </li>
  );
}
