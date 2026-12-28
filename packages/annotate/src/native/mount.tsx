import { lazy, Suspense } from "react";
import type { AnnotateNativeOverlayProps } from "./overlay";

// `__DEV__` is a build-time constant: Metro inlines it and constant-folds this branch
// before collecting dependencies, so release bundles never include the overlay.
const Overlay = __DEV__ ? lazy(() => import("./overlay")) : null;

export interface AnnotateNativeMountProps extends AnnotateNativeOverlayProps {
  /** Runtime opt-out (e.g. `EXPO_PUBLIC_ANNOTATE=0`). Cannot turn it on in a release build. */
  readonly enabled?: boolean;
}

/**
 * Mount as the **last child of the app's root view** in the root layout: the inspector
 * searches the overlay's siblings, so it must sit beside the app, not inside it.
 */
export function AnnotateNativeMount({ enabled = true, ...props }: AnnotateNativeMountProps) {
  if (Overlay === null || !enabled) return null;
  return (
    <Suspense fallback={null}>
      <Overlay {...props} />
    </Suspense>
  );
}
