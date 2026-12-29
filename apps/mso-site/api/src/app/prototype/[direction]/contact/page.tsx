import { findService } from "@mso-site/core/content";
import { notFound } from "next/navigation";
import { views } from "~/directions/views";
import { findDirection } from "~/prototype/directions";

export default async function DirectionContact({
  params,
  searchParams,
}: {
  params: Promise<{ direction: string }>;
  searchParams: Promise<{ service?: string | string[] }>;
}) {
  const direction = findDirection((await params).direction);
  if (direction === undefined) notFound();
  const { service: requested } = await searchParams;
  const service = findService(typeof requested === "string" ? requested : undefined);
  const { Contact } = views[direction.slug];
  return <Contact service={service?.slug} />;
}
