import { SignIn } from "@clerk/nextjs";
import { AccessBlocked } from "~/components/shell/access-blocked";
import { clerkConfigured } from "~/lib/viewer";

export default function SignInPage() {
  if (!clerkConfigured()) {
    return (
      <AccessBlocked code="UNCONFIGURED" message="Clerk is not configured for this deployment." />
    );
  }
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <SignIn routing="path" path="/sign-in" forceRedirectUrl="/" />
    </main>
  );
}
