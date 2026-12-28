import { discovery } from "@idea-discovery/core/discovery";
import { fromOutcome, withViewer } from "~/lib/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) =>
  withViewer(async (viewer) => fromOutcome(await discovery.get(viewer.ownerId, (await params).id)));
