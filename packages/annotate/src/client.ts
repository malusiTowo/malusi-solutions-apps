import { Data, Duration, Effect, Either, Schema } from "effect";
import { decodeStrict, encodeStrict } from "./decode";
import {
  type Annotation,
  AnnotationDraft,
  type AnnotationDraftInput,
  AnnotationListResponse,
  type AnnotationQuery,
  AnnotationResponse,
  AnnotationUpdate,
  type AnnotationUpdateInput,
  ErrorResponse,
} from "./schema";

export type AnnotationClientErrorReason =
  /** The request never got an answer: server down, wrong LAN address, timeout. */
  | "unreachable"
  /** The payload failed validation before it was sent. */
  | "invalid_request"
  /** The server answered with an error status. */
  | "rejected"
  /** The server answered 2xx with something that is not an annotation payload. */
  | "invalid_response";

export class AnnotationClientError extends Data.TaggedError("AnnotationClientError")<{
  readonly reason: AnnotationClientErrorReason;
  readonly message: string;
  readonly status?: number;
  readonly code?: string;
}> {}

export interface AnnotationClientOptions {
  /** Absolute or same-origin URL of `/api/dev/annotations`. */
  readonly endpoint: string;
  /** Sent as `x-annotate-token` when the server sets `ANNOTATE_DEV_TOKEN`. */
  readonly token?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly timeout?: Duration.DurationInput;
}

export interface AnnotationClient {
  readonly endpoint: string;
  list(query?: AnnotationQuery): Effect.Effect<ReadonlyArray<Annotation>, AnnotationClientError>;
  create(draft: AnnotationDraftInput): Effect.Effect<Annotation, AnnotationClientError>;
  update(update: AnnotationUpdateInput): Effect.Effect<Annotation, AnnotationClientError>;
}

const decodeErrorBody = Schema.decodeUnknownEither(ErrorResponse);

function queryString(query: AnnotationQuery | undefined): string {
  const params = new URLSearchParams();
  if (query?.status) params.set("status", query.status);
  if (query?.surface) params.set("surface", query.surface);
  if (query?.route) params.set("route", query.route);
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}

/** Talks to the local dev annotations API. Every method is an Effect that never throws. */
export function createAnnotationClient(options: AnnotationClientOptions): AnnotationClient {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  const timeout = options.timeout ?? Duration.seconds(15);
  const endpoint = options.endpoint;

  const request = <A, I>(
    method: "GET" | "POST" | "PATCH",
    url: string,
    body: unknown,
    responseSchema: Schema.Schema<A, I, never>,
  ): Effect.Effect<A, AnnotationClientError> =>
    Effect.gen(function* () {
      const headers: Record<string, string> = { accept: "application/json" };
      if (body !== undefined) headers["content-type"] = "application/json";
      if (options.token) headers["x-annotate-token"] = options.token;

      const response = yield* Effect.tryPromise({
        try: (signal) =>
          fetchImpl(url, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            signal,
          }),
        catch: (cause) =>
          new AnnotationClientError({
            reason: "unreachable",
            message: `Could not reach ${url}: ${cause instanceof Error ? cause.message : String(cause)}`,
          }),
      }).pipe(
        Effect.timeoutFail({
          duration: timeout,
          onTimeout: () =>
            new AnnotationClientError({
              reason: "unreachable",
              message: `Timed out waiting for ${url}`,
            }),
        }),
      );

      const payload: unknown = yield* Effect.tryPromise({
        try: () => response.json() as Promise<unknown>,
        catch: () => undefined,
      }).pipe(Effect.orElseSucceed(() => undefined));

      if (!response.ok) {
        const parsed = decodeErrorBody(payload);
        return yield* new AnnotationClientError({
          reason: "rejected",
          status: response.status,
          ...(Either.isRight(parsed)
            ? { code: parsed.right.error.code, message: parsed.right.error.message }
            : { message: `The annotations API answered ${response.status}` }),
        });
      }

      return yield* decodeStrict(responseSchema)(payload).pipe(
        Effect.mapError(
          (error) =>
            new AnnotationClientError({
              reason: "invalid_response",
              status: response.status,
              message: `Unexpected response from ${url}: ${error.message}`,
            }),
        ),
      );
    });

  const invalidRequest = (message: string) =>
    new AnnotationClientError({ reason: "invalid_request", message });

  return {
    endpoint,
    list: (query) =>
      request("GET", `${endpoint}${queryString(query)}`, undefined, AnnotationListResponse).pipe(
        Effect.map((body) => body.annotations),
      ),
    create: (draft) =>
      decodeStrict(AnnotationDraft)(draft).pipe(
        Effect.flatMap(encodeStrict(AnnotationDraft)),
        Effect.mapError((error) => invalidRequest(error.message)),
        Effect.flatMap((body) => request("POST", endpoint, body, AnnotationResponse)),
        Effect.map((body) => body.annotation),
      ),
    update: (update) =>
      decodeStrict(AnnotationUpdate)(update).pipe(
        Effect.flatMap(encodeStrict(AnnotationUpdate)),
        Effect.mapError((error) => invalidRequest(error.message)),
        Effect.flatMap((body) => request("PATCH", endpoint, body, AnnotationResponse)),
        Effect.map((body) => body.annotation),
      ),
  };
}

/** Join an API origin (e.g. `EXPO_PUBLIC_API_URL`) and the dev route. */
export function annotationsEndpoint(baseUrl: string, path = "/api/dev/annotations"): string {
  // A linear scan rather than /\/+$/, which backtracks polynomially on runs of "/".
  let end = baseUrl.length;
  while (end > 0 && baseUrl.charCodeAt(end - 1) === 0x2f) end--;
  return `${baseUrl.slice(0, end)}${path}`;
}
