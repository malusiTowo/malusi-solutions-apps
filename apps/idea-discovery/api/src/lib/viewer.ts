import { auth } from "@clerk/nextjs/server";
import { env } from "~/env";
import {
  accessMode,
  authorize,
  DEV_LOCAL_OWNER_ID,
  parseAllowList,
  type AccessMode,
} from "./access";

export interface Viewer {
  readonly ownerId: string;
  readonly mode: Exclude<AccessMode, "unconfigured">;
}

export type ViewerResult =
  | { readonly ok: true; readonly viewer: Viewer }
  | {
      readonly ok: false;
      readonly status: 401 | 403 | 503;
      readonly code: "UNAUTHENTICATED" | "FORBIDDEN" | "UNCONFIGURED";
      readonly message: string;
    };

export const clerkConfigured = () =>
  !!env.CLERK_SECRET_KEY && !!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

export const currentAccessMode = (): AccessMode =>
  accessMode({
    nodeEnv: env.NODE_ENV,
    devLocalMode: env.IDEA_DISCOVERY_DEV_LOCAL_MODE,
    clerkConfigured: clerkConfigured(),
  });

/** Server-side gate shared by every page and API route. */
export async function resolveViewer(): Promise<ViewerResult> {
  const mode = currentAccessMode();
  if (mode === "dev-local") return { ok: true, viewer: { ownerId: DEV_LOCAL_OWNER_ID, mode } };
  if (mode === "unconfigured") {
    return {
      ok: false,
      status: 503,
      code: "UNCONFIGURED",
      message: "Access is not configured. Set the Clerk keys and IDEA_DISCOVERY_ALLOWED_USER_IDS.",
    };
  }
  const { userId } = await auth();
  const result = authorize(userId, parseAllowList(env.IDEA_DISCOVERY_ALLOWED_USER_IDS));
  if (result.ok) return { ok: true, viewer: { ownerId: result.ownerId, mode } };
  return {
    ok: false,
    status: result.status,
    code: result.code,
    message:
      result.code === "UNAUTHENTICATED"
        ? "Sign in to continue."
        : "Your account is not on the allow-list for this tool.",
  };
}
