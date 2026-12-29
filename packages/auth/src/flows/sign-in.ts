import { assign, fromPromise, setup } from "xstate";
import { flowMessage } from "./errors";

/**
 * Native sign-in: identifier, then a password or an emailed code, then activating
 * the session. Provider calls are actors the UI layer supplies with
 * `signInMachine.provide({ actors })`, so the machine is testable on its own and
 * knows nothing about Clerk.
 */

export type FirstFactor = "password" | "email_code";
export type SignInStep = "complete" | "second_factor";

export interface SignInContext {
  readonly identifier: string;
  readonly factor: FirstFactor | null;
  readonly error: string | null;
}

export type SignInEvent =
  | { readonly type: "SUBMIT_IDENTIFIER"; readonly identifier: string }
  | { readonly type: "SUBMIT_PASSWORD"; readonly password: string }
  | { readonly type: "USE_EMAIL_CODE" }
  | { readonly type: "SUBMIT_CODE"; readonly code: string }
  | { readonly type: "RESEND_CODE" }
  | { readonly type: "BACK" };

const notImplemented = (name: string) => () => Promise.reject(new Error(`${name} not provided`));

export const signInMachine = setup({
  types: {
    context: {} as SignInContext,
    events: {} as SignInEvent,
  },
  actors: {
    /** Starts an attempt; resolves to the factor the account supports first. */
    start: fromPromise<FirstFactor, { identifier: string }>(notImplemented("start")),
    attemptPassword: fromPromise<SignInStep, { password: string }>(
      notImplemented("attemptPassword"),
    ),
    sendEmailCode: fromPromise<void, void>(notImplemented("sendEmailCode")),
    attemptEmailCode: fromPromise<SignInStep, { code: string }>(notImplemented("attemptEmailCode")),
    activate: fromPromise<void, void>(notImplemented("activate")),
  },
  guards: {
    hasIdentifier: ({ event }) =>
      event.type === "SUBMIT_IDENTIFIER" && event.identifier.trim() !== "",
    hasPassword: ({ event }) => event.type === "SUBMIT_PASSWORD" && event.password !== "",
    hasCode: ({ event }) => event.type === "SUBMIT_CODE" && /^\d{4,8}$/.test(event.code.trim()),
  },
  actions: {
    clearError: assign({ error: null }),
    setError: assign({ error: (_, params: { error: unknown }) => flowMessage(params.error) }),
  },
}).createMachine({
  id: "signIn",
  initial: "identifier",
  context: { identifier: "", factor: null, error: null },
  states: {
    identifier: {
      on: {
        SUBMIT_IDENTIFIER: {
          guard: "hasIdentifier",
          target: "starting",
          actions: [
            "clearError",
            assign({
              identifier: ({ event }) => event.identifier.trim(),
            }),
          ],
        },
      },
    },
    starting: {
      invoke: {
        src: "start",
        input: ({ context }) => ({ identifier: context.identifier }),
        onDone: [
          {
            guard: ({ event }) => event.output === "email_code",
            target: "sendingCode",
            actions: assign({ factor: "email_code" }),
          },
          { target: "password", actions: assign({ factor: "password" }) },
        ],
        onError: {
          target: "identifier",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    password: {
      on: {
        SUBMIT_PASSWORD: {
          guard: "hasPassword",
          target: "checkingPassword",
          actions: "clearError",
        },
        USE_EMAIL_CODE: {
          target: "sendingCode",
          actions: ["clearError", assign({ factor: "email_code" })],
        },
        BACK: { target: "identifier", actions: "clearError" },
      },
    },
    checkingPassword: {
      invoke: {
        src: "attemptPassword",
        input: ({ event }) => ({
          password: event.type === "SUBMIT_PASSWORD" ? event.password : "",
        }),
        onDone: [
          { guard: ({ event }) => event.output === "complete", target: "activating" },
          { target: "secondFactor" },
        ],
        onError: {
          target: "password",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    sendingCode: {
      invoke: {
        src: "sendEmailCode",
        onDone: { target: "code" },
        onError: {
          target: "identifier",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    code: {
      on: {
        SUBMIT_CODE: { guard: "hasCode", target: "checkingCode", actions: "clearError" },
        RESEND_CODE: { target: "sendingCode", actions: "clearError" },
        BACK: { target: "identifier", actions: "clearError" },
      },
    },
    checkingCode: {
      invoke: {
        src: "attemptEmailCode",
        input: ({ event }) => ({ code: event.type === "SUBMIT_CODE" ? event.code.trim() : "" }),
        onDone: [
          { guard: ({ event }) => event.output === "complete", target: "activating" },
          { target: "secondFactor" },
        ],
        onError: {
          target: "code",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    activating: {
      invoke: {
        src: "activate",
        onDone: { target: "signedIn" },
        onError: {
          target: "identifier",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    /** Not handled natively yet; the UI points the user at the web sign-in. */
    secondFactor: {
      on: { BACK: { target: "identifier", actions: "clearError" } },
    },
    signedIn: { type: "final" },
  },
});
