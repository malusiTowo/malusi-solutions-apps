import { SignInPage } from "@repo/auth/next";
import { AuthNotConfigured, AuthShell } from "~/components/auth-shell";
import { env } from "~/env";
import { requestOrigin } from "~/lib/origin";

export default async function SignIn(props: {
  readonly searchParams: Promise<Record<string, string | ReadonlyArray<string> | undefined>>;
}) {
  const { redirect_url: redirectUrl } = await props.searchParams;
  const origin = await requestOrigin();
  return (
    <AuthShell title="Welcome back" description="Sign in to pick up your streak where you left it.">
      {env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
        <SignInPage
          redirectUrl={redirectUrl}
          fallbackRedirect="/account"
          {...(origin === undefined ? {} : { origin })}
        />
      ) : (
        <AuthNotConfigured />
      )}
    </AuthShell>
  );
}
