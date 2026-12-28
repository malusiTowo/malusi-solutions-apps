import { createHash } from "node:crypto";
import { Cause, Data, Duration, Effect, Either, Exit } from "effect";
import { type ClaimHandle, truncateError, WebhookLedger } from "./ledger";

/**
 * One webhook route, end to end: check configuration, read the raw body once,
 * verify the signature (and its freshness), parse, claim the event in the
 * ledger, run the handler, settle the claim, respond.
 *
 * The status codes decide whether the provider retries, so they are fixed here
 * rather than per route:
 *
 * | outcome                                   | status |
 * | ----------------------------------------- | ------ |
 * | not configured                            | 501    |
 * | signature headers missing, unreadable body | 400    |
 * | body over the size limit                  | 413    |
 * | invalid or stale signature                | 401    |
 * | verified, but a shape we do not model     | 200 `{ ignored: true }`   |
 * | already processed                         | 200 `{ duplicate: true }` |
 * | another delivery is processing it         | 409    |
 * | processed                                 | 200    |
 * | handler or ledger failure                 | 500    |
 *
 * **In-flight policy.** A duplicate that arrives while the first delivery still
 * holds its claim gets a 409, not a 200: the first delivery may yet fail, and a
 * 200 would tell the provider to stop retrying an event nobody finished. The
 * claim carries a lease (see `DEFAULT_LEASE_SECONDS`), so a delivery whose
 * instance died is taken over by a later retry instead of blocking forever.
 *
 * Everything up to the claim runs outside the product runtime, so an unsigned
 * request is rejected without building a layer or touching the database.
 */

export type WebhookRejection =
  | "missing_headers"
  | "unreadable_body"
  | "too_large"
  | "invalid_signature"
  | "stale";

export type SignatureFailure = Extract<WebhookRejection, "invalid_signature" | "stale">;

export interface WebhookVerifyInput {
  /** The exact bytes received, decoded as UTF-8. */
  readonly rawBody: string;
  readonly headers: Headers;
  /** The configured signing secret, already trimmed and non-empty. */
  readonly secret: string;
  readonly now: Date;
}

/**
 * What a provider contributes: how to recognise, verify and decode its
 * deliveries. Adapters for Stripe, Sent and Clerk live under `./adapters`.
 *
 * `V` is whatever verification learned (the signed headers, the signature
 * timestamp); `E` is the decoded event handed to the product's handler.
 */
export interface WebhookAdapter<V, E> {
  /** Ledger namespace, e.g. `"stripe"`. Never reused across providers. */
  readonly provider: string;
  /** False → 400 before the body is read. */
  readonly hasSignatureHeaders: (headers: Headers) => boolean;
  readonly verify: (input: WebhookVerifyInput) => Either.Either<V, SignatureFailure>;
  /** `Left(reason)` for anything not modelled: acknowledged with 200, never retried. */
  readonly parse: (input: { readonly rawBody: string; readonly verified: V }) => Either.Either<
    E,
    string
  >;
  /** The provider's stable id for this event, identical across redeliveries. */
  readonly eventId: (event: E, verified: V) => string | null | undefined;
  readonly eventType: (event: E, verified: V) => string;
  readonly maxBodyBytes?: number;
}

export interface WebhookEventContext {
  readonly provider: string;
  readonly eventId: string;
  readonly eventType: string;
  /** 1 for the first claim; higher when a failed or abandoned delivery is retried. */
  readonly attempt: number;
}

/** The slice of a `ManagedRuntime` the route needs. A product passes its app runtime. */
export interface WebhookRuntime<R> {
  readonly runPromiseExit: <A, E>(
    effect: Effect.Effect<A, E, R | WebhookLedger>,
  ) => Promise<Exit.Exit<A, unknown>>;
}

