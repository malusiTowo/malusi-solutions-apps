import { SignUpPage } from "@repo/auth/next";
import { AuthNotConfigured, AuthShell } from "~/components/auth-shell";
import { env } from "~/env";
import { requestOrigin } from "~/lib/origin";

export default async function SignUp(props: {
  readonly searchParams: Promise<Record<string, string | ReadonlyArray<string> | undefined>>;
}) {
  const { redirect_url: redirectUrl } = await props.searchParams;
  const origin = await requestOrigin();
  return (
    <AuthShell
      title="Create your account"
      description="Start tracking a habit in under a minute. Your team can join you later."
    >
      {env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
        <SignUpPage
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
