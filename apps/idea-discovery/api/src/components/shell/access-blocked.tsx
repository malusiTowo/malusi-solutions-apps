import { Lock } from "lucide-react";

const COPY = {
  FORBIDDEN: {
    title: "This account isn't on the allow-list",
    body: "Idea Discovery is an internal tool. Ask an admin to add your Clerk user id to IDEA_DISCOVERY_ALLOWED_USER_IDS.",
  },
  UNCONFIGURED: {
    title: "Access isn't configured yet",
    body: "Set CLERK_SECRET_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and IDEA_DISCOVERY_ALLOWED_USER_IDS. For local development only, IDEA_DISCOVERY_DEV_LOCAL_MODE=1 opens the app without sign-in (it is ignored in production builds).",
  },
} as const;

export function AccessBlocked({
  code,
  message,
}: {
  code: "FORBIDDEN" | "UNCONFIGURED";
  message: string;
}) {
  const copy = COPY[code];
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
      <div className="max-w-[28rem] space-y-4">
        <span className="grid size-10 place-items-center rounded-control bg-surface-muted">
          <Lock className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <h1 className="text-2xl">{copy.title}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{copy.body}</p>
        <p className="text-xs text-subtle">{message}</p>
      </div>
    </main>
  );
}
