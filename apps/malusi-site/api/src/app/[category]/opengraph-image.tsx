import { findCategory } from "@malusi-site/core/content";
import { notFound } from "next/navigation";
import { shareImage, shareImageSize } from "~/lib/share-image";
import { site } from "~/lib/site";
import { iconFor } from "~/theme/crate";

// Said again because this is a route of its own, and Next needs the literal here.
export const dynamicParams = false;
export { generateStaticParams } from "./page";

export const size = shareImageSize;
export const contentType = "image/png";
export const alt = "A record sleeve with the category's title";

export default async function OpengraphImage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const category = findCategory(site, (await params).category);
  if (category === undefined) notFound();
  return shareImage(category.title, iconFor(category, site.categories.indexOf(category)));
}
