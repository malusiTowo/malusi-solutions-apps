/**
 * `@repo/annotate/native` — the Expo / React Native overlay. Apps should mount
 * `AnnotateNativeMount` from `@repo/annotate/native/mount`, which keeps the overlay out
 * of release bundles.
 */
export { AnnotateNativeOverlay, type AnnotateNativeOverlayProps } from "./overlay";
export { inspectAtPoint, type InspectResult, type NativeHit } from "./inspector";
export {
  componentName,
  describeFiberChain,
  findHostFiber,
  type FiberDescription,
  type FiberLike,
} from "./fiber";
