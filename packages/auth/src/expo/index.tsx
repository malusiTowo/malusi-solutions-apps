import {
  isClerkAPIResponseError,
  type TokenCache,
  useAuth,
  useOrganizationList,
  useSignIn,
  useSignUp,
} from "@clerk/clerk-expo";
import { useMachine } from "@xstate/react";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import { fromPromise } from "xstate";
import { FlowError } from "../flows/errors";
import { organizationMachine } from "../flows/organization";
import { type FirstFactor, signInMachine, type SignInStep } from "../flows/sign-in";
import { signUpMachine } from "../flows/sign-up";
import { type OrgRole, roleFromClerk } from "../permissions";

/**
 * Expo auth bindings: the XState flows from `@repo/auth/flows` wired to Clerk's
 * hooks, plus a gate and token handling. Headless on purpose — the product's
 * screens render these with its own Unistyles components, so every app keeps its
 * theme. Client-safe: nothing here reaches `node:*` or a server module.
 */

/** The subset of `expo-secure-store` a token cache needs. */
export interface SecureStoreLike {
  readonly getItemAsync: (key: string) => Promise<string | null>;
  readonly setItemAsync: (key: string, value: string) => Promise<void>;
  readonly deleteItemAsync: (key: string) => Promise<void>;
}

/** Clerk's session token cache backed by the device keychain. */
export const createSecureTokenCache = (store: SecureStoreLike): TokenCache => ({
  getToken: (key) => store.getItemAsync(key),
  saveToken: (key, value) => store.setItemAsync(key, value),
  clearToken: (key) => store.deleteItemAsync(key),
});

/** Clerk's own messages are written for end users; anything else stays generic. */
export const toFlowError = (error: unknown): FlowError | unknown => {
  if (isClerkAPIResponseError(error)) {
    const first = error.errors[0];
    return new FlowError(first?.longMessage ?? first?.message ?? "");
  }
  return error;
};

const clerkCall = async <A,>(run: () => Promise<A>): Promise<A> => {
  try {
    return await run();
  } catch (error) {
    throw toFlowError(error);
  }
};

const notReady = () => new FlowError("Still loading. Please try again in a moment.");

// -- gate --------------------------------------------------------------------------

export interface AuthGateProps {
  readonly children: ReactNode;
  readonly signedOut: ReactNode;
  readonly loading?: ReactNode;
}

/** UX only: the API authorizes every request on its own. */
export function AuthGate({ children, signedOut, loading = null }: AuthGateProps) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <>{loading}</>;
  return <>{isSignedIn ? children : signedOut}</>;
}

// -- sign-in -----------------------------------------------------------------------

export const useSignInFlow = () => {
  const { isLoaded, signIn, setActive } = useSignIn();
  const latest = useRef({ isLoaded, signIn, setActive });
  latest.current = { isLoaded, signIn, setActive };
  const session = useRef<string | null>(null);

  const machine = useMemo(
    () =>
      signInMachine.provide({
        actors: {
          start: fromPromise<FirstFactor, { identifier: string }>(({ input }) =>
            clerkCall(async () => {
              const { signIn: resource, isLoaded: ready } = latest.current;
              if (!ready || resource === undefined) throw notReady();
              const attempt = await resource.create({ identifier: input.identifier });
              const factors = attempt.supportedFirstFactors ?? [];
              if (factors.some((factor) => factor.strategy === "password")) return "password";
              if (factors.some((factor) => factor.strategy === "email_code")) return "email_code";
              throw new FlowError("This account can't sign in with a password or email code.");
            }),
          ),
          attemptPassword: fromPromise<SignInStep, { password: string }>(({ input }) =>
            clerkCall(async () => {
              const resource = latest.current.signIn;
              if (resource === undefined) throw notReady();
              const result = await resource.attemptFirstFactor({
                strategy: "password",
                password: input.password,
              });
              session.current = result.createdSessionId;
              return result.status === "complete" ? "complete" : "second_factor";
            }),
          ),
          sendEmailCode: fromPromise<void, void>(() =>
            clerkCall(async () => {
              const resource = latest.current.signIn;
              if (resource === undefined) throw notReady();
              const factor = (resource.supportedFirstFactors ?? []).find(
                (candidate) => candidate.strategy === "email_code",
              );
              if (factor === undefined || !("emailAddressId" in factor)) {
                throw new FlowError("This account has no email address to send a code to.");
              }
              await resource.prepareFirstFactor({
                strategy: "email_code",
                emailAddressId: factor.emailAddressId,
              });
            }),
          ),
          attemptEmailCode: fromPromise<SignInStep, { code: string }>(({ input }) =>
            clerkCall(async () => {
              const resource = latest.current.signIn;
              if (resource === undefined) throw notReady();
              const result = await resource.attemptFirstFactor({
                strategy: "email_code",
                code: input.code,
              });
              session.current = result.createdSessionId;
              return result.status === "complete" ? "complete" : "second_factor";
            }),
          ),
          activate: fromPromise<void, void>(() =>
            clerkCall(async () => {
              const activate = latest.current.setActive;
              if (activate === undefined || session.current === null) throw notReady();
              await activate({ session: session.current });
            }),
          ),
        },
      }),
    [],
  );

  const [state, send] = useMachine(machine);
  return { state, send, ready: isLoaded };
};

// -- sign-up -----------------------------------------------------------------------

