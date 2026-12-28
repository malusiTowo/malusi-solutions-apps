import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { directionInfo, isDirection } from "~/directions/directions";
import { directionViews } from "~/directions/views";
import { findCategory, getContent } from "~/lib/content";
import { prototypesEnabled } from "~/lib/prototypes";

type Props = { params: Promise<{ direction: string; category: string }> };

/** One page per category entry, for each direction the layout generates. */
export const generateStaticParams = () =>
  prototypesEnabled ? getContent().categories.map(({ slug }) => ({ category: slug })) : [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { direction, category: slug } = await params;
  const category = findCategory(slug);
  if (!category || !isDirection(direction)) return {};
  return {
    title: category.seo?.title ?? `${category.title} (${directionInfo[direction].label})`,
    description: category.seo?.description ?? category.description,
  };
}

export default async function DirectionCategory({ params }: Props) {
  const { direction, category: slug } = await params;
  const category = findCategory(slug);
  if (!category || !isDirection(direction)) notFound();
  const { Category } = directionViews[direction];
  return <Category content={getContent()} category={category} />;
}
