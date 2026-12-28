/**
 * `@repo/annotate/server` — the file-backed dev API. Node only; import it lazily from a
 * route behind a `process.env.NODE_ENV !== "production"` branch so production builds
 * never bundle it (see the product template's `api/dev/annotations/route.ts`).
 */
export {
  handleAnnotationsRequest,
  type AnnotationsHandlerEnv,
  type AnnotationsHandlerOptions,
} from "./http";
export {
  AnnotationNotFoundError,
  AnnotationStore,
  AnnotationStoreLive,
  InvalidTransitionError,
  makeAnnotationStore,
  serializeAnnotations,
  StoreCorruptedError,
  StoreFullError,
  type AnnotationStoreConfig,
  type AnnotationStoreService,
  type StoreError,
} from "./store";
export { STORE_MARKER, StoreBusyError, StoreIoError, UnsafePathError } from "./fs";
export {
  ANNOTATIONS_FILE_NAME,
  isInside,
  locateProductDir,
  PathEscapeError,
  ProductDirNotFoundError,
  PROTOTYPE_DIR_NAME,
  resolveInside,
  SCREENSHOTS_DIR_NAME,
} from "./paths";
export { decodeScreenshot, matchesSignature, ScreenshotRejectedError } from "./screenshot";
