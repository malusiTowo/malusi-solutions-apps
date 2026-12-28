import { assign, fromPromise, setup } from "xstate";
import { flowMessage } from "./errors";

/**
 * Native sign-up: email and password, then the emailed verification code, then
 * activating the new session. Actors are supplied by the UI layer.
 */

export interface SignUpContext {
  readonly emailAddress: string;
  readonly error: string | null;
}

export type SignUpEvent =
  | { readonly type: "SUBMIT_DETAILS"; readonly emailAddress: string; readonly password: string }
  | { readonly type: "SUBMIT_CODE"; readonly code: string }
  | { readonly type: "RESEND_CODE" }
  | { readonly type: "BACK" };

const notImplemented = (name: string) => () => Promise.reject(new Error(`${name} not provided`));

/** Deliberately loose: the provider is the authority on what an address is. */
const looksLikeEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const MIN_PASSWORD_LENGTH = 8;

export const signUpMachine = setup({
  types: {
    context: {} as SignUpContext,
    events: {} as SignUpEvent,
  },
  actors: {
    /** Creates the sign-up and sends the verification code. */
    create: fromPromise<void, { emailAddress: string; password: string }>(notImplemented("create")),
    resendCode: fromPromise<void, void>(notImplemented("resendCode")),
    verify: fromPromise<void, { code: string }>(notImplemented("verify")),
    activate: fromPromise<void, void>(notImplemented("activate")),
  },
  guards: {
    validDetails: ({ event }) =>
      event.type === "SUBMIT_DETAILS" &&
      looksLikeEmail(event.emailAddress) &&
      event.password.length >= MIN_PASSWORD_LENGTH,
    hasCode: ({ event }) => event.type === "SUBMIT_CODE" && /^\d{4,8}$/.test(event.code.trim()),
  },
  actions: {
    clearError: assign({ error: null }),
    setError: assign({ error: (_, params: { error: unknown }) => flowMessage(params.error) }),
  },
}).createMachine({
  id: "signUp",
  initial: "details",
  context: { emailAddress: "", error: null },
  states: {
    details: {
      on: {
        SUBMIT_DETAILS: [
          {
            guard: "validDetails",
            target: "creating",
            actions: [
              "clearError",
              assign({ emailAddress: ({ event }) => event.emailAddress.trim() }),
            ],
          },
          {
            actions: assign({
              error: `Enter a valid email and a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
            }),
          },
        ],
      },
    },
    creating: {
      invoke: {
        src: "create",
        input: ({ context, event }) => ({
          emailAddress: context.emailAddress,
          password: event.type === "SUBMIT_DETAILS" ? event.password : "",
        }),
        onDone: { target: "verifying" },
        onError: {
          target: "details",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    verifying: {
      on: {
        SUBMIT_CODE: { guard: "hasCode", target: "checkingCode", actions: "clearError" },
        RESEND_CODE: { target: "resending", actions: "clearError" },
        BACK: { target: "details", actions: "clearError" },
      },
    },
    resending: {
      invoke: {
        src: "resendCode",
        onDone: { target: "verifying" },
        onError: {
          target: "verifying",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    checkingCode: {
      invoke: {
        src: "verify",
        input: ({ event }) => ({ code: event.type === "SUBMIT_CODE" ? event.code.trim() : "" }),
        onDone: { target: "activating" },
        onError: {
          target: "verifying",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    activating: {
      invoke: {
        src: "activate",
        onDone: { target: "signedUp" },
        onError: {
          target: "verifying",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    signedUp: { type: "final" },
  },
});
