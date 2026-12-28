import { createHash, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { Data, Effect, Layer } from "effect";
import { type AnnotationValidationError, decodeStrict } from "../decode";
import { type DevApiEnv, isAllowedDevHost, isDevApiEnabled, parseDevHosts } from "../gate";
import {
  AnnotationDraft,
  AnnotationQuery,
  AnnotationUpdate,
  ProductName,
  requestBodyMaxBytes,
} from "../schema";
import { locateProductDir, type ProductDirNotFoundError, PROTOTYPE_DIR_NAME } from "./paths";
import type { ScreenshotRejectedError } from "./screenshot";
import {
  type AnnotationNotFoundError,
  AnnotationStore,
  type AnnotationStoreConfig,
  AnnotationStoreLive,
  type InvalidTransitionError,
  type StoreError,
  type StoreFullError,
} from "./store";

export interface AnnotationsHandlerEnv extends DevApiEnv {
  /** When set, every request must carry it in `x-annotate-token` (for LAN devices). */
  readonly ANNOTATE_DEV_TOKEN?: string | undefined;
  /** Extra comma-separated hostnames to accept besides loopback and private addresses. */
  readonly ANNOTATE_DEV_HOSTS?: string | undefined;
}

export interface AnnotationsHandlerOptions {
  /** The product slug (`apps/<product>`), recorded on every note. */
  readonly product: string;
  readonly env: AnnotationsHandlerEnv;
  /** Defaults to `apps/<product>/.prototype`, located from `cwd`. */
  readonly prototypeDir?: string;
  readonly cwd?: string;
  readonly maxBodyBytes?: number;
  readonly store?: Partial<
    Pick<AnnotationStoreConfig, "maxAnnotations" | "screenshotMaxBytes" | "now" | "generateId">
  >;
}

/** A request refused before it reaches the store. */
class Rejection extends Data.TaggedError("Rejection")<{
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly headers?: Record<string, string>;
}> {}

const baseHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
} as const;

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { ...baseHeaders, ...headers } });

const errorResponse = (
  status: number,
  code: string,
  message: string,
  extra: { issues?: ReadonlyArray<string>; headers?: Record<string, string> } = {},
): Response =>
  json(
    status,
    { error: { code, message, ...(extra.issues ? { issues: extra.issues } : {}) } },
    extra.headers,
  );

/** Indistinguishable from a route that does not exist. */
const notFound = (): Response =>
  new Response("Not Found", { status: 404, headers: { "cache-control": "no-store" } });

const digest = (value: string): Buffer => createHash("sha256").update(value, "utf8").digest();

const tokensMatch = (expected: string, provided: string | null): boolean =>
  provided !== null && timingSafeEqual(digest(expected), digest(provided));

/**
 * Refuse anything that did not come from this machine or the LAN: a Host header that
 * names somewhere else (DNS rebinding), a browser Origin that is not this server
 * (cross-site requests), or a missing/wrong token when one is configured.
 */
const authorize = (request: Request, env: AnnotationsHandlerEnv): Effect.Effect<void, Rejection> =>
  Effect.suspend(() => {
    const host = request.headers.get("host");
    if (!isAllowedDevHost(host, parseDevHosts(env.ANNOTATE_DEV_HOSTS))) {
      return Effect.fail(
        new Rejection({ status: 403, code: "forbidden_host", message: "host not allowed" }),
      );
    }
    const origin = request.headers.get("origin");
    if (origin !== null) {
      let originHost: string | undefined;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = undefined;
      }
      if (originHost === undefined || originHost.toLowerCase() !== host?.toLowerCase()) {
        return Effect.fail(
          new Rejection({ status: 403, code: "forbidden_origin", message: "cross-origin request" }),
        );
      }
    }
    const token = env.ANNOTATE_DEV_TOKEN;
    if (token && !tokensMatch(token, request.headers.get("x-annotate-token"))) {
      return Effect.fail(
        new Rejection({ status: 401, code: "unauthorized", message: "missing or invalid token" }),
      );
    }
    return Effect.void;
  });

const tooLarge = (limit: number) =>
  new Rejection({ status: 413, code: "payload_too_large", message: `body exceeds ${limit} bytes` });

/** Read at most `limit` bytes, whatever Content-Length claims. */
const readBody = (request: Request, limit: number): Effect.Effect<string, Rejection> =>
  Effect.gen(function* () {
    const contentType = request.headers.get("content-type") ?? "";
    if (!/^application\/json\s*(;|$)/i.test(contentType)) {
      return yield* new Rejection({
        status: 415,
        code: "unsupported_media_type",
        message: "send application/json",
      });
    }
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > limit) return yield* tooLarge(limit);

    const body = request.body;
    if (body === null) return "";
    const bytes = yield* Effect.tryPromise({
      try: async () => {
        const reader = body.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > limit) {
            await reader.cancel();
            return undefined;
          }
          chunks.push(value);
        }
        const merged = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        return merged;
      },
      catch: () =>
        new Rejection({ status: 400, code: "invalid_body", message: "could not read body" }),
    });
    if (bytes === undefined) return yield* tooLarge(limit);
    return yield* Effect.try({
      try: () => new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      catch: () =>
        new Rejection({ status: 400, code: "invalid_body", message: "body is not valid UTF-8" }),
    });
  });

