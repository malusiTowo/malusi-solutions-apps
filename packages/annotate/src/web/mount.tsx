"use client";

import { lazy, Suspense } from "react";
import type { AnnotateOverlayProps } from "./overlay";

// A build-time constant: bundlers fold it and drop the dynamic import, so production
// output never contains the overlay — only this empty component.
const Overlay = process.env.NODE_ENV !== "production" ? lazy(() => import("./overlay")) : null;

export type AnnotateMountProps = AnnotateOverlayProps;

/**
 * Drop into a root layout. Renders the annotation overlay in development and nothing at
 * all in production builds.
 */
export function AnnotateMount(props: AnnotateMountProps) {
  if (Overlay === null) return null;
  return (
    <Suspense fallback={null}>
      <Overlay {...props} />
    </Suspense>
  );
}
