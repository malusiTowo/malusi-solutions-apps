import { isLocale } from "@mso-site/core/content";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/**
 * Locale routing:
 * - English stays unprefixed; rewrite `/…` → `/en/…` internally.
 * - `/en/…` redirects permanently to the unprefixed path.
 * - Prefixed locales (`/fr`, `/es`, `/zh`) pass through.
 * - An unknown first segment that looks like a locale (e.g. `/de`) 404s via the
 *   `[lang]` route's `generateStaticParams` / notFound — this proxy only rewrites
 *   and redirects known patterns. Static assets and `/api` are excluded.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const segments = pathname.split("/").filter(Boolean);
  const first = segments[0];

  if (first === "en") {
    const url = request.nextUrl.clone();
    url.pathname = "/" + segments.slice(1).join("/");
    return NextResponse.redirect(url, 308);
  }

  if (isLocale(first)) return NextResponse.next();

  // Two-letter unknown prefixes (e.g. `/de`) must 404 rather than look like an
  // English page named "de".
  if (first !== undefined && /^[a-z]{2}$/i.test(first) && first !== "en") {
    const url = request.nextUrl.clone();
    url.pathname = "/en/__missing";
    return NextResponse.rewrite(url);
  }

  const url = request.nextUrl.clone();
  url.pathname = "/en" + (pathname === "/" ? "" : pathname);
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: [
    // Skip API, Next internals, common static files, and the share image.
    "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|share.png|.*\\..*).*)",
  ],
};
