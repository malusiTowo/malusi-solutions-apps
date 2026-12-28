import type { SiteContentSource } from "../schema";
import { placeholderImage, toSupply } from "./placeholder";

export const profile: SiteContentSource["profile"] = {
  name: "Malusi Towo",
  headline: toSupply("Headline"),
  bio: toSupply("Short bio, two or three sentences"),
  avatar: placeholderImage("portrait", "4:5"),
  socialLinks: [
    { label: toSupply("Social link 1") },
    { label: toSupply("Social link 2") },
    { label: toSupply("Contact email") },
  ],
};

export const settings: SiteContentSource["settings"] = {
  // `.invalid` is reserved and never resolves; replace it with the chosen domain.
  siteUrl: "https://domain-to-be-supplied.invalid",
  defaultSeo: { title: "Malusi Towo", description: toSupply("Site description") },
};
