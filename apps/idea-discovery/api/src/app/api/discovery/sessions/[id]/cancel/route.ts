import { discovery } from "@idea-discovery/core/discovery";
import { fromOutcome, withViewer } from "~/lib/route";

export const runtime = "nodejs";

export const POST = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  withViewer(async (viewer) =>
    fromOutcome(await discovery.cancel(viewer.ownerId, (await params).id)),
  );
