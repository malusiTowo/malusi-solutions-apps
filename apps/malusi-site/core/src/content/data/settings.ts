import type { SiteContentSource } from "../schema";
import { toSupply } from "./placeholder";

export const settings: SiteContentSource["settings"] = {
  // `.invalid` is reserved and never resolves; replace it with the chosen domain. Until
  // then a production build needs NEXT_PUBLIC_SITE_URL, which also overrides this.
  siteUrl: "https://domain-to-be-supplied.invalid",
  defaultSeo: { title: "Malusi Towo", description: toSupply("Site description") },
  theme: "crate",
};
