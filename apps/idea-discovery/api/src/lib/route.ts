import type { Outcome } from "@idea-discovery/core/discovery";
import { NextResponse } from "next/server";
import { resolveViewer, type Viewer } from "./viewer";

const MAX_BODY_BYTES = 64 * 1024;

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });

export const fromOutcome = <A>(outcome: Outcome<A>, status = 200) =>
  outcome.ok ? json(outcome.value, status) : json({ error: outcome.message }, outcome.status);

/** Run `handler` only for an authorised viewer; everyone else gets 401/403/503. */
export async function withViewer(
  handler: (viewer: Viewer) => Promise<Response>,
): Promise<Response> {
  const result = await resolveViewer();
  if (!result.ok) return json({ error: result.message, code: result.code }, result.status);
  return handler(result.viewer);
}

/** Parse a small JSON body, refusing oversized or malformed requests. */
export async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES)
    return { ok: false, response: json({ error: "Request body too large" }, 413) };
  try {
    return { ok: true, value: text ? JSON.parse(text) : {} };
  } catch {
    return { ok: false, response: json({ error: "Request body must be JSON" }, 400) };
  }
}
