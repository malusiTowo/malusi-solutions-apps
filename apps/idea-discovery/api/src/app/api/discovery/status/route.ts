import { discovery } from "@idea-discovery/core/discovery";
import { json, withViewer } from "~/lib/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = () =>
  withViewer(async (viewer) => json({ ...(await discovery.status()), accessMode: viewer.mode }));
