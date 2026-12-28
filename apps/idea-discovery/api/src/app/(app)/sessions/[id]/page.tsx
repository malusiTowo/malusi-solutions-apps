import { Suspense } from "react";
import { SessionView } from "~/components/discovery/session-view";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <SessionView key={id} sessionId={id} />
    </Suspense>
  );
}
