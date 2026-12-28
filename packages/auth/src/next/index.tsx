import { OrganizationSwitcher, SignIn, SignUp } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { safeRedirectPath } from "../redirect";
import { type ClerkAppearance, clerkAppearance } from "./appearance";

/**
 * Next.js auth UI. Server components: they render Clerk's prebuilt (client)
 * components themed from `@repo/design`, and `AuthGate` checks the session on the
 * server. The product page owns layout, so these carry no styling of their own.
 *
 * Every redirect target goes through `safeRedirectPath`, so a crafted
 * `?redirect_url=` can only ever point back into this app.
 */

export { type ClerkAppearance, clerkAppearance } from "./appearance";

export interface AuthPageProps {
  /** The raw `redirect_url` search param, if any. Validated here. */
  readonly redirectUrl?: string | ReadonlyArray<string> | undefined;
  readonly fallbackRedirect?: string;
  readonly appearance?: ClerkAppearance;
  readonly signInPath?: string;
  readonly signUpPath?: string;
  /** This app's origin, so Clerk's absolute same-origin return URLs are honoured. */
  readonly origin?: string;
}

const target = (props: AuthPageProps): string =>
  safeRedirectPath(
    typeof props.redirectUrl === "string" ? props.redirectUrl : undefined,
    props.fallbackRedirect ?? "/",
    { origin: props.origin },
  );

export function SignInPage(props: AuthPageProps) {
  return (
    <SignIn
      routing="path"
      path={props.signInPath ?? "/sign-in"}
      signUpUrl={props.signUpPath ?? "/sign-up"}
      forceRedirectUrl={target(props)}
      appearance={props.appearance ?? clerkAppearance()}
    />
  );
}

export function SignUpPage(props: AuthPageProps) {
  return (
    <SignUp
      routing="path"
      path={props.signUpPath ?? "/sign-up"}
      signInUrl={props.signInPath ?? "/sign-in"}
      forceRedirectUrl={target(props)}
      appearance={props.appearance ?? clerkAppearance()}
    />
  );
}

export interface OrgSwitcherProps {
  /** Where to land after switching or creating; defaults to staying on the page. */
  readonly afterChangeUrl?: string;
  /** Allow acting as yourself, outside any organization. */
  readonly allowPersonal?: boolean;
  readonly appearance?: ClerkAppearance;
}

/**
 * Switches the session's active organization. The next session token carries the
 * new `org_id`, so every GraphQL request after the switch acts for it — there is
 * no client-side org argument to keep in sync.
 */
export function OrgSwitcher(props: OrgSwitcherProps) {
  const after =
    props.afterChangeUrl === undefined ? undefined : safeRedirectPath(props.afterChangeUrl);
  return (
    <OrganizationSwitcher
      hidePersonal={props.allowPersonal === false}
      {...(after === undefined
        ? {}
        : {
            afterSelectOrganizationUrl: after,
            afterCreateOrganizationUrl: after,
            afterSelectPersonalUrl: after,
          })}
      appearance={props.appearance ?? clerkAppearance()}
    />
  );
}

export interface AuthGateProps {
  readonly children: ReactNode;
  /** False when Clerk is not configured: renders `notConfigured` instead of redirecting. */
  readonly configured: boolean;
  /** The path to come back to after signing in. */
  readonly returnTo: string;
  readonly notConfigured?: ReactNode;
  /** Rendered for a signed-in user with no active organization, when given. */
  readonly noOrganization?: ReactNode;
  readonly signInPath?: string;
}

/**
 * Server-side page guard: redirects a signed-out visitor to sign-in, with a
 * validated return path. UX only — data is authorized by the API, not by this.
 */
export async function AuthGate(props: AuthGateProps) {
  if (!props.configured) return <>{props.notConfigured ?? null}</>;
  const session = await auth();
  if (!session.userId) {
    const returnTo = encodeURIComponent(safeRedirectPath(props.returnTo));
    redirect(`${safeRedirectPath(props.signInPath ?? "/sign-in")}?redirect_url=${returnTo}`);
  }
  if (props.noOrganization !== undefined && !session.orgId) return <>{props.noOrganization}</>;
  return <>{props.children}</>;
}
