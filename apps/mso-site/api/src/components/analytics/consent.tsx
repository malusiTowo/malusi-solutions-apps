"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import type { Locale } from "~/lib/i18n";
import { localizedPath } from "~/lib/i18n";
import { analytics, applyChoice, onChoiceChange, readChoice, saveChoice } from "~/lib/analytics";
import styles from "./consent.module.css";

/** Asks once, with both answers equally easy, and reports clicks on calls to action. */
export function AnalyticsConsent({
  locale,
  labels,
}: {
  locale: Locale;
  labels: {
    bannerLabel: string;
    prompt: string;
    granted: string;
    denied: string;
    privacy: string;
  };
}) {
  const choice = useSyncExternalStore(onChoiceChange, readChoice, () => "denied" as const);

  useEffect(() => {
    // A failed download only means no analytics, which is no reason to bother anyone.
    applyChoice(choice).catch(() => {});
  }, [choice]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest("[data-cta]") : null;
      const placement = target?.getAttribute("data-cta");
      if (placement) analytics().capture("cta_clicked", { placement, locale });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [locale]);

  if (choice !== null) return null;
  return (
    <section className={styles.banner} aria-label={labels.bannerLabel}>
      <p>
        {labels.prompt} <Link href={localizedPath(locale, "/privacy")}>{labels.privacy}</Link>.
      </p>
      <div>
        <button type="button" onClick={() => saveChoice("granted")}>
          {labels.granted}
        </button>
        <button type="button" onClick={() => saveChoice("denied")}>
          {labels.denied}
        </button>
      </div>
    </section>
  );
}

/** Footer entry that brings the question back. */
export function AnalyticsSettings({ label }: { label: string }) {
  return (
    <li>
      <button type="button" onClick={() => saveChoice(null)}>
        {label}
      </button>
    </li>
  );
}
