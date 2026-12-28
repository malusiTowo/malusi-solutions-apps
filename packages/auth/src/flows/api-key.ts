import { assign, fromPromise, setup } from "xstate";
import type { Permission } from "../permissions";
import { flowMessage } from "./errors";

/**
 * Creating an API key: a form, the request, then a one-time reveal of the secret.
 * The secret lives in machine context only while `revealed`; leaving that state
 * (acknowledging, or the UI unmounting the actor) clears it, so it is never kept
 * around for a later render to show again.
 */

export interface ApiKeyDraft {
  readonly name: string;
  readonly scopes: ReadonlyArray<Permission>;
  readonly expiresInDays: number | null;
}

export interface ApiKeyCreated {
  readonly id: string;
  readonly secret: string;
}

export interface ApiKeyFlowContext {
  readonly secret: string | null;
  readonly createdId: string | null;
  readonly error: string | null;
}

export type ApiKeyFlowEvent =
  | ({ readonly type: "SUBMIT" } & ApiKeyDraft)
  | { readonly type: "ACKNOWLEDGE" }
  | { readonly type: "DISMISS_ERROR" };

const notImplemented = (name: string) => () => Promise.reject(new Error(`${name} not provided`));

export const apiKeyFlowMachine = setup({
  types: {
    context: {} as ApiKeyFlowContext,
    events: {} as ApiKeyFlowEvent,
  },
  actors: {
    create: fromPromise<ApiKeyCreated, ApiKeyDraft>(notImplemented("create")),
  },
  guards: {
    validDraft: ({ event }) =>
      event.type === "SUBMIT" && event.name.trim() !== "" && event.scopes.length > 0,
  },
}).createMachine({
  id: "apiKey",
  initial: "editing",
  context: { secret: null, createdId: null, error: null },
  states: {
    editing: {
      on: {
        SUBMIT: [
          { guard: "validDraft", target: "creating", actions: assign({ error: null }) },
          { actions: assign({ error: "Give the key a name and at least one scope." }) },
        ],
        DISMISS_ERROR: { actions: assign({ error: null }) },
      },
    },
    creating: {
      invoke: {
        src: "create",
        input: ({ event }) =>
          event.type === "SUBMIT"
            ? { name: event.name.trim(), scopes: event.scopes, expiresInDays: event.expiresInDays }
            : { name: "", scopes: [], expiresInDays: null },
        onDone: {
          target: "revealed",
          actions: assign({
            secret: ({ event }) => event.output.secret,
            createdId: ({ event }) => event.output.id,
          }),
        },
        onError: {
          target: "editing",
          actions: assign({ error: ({ event }) => flowMessage(event.error) }),
        },
      },
    },
    revealed: {
      exit: assign({ secret: null }),
      on: { ACKNOWLEDGE: { target: "editing" } },
    },
  },
});
