import { Cause, Either, Exit, type ManagedRuntime } from "effect";
import type { ContactMode } from "../deployment";
import { type ReportAlert, unexpectedAlert } from "./alerts";
import type { ContactReply } from "./reply";
import { decodeSubmission } from "./submission";
import { type ContactServices, submitEnquiry } from "./submit";

/** Room for a 5,000 character message in any script, and little else. */
export const MAX_BODY_BYTES = 32 * 1024;

const STATUS_CODES: Readonly<Record<ContactReply["status"], number>> = {
  accepted: 200,
  demo: 200,
  invalid: 422,
  challenge_failed: 403,
  rejected: 400,
  rate_limited: 429,
  unavailable: 503,
};

const respond = (reply: ContactReply, status = STATUS_CODES[reply.status]): Response =>
  Response.json(reply, {
    status,
    headers: {
      "cache-control": "no-store",
      ...(reply.status === "rate_limited"
        ? { "retry-after": String(reply.retryAfterSeconds) }
        : {}),
    },
  });

const reject = (status: number) => respond({ status: "rejected" }, status);

/** Browsers send `Origin` with every POST, so one that is absent isn't from our page. */
export const isSameOrigin = (headers: Headers): boolean => {
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (origin === null || host === null || !URL.canParse(origin)) return false;
  return new URL(origin).host === host.toLowerCase();
};

const isJson = (headers: Headers): boolean =>
  headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() === "application/json";

/** Reads at most `MAX_BODY_BYTES`, so a body with no declared length can't grow without limit. */
const readBody = async (request: Request): Promise<string | undefined> => {
  if (request.body === null) return "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) return undefined;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
};

const parseJson = (text: string): Either.Either<unknown, unknown> =>
  Either.try(() => JSON.parse(text) as unknown);

/** Vercel overwrites this header, so a visitor can't choose their own value there. */
const clientAddress = (headers: Headers): string =>
  headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

export interface ContactHandlerOptions {
  readonly mode: ContactMode;
  readonly report: ReportAlert;
  /** Called only in live mode, so a preview never builds a service. */
  readonly runtime: () => Pick<
    ManagedRuntime.ManagedRuntime<ContactServices, never>,
    "runPromiseExit"
  >;
}

const handle = async (request: Request, options: ContactHandlerOptions): Promise<Response> => {
  const { mode, report } = options;
  if (!isSameOrigin(request.headers)) return reject(403);
  if (mode.kind === "disabled") return respond({ status: "unavailable" });
  if (mode.kind === "misconfigured") {
    report({ kind: "misconfigured", reason: mode.problems.join(", ") });
    return respond({ status: "unavailable" });
  }
  if (!isJson(request.headers)) return reject(415);

  const body = await readBody(request).catch(() => "");
  if (body === undefined) return reject(413);
  const json = parseJson(body);
  if (Either.isLeft(json)) return reject(400);

  const submission = decodeSubmission(json.right);
  if (Either.isLeft(submission)) {
    return Object.keys(submission.left).length === 0
      ? reject(400)
      : respond({ status: "invalid", fields: submission.left });
  }
  if (mode.kind === "preview") return respond({ status: "demo" });

  const exit = await options.runtime().runPromiseExit(
    submitEnquiry(submission.right, {
      address: clientAddress(request.headers),
      sendConfirmation: mode.config.sendConfirmation,
    }),
  );
  if (Exit.isSuccess(exit)) return respond(exit.value);
  report(unexpectedAlert(Cause.squash(exit.cause)));
  return respond({ status: "unavailable" });
};

/**
 * The contact endpoint. Every path ends in a `ContactReply`; anything unexpected is
 * reported and answered as `unavailable`, so no detail reaches the visitor.
 */
export const handleContactRequest = async (
  request: Request,
  options: ContactHandlerOptions,
): Promise<Response> => {
  try {
    return await handle(request, options);
  } catch (error) {
    options.report(unexpectedAlert(error));
    return respond({ status: "unavailable" });
  }
};
