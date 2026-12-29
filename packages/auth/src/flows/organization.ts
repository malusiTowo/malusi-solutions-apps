import { assign, fromPromise, setup } from "xstate";
import { flowMessage } from "./errors";

/**
 * Organization selection, creation and invitation acceptance. Each operation ends
 * by making an organization active (or none, for the personal workspace); the UI
 * layer resets any cached API data when `activeOrgId` changes, because the
 * session token — and with it the tenant every GraphQL request acts for — has.
 *
 * Only one operation runs at a time: events are ignored while one is in flight,
 * so a double tap cannot race two `setActive` calls.
 */

export interface OrganizationContext {
  readonly activeOrgId: string | null;
  readonly error: string | null;
}

export type OrganizationEvent =
  | { readonly type: "SELECT"; readonly orgId: string | null }
  | { readonly type: "CREATE"; readonly name: string }
  | { readonly type: "ACCEPT_INVITATION"; readonly invitationId: string }
  | { readonly type: "SYNC"; readonly activeOrgId: string | null }
  | { readonly type: "DISMISS_ERROR" };

export const MAX_ORG_NAME_LENGTH = 100;

const notImplemented = (name: string) => () => Promise.reject(new Error(`${name} not provided`));

export const organizationMachine = setup({
  types: {
    context: {} as OrganizationContext,
    events: {} as OrganizationEvent,
    input: {} as { readonly activeOrgId: string | null },
  },
  actors: {
    /** Makes `orgId` (or the personal workspace, for `null`) active; resolves to it. */
    select: fromPromise<string | null, { orgId: string | null }>(notImplemented("select")),
    /** Creates an organization and makes it active; resolves to its id. */
    create: fromPromise<string, { name: string }>(notImplemented("create")),
    /** Accepts an invitation and makes its organization active; resolves to its id. */
    accept: fromPromise<string, { invitationId: string }>(notImplemented("accept")),
  },
  guards: {
    validName: ({ event }) =>
      event.type === "CREATE" &&
      event.name.trim() !== "" &&
      [...event.name.trim()].length <= MAX_ORG_NAME_LENGTH,
    changesSelection: ({ context, event }) =>
      event.type === "SELECT" && event.orgId !== context.activeOrgId,
  },
  actions: {
    clearError: assign({ error: null }),
    setError: assign({ error: (_, params: { error: unknown }) => flowMessage(params.error) }),
  },
}).createMachine({
  id: "organization",
  initial: "idle",
  context: ({ input }) => ({ activeOrgId: input.activeOrgId, error: null }),
  states: {
    idle: {
      on: {
        SELECT: { guard: "changesSelection", target: "selecting", actions: "clearError" },
        CREATE: [
          { guard: "validName", target: "creating", actions: "clearError" },
          { actions: assign({ error: "Enter an organization name." }) },
        ],
        ACCEPT_INVITATION: { target: "accepting", actions: "clearError" },
        // The provider is the source of truth; another tab or device may switch.
        SYNC: { actions: assign({ activeOrgId: ({ event }) => event.activeOrgId }) },
        DISMISS_ERROR: { actions: "clearError" },
      },
    },
    selecting: {
      invoke: {
        src: "select",
        input: ({ event }) => ({ orgId: event.type === "SELECT" ? event.orgId : null }),
        onDone: { target: "idle", actions: assign({ activeOrgId: ({ event }) => event.output }) },
        onError: {
          target: "idle",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    creating: {
      invoke: {
        src: "create",
        input: ({ event }) => ({ name: event.type === "CREATE" ? event.name.trim() : "" }),
        onDone: { target: "idle", actions: assign({ activeOrgId: ({ event }) => event.output }) },
        onError: {
          target: "idle",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
    accepting: {
      invoke: {
        src: "accept",
        input: ({ event }) => ({
          invitationId: event.type === "ACCEPT_INVITATION" ? event.invitationId : "",
        }),
        onDone: { target: "idle", actions: assign({ activeOrgId: ({ event }) => event.output }) },
        onError: {
          target: "idle",
          actions: { type: "setError", params: ({ event }) => ({ error: event.error }) },
        },
      },
    },
  },
});
