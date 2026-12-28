import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, rename, rm, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { Data, Duration, Effect, Schedule } from "effect";

/**
 * Written into the store's lock file. Defined here, in the store's own I/O module, so
 * finding it in production output (`scripts/check-production-bundles.ts`) means the
 * store itself shipped.
 */
export const STORE_MARKER = "repo-annotate-store";

export class StoreIoError extends Data.TaggedError("StoreIoError")<{
  readonly operation: string;
  readonly path: string;
  readonly cause: unknown;
}> {
  override get message(): string {
    const code = errnoCode(this.cause);
    return `${this.operation} failed for ${basename(this.path)}${code ? ` (${code})` : ""}`;
  }
}

export class StoreBusyError extends Data.TaggedError("StoreBusyError")<{
  readonly message: string;
}> {}

export class UnsafePathError extends Data.TaggedError("UnsafePathError")<{
  readonly message: string;
}> {}

export const errnoCode = (cause: unknown): string | undefined =>
  typeof cause === "object" && cause !== null && "code" in cause && typeof cause.code === "string"
    ? cause.code
    : undefined;

const io = <A>(operation: string, path: string, run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: (cause) => new StoreIoError({ operation, path, cause }) });

/** Read a UTF-8 file, or `undefined` if it does not exist. Refuses files over `maxBytes`. */
export function readTextIfExists(
  path: string,
  maxBytes: number,
): Effect.Effect<string | undefined, StoreIoError> {
  return io("stat", path, () => stat(path)).pipe(
    Effect.flatMap((info) =>
      info.size > maxBytes
        ? Effect.fail(
            new StoreIoError({
              operation: "read",
              path,
              cause: new Error(`file is larger than ${maxBytes} bytes`),
            }),
          )
        : io("read", path, () => readFile(path, "utf8")),
    ),
    Effect.catchIf(
      (error) => errnoCode(error.cause) === "ENOENT",
      () => Effect.succeed(undefined),
    ),
  );
}

/**
 * Create `path` as a real directory (not a symlink), so a planted link cannot redirect
 * writes out of `.prototype/`.
 */
export function ensureRealDirectory(
  path: string,
): Effect.Effect<void, StoreIoError | UnsafePathError> {
  return io("mkdir", path, () => mkdir(path, { recursive: true })).pipe(
    Effect.zipRight(io("lstat", path, () => lstat(path))),
    Effect.flatMap((info) =>
      info.isSymbolicLink() || !info.isDirectory()
        ? Effect.fail(
            new UnsafePathError({ message: `${basename(path)} must be a real directory` }),
          )
        : Effect.void,
    ),
  );
}

/**
 * Write via a temp file in the same directory, fsync, then rename over the target. A
 * crash or restart mid-write leaves the old file intact plus a stray `.tmp`, never a
 * truncated target.
 */
export function writeFileAtomic(
  path: string,
  data: string | Uint8Array,
): Effect.Effect<void, StoreIoError> {
  const temp = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
  const write = Effect.acquireUseRelease(
    io("open", temp, () => open(temp, "wx", 0o644)),
    (handle) =>
      io("write", temp, () => handle.writeFile(data)).pipe(
        Effect.zipRight(io("fsync", temp, () => handle.sync())),
      ),
    (handle) => Effect.promise(() => handle.close().catch(() => undefined)),
  );
  return write.pipe(
    Effect.zipRight(io("rename", path, () => rename(temp, path))),
    Effect.tapError(() => Effect.promise(() => rm(temp, { force: true }).catch(() => undefined))),
  );
}

export function removeFile(path: string): Effect.Effect<void> {
  return Effect.promise(() => rm(path, { force: true }).catch(() => undefined));
}

export interface FileLockOptions {
  /** A lock older than this is assumed abandoned (crashed process) and broken. */
  readonly staleAfter?: Duration.DurationInput;
  /** How long to wait for a live lock before giving up with `StoreBusyError`. */
  readonly timeout?: Duration.DurationInput;
}

const acquireLock = (
  lockPath: string,
  staleAfter: Duration.Duration,
): Effect.Effect<void, StoreIoError | StoreBusyError> =>
  Effect.tryPromise({
    try: async () => {
      const handle = await open(lockPath, "wx", 0o644);
      try {
        await handle.writeFile(
          `${STORE_MARKER} pid=${process.pid} at=${new Date().toISOString()}\n`,
        );
      } finally {
        await handle.close();
      }
    },
    catch: (cause) => cause,
  }).pipe(
    Effect.catchAll((cause): Effect.Effect<void, StoreIoError | StoreBusyError> => {
      if (errnoCode(cause) !== "EEXIST") {
        return Effect.fail(new StoreIoError({ operation: "lock", path: lockPath, cause }));
      }
      return io("stat", lockPath, () => stat(lockPath)).pipe(
        Effect.flatMap((info) =>
          Date.now() - info.mtimeMs > Duration.toMillis(staleAfter)
            ? removeFile(lockPath)
            : Effect.void,
        ),
        Effect.catchAll(() => Effect.void),
        Effect.zipRight(Effect.fail(new StoreBusyError({ message: "annotations are locked" }))),
      );
    }),
  );

/**
 * Run `use` holding an advisory lock file (`O_CREAT | O_EXCL`). This serializes writers
 * across processes — two dev servers, or a tool that honours the same lock — on top of
 * the in-process semaphore in `store.ts`.
 */
export function withFileLock<A, E, R>(
  lockPath: string,
  use: Effect.Effect<A, E, R>,
  options: FileLockOptions = {},
): Effect.Effect<A, E | StoreIoError | StoreBusyError, R> {
  const staleAfter = Duration.decode(options.staleAfter ?? Duration.seconds(30));
  const timeout = Duration.decode(options.timeout ?? Duration.seconds(5));
  const acquire = acquireLock(lockPath, staleAfter).pipe(
    Effect.retry({
      while: (error) => error._tag === "StoreBusyError",
      schedule: Schedule.exponential(Duration.millis(10), 1.5).pipe(
        Schedule.either(Schedule.spaced(Duration.millis(100))),
        Schedule.upTo(timeout),
      ),
    }),
  );
  return Effect.acquireUseRelease(
    acquire,
    () => use,
    () => removeFile(lockPath),
  );
}
