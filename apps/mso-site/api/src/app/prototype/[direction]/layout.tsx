import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { views } from "~/directions/views";
import { env } from "~/env";
import { findDirection } from "~/prototype/directions";
import { prototypesEnabled } from "~/prototype/gate";
import { PrototypeBar } from "~/prototype/prototype-bar";

export const dynamic = "force-dynamic";

interface Props {
  readonly children: ReactNode;
  readonly params: Promise<{ direction: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const direction = findDirection((await params).direction);
  return {
    title: `Malusi Solutions — ${direction?.name ?? "not found"} (prototype)`,
    robots: { index: false, follow: false },
  };
}

export default async function DirectionLayout({ children, params }: Props) {
  const direction = findDirection((await params).direction);
  if (!prototypesEnabled(env) || direction === undefined) notFound();
  const { Shell } = views[direction.slug];
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Suspense>
        <PrototypeBar direction={direction.slug} />
      </Suspense>
      <Shell>{children}</Shell>
    </>
  );
}