export const useSignUpFlow = () => {
  const { isLoaded, signUp, setActive } = useSignUp();
  const latest = useRef({ isLoaded, signUp, setActive });
  latest.current = { isLoaded, signUp, setActive };
  const session = useRef<string | null>(null);

  const machine = useMemo(
    () =>
      signUpMachine.provide({
        actors: {
          create: fromPromise<void, { emailAddress: string; password: string }>(({ input }) =>
            clerkCall(async () => {
              const { signUp: resource, isLoaded: ready } = latest.current;
              if (!ready || resource === undefined) throw notReady();
              await resource.create({ emailAddress: input.emailAddress, password: input.password });
              await resource.prepareEmailAddressVerification({ strategy: "email_code" });
            }),
          ),
          resendCode: fromPromise<void, void>(() =>
            clerkCall(async () => {
              const resource = latest.current.signUp;
              if (resource === undefined) throw notReady();
              await resource.prepareEmailAddressVerification({ strategy: "email_code" });
            }),
          ),
          verify: fromPromise<void, { code: string }>(({ input }) =>
            clerkCall(async () => {
              const resource = latest.current.signUp;
              if (resource === undefined) throw notReady();
              const result = await resource.attemptEmailAddressVerification({ code: input.code });
              if (result.status !== "complete" || result.createdSessionId === null) {
                throw new FlowError("We couldn't finish creating your account. Please try again.");
              }
              session.current = result.createdSessionId;
            }),
          ),
          activate: fromPromise<void, void>(() =>
            clerkCall(async () => {
              const activate = latest.current.setActive;
              if (activate === undefined || session.current === null) throw notReady();
              await activate({ session: session.current });
            }),
          ),
        },
      }),
    [],
  );

  const [state, send] = useMachine(machine);
  return { state, send, ready: isLoaded };
};

// -- organizations -----------------------------------------------------------------

export interface OrganizationOption {
  readonly id: string;
  readonly name: string;
  readonly role: OrgRole | null;
  readonly isActive: boolean;
}

export interface InvitationOption {
  readonly id: string;
  readonly organizationName: string;
}

/**
 * List, switch, create and join organizations. Switching changes the session's
 * active org, so the next token — and every API request after it — acts for the
 * new organization; pair this with `useOrganizationChange` to reset cached data.
 */
export const useOrganizationFlow = () => {
  const { orgId } = useAuth();
  const list = useOrganizationList({
    userMemberships: { infinite: true },
    userInvitations: { infinite: true },
  });
  const latest = useRef(list);
  latest.current = list;

  const machine = useMemo(
    () =>
      organizationMachine.provide({
        actors: {
          select: fromPromise<string | null, { orgId: string | null }>(({ input }) =>
            clerkCall(async () => {
              const { isLoaded, setActive } = latest.current;
              if (!isLoaded) throw notReady();
              await setActive({ organization: input.orgId });
              return input.orgId;
            }),
          ),
          create: fromPromise<string, { name: string }>(({ input }) =>
            clerkCall(async () => {
              const { isLoaded, createOrganization, setActive } = latest.current;
              if (!isLoaded) throw notReady();
              const organization = await createOrganization({ name: input.name });
              await setActive({ organization: organization.id });
              return organization.id;
            }),
          ),
          accept: fromPromise<string, { invitationId: string }>(({ input }) =>
            clerkCall(async () => {
              const { isLoaded, userInvitations, setActive } = latest.current;
              if (!isLoaded) throw notReady();
              const invitation = userInvitations.data?.find(
                (item) => item.id === input.invitationId,
              );
              if (invitation === undefined)
                throw new FlowError("That invitation is no longer valid.");
              const accepted = await invitation.accept();
              await setActive({ organization: accepted.publicOrganizationData.id });
              await userInvitations.revalidate?.();
              return accepted.publicOrganizationData.id;
            }),
          ),
        },
      }),
    [],
  );

  const [state, send] = useMachine(machine, { input: { activeOrgId: orgId ?? null } });

  useEffect(() => {
    send({ type: "SYNC", activeOrgId: orgId ?? null });
  }, [orgId, send]);

  const organizations: ReadonlyArray<OrganizationOption> = (list.userMemberships.data ?? []).map(
    (membership) => ({
      id: membership.organization.id,
      name: membership.organization.name,
      role: roleFromClerk(membership.role),
      isActive: membership.organization.id === (orgId ?? null),
    }),
  );
  const invitations: ReadonlyArray<InvitationOption> = (list.userInvitations.data ?? []).map(
    (invitation) => ({
      id: invitation.id,
      organizationName: invitation.publicOrganizationData.name,
    }),
  );

  return { state, send, organizations, invitations, ready: list.isLoaded };
};

// -- tokens ------------------------------------------------------------------------

/**
 * Calls `onChange` when the active organization changes after mount. The token
 * Clerk hands out next already carries the new `org_id`; what goes stale is any
 * cached response fetched for the old one, so reset the API client's cache here.
 */
export const useOrganizationChange = (onChange: (orgId: string | null) => void) => {
  const { isLoaded, orgId } = useAuth();
  const previous = useRef<string | null | undefined>(undefined);
  const callback = useRef(onChange);
  callback.current = onChange;

  useEffect(() => {
    if (!isLoaded) return;
    const current = orgId ?? null;
    if (previous.current !== undefined && previous.current !== current) callback.current(current);
    previous.current = current;
  }, [isLoaded, orgId]);
};

/** The session token getter for API requests, plus the org it currently acts for. */
export const useActiveOrgToken = () => {
  const { getToken, orgId, isSignedIn } = useAuth();
  return { getToken, orgId: orgId ?? null, isSignedIn: isSignedIn === true };
};
