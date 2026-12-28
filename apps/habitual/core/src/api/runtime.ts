import {
  type ApiKeyService,
  ApiKeyServiceLive,
  type AuthConfig,
  AuthConfigLive,
  type Authenticator,
  AuthenticatorWithApiKeysLive,
} from "@repo/auth";
import { SentLive, type SmsProvider } from "@repo/sms";
import { Layer, ManagedRuntime } from "effect";
import { ApiKeyStoreLive, type Database, DatabaseLive } from "../db";

/**
 * Habitual's service environment. `AppEnv` is the set of Effect services the app
 * runtime provides. Add services here (e.g. the AI engine) as features land, and
 * every resolver gets them for free.
 *
 * This module is deliberately separate from `./builder` and `./schema`: building the
 * schema must never construct a runtime, so that `scripts/schema.ts` can emit
 * `schema.graphql` on a box with no environment at all.
 */
export type AppEnv = Database | SmsProvider | AuthConfig | Authenticator | ApiKeyService;

/**
 * The app layer over a given database and auth config — production passes the
 * env-reading layers, tests pass PGlite and an explicit config.
 *
 * `mergeAll` builds every branch the first time the runtime is used, so each
 * layer must be constructible without its credentials — `SentLive` defers a
 * missing key to the first send, and `AuthConfigLive` treats every Clerk variable
 * as optional, rather than failing here and taking down unrelated resolvers.
 */
export const makeAppLayer = (layers: {
  readonly database: Layer.Layer<Database>;
  readonly authConfig: Layer.Layer<AuthConfig>;
}): Layer.Layer<AppEnv> => {
  const apiKeys = ApiKeyServiceLive().pipe(
    Layer.provide(
      Layer.mergeAll(ApiKeyStoreLive.pipe(Layer.provide(layers.database)), layers.authConfig),
    ),
  );
  const auth = AuthenticatorWithApiKeysLive.pipe(
    Layer.provideMerge(apiKeys),
    Layer.provideMerge(layers.authConfig),
  );
  return Layer.mergeAll(layers.database, SentLive, auth);
};

export const AppLive: Layer.Layer<AppEnv> = makeAppLayer({
  database: DatabaseLive,
  authConfig: AuthConfigLive,
});

/** Singleton runtime reused across serverless invocations. */
export const runtime = ManagedRuntime.make(AppLive);
