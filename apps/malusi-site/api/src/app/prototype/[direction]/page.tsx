import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { directionInfo, isDirection } from "~/directions/directions";
import { directionViews } from "~/directions/views";
import { getContent } from "~/lib/content";

type Props = { params: Promise<{ direction: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { direction } = await params;
  return isDirection(direction) ? { title: directionInfo[direction].name } : {};
}

export default async function DirectionHome({ params }: Props) {
  const { direction } = await params;
  if (!isDirection(direction)) notFound();
  const { Home } = directionViews[direction];
  return <Home content={getContent()} />;
}
