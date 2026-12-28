import { UserButton } from "@clerk/nextjs";
import { AuthGate, OrgSwitcher } from "@repo/auth/next";
import type { Metadata } from "next";
import { AuthNotConfigured } from "~/components/auth-shell";
import { BrandMark } from "~/components/brand";
import { env } from "~/env";
import { AccountPanels } from "./account-panels";

export const metadata: Metadata = { title: "Account — Habitual" };

// Reads the session per request; never prerender it from a keyless build.
export const dynamic = "force-dynamic";

/**
 * Protected twice over: the middleware redirects a signed-out visitor, and the
 * gate checks the session again on the server. Neither is what authorizes data —
 * every panel below reads through the API, which checks on its own.
 */
export default function AccountPage() {
  const configured = !!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && !!env.CLERK_SECRET_KEY;
  return (
    <AuthGate
      configured={configured}
      returnTo="/account"
      notConfigured={
        <main className="mx-auto flex min-h-screen max-w-[28rem] items-center px-6">
          <AuthNotConfigured />
        </main>
      }
    >
      <div className="min-h-screen">
        <header className="border-b border-border">
          <div className="mx-auto flex max-w-[56rem] items-center justify-between gap-4 px-6 py-4">
            <BrandMark />
            <div className="flex items-center gap-3">
              <OrgSwitcher />
              <UserButton />
            </div>
          </div>
        </header>
        <main className="mx-auto flex max-w-[56rem] flex-col gap-8 px-6 py-10">
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold">Account</h1>
            <p className="max-w-prose text-muted-foreground">
              Switch organizations from the header. Your habits stay yours in every one of them;
              keys and members belong to the organization.
            </p>
          </div>
          <AccountPanels />
        </main>
      </div>
    </AuthGate>
  );
}