const parseJson = (text: string): Effect.Effect<unknown, Rejection> =>
  Effect.try({
    try: (): unknown => JSON.parse(text),
    catch: () => new Rejection({ status: 400, code: "invalid_json", message: "body is not JSON" }),
  });

const QUERY_KEYS = new Set(["status", "surface", "route"]);

const parseQuery = (
  url: URL,
): Effect.Effect<AnnotationQuery, Rejection | AnnotationValidationError> =>
  Effect.gen(function* () {
    const query: Record<string, string> = {};
    for (const [key, value] of url.searchParams) {
      if (!QUERY_KEYS.has(key) || key in query) {
        return yield* new Rejection({
          status: 400,
          code: "invalid_query",
          message: `unexpected or repeated query parameter: ${key}`,
        });
      }
      query[key] = value;
    }
    return yield* decodeStrict(AnnotationQuery)(query);
  });

const route = (
  request: Request,
  maxBodyBytes: number,
): Effect.Effect<Response, HandlerError, AnnotationStore> =>
  Effect.gen(function* () {
    const store = yield* AnnotationStore;
    switch (request.method) {
      case "GET": {
        const query = yield* parseQuery(new URL(request.url));
        return json(200, { annotations: yield* store.list(query) });
      }
      case "POST": {
        const body = yield* readBody(request, maxBodyBytes).pipe(Effect.flatMap(parseJson));
        const draft = yield* decodeStrict(AnnotationDraft)(body);
        return json(201, { annotation: yield* store.create(draft) });
      }
      case "PATCH": {
        const body = yield* readBody(request, maxBodyBytes).pipe(Effect.flatMap(parseJson));
        const update = yield* decodeStrict(AnnotationUpdate)(body);
        return json(200, { annotation: yield* store.update(update) });
      }
      default:
        return yield* new Rejection({
          status: 405,
          code: "method_not_allowed",
          message: `${request.method} is not supported`,
          headers: { allow: "GET, POST, PATCH" },
        });
    }
  });

type HandlerError =
  | Rejection
  | AnnotationValidationError
  | ScreenshotRejectedError
  | AnnotationNotFoundError
  | InvalidTransitionError
  | StoreFullError
  | StoreError
  | ProductDirNotFoundError;

const toResponse = (error: HandlerError): Response => {
  switch (error._tag) {
    case "Rejection":
      return errorResponse(
        error.status,
        error.code,
        error.message,
        error.headers ? { headers: error.headers } : {},
      );
    case "AnnotationValidationError":
      return errorResponse(400, "invalid_request", error.message, { issues: error.issues });
    case "ScreenshotRejectedError":
      return errorResponse(400, "invalid_screenshot", error.message);
    case "AnnotationNotFoundError":
      return errorResponse(404, "not_found", error.message);
    case "InvalidTransitionError":
      return errorResponse(409, "invalid_transition", error.message);
    case "StoreFullError":
      return errorResponse(507, "store_full", error.message);
    case "StoreBusyError":
      return errorResponse(503, "busy", error.message, { headers: { "retry-after": "1" } });
    case "StoreCorruptedError":
      return errorResponse(500, "store_corrupted", error.message);
    case "StoreIoError":
      return errorResponse(500, "io_error", error.message);
    case "UnsafePathError":
    case "PathEscapeError":
      return errorResponse(500, "unsafe_path", error.message);
    case "ProductDirNotFoundError":
      return errorResponse(500, "misconfigured", error.message);
  }
};

const toDefectResponse = (defect: unknown): Response => {
  console.error("[annotate] unexpected failure", defect);
  return errorResponse(500, "internal", "unexpected error");
};

/**
 * Serve `GET` (list, filterable by status/surface/route), `POST` (create) and `PATCH`
 * (status/comment) for `/api/dev/annotations`.
 *
 * The very first check is the production gate: outside a dev environment, or on Vercel,
 * this answers 404 before reading the request or touching the filesystem.
 */
export async function handleAnnotationsRequest(
  request: Request,
  options: AnnotationsHandlerOptions,
): Promise<Response> {
  if (!isDevApiEnabled(options.env)) return notFound();

  const program = Effect.gen(function* () {
    yield* authorize(request, options.env);
    const product = yield* decodeStrict(ProductName)(options.product);
    const prototypeDir =
      options.prototypeDir ??
      join(yield* locateProductDir(product, options.cwd ?? process.cwd()), PROTOTYPE_DIR_NAME);
    const layer = AnnotationStoreLive({ ...options.store, prototypeDir, product });
    return yield* route(request, options.maxBodyBytes ?? requestBodyMaxBytes).pipe(
      Effect.provide(layer satisfies Layer.Layer<AnnotationStore>),
    );
  });

  return Effect.runPromise(
    program.pipe(
      Effect.catchAll((error) => Effect.succeed(toResponse(error))),
      Effect.catchAllDefect((defect) => Effect.succeed(toDefectResponse(defect))),
    ),
  );
}
