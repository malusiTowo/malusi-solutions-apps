import { discovery } from "@idea-discovery/core/discovery";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { FeedbackOverlay } from "~/components/feedback/feedback-overlay";
import { AppShell } from "~/components/shell/app-shell";
import { AccessBlocked } from "~/components/shell/access-blocked";
import { env } from "~/env";
import { resolveViewer } from "~/lib/viewer";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const result = await resolveViewer();
  if (!result.ok) {
    if (result.code === "UNAUTHENTICATED") redirect("/sign-in");
    return <AccessBlocked code={result.code} message={result.message} />;
  }
  const { aiAvailable } = await discovery.status();
  return (
    <>
      <AppShell aiAvailable={aiAvailable} accessMode={result.viewer.mode}>
        {children}
      </AppShell>
      {env.NODE_ENV !== "production" && (
        <Suspense>
          <FeedbackOverlay />
        </Suspense>
      )}
    </>
  );
}
