import { discovery } from "@idea-discovery/core/discovery";
import { fromOutcome, readJson, withViewer } from "~/lib/route";

export const runtime = "nodejs";

/** Apply a triage event (REVIEW, SAVE, DISMISS with a reason, UNDO). Invalid transitions get 409. */
export const POST = (
  request: Request,
  { params }: { params: Promise<{ id: string; oppId: string }> },
) =>
  withViewer(async (viewer) => {
    const body = await readJson(request);
    if (!body.ok) return body.response;
    const { id, oppId } = await params;
    return fromOutcome(await discovery.decide(viewer.ownerId, id, oppId, body.value));
  });
