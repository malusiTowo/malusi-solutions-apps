import type { Locale } from "../locales";
import { uiEn, type UiDictionary } from "./en";
import { uiEs } from "./es";
import { uiFr } from "./fr";
import { uiZh } from "./zh";

export type { UiDictionary } from "./en";
export { uiEn, uiFr, uiEs, uiZh };

const uiByLocale: Readonly<Record<Locale, UiDictionary>> = {
  en: uiEn,
  fr: uiFr,
  es: uiEs,
  zh: uiZh,
};

export const uiFor = (locale: Locale): UiDictionary => uiByLocale[locale];