export interface DefineWebhookOptions<V, E, R> extends WebhookAdapter<V, E> {
  /** The signing secret. Missing or blank → 501. */
  readonly secret: string | undefined;
  /**
   * Further configuration the handler cannot work without (an API key it calls
   * back with). False → 501, like a missing secret.
   */
  readonly enabled?: boolean;
  /**
   * Apply the event. Must be idempotent: the ledger stops a *processed* event
   * from running again, but a handler that crashed after its side effects and
   * before the claim was settled is retried.
   */
  readonly handle: (event: E, context: WebhookEventContext) => Effect.Effect<unknown, unknown, R>;
  readonly runtime: WebhookRuntime<R>;
  /** A handler still running after this fails, so the provider retries. */
  readonly handlerTimeout?: Duration.DurationInput;
  readonly now?: () => Date;
  /** Replaces the default console logging. Receives no body and no signature. */
  readonly onOutcome?: (outcome: WebhookOutcome) => void;
}

export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
export const DEFAULT_HANDLER_TIMEOUT = Duration.seconds(25);
/** Ledger keys are bounded so a hostile id cannot bloat the unique index. */
export const MAX_EVENT_ID_LENGTH = 255;
export const MAX_EVENT_TYPE_LENGTH = 255;

export type FailureStage = "claim" | "handler" | "settle";

export type WebhookOutcome =
  | { readonly _tag: "NotConfigured"; readonly provider: string }
  | { readonly _tag: "Rejected"; readonly provider: string; readonly reason: WebhookRejection }
  | {
      readonly _tag: "Ignored";
      readonly provider: string;
      readonly eventId: string | null;
      readonly reason: string;
    }
  | {
      readonly _tag: "Duplicate";
      readonly provider: string;
      readonly eventId: string;
      readonly eventType: string;
    }
  | {
      readonly _tag: "InFlight";
      readonly provider: string;
      readonly eventId: string;
      readonly eventType: string;
    }
  | {
      readonly _tag: "Processed";
      readonly provider: string;
      readonly eventId: string;
      readonly eventType: string;
      readonly attempt: number;
    }
  | {
      readonly _tag: "Failed";
      readonly provider: string;
      readonly eventId: string;
      readonly eventType: string;
      readonly stage: FailureStage;
      readonly cause: Cause.Cause<unknown>;
    };

export class WebhookHandlerTimeout extends Data.TaggedError("WebhookHandlerTimeout")<{
  readonly after: string;
}> {}

const declaredTooLarge = (headers: Headers, max: number): boolean => {
  const declared = Number(headers.get("content-length") ?? "0");
  return Number.isFinite(declared) && declared > max;
};

const sha256 = (body: string): string => createHash("sha256").update(body, "utf8").digest("hex");

/**
 * Adapters are pure functions, but they run on attacker-controlled input. Any
 * throw is treated as the failure it guards — an unverifiable signature, an
 * unparseable body — so a bug in an adapter can never turn into a 500 retry
 * loop, and never into an accepted event.
 */
const attempt = <A>(f: () => A, onThrow: (cause: unknown) => A): A => {
  try {
    return f();
  } catch (cause) {
    return onThrow(cause);
  }
};

/** A short, PII-free summary of why a handler failed, for `last_error`. */
export const summarizeCause = (cause: Cause.Cause<unknown>): string => {
  const failure = Cause.squash(cause);
  if (typeof failure === "object" && failure !== null) {
    const tag = "_tag" in failure && typeof failure._tag === "string" ? failure._tag : undefined;
    const message = failure instanceof Error ? failure.message : undefined;
    const reason =
      "reason" in failure && typeof failure.reason === "string" ? failure.reason : undefined;
    const parts = [tag ?? (failure instanceof Error ? failure.name : "Error"), reason, message];
    return truncateError(parts.filter((part) => part !== undefined && part !== "").join(": "));
  }
  return truncateError(typeof failure === "string" ? failure : "handler failed");
};

