/**
 * Server-only entry point for the discovery prototype, exposed as
 * `@idea-discovery/core/discovery`. Route handlers call these Promise-returning
 * functions; each result is either a value or an HTTP-shaped error so a handler
 * never has to know about Effect's failure channel.
 */
import { Effect, Exit, Cause, Option } from "effect";
import { summarizeSession } from "../models/discovery";
import { AiAvailability } from "./analyst";
import {
  cancelSession,
  createDemoSession,
  createSession,
  decideTriage,
  runDiscovery,
} from "./pipeline";
import { discoveryRuntime } from "./runtime";
import { DiscoveryStore } from "./store";

export type Outcome<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly status: 400 | 404 | 409 | 500; readonly message: string };

type Env = Effect.Effect.Context<ReturnType<typeof createSession>> | DiscoveryStore;

const toOutcome = async <A, E extends { _tag: string; message: string }>(
  effect: Effect.Effect<A, E, Env>,
): Promise<Outcome<A>> => {
  const exit = await discoveryRuntime.runPromiseExit(effect);
  if (Exit.isSuccess(exit)) return { ok: true, value: exit.value };
  const failure = Option.getOrNull(Cause.failureOption(exit.cause));
  if (failure?._tag === "NotFoundError")
    return { ok: false, status: 404, message: failure.message };
  if (failure?._tag === "InvalidInputError")
    return { ok: false, status: 400, message: failure.message };
  if (failure?._tag === "InvalidTransitionError")
    return { ok: false, status: 409, message: failure.message };
  console.error("[idea-discovery]", Cause.pretty(exit.cause));
  return { ok: false, status: 500, message: "Something went wrong" };
};

const start = (ownerId: string, id: string) => {
  discoveryRuntime.runFork(runDiscovery(ownerId, id));
};

export const discovery = {
  status: () =>
    discoveryRuntime.runPromise(Effect.map(AiAvailability, (a) => ({ aiAvailable: a.available }))),

  list: (ownerId: string) => toOutcome(Effect.flatMap(DiscoveryStore, (s) => s.list(ownerId))),

  get: (ownerId: string, id: string) =>
    toOutcome(Effect.flatMap(DiscoveryStore, (s) => s.get(ownerId, id))),

  /** Create a session and start its run in the background. */
  create: async (ownerId: string, input: unknown) => {
    const outcome = await toOutcome(createSession(ownerId, input));
    if (outcome.ok) start(ownerId, outcome.value.id);
    return outcome.ok ? { ok: true as const, value: summarizeSession(outcome.value) } : outcome;
  },

  createDemo: async (ownerId: string) => {
    const outcome = await toOutcome(createDemoSession(ownerId));
    if (outcome.ok) start(ownerId, outcome.value.id);
    return outcome.ok ? { ok: true as const, value: summarizeSession(outcome.value) } : outcome;
  },

  cancel: (ownerId: string, id: string) => toOutcome(cancelSession(ownerId, id)),

  decide: (ownerId: string, sessionId: string, opportunityId: string, event: unknown) =>
    toOutcome(decideTriage(ownerId, sessionId, opportunityId, event)),
};

export { DiscoveryLive, discoveryRuntime } from "./runtime";
export { Analyst, AnalystLive, AiAvailability, AiAvailabilityLive, makeAnalyst } from "./analyst";
export { DiscoveryStore, MemoryStoreLive, makeMemoryStore, NotFoundError } from "./store";
export {
  cancelSession,
  createDemoSession,
  createSession,
  decideTriage,
  InvalidInputError,
  InvalidTransitionError,
  runDiscovery,
} from "./pipeline";
