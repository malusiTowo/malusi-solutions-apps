import { NextResponse } from "next/server";
import { env } from "~/env";
import { prototypesEnabled } from "~/prototype/gate";

/**
 * Checked per request rather than at build time, so one build can be opened or
 * closed by its environment. The prototype layout repeats the check.
 */
export function proxy() {
  if (!prototypesEnabled(env)) return new NextResponse("Not found", { status: 404 });
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = { matcher: ["/prototype", "/prototype/:path*"] };
