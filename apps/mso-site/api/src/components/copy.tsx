import { type Copy as CopyValue, drafts, uiFor } from "@mso-site/core/content";
import type { Locale } from "~/lib/i18n";
import styles from "./copy.module.css";

/** Finished copy as it is, or a marked gap that says what is missing. */
export function Copy({
  value,
  hint = false,
  locale,
}: {
  value: CopyValue;
  hint?: boolean;
  locale: Locale;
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
  locale,
}: {
  values: readonly CopyValue[];
  hint?: boolean;
  locale: Locale;
}) {
  return values.map((value, index) => (
    <p key={typeof value === "string" ? value : `${value.label}-${index}`}>
      <Copy value={value} hint={hint} locale={locale} />
    </p>
  ));
}

/** Labels text that is written but not approved. Gone once `drafts` says so. */
export function DraftNote({ of, locale }: { of: keyof typeof drafts; locale: Locale }) {
  const labels = drafts[of];
  if (labels === null) return null;
  const suffix = uiFor(locale).copy.draftSuffix;
  return (
    <p className={styles.draft}>
      [{labels[locale]} — {suffix}]
    </p>
  );
}
