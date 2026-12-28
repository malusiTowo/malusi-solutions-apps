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

export const placeholder = (label: string, hint?: string): Placeholder =>
  hint === undefined ? { kind: "placeholder", label } : { kind: "placeholder", label, hint };

export const placeholderText = (value: Placeholder): string => `[${value.label} — to be supplied]`;
