import { Context, Data, Effect, Layer } from "effect";
import { type DiscoverySession, type SessionSummary, summarizeSession } from "../models/discovery";

export class NotFoundError extends Data.TaggedError("NotFoundError")<{
  readonly reason: "session" | "opportunity";
  readonly message: string;
}> {}

/**
 * Session persistence behind a tag, so the prototype's in-memory map can be swapped
 * for the Drizzle tables in the spec without touching the pipeline. Every read is
 * scoped by owner: another owner's id is indistinguishable from a missing one.
 */
export class DiscoveryStore extends Context.Tag("@idea-discovery/core/DiscoveryStore")<
  DiscoveryStore,
  {
    readonly list: (ownerId: string) => Effect.Effect<SessionSummary[]>;
    readonly get: (ownerId: string, id: string) => Effect.Effect<DiscoverySession, NotFoundError>;
    readonly put: (session: DiscoverySession) => Effect.Effect<void>;
    readonly update: (
      ownerId: string,
      id: string,
      f: (s: DiscoverySession) => DiscoverySession,
    ) => Effect.Effect<DiscoverySession, NotFoundError>;
  }
>() {}

export const makeMemoryStore = (
  sessions = new Map<string, DiscoverySession>(),
): Context.Tag.Service<typeof DiscoveryStore> => {
  const find = (ownerId: string, id: string) => {
    const s = sessions.get(id);
    return s && s.ownerId === ownerId
      ? Effect.succeed(s)
      : Effect.fail(new NotFoundError({ reason: "session", message: "Session not found" }));
  };
  return {
    list: (ownerId) =>
      Effect.sync(() =>
        [...sessions.values()]
          .filter((s) => s.ownerId === ownerId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(summarizeSession),
      ),
    get: find,
    put: (session) => Effect.sync(() => void sessions.set(session.id, session)),
    update: (ownerId, id, f) =>
      Effect.flatMap(find(ownerId, id), (s) =>
        Effect.sync(() => {
          const next = f(s);
          sessions.set(id, next);
          return next;
        }),
      ),
  };
};

// Pinned on globalThis so Next's dev-mode module reloads don't wipe the sessions.
const globalSessions = ((
  globalThis as { __ideaDiscoverySessions?: Map<string, DiscoverySession> }
).__ideaDiscoverySessions ??= new Map());

export const MemoryStoreLive: Layer.Layer<DiscoveryStore> = Layer.sync(DiscoveryStore, () =>
  makeMemoryStore(globalSessions),
);
