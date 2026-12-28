import { env } from "~/env";

// Node runtime: the dev store writes to the local filesystem.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Local API for the dev annotation overlay (`@repo/annotate`). Notes are stored in
 * `apps/habitual/.prototype/annotations.json` for the builder bot to read.
 *
 * `process.env.NODE_ENV` is inlined at build time, so a production build compiles this
 * down to the 404 and never bundles the store. At runtime the handler applies the same
 * gate again and also refuses on Vercel, whatever `ANNOTATE_DEV_API` says.
 */
async function handle(request: Request): Promise<Response> {
  if (process.env.NODE_ENV !== "production") {
    const { handleAnnotationsRequest } = await import("@repo/annotate/server");
    return handleAnnotationsRequest(request, {
      product: "habitual",
      env: {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL: env.VERCEL,
        VERCEL_ENV: env.VERCEL_ENV,
        ANNOTATE_DEV_API: env.ANNOTATE_DEV_API,
        ANNOTATE_DEV_TOKEN: env.ANNOTATE_DEV_TOKEN,
        ANNOTATE_DEV_HOSTS: env.ANNOTATE_DEV_HOSTS,
      },
    });
  }
  return new Response("Not Found", { status: 404 });
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
