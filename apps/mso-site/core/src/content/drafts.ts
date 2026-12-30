import type { Locale } from "./locales";

/**
 * Text written to fill the layout, which Malusi has not approved yet. Every place
 * that shows it carries the label. Set an entry to `null` once the text is approved.
 */
export const drafts: Readonly<
  Record<"services" | "process" | "legal", Readonly<Record<Locale, string>> | null>
> = {
  services: null,
  process: null,
  legal: {
    en: "Draft text, not legal advice",
    fr: "Texte provisoire, pas un avis juridique",
    es: "Texto provisional, no es asesoramiento jurídico",
    zh: "草稿文本，不构成法律意见",
  },
};
