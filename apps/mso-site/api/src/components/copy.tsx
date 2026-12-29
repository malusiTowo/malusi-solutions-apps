import { type Copy as CopyValue, drafts, placeholderText } from "@mso-site/core/content";
import styles from "./copy.module.css";

/** Finished copy as it is, or a marked gap that says what is missing. */
export function Copy({ value, hint = false }: { value: CopyValue; hint?: boolean }) {
  if (typeof value === "string") return value;
  return (
    <>
      <span className={styles.placeholder}>{placeholderText(value)}</span>
      {hint && value.hint !== undefined && <span className={styles.hint}>{value.hint}</span>}
    </>
  );
}

/** Labels text that is written but not approved. Gone once `drafts` says so. */
export function DraftNote({ of }: { of: keyof typeof drafts }) {
  const label = drafts[of];
  return label === null ? null : <p className={styles.draft}>[{label} — Malusi to confirm]</p>;
}
