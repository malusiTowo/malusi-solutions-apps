/**
 * `@repo/annotate/web` — the React DOM overlay. Apps should mount `AnnotateMount` from
 * `@repo/annotate/web/mount` instead of importing this directly: the mount is what keeps
 * the overlay out of production bundles.
 */
export { AnnotateOverlay, type AnnotateOverlayProps } from "./overlay";
export {
  buildSelector,
  captureElement,
  describeElement,
  escapeIdentifier,
  findSource,
  locateNote,
  OVERLAY_ATTRIBUTE,
  targetFromEvent,
} from "./dom";
