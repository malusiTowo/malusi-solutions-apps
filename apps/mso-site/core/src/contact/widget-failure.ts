import { Cause, Effect, Exit } from "effect";
import { raise, unexpectedAlert } from "./alerts";
import { type ContactHandlerOptions, isSameOrigin } from "./handler";
import { RateLimiter, WIDGET_LIMIT } from "./rate-limit";

const reportFailure = Effect.gen(function* () {
  const first = yield* (yield* RateLimiter).hit(WIDGET_LIMIT, "everyone");
  if (first.allowed) yield* raise({ kind: "challenge_unavailable", reason: "widget" });
});

/**
 * Hears from the form that Turnstile's widget is broken, which no enquiry can show
 * because none can be sent. Anyone can call this, so the request's content is never
 * read: whatever arrives, the most it can cause is one fixed alert an hour.
 */
export const makeWidgetFailureHandler = ({ mode, report, runtime }: ContactHandlerOptions) => {
  // The shared limit makes it one alert across all instances. This keeps a flood from
  // reaching the database, or from raising an alert each time while that is down.
  let quietUntil = 0;

  return async (request: Request): Promise<Response> => {
    if (!isSameOrigin(request.headers)) return new Response(null, { status: 403 });
    const inUse = mode.kind === "live" && mode.config.turnstile !== undefined;
    if (inUse && Date.now() >= quietUntil) {
      quietUntil = Date.now() + WIDGET_LIMIT.windowSeconds * 1000;
      const exit = await runtime().runPromiseExit(reportFailure);
      if (Exit.isFailure(exit)) report(unexpectedAlert(Cause.squash(exit.cause)));
    }
    return new Response(null, { status: 204 });
  };
};
