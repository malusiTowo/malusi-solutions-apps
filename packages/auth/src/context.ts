import { Context, Data, Effect } from "effect";

export interface AuthContext {
  readonly userId: string | null;
  readonly sessionId: string | null;
}

export const anonymous: AuthContext = { userId: null, sessionId: null };

export class UnauthorizedError extends Data.TaggedError("UnauthorizedError")<{
  readonly message: string;
}> {}

/** Effect service carrying the resolved auth context for the current request. */
export class CurrentUser extends Context.Tag("@repo/auth/CurrentUser")<
  CurrentUser,
  AuthContext
>() {}

/** Succeeds with the signed-in user id, or fails with `UnauthorizedError`. */
export const requireUserId: Effect.Effect<string, UnauthorizedError, CurrentUser> = Effect.flatMap(
  CurrentUser,
  (auth) =>
    auth.userId
      ? Effect.succeed(auth.userId)
      : Effect.fail(new UnauthorizedError({ message: "Not authenticated" })),
);
