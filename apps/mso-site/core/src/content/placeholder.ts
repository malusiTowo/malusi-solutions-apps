import { DEFAULT_LOCALE, type Locale } from "./locales";
import { uiFor } from "./ui";

/**
 * Content Malusi has not supplied yet.
 *
 * Modelled as data rather than as bracketed strings so a page cannot render one
 * without going through the component that marks it as a placeholder.
 */
export interface Placeholder {
  readonly kind: "placeholder";
  /** What is missing, e.g. "Client name". */
  readonly label: string;
  /** What the finished copy should cover. Guidance for Malusi, never a claim. */
  readonly hint?: string;
}

/** Real copy, or a labelled gap. Replacing `placeholder(…)` with a string is all it takes. */
export type Copy = string | Placeholder;

export const placeholder = (label: string, hint?: string): Placeholder =>
  hint === undefined ? { kind: "placeholder", label } : { kind: "placeholder", label, hint };

export const placeholderText = (value: Placeholder, locale: Locale = DEFAULT_LOCALE): string =>
  `[${value.label} — ${uiFor(locale).copy.placeholderSuffix}]`;

export const copyText = (value: Copy, locale: Locale = DEFAULT_LOCALE): string =>
  typeof value === "string" ? value : placeholderText(value, locale);
