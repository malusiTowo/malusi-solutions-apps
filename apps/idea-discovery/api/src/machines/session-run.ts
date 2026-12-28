import type { DiscoverySession, SessionState } from "@idea-discovery/core/models";
import { assign, fromCallback, fromPromise, setup } from "xstate";
import { api } from "~/lib/api-client";

/**
 * The dashboard's view of a discovery session. It mirrors the server's lifecycle —
 * `draft → collecting → extracting → clustering → scoring → ready`, plus `failed`
 * and `cancelled` — moving only when a poll reports the server has moved, so the UI
 * can never show a stage the pipeline has not reached.
 */

type Context = {
  readonly sessionId: string | null;
  readonly session: DiscoverySession | null;
  readonly error: string | null;
};

type Event =
  | { type: "SUBMIT"; input: unknown }
  | { type: "SYNC"; session: DiscoverySession }
  | { type: "POLL_ERROR"; message: string }
  | { type: "CANCEL" };

const POLL_MS = 900;

const serverIs = (state: SessionState) => ({ type: "serverIs" as const, params: { state } });

export const sessionRunMachine = setup({
  types: { context: {} as Context, events: {} as Event, input: {} as { sessionId: string | null } },
  actors: {
    createSession: fromPromise<{ id: string }, unknown>(({ input }) => api.createSession(input)),
    poll: fromCallback<Event, { sessionId: string }>(({ sendBack, input }) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let stopped = false;
      const tick = async () => {
        try {
          sendBack({ type: "SYNC", session: await api.getSession(input.sessionId) });
        } catch (error) {
          sendBack({
            type: "POLL_ERROR",
            message: error instanceof Error ? error.message : "Lost contact with the server",
          });
        }
        if (!stopped) timer = setTimeout(tick, POLL_MS);
      };
      void tick();
      return () => {
        stopped = true;
        clearTimeout(timer);
      };
    }),
  },
  guards: {
    hasSessionId: ({ context }) => context.sessionId !== null,
    serverIs: ({ event }, params: { state: SessionState }) =>
      event.type === "SYNC" && event.session.state === params.state,
  },
  actions: {
    storeSession: assign({
      session: ({ context, event }) => (event.type === "SYNC" ? event.session : context.session),
      error: null,
    }),
    requestCancel: ({ context }) => {
      if (context.sessionId) void api.cancelSession(context.sessionId).catch(() => undefined);
    },
  },
}).createMachine({
  id: "sessionRun",
  context: ({ input }) => ({ sessionId: input.sessionId, session: null, error: null }),
  initial: "boot",
  states: {
    boot: { always: [{ guard: "hasSessionId", target: "tracking" }, { target: "draft" }] },
    draft: { on: { SUBMIT: "submitting" } },
    submitting: {
      invoke: {
        src: "createSession",
        input: ({ event }: { event: Event }) => (event.type === "SUBMIT" ? event.input : null),
        onDone: {
          target: "created",
          actions: assign({ sessionId: ({ event }) => event.output.id, error: null }),
        },
        onError: {
          target: "draft",
          actions: assign({
            error: ({ event }) =>
              event.error instanceof Error ? event.error.message : "Could not start the session",
          }),
        },
      },
    },
    // The form hands over to the session page here; that page boots its own run into `tracking`.
    created: { type: "final" },
    tracking: {
      invoke: { src: "poll", input: ({ context }) => ({ sessionId: context.sessionId ?? "" }) },
      initial: "loading",
      on: {
        SYNC: [
          { guard: serverIs("ready"), target: "ready", actions: "storeSession" },
          { guard: serverIs("failed"), target: "failed", actions: "storeSession" },
          { guard: serverIs("cancelled"), target: "cancelled", actions: "storeSession" },
          { guard: serverIs("extracting"), target: ".extracting", actions: "storeSession" },
          { guard: serverIs("clustering"), target: ".clustering", actions: "storeSession" },
          { guard: serverIs("scoring"), target: ".scoring", actions: "storeSession" },
          { target: ".collecting", actions: "storeSession" },
        ],
        POLL_ERROR: { actions: assign({ error: ({ event }) => event.message }) },
        CANCEL: { actions: "requestCancel" },
      },
      states: { loading: {}, collecting: {}, extracting: {}, clustering: {}, scoring: {} },
    },
    ready: { on: { SYNC: { actions: "storeSession" } } },
    failed: {},
    cancelled: {},
  },
});

export type RunStage = "draft" | "submitting" | "created" | "loading" | SessionState;

export const stageOf = (value: unknown): RunStage => {
  if (typeof value === "string") return value === "boot" ? "loading" : (value as RunStage);
  const tracking = (value as { tracking?: string }).tracking;
  return (tracking ?? "loading") as RunStage;
};
