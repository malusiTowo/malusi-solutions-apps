import { randomUUID } from "node:crypto";
import { Context, Data, Effect, Layer } from "effect";
import { type AnnotationValidationError, decodeStrict, encodeStrict } from "../decode";
import {
  type Annotation,
  type AnnotationDraft,
  AnnotationLimits,
  type AnnotationQuery,
  AnnotationsFile,
  AnnotationsFileVersion,
  type AnnotationStatus,
  type AnnotationUpdate,
} from "../schema";
import { canTransition } from "../status";
import {
  ensureRealDirectory,
  removeFile,
  readTextIfExists,
  StoreBusyError,
  StoreIoError,
  UnsafePathError,
  withFileLock,
  writeFileAtomic,
} from "./fs";
import {
  ANNOTATIONS_FILE_NAME,
  PathEscapeError,
  resolveInside,
  SCREENSHOTS_DIR_NAME,
} from "./paths";
import { decodeScreenshot, ScreenshotRejectedError } from "./screenshot";

/** `annotations.json` exists but is not valid JSON or not a valid annotations file. */
export class StoreCorruptedError extends Data.TaggedError("StoreCorruptedError")<{
  readonly message: string;
}> {}

export class AnnotationNotFoundError extends Data.TaggedError("AnnotationNotFoundError")<{
  readonly id: string;
}> {
  override get message(): string {
    return `no annotation with id ${this.id}`;
  }
}

export class InvalidTransitionError extends Data.TaggedError("InvalidTransitionError")<{
  readonly from: AnnotationStatus;
  readonly to: AnnotationStatus;
}> {
  override get message(): string {
    return `cannot move a note from ${this.from} to ${this.to}`;
  }
}

export class StoreFullError extends Data.TaggedError("StoreFullError")<{
  readonly limit: number;
}> {
  override get message(): string {
    return `annotations.json already holds ${this.limit} notes; resolve or remove some first`;
  }
}

export type StoreError =
  | StoreIoError
  | StoreBusyError
  | StoreCorruptedError
  | UnsafePathError
  | PathEscapeError;

export interface AnnotationStoreConfig {
  /** Absolute path of `apps/<product>/.prototype`. */
  readonly prototypeDir: string;
  readonly product: string;
  readonly maxAnnotations?: number;
  readonly screenshotMaxBytes?: number;
  readonly now?: () => Date;
  readonly generateId?: () => string;
}

export interface AnnotationStoreService {
  readonly list: (query?: AnnotationQuery) => Effect.Effect<ReadonlyArray<Annotation>, StoreError>;
  readonly create: (
    draft: AnnotationDraft,
  ) => Effect.Effect<Annotation, StoreError | StoreFullError | ScreenshotRejectedError>;
  readonly update: (
    update: AnnotationUpdate,
  ) => Effect.Effect<Annotation, StoreError | AnnotationNotFoundError | InvalidTransitionError>;
}

export class AnnotationStore extends Context.Tag("@repo/annotate/AnnotationStore")<
  AnnotationStore,
  AnnotationStoreService
>() {}

/** `annotations.json` is human- and bot-edited, but never this big. */
const MAX_FILE_BYTES = 32 * 1024 * 1024;

const SEMAPHORES = Symbol.for("@repo/annotate/store-semaphores");

/**
 * One permit per store file, kept on `globalThis` so a hot reload of this module still
 * queues behind writes started by the previous copy.
 */
function semaphoreFor(path: string): Effect.Semaphore {
  const holder = globalThis as typeof globalThis & {
    [SEMAPHORES]?: Map<string, Effect.Semaphore>;
  };
  const registry = (holder[SEMAPHORES] ??= new Map());
  let semaphore = registry.get(path);
  if (!semaphore) {
    semaphore = Effect.unsafeMakeSemaphore(1);
    registry.set(path, semaphore);
  }
  return semaphore;
}

const byCreation = (a: Annotation, b: Annotation): number =>
  a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt.localeCompare(b.createdAt);

const sortedByCreation = (annotations: ReadonlyArray<Annotation>): Annotation[] => {
  const sorted = [...annotations];
  sorted.sort(byCreation);
  return sorted;
};

const matches = (query: AnnotationQuery | undefined) => (annotation: Annotation) =>
  (query?.status === undefined || annotation.status === query.status) &&
  (query?.surface === undefined || annotation.surface === query.surface) &&
  (query?.route === undefined || annotation.route === query.route);

const corrupted = (detail: string) =>
  new StoreCorruptedError({
    message: `annotations.json is not a valid annotations file (${detail}); fix or move it aside`,
  });

const decodeFile = decodeStrict(AnnotationsFile);
const encodeFile = encodeStrict(AnnotationsFile);

/** Serialize with stable ordering: notes by creation time, keys in schema order. */
export const serializeAnnotations = (
  annotations: ReadonlyArray<Annotation>,
): Effect.Effect<string, AnnotationValidationError> =>
  encodeFile({ version: AnnotationsFileVersion, annotations: sortedByCreation(annotations) }).pipe(
    Effect.map((encoded) => `${JSON.stringify(encoded, null, 2)}\n`),
  );

