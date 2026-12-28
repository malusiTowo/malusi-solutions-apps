/**
 * `@repo/annotate` core — client-safe (no Node, DOM or React Native imports), so both
 * overlays and the server can share it. The overlays live at `./web` and `./native`,
 * the file-backed API at `./server`, and the dev transforms at `./babel` and `./next`.
 */
export {
  Annotation,
  AnnotationDraft,
  AnnotationId,
  AnnotationLimits,
  AnnotationListResponse,
  AnnotationQuery,
  AnnotationResponse,
  AnnotationStatus,
  AnnotationStatuses,
  AnnotationSurface,
  AnnotationSurfaces,
  AnnotationUpdate,
  AnnotationsFile,
  AnnotationsFileVersion,
  Author,
  BoundingBox,
  Comment,
  ErrorResponse,
  IsoTimestamp,
  Locator,
  ProductName,
  RepoRelativePath,
  Route,
  ScreenshotDataUrl,
  ScreenshotFormats,
  ScreenshotPath,
  SourceLocation,
  Viewport,
  isRepoRelativePath,
  requestBodyMaxBytes,
  screenshotDataUrlMaxLength,
  type AnnotationDraftInput,
  type AnnotationUpdateInput,
  type ScreenshotExtension,
  type ScreenshotMimeSubtype,
} from "./schema";
export { AnnotationValidationError, decodeStrict, encodeStrict } from "./decode";
export {
  AnnotationClientError,
  annotationsEndpoint,
  createAnnotationClient,
  type AnnotationClient,
  type AnnotationClientErrorReason,
  type AnnotationClientOptions,
} from "./client";
export {
  annotationStatusMachine,
  availableActions,
  canTransition,
  nextStatus,
  type AnnotationStatusAction,
} from "./status";
export {
  isDraftSubmittable,
  overlayMachine,
  type OverlayCapture,
  type OverlayContext,
  type OverlayEvent,
  type OverlayMachine,
  type OverlayNotice,
  type SaveNoteInput,
  type SaveNoteOutput,
} from "./machine";
export {
  hostnameFromHostHeader,
  isAllowedDevHost,
  isDevApiEnabled,
  isHostedDeployment,
  isSourceTaggingAllowed,
  parseDevHosts,
  type DevApiEnv,
} from "./gate";
export { formatSource, parseSourceAttribute } from "./source";
export { DEFAULT_ENDPOINT_PATH, OVERLAY_MARKER, SOURCE_ATTRIBUTE, STORE_MARKER } from "./markers";
