import { notFound } from "next/navigation";
import { views } from "~/directions/views";
import { findDirection } from "~/prototype/directions";

export default async function DirectionHome({
  params,
}: {
  params: Promise<{ direction: string }>;
}) {
  const direction = findDirection((await params).direction);
  if (direction === undefined) notFound();
  const { Home } = views[direction.slug];
  return <Home />;
}
