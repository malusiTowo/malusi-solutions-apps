import { type Copy as CopyValue, drafts, placeholderText, uiFor } from "@mso-site/core/content";
import type { Locale } from "~/lib/i18n";
import { DEFAULT_LOCALE } from "~/lib/i18n";
import styles from "./copy.module.css";

/** Finished copy as it is, or a marked gap that says what is missing. */
export function Copy({
  value,
  hint = false,
  locale = DEFAULT_LOCALE,
}: {
  value: CopyValue;
  hint?: boolean;
  locale?: Locale;
}) {
  if (typeof value === "string") return value;
  const suffix = uiFor(locale).copy.placeholderSuffix;
  return (
    <>
      <span className={styles.placeholder}>
        [{value.label} — {suffix}]
      </span>
      {hint && value.hint !== undefined && <span className={styles.hint}>{value.hint}</span>}
    </>
  );
}

/** One or more paragraphs of copy (text and/or placeholders). */
export function CopyBlocks({
  values,
  hint = false,
  locale = DEFAULT_LOCALE,
}: {
  values: readonly CopyValue[];
  hint?: boolean;
  locale?: Locale;
}) {
  return values.map((value, index) => (
    <p key={typeof value === "string" ? value : `${value.label}-${index}`}>
      <Copy value={value} hint={hint} locale={locale} />
    </p>
  ));
}

/** Labels text that is written but not approved. Gone once `drafts` says so. */
export function DraftNote({
  of,
  locale = DEFAULT_LOCALE,
}: {
  of: keyof typeof drafts;
  locale?: Locale;
}) {
  const label = drafts[of];
  if (label === null) return null;
  const suffix = uiFor(locale).copy.draftSuffix;
  return (
    <p className={styles.draft}>
      [{label} — {suffix}]
    </p>
  );
}

export { placeholderText };
