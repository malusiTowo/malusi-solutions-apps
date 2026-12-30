import { shareImage, shareImageSize } from "~/lib/share-image";
import { site } from "~/lib/site";

export const size = shareImageSize;
export const contentType = "image/png";
export const alt = site.settings.defaultSeo.title;

export default function OpengraphImage() {
  return shareImage(site.profile.name, "aperture");
}
