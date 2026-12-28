import { Schema } from "effect";

/**
 * The annotation record and the payloads that create and update one.
 *
 * Every boundary decodes with `onExcessProperty: "error"` (see `decode.ts`), so an
 * unknown key — `__proto__` included — is a validation failure rather than something
 * silently carried into `annotations.json`.
 */

export const AnnotationSurfaces = ["web", "native"] as const;
export type AnnotationSurface = (typeof AnnotationSurfaces)[number];

export const AnnotationStatuses = ["open", "resolved", "dismissed"] as const;
export type AnnotationStatus = (typeof AnnotationStatuses)[number];

/** Screenshot encodings the API accepts, keyed by MIME subtype, with their file extension. */
export const ScreenshotFormats = { png: "png", jpeg: "jpg", webp: "webp" } as const;
export type ScreenshotMimeSubtype = keyof typeof ScreenshotFormats;
export type ScreenshotExtension = (typeof ScreenshotFormats)[ScreenshotMimeSubtype];

export const AnnotationLimits = {
  commentMaxLength: 4000,
  authorMaxLength: 120,
  routeMaxLength: 2048,
  selectorMaxLength: 2048,
  identifierMaxLength: 256,
  componentMaxLength: 512,
  textMaxLength: 200,
  sourceFileMaxLength: 512,
  /** Decoded screenshot bytes. */
  screenshotMaxBytes: 2 * 1024 * 1024,
  /** Keeps `annotations.json` (and the screenshots directory) from growing without bound. */
  maxAnnotations: 1000,
} as const;

/** Base64 inflates by 4/3; the header is at most `data:image/jpeg;base64,`. */
export const screenshotDataUrlMaxLength =
  Math.ceil(AnnotationLimits.screenshotMaxBytes / 3) * 4 + 32;

/** Largest request body the API reads: a full screenshot plus generous room for the rest. */
export const requestBodyMaxBytes = screenshotDataUrlMaxLength + 64 * 1024;

// oxlint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

const noControlCharacters = <S extends Schema.Schema.Any>(schema: S) =>
  schema.pipe(
    Schema.filter((value) => typeof value !== "string" || !CONTROL_CHARACTERS.test(value), {
      message: () => "must not contain control characters",
    }),
  );

const boundedString = (maxLength: number) =>
  noControlCharacters(Schema.String.pipe(Schema.minLength(1), Schema.maxLength(maxLength)));

export const ProductName = Schema.String.pipe(
  Schema.pattern(/^[a-z][a-z0-9-]*$/),
  Schema.maxLength(64),
).annotations({ identifier: "ProductName" });

export const AnnotationId = Schema.UUID.annotations({ identifier: "AnnotationId" });

/** A pathname as the router sees it: absolute, no scheme, host, or control characters. */
export const Route = noControlCharacters(
  Schema.String.pipe(
    Schema.maxLength(AnnotationLimits.routeMaxLength),
    Schema.pattern(/^\/(?!\/)/, { message: () => "must be an absolute pathname" }),
  ),
).annotations({ identifier: "Route" });

/** True for a forward-slash path that stays inside whatever it is resolved against. */
export function isRepoRelativePath(value: string): boolean {
  if (value.length === 0 || value.length > AnnotationLimits.sourceFileMaxLength) return false;
  if (value.startsWith("/") || value.includes("\\") || /^[a-zA-Z]:/.test(value)) return false;
  if (CONTROL_CHARACTERS.test(value)) return false;
  return value.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

export const RepoRelativePath = Schema.String.pipe(
  Schema.filter(isRepoRelativePath, {
    message: () => "must be a repo-relative path with no '..' segments",
  }),
).annotations({ identifier: "RepoRelativePath" });

export const SourceLocation = Schema.Struct({
  file: RepoRelativePath,
  line: Schema.Int.pipe(Schema.between(1, 1_000_000)),
  column: Schema.optional(Schema.Int.pipe(Schema.between(1, 100_000))),
}).annotations({ identifier: "SourceLocation" });
export type SourceLocation = typeof SourceLocation.Type;

const Coordinate = Schema.Number.pipe(Schema.finite(), Schema.between(-10_000_000, 10_000_000));
const Extent = Schema.Number.pipe(Schema.finite(), Schema.between(0, 10_000_000));

/** Page coordinates on web (viewport rect plus scroll); window coordinates on native. */
export const BoundingBox = Schema.Struct({
  x: Coordinate,
  y: Coordinate,
  width: Extent,
  height: Extent,
}).annotations({ identifier: "BoundingBox" });
export type BoundingBox = typeof BoundingBox.Type;

export const Viewport = Schema.Struct({
  width: Extent,
  height: Extent,
  scrollX: Schema.optional(Coordinate),
  scrollY: Schema.optional(Coordinate),
  pixelRatio: Schema.optional(Schema.Number.pipe(Schema.finite(), Schema.between(0.1, 16))),
}).annotations({ identifier: "Viewport" });
export type Viewport = typeof Viewport.Type;

/**
 * How to find the element again. Web fills `selector` and `testId` (`data-testid`);
 * native fills `testId`/`nativeId` (`testID`/`nativeID`) and the component path.
 */
export const Locator = Schema.Struct({
  selector: Schema.optional(boundedString(AnnotationLimits.selectorMaxLength)),
  testId: Schema.optional(boundedString(AnnotationLimits.identifierMaxLength)),
  nativeId: Schema.optional(boundedString(AnnotationLimits.identifierMaxLength)),
  component: Schema.optional(boundedString(AnnotationLimits.componentMaxLength)),
  text: Schema.optional(
    Schema.String.pipe(Schema.minLength(1), Schema.maxLength(AnnotationLimits.textMaxLength)),
  ),
})
  .pipe(
    Schema.filter(
      (locator) =>
        locator.selector !== undefined ||
        locator.testId !== undefined ||
        locator.nativeId !== undefined ||
        locator.component !== undefined,
      { message: () => "needs at least one of selector, testId, nativeId or component" },
    ),
  )
  .annotations({ identifier: "Locator" });
export type Locator = typeof Locator.Type;

/**
 * Free text. Trimmed, never empty, capped. Any script (emoji, RTL) is fine — the overlays
 * render it as text, never as HTML.
 */
export const Comment = Schema.Trim.pipe(
  Schema.minLength(1, { message: () => "comment must not be empty" }),
  Schema.maxLength(AnnotationLimits.commentMaxLength),
).annotations({ identifier: "Comment" });

export const Author = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(AnnotationLimits.authorMaxLength),
).annotations({ identifier: "Author" });

