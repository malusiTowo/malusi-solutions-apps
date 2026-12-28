import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { directions, isDirection } from "~/directions/directions";
import { directionFonts } from "~/directions/fonts";
import { prototypesEnabled } from "~/lib/prototypes";

/** Only the listed directions and categories exist; any other path is a 404. */
export const dynamicParams = false;

export const generateStaticParams = () =>
  prototypesEnabled ? directions.map((direction) => ({ direction })) : [];

export default async function DirectionLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ direction: string }>;
}) {
  const { direction } = await params;
  if (!isDirection(direction)) notFound();
  return (
    <div data-direction={direction} className={directionFonts[direction]}>
      {children}
    </div>
  );
}
