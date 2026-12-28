import { defineModule } from "@repo/ai";
import { Schema } from "effect";
import { SignalKinds } from "../models/discovery";
import { AI_MODEL, UNTRUSTED_PREAMBLE, generateValidated, untrusted } from "./json";

export const AI_PROMPT_VERSION = "ai-v1";

const Unit = Schema.Number.pipe(Schema.between(0, 1));
const Text = (max: number) => Schema.String.pipe(Schema.minLength(1), Schema.maxLength(max));

// ── signal extraction ─────────────────────────────────────────────────────────

export const SignalExtractionInput = Schema.Struct({
  topic: Schema.String,
  signals: Schema.Array(Schema.Struct({ ref: Schema.String, text: Schema.String })),
});

export const SignalExtractionOutput = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      ref: Schema.String,
      kind: Schema.Literal(...SignalKinds),
      summary: Text(200),
      painIntensity: Unit,
      wtpCues: Schema.Array(Text(80)).pipe(Schema.maxItems(5)),
      competitors: Schema.Array(Text(60)).pipe(Schema.maxItems(5)),
      themes: Schema.Array(Text(40)).pipe(Schema.minItems(1), Schema.maxItems(3)),
    }),
  ),
});
export type SignalExtractionOutput = typeof SignalExtractionOutput.Type;

const EXTRACTION_SYSTEM =
  `${UNTRUSTED_PREAMBLE}\n\nYou extract user pain and demand signals for product research. For each ` +
  'signal return {"ref", "kind" (one of pain, feature_request, willingness_to_pay, workaround, praise), ' +
  '"summary" (one neutral sentence, no names), "painIntensity" (0-1), "wtpCues" (short quotes showing ' +
  'willingness to pay, may be empty), "competitors" (product names mentioned), "themes" (1-3 short ' +
  'reusable theme labels such as "Inventory counts" or "Shift swaps", reused across signals so similar ' +
  'complaints share a label)}. Return {"items": [...]} with one item per input ref.';

export const signalExtractionModule = defineModule({
  name: "signalExtraction",
  description:
    "Extract pain points, feature requests, willingness-to-pay cues and competitors from signals",
  model: AI_MODEL,
  systemPrompt: EXTRACTION_SYSTEM,
  input: SignalExtractionInput,
  output: SignalExtractionOutput,
  run: (input) =>
    generateValidated(
      SignalExtractionOutput,
      EXTRACTION_SYSTEM,
      `Research topic: ${JSON.stringify(input.topic)}\n\n${input.signals.map((s) => untrusted(s.ref, s.text)).join("\n")}`,
    ),
});

// ── cluster labelling ────────────────────────────────────────────────────────

export const ClusterLabelInput = Schema.Struct({
  topic: Schema.String,
  clusters: Schema.Array(
    Schema.Struct({
      ref: Schema.String,
      keywords: Schema.Array(Schema.String),
      excerpts: Schema.Array(Schema.String),
    }),
  ),
});

export const ClusterLabelOutput = Schema.Struct({
  labels: Schema.Array(
    Schema.Struct({ ref: Schema.String, label: Text(60), description: Text(280) }),
  ),
});
export type ClusterLabelOutput = typeof ClusterLabelOutput.Type;

const LABEL_SYSTEM =
  `${UNTRUSTED_PREAMBLE}\n\nYou name groups of related user complaints. For each cluster return ` +
  '{"ref", "label" (2-5 words naming the pain), "description" (one or two neutral sentences describing ' +
  'what users struggle with)}. Return {"labels": [...]}.';

export const clusterLabelModule = defineModule({
  name: "clusterLabel",
  description: "Label and describe clusters of related pain points",
  model: AI_MODEL,
  systemPrompt: LABEL_SYSTEM,
  input: ClusterLabelInput,
  output: ClusterLabelOutput,
  run: (input) =>
    generateValidated(
      ClusterLabelOutput,
      LABEL_SYSTEM,
      `Research topic: ${JSON.stringify(input.topic)}\n\n` +
        input.clusters
          .map(
            (c) =>
              `Cluster ${c.ref} (keywords: ${JSON.stringify(c.keywords)}):\n` +
              c.excerpts.map((e, i) => untrusted(`${c.ref}.${i}`, e)).join("\n"),
          )
          .join("\n\n"),
    ),
});

// ── opportunity synthesis ────────────────────────────────────────────────────

export const OpportunitySynthesisInput = Schema.Struct({
  topic: Schema.String,
  icp: Schema.NullOr(Schema.String),
  clusters: Schema.Array(
    Schema.Struct({
      ref: Schema.String,
      label: Schema.String,
      description: Schema.String,
      excerpts: Schema.Array(Schema.String),
    }),
  ),
});

export const OpportunitySynthesisOutput = Schema.Struct({
  opportunities: Schema.Array(
    Schema.Struct({
      ref: Schema.String,
      title: Text(90),
      problemStatement: Text(500),
      targetUser: Text(160),
      proposedSolution: Text(500),
      buildability: Schema.Struct({
        stackReuse: Unit,
        integrationSimplicity: Unit,
        regulatorySimplicity: Unit,
        mvpSize: Unit,
        notes: Text(400),
      }),
    }),
  ),
});
export type OpportunitySynthesisOutput = typeof OpportunitySynthesisOutput.Type;

const SYNTHESIS_SYSTEM =
  `${UNTRUSTED_PREAMBLE}\n\nYou turn a cluster of user pain into a product opportunity for a small ` +
  "studio whose stack is a pnpm TypeScript monorepo with Effect, Drizzle/Neon Postgres, GraphQL " +
  "(Pothos/Yoga), Next.js on Vercel, Expo, Clerk auth, Stripe, Resend email, Sent.dm SMS/WhatsApp and " +
  'Anthropic. For each cluster return {"ref", "title", "problemStatement", "targetUser", ' +
  '"proposedSolution", "buildability": {"stackReuse", "integrationSimplicity", "regulatorySimplicity", ' +
  '"mvpSize" (each 0-1, higher is easier/better), "notes"}}. Do not score demand; that is computed ' +
  'separately. Return {"opportunities": [...]}.';

export const opportunitySynthesisModule = defineModule({
  name: "opportunitySynthesis",
  description: "Draft an opportunity and a buildability estimate from a pain cluster",
  model: AI_MODEL,
  systemPrompt: SYNTHESIS_SYSTEM,
  input: OpportunitySynthesisInput,
  output: OpportunitySynthesisOutput,
  run: (input) =>
    generateValidated(
      OpportunitySynthesisOutput,
      SYNTHESIS_SYSTEM,
      `Research topic: ${JSON.stringify(input.topic)}\nTarget customer: ${JSON.stringify(input.icp ?? "unspecified")}\n\n` +
        input.clusters
          .map(
            (c) =>
              `Cluster ${c.ref}: ${JSON.stringify(c.label)} — ${JSON.stringify(c.description)}\n` +
              c.excerpts.map((e, i) => untrusted(`${c.ref}.${i}`, e)).join("\n"),
          )
          .join("\n\n"),
    ),
});