/** Run the pipeline and report what happened. `defineWebhook` turns this into a `Response`. */
export const receiveWebhook = async <V, E, R>(
  request: Request,
  options: DefineWebhookOptions<V, E, R>,
): Promise<WebhookOutcome> => {
  const { provider } = options;
  const secret = options.secret?.trim();
  if (!secret || options.enabled === false) return { _tag: "NotConfigured", provider };

  const rejected = (reason: WebhookRejection): WebhookOutcome => ({
    _tag: "Rejected",
    provider,
    reason,
  });

  if (
    !attempt(
      () => options.hasSignatureHeaders(request.headers),
      () => false,
    )
  ) {
    return rejected("missing_headers");
  }

  const maxBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  if (declaredTooLarge(request.headers, maxBytes)) return rejected("too_large");

  // The signature covers the exact bytes, and a body can be read only once.
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return rejected("unreadable_body");
  }
  if (Buffer.byteLength(rawBody, "utf8") > maxBytes) return rejected("too_large");

  const now = options.now?.() ?? new Date();
  const verified = attempt(
    () => options.verify({ rawBody, headers: request.headers, secret, now }),
    (): Either.Either<V, SignatureFailure> => Either.left("invalid_signature"),
  );
  if (Either.isLeft(verified)) return rejected(verified.left);

  const parsed = attempt(
    () => options.parse({ rawBody, verified: verified.right }),
    (): Either.Either<E, string> => Either.left("parse_error"),
  );
  if (Either.isLeft(parsed)) {
    return { _tag: "Ignored", provider, eventId: null, reason: parsed.left };
  }
  const event = parsed.right;

  const eventId = attempt(
    () => options.eventId(event, verified.right),
    () => null,
  );
  if (typeof eventId !== "string" || eventId === "" || eventId.length > MAX_EVENT_ID_LENGTH) {
    // Without a stable id there is nothing to deduplicate on, and processing it
    // blind would make every redelivery a fresh side effect.
    return { _tag: "Ignored", provider, eventId: null, reason: "missing_event_id" };
  }
  const eventType = attempt(
    () => options.eventType(event, verified.right),
    () => "unknown",
  ).slice(0, MAX_EVENT_TYPE_LENGTH);

  const program = processEvent(options, event, {
    provider,
    eventId,
    eventType,
    payloadHash: sha256(rawBody),
  });

  let exit: Exit.Exit<WebhookOutcome, unknown>;
  try {
    exit = await options.runtime.runPromiseExit(program);
  } catch (cause) {
    exit = Exit.die(cause);
  }
  // `processEvent` never fails, so a failed exit is the runtime itself: a layer that
  // could not be built, or a defect before the claim. Either way nothing ran.
  return Exit.isSuccess(exit)
    ? exit.value
    : { _tag: "Failed", provider, eventId, eventType, stage: "claim", cause: exit.cause };
};

