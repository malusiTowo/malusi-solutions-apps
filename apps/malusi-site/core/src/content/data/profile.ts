import type { SiteContentSource } from "../schema";
import { toSupply } from "./placeholder";

export const profile: SiteContentSource["profile"] = {
  name: "Malusi Towo",
  headline: toSupply("Headline"),
  bio: toSupply("Short bio, two or three sentences"),
  socialLinks: [
    { label: toSupply("Social link 1") },
    { label: toSupply("Social link 2") },
    { label: toSupply("Contact email") },
  ],
};
