"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import {
  analytics,
  analyticsAvailable,
  applyChoice,
  onChoiceChange,
  readChoice,
  saveChoice,
} from "~/lib/analytics";
import styles from "./consent.module.css";

/** Asks once, with both answers equally easy, and reports clicks on calls to action. */
export function AnalyticsConsent() {
  return analyticsAvailable ? <ConsentBanner /> : null;
}

function ConsentBanner() {
  const choice = useSyncExternalStore(onChoiceChange, readChoice, () => "denied" as const);

  useEffect(() => {
    // A failed download only means no analytics, which is no reason to bother anyone.
    applyChoice(choice).catch(() => {});
  }, [choice]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest("[data-cta]") : null;
      const placement = target?.getAttribute("data-cta");
      if (placement) analytics().capture("cta_clicked", { placement });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (choice !== null) return null;
  return (
    <section className={styles.banner} aria-label="Analytics">
      <p>
        May we count visits and clicks, to see which pages help? Nothing you type is recorded. See
        the <Link href="/privacy">privacy policy</Link>.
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
