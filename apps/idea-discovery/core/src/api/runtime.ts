import { AiEngine, AiEngineLive } from "@repo/ai";
import { AnthropicLive } from "@repo/ai/anthropic";
import { Layer, ManagedRuntime } from "effect";
import { IdeaDiscoveryAiRegistry } from "../ai";
import { type Database, DatabaseLive } from "../db";

/**
 * IdeaDiscovery's service environment. `AppEnv` is the set of Effect services
 * every resolver can reach.
 *
 * The AI engine is wired in from the start so `runEffect(ctx, AiEngine)` works
 * without further plumbing. Modules are registered in `../ai`; the engine only talks
 * to Anthropic when something actually calls it, so a product with no
 * ANTHROPIC_API_KEY still boots. The discovery prototype has its own runtime in
 * `../discovery/runtime.ts`.
 *
 * This module is deliberately separate from `./builder` and `./schema`: building the
 * schema must never construct a runtime, so that `scripts/schema.ts` can emit
 * `schema.graphql` on a box with no environment at all.
 */
export type AppEnv = Database | AiEngine;

const AiLive = AiEngineLive.pipe(
  Layer.provide(Layer.merge(IdeaDiscoveryAiRegistry, AnthropicLive)),
);

export const AppLive = Layer.merge(DatabaseLive, AiLive);

/** Singleton runtime reused across serverless invocations. */
export const runtime = ManagedRuntime.make(AppLive);
