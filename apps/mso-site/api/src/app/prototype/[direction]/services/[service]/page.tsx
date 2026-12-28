import { findService } from "@mso-site/core/content";
import { notFound } from "next/navigation";
import { views } from "~/directions/views";
import { findDirection } from "~/prototype/directions";

export default async function DirectionService({
  params,
}: {
  params: Promise<{ direction: string; service: string }>;
}) {
  const { direction: directionSlug, service: serviceSlug } = await params;
  const direction = findDirection(directionSlug);
  const service = findService(serviceSlug);
  if (direction === undefined || service === undefined) notFound();
  const { ServicePage } = views[direction.slug];
  return <ServicePage service={service} />;
}
