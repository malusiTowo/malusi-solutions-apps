import { discovery } from "@idea-discovery/core/discovery";
import { fromOutcome, withViewer } from "~/lib/route";

export const runtime = "nodejs";

/** Seed a session from the synthetic fixture — no network, no AI. */
export const POST = () =>
  withViewer(async (viewer) => fromOutcome(await discovery.createDemo(viewer.ownerId), 201));