const processEvent = <V, E, R>(
  options: DefineWebhookOptions<V, E, R>,
  event: E,
  meta: {
    readonly provider: string;
    readonly eventId: string;
    readonly eventType: string;
    readonly payloadHash: string;
  },
): Effect.Effect<WebhookOutcome, never, R | WebhookLedger> =>
  Effect.gen(function* () {
    const { provider, eventId, eventType } = meta;
    const failed = (stage: FailureStage, cause: Cause.Cause<unknown>): WebhookOutcome => ({
      _tag: "Failed",
      provider,
      eventId,
      eventType,
      stage,
      cause,
    });

    const ledger = yield* WebhookLedger;
    const claimed = yield* Effect.exit(ledger.claim(meta));
    if (Exit.isFailure(claimed)) return failed("claim", claimed.cause);

    const claim = claimed.value;
    if (claim._tag === "AlreadyProcessed") {
      return { _tag: "Duplicate", provider, eventId, eventType } as const;
    }
    if (claim._tag === "InFlight") {
      return { _tag: "InFlight", provider, eventId, eventType } as const;
    }

    const handle: ClaimHandle = { provider, eventId, token: claim.token };
    const timeout = Duration.decode(options.handlerTimeout ?? DEFAULT_HANDLER_TIMEOUT);
    const handled = yield* Effect.exit(
      Effect.suspend(() =>
        options.handle(event, { provider, eventId, eventType, attempt: claim.attempt }),
      ).pipe(
        Effect.timeoutFail({
          duration: timeout,
          onTimeout: () => new WebhookHandlerTimeout({ after: Duration.format(timeout) }),
        }),
      ),
    );

    if (Exit.isFailure(handled)) {
      // Best effort: if this write fails too the claim's lease runs out and a
      // retry takes it over, so the event is delayed, never lost.
      yield* Effect.ignore(ledger.markFailed(handle, summarizeCause(handled.cause)));
      return failed("handler", handled.cause);
    }

    const settled = yield* Effect.exit(ledger.markProcessed(handle));
    // The side effects happened, but the ledger does not know. A 500 makes the
    // provider retry; the retry waits out the lease and re-runs an idempotent
    // handler, rather than this delivery claiming success it cannot record.
    if (Exit.isFailure(settled)) return failed("settle", settled.cause);

    return {
      _tag: "Processed",
      provider,
      eventId,
      eventType,
      attempt: claim.attempt,
    } as const;
  });

const REJECTIONS: Readonly<
  Record<WebhookRejection, { readonly status: number; readonly message: string }>
> = {
  missing_headers: { status: 400, message: "Missing signature headers" },
  unreadable_body: { status: 400, message: "Unreadable body" },
  too_large: { status: 413, message: "Payload too large" },
  invalid_signature: { status: 401, message: "Invalid signature" },
  stale: { status: 401, message: "Stale webhook" },
};

export const webhookResponse = (outcome: WebhookOutcome): Response => {
  switch (outcome._tag) {
    case "NotConfigured":
      return new Response(`${outcome.provider} webhooks not configured`, { status: 501 });
    case "Rejected": {
      const { status, message } = REJECTIONS[outcome.reason];
      return new Response(message, { status });
    }
    case "Ignored":
      return Response.json({ received: true, ignored: true });
    case "Duplicate":
      return Response.json({ received: true, duplicate: true });
    case "InFlight":
      return new Response("Event is already being processed", { status: 409 });
    case "Processed":
      return Response.json({ received: true });
    case "Failed":
      return new Response(outcome.stage === "handler" ? "Handler failed" : "Webhook ledger error", {
        status: 500,
      });
  }
};

/** Default logging: identifiers and reasons only, never a body or a signature. */
export const logOutcome = (outcome: WebhookOutcome): void => {
  const tag = `[webhooks:${outcome.provider}]`;
  switch (outcome._tag) {
    case "NotConfigured":
    case "Processed":
      return;
    case "Rejected":
      console.warn(`${tag} rejected: ${outcome.reason}`);
      return;
    case "Ignored":
      console.warn(`${tag} ignored ${outcome.eventId ?? "event"}: ${outcome.reason}`);
      return;
    case "Duplicate":
      console.info(`${tag} duplicate ${outcome.eventType} ${outcome.eventId}`);
      return;
    case "InFlight":
      console.warn(`${tag} ${outcome.eventType} ${outcome.eventId} is still being processed`);
      return;
    case "Failed":
      console.error(
        `${tag} ${outcome.stage} failed for ${outcome.eventType} ${outcome.eventId}:`,
        Cause.pretty(outcome.cause),
      );
      return;
  }
};

/** A Next.js-style route handler for one provider. */
export const defineWebhook =
  <V, E, R>(options: DefineWebhookOptions<V, E, R>) =>
  async (request: Request): Promise<Response> => {
    const outcome = await receiveWebhook(request, options);
    (options.onOutcome ?? logOutcome)(outcome);
    return webhookResponse(outcome);
  };
