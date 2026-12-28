import { AiEngineLive } from "@repo/ai";
import { AnthropicLive } from "@repo/ai/anthropic";
import { Layer, ManagedRuntime } from "effect";
import { IdeaDiscoveryAiRegistry } from "../ai";
import { SourceHttpLive } from "../sources/http";
import { AiAvailabilityLive, AnalystLive } from "./analyst";
import { MemoryStoreLive } from "./store";

const AiLive = AiEngineLive.pipe(
  Layer.provide(Layer.merge(IdeaDiscoveryAiRegistry, AnthropicLive)),
);

/** Everything the discovery pipeline needs. Constructing it reads env but dials nothing. */
export const DiscoveryLive = Layer.mergeAll(
  MemoryStoreLive,
  SourceHttpLive,
  AiAvailabilityLive,
  AnalystLive.pipe(Layer.provide(Layer.merge(AiLive, AiAvailabilityLive))),
);

type DiscoveryRuntime = ManagedRuntime.ManagedRuntime<
  Layer.Layer.Success<typeof DiscoveryLive>,
  never
>;

// One runtime per process, surviving Next's dev-mode module reloads like the store does.
export const discoveryRuntime: DiscoveryRuntime = ((
  globalThis as { __ideaDiscoveryRuntime?: DiscoveryRuntime }
).__ideaDiscoveryRuntime ??= ManagedRuntime.make(DiscoveryLive));