/** An ISO-8601 UTC timestamp exactly as `Date#toISOString` writes it. */
export const IsoTimestamp = Schema.String.pipe(
  Schema.filter(
    (value) => {
      const time = Date.parse(value);
      return Number.isFinite(time) && new Date(time).toISOString() === value;
    },
    { message: () => "must be an ISO-8601 UTC timestamp" },
  ),
).annotations({ identifier: "IsoTimestamp" });

/** Where a stored screenshot lives, relative to `.prototype/`. Named by the server only. */
export const ScreenshotPath = Schema.String.pipe(
  Schema.pattern(
    /^screenshots\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/,
  ),
).annotations({ identifier: "ScreenshotPath" });

/** An uploaded screenshot. Decoded and sniffed again server-side before it touches disk. */
export const ScreenshotDataUrl = Schema.String.pipe(
  Schema.maxLength(screenshotDataUrlMaxLength, {
    message: () => `screenshot exceeds ${AnnotationLimits.screenshotMaxBytes} bytes`,
  }),
  Schema.pattern(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, {
    message: () => "screenshot must be a base64 PNG, JPEG or WebP data URL",
  }),
).annotations({ identifier: "ScreenshotDataUrl" });

export const AnnotationSurface = Schema.Literal(...AnnotationSurfaces);
export const AnnotationStatus = Schema.Literal(...AnnotationStatuses);

export const Annotation = Schema.Struct({
  id: AnnotationId,
  product: ProductName,
  surface: AnnotationSurface,
  route: Route,
  locator: Locator,
  source: Schema.optional(SourceLocation),
  boundingBox: BoundingBox,
  viewport: Viewport,
  screenshot: Schema.optional(ScreenshotPath),
  comment: Comment,
  author: Schema.optional(Author),
  status: AnnotationStatus,
  createdAt: IsoTimestamp,
  updatedAt: IsoTimestamp,
}).annotations({ identifier: "Annotation" });
export type Annotation = typeof Annotation.Type;

/** POST body. The server assigns id, product, status and timestamps. */
export const AnnotationDraft = Schema.Struct({
  surface: AnnotationSurface,
  route: Route,
  locator: Locator,
  source: Schema.optional(SourceLocation),
  boundingBox: BoundingBox,
  viewport: Viewport,
  screenshot: Schema.optional(ScreenshotDataUrl),
  comment: Comment,
  author: Schema.optional(Author),
}).annotations({ identifier: "AnnotationDraft" });
export type AnnotationDraft = typeof AnnotationDraft.Type;
export type AnnotationDraftInput = typeof AnnotationDraft.Encoded;

/** PATCH body: change the status, the comment, or both. */
export const AnnotationUpdate = Schema.Struct({
  id: AnnotationId,
  status: Schema.optional(AnnotationStatus),
  comment: Schema.optional(Comment),
})
  .pipe(
    Schema.filter((update) => update.status !== undefined || update.comment !== undefined, {
      message: () => "provide a status, a comment, or both",
    }),
  )
  .annotations({ identifier: "AnnotationUpdate" });
export type AnnotationUpdate = typeof AnnotationUpdate.Type;
export type AnnotationUpdateInput = typeof AnnotationUpdate.Encoded;

/** GET filters, read from the query string. */
export const AnnotationQuery = Schema.Struct({
  status: Schema.optional(AnnotationStatus),
  surface: Schema.optional(AnnotationSurface),
  route: Schema.optional(Route),
}).annotations({ identifier: "AnnotationQuery" });
export type AnnotationQuery = typeof AnnotationQuery.Type;

export const AnnotationsFileVersion = 1;

/** The on-disk shape of `.prototype/annotations.json`. */
export const AnnotationsFile = Schema.Struct({
  version: Schema.Literal(AnnotationsFileVersion),
  annotations: Schema.Array(Annotation),
}).annotations({ identifier: "AnnotationsFile" });
export type AnnotationsFile = typeof AnnotationsFile.Type;

export const AnnotationListResponse = Schema.Struct({ annotations: Schema.Array(Annotation) });
export const AnnotationResponse = Schema.Struct({ annotation: Annotation });
export const ErrorResponse = Schema.Struct({
  error: Schema.Struct({
    code: Schema.String,
    message: Schema.String,
    issues: Schema.optional(Schema.Array(Schema.String)),
  }),
});
export type ErrorResponse = typeof ErrorResponse.Type;
