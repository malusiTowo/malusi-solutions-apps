import { discovery } from "@idea-discovery/core/discovery";
import { fromOutcome, readJson, withViewer } from "~/lib/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = () =>
  withViewer(async (viewer) => fromOutcome(await discovery.list(viewer.ownerId)));

/** Create a session and start its run in the background. */
export const POST = (request: Request) =>
  withViewer(async (viewer) => {
    const body = await readJson(request);
    if (!body.ok) return body.response;
    return fromOutcome(await discovery.create(viewer.ownerId, body.value), 201);
  });