export function makeAnnotationStore(config: AnnotationStoreConfig): AnnotationStoreService {
  const now = config.now ?? (() => new Date());
  const generateId = config.generateId ?? randomUUID;
  const maxAnnotations = config.maxAnnotations ?? AnnotationLimits.maxAnnotations;
  const screenshotMaxBytes = config.screenshotMaxBytes ?? AnnotationLimits.screenshotMaxBytes;
  const root = config.prototypeDir;

  const filePath = resolveInside(root, ANNOTATIONS_FILE_NAME);
  const lockPath = resolveInside(root, `${ANNOTATIONS_FILE_NAME}.lock`);

  /** Read without the lock: writes land by rename, so a reader never sees half a file. */
  const read: Effect.Effect<ReadonlyArray<Annotation>, StoreError> = Effect.gen(function* () {
    const path = yield* filePath;
    const text = yield* readTextIfExists(path, MAX_FILE_BYTES);
    if (text === undefined || text.trim() === "") return [];
    const json = yield* Effect.try({
      try: (): unknown => JSON.parse(text),
      catch: () => corrupted("invalid JSON"),
    });
    const file = yield* decodeFile(json).pipe(Effect.mapError((error) => corrupted(error.message)));
    return file.annotations;
  });

  const write = (annotations: ReadonlyArray<Annotation>) =>
    Effect.gen(function* () {
      const path = yield* filePath;
      const text = yield* serializeAnnotations(annotations).pipe(
        Effect.mapError((error) => corrupted(error.message)),
      );
      yield* writeFileAtomic(path, text);
    });

  /** Read-modify-write under both the in-process semaphore and the cross-process lock. */
  const mutate = <A, E>(
    change: (annotations: ReadonlyArray<Annotation>) => Effect.Effect<A, E>,
  ): Effect.Effect<A, E | StoreError> =>
    Effect.gen(function* () {
      yield* ensureRealDirectory(root);
      const path = yield* filePath;
      const lock = yield* lockPath;
      return yield* semaphoreFor(path).withPermits(1)(
        withFileLock(lock, read.pipe(Effect.flatMap(change))),
      );
    });

  const saveScreenshot = (id: string, dataUrl: string) =>
    Effect.gen(function* () {
      const decoded = yield* decodeScreenshot(dataUrl, screenshotMaxBytes);
      const dir = yield* resolveInside(root, SCREENSHOTS_DIR_NAME);
      yield* ensureRealDirectory(root);
      yield* ensureRealDirectory(dir);
      const relativePath = `${SCREENSHOTS_DIR_NAME}/${id}.${decoded.extension}`;
      const target = yield* resolveInside(root, SCREENSHOTS_DIR_NAME, `${id}.${decoded.extension}`);
      yield* writeFileAtomic(target, decoded.bytes);
      return { relativePath, target };
    });

  return {
    list: (query) =>
      read.pipe(Effect.map((annotations) => sortedByCreation(annotations.filter(matches(query))))),

    create: (draft) =>
      Effect.gen(function* () {
        const id = generateId();
        const timestamp = now().toISOString();
        // Decode and size-check the screenshot before taking the lock.
        if (draft.screenshot !== undefined) {
          yield* decodeScreenshot(draft.screenshot, screenshotMaxBytes);
        }

        return yield* mutate((existing) =>
          Effect.gen(function* () {
            if (existing.length >= maxAnnotations) {
              return yield* new StoreFullError({ limit: maxAnnotations });
            }
            const screenshot =
              draft.screenshot === undefined
                ? undefined
                : yield* saveScreenshot(id, draft.screenshot);

            const annotation: Annotation = {
              id,
              product: config.product,
              surface: draft.surface,
              route: draft.route,
              locator: draft.locator,
              ...(draft.source === undefined ? {} : { source: draft.source }),
              boundingBox: draft.boundingBox,
              viewport: draft.viewport,
              ...(screenshot === undefined ? {} : { screenshot: screenshot.relativePath }),
              comment: draft.comment,
              ...(draft.author === undefined ? {} : { author: draft.author }),
              status: "open",
              createdAt: timestamp,
              updatedAt: timestamp,
            };

            yield* write([...existing, annotation]).pipe(
              Effect.tapError(() =>
                screenshot === undefined ? Effect.void : removeFile(screenshot.target),
              ),
            );
            return annotation;
          }),
        );
      }),

    update: (update) =>
      mutate((existing) =>
        Effect.gen(function* () {
          const current = existing.find((annotation) => annotation.id === update.id);
          if (current === undefined) {
            return yield* new AnnotationNotFoundError({ id: update.id });
          }
          if (update.status !== undefined && !canTransition(current.status, update.status)) {
            return yield* new InvalidTransitionError({ from: current.status, to: update.status });
          }
          const next: Annotation = {
            ...current,
            ...(update.status === undefined ? {} : { status: update.status }),
            ...(update.comment === undefined ? {} : { comment: update.comment }),
            updatedAt: now().toISOString(),
          };
          yield* write(
            existing.map((annotation) => (annotation.id === next.id ? next : annotation)),
          );
          return next;
        }),
      ),
  };
}

export const AnnotationStoreLive = (config: AnnotationStoreConfig): Layer.Layer<AnnotationStore> =>
  Layer.sync(AnnotationStore, () => makeAnnotationStore(config));
