/**
 * Text written to fill the layout, which Malusi has not approved yet. Every place
 * that shows it carries the label. Set an entry to `null` once the text is approved.
 */
export const drafts: Readonly<Record<"services" | "process" | "legal", string | null>> = {
  services: "Draft service descriptions",
  process: "Draft process",
  legal: "Draft text, not legal advice",
};
