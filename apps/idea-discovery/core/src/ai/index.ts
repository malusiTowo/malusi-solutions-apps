import { registryLayer } from "@repo/ai";
import { clusterLabelModule, opportunitySynthesisModule, signalExtractionModule } from "./modules";

/** IdeaDiscovery's AI module registry — feeds the generic engine. */
export const IdeaDiscoveryAiRegistry = registryLayer([
  signalExtractionModule,
  clusterLabelModule,
  opportunitySynthesisModule,
]);

export {
  AI_PROMPT_VERSION,
  ClusterLabelOutput,
  clusterLabelModule,
  OpportunitySynthesisOutput,
  opportunitySynthesisModule,
  SignalExtractionOutput,
  signalExtractionModule,
} from "./modules";
export { AI_MODEL, extractJsonObject } from "./json";
