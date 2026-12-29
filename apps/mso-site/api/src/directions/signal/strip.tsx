"use client";

import { DotBoard } from "./dot-board";
import type { Film } from "./films";
import { usePitch } from "./use-pitch";

/** A one-line board, for names. */
export function Strip({
  film,
  name,
  className,
}: {
  film: Film;
  name: string;
  className?: string | undefined;
}) {
  const pitch = usePitch(4, 6);
  return <DotBoard film={film} words={[name]} pitch={pitch} className={className} />;
}
