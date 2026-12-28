import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { prototypesEnabled } from "~/lib/prototypes";

/**
 * The shell is imported only once the gate is open, so a production build renders no
 * trace of the switcher or the notes overlay.
 */
export default async function PrototypeLayout({ children }: { children: ReactNode }) {
  if (!prototypesEnabled) notFound();
  const { ReviewShell } = await import("~/review/review-shell");
  return <ReviewShell>{children}</ReviewShell>;
}
