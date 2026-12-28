import type { PainCluster, RawSignal } from "../models/discovery";
import type { BuildabilityProposal } from "../scoring/rubric";

/**
 * Key-free opportunity drafts and buildability estimates. Template text, labelled
 * "heuristic draft" in the UI — it exists so the flow works without an AI key.
 */

const REGULATED =
  /\b(health\w*|medical|patients?|hipaa|clinic\w*|bank\w*|loans?|tax\w*|insurance|payroll|children|kids|pharma\w*|gdpr)\b/i;
const HARD_INTEGRATION =
  /\b(pos|point of sale|hardware|printers?|scanners?|bluetooth|erp|sap|bank feeds?|edi|salesforce|oracle|on-?prem\w*)\b/i;
const REUSE: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(sms|text messages?|whatsapp)\b/i, "@repo/sms"],
  [/\b(emails?|newsletters?|digest)\b/i, "@repo/email"],
  [/\b(payments?|subscriptions?|billing|invoic\w*|checkout)\b/i, "@repo/payments (Stripe)"],
  [/\b(summar\w*|classif\w*|ai|assistant|chat)\b/i, "@repo/ai"],
  [/\b(notifications?|reminders?|alerts?|push)\b/i, "@repo/notifications"],
  [/\b(reports?|dashboards?|analytics)\b/i, "Next.js + GraphQL dashboard"],
];
const BIG_SCOPE = /\b(marketplace|platform|social network|erp|all-in-one|everything)\b/i;
const NARROW_THEMES = /notifications|reminders|reporting|invoicing|scheduling|export/i;

const SOLUTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /inventory|ordering/i,
    "A lightweight stock-count and reorder assistant that works from a phone, with supplier order drafts and waste tracking.",
  ],
  [
    /scheduling|staffing/i,
    "A shift-planning tool with self-serve swaps and SMS/WhatsApp confirmations, priced per location rather than per seat.",
  ],
  [
    /invoic|payment/i,
    "An invoice capture and reconciliation helper that reads supplier invoices and flags price changes before they are paid.",
  ],
  [
    /pricing|value/i,
    "A simpler, transparently priced alternative that covers the core job the incumbents overcharge for.",
  ],
  [
    /sync|data loss/i,
    "A reliable, offline-first version of the workflow with visible sync state and automatic backups.",
  ],
  [/bugs|crash/i, "A focused, stable replacement for the flaky part of the incumbent workflow."],
  [
    /integrations|export/i,
    "A connector that moves data between the tools users already have, with clean CSV export.",
  ],
  [
    /reporting|insight/i,
    "A weekly digest that turns existing data into the three numbers an owner actually checks.",
  ],
  [
    /ease of use/i,
    "A guided, opinionated workflow that removes the configuration users complain about.",
  ],
];

export const heuristicSynthesis = (
  cluster: PainCluster,
  members: ReadonlyArray<RawSignal>,
  ctx: { topic: string; icp: string | null },
) => {
  const solution =
    SOLUTIONS.find(([re]) => re.test(cluster.label))?.[1] ??
    `A focused tool that removes the recurring ${cluster.label.toLowerCase()} complaints below.`;
  const competitors = [
    ...new Set(members.map((m) => m.competitor).filter((c): c is string => !!c)),
  ];
  return {
    title: `${cluster.label} for ${ctx.topic}`,
    problemStatement:
      `${members.length} signals describe problems with ${cluster.label.toLowerCase()}` +
      (cluster.keywords.length ? ` (${cluster.keywords.slice(0, 4).join(", ")})` : "") +
      (competitors.length
        ? `, including complaints about ${competitors.slice(0, 3).join(", ")}`
        : "") +
      ".",
    targetUser: ctx.icp ?? `People working on ${ctx.topic}`,
    proposedSolution: solution,
  };
};

export const heuristicBuildability = (
  cluster: PainCluster,
  members: ReadonlyArray<RawSignal>,
  topic: string,
): { proposal: BuildabilityProposal; notes: string } => {
  const corpus = `${topic} ${cluster.label} ${members.map((m) => m.excerpt).join(" ")}`;
  const flagged = members.filter(
    (m) => REGULATED.test(m.excerpt) || HARD_INTEGRATION.test(m.excerpt),
  );
  const regulatedHits = members.filter((m) => REGULATED.test(m.excerpt)).length;
  const integrationHits = members.filter((m) => HARD_INTEGRATION.test(m.excerpt)).length;
  const reuse = REUSE.filter(([re]) => re.test(corpus)).map(([, brick]) => brick);
  const share = (k: number) => k / Math.max(members.length, 1);

  const proposal: BuildabilityProposal = {
    stackReuse: Math.min(1, 0.55 + 0.1 * reuse.length),
    integrationSimplicity: Math.max(0.2, 0.85 - 1.2 * share(integrationHits)),
    regulatorySimplicity: REGULATED.test(`${topic} ${cluster.label}`)
      ? 0.35
      : Math.max(0.3, 0.9 - 1.5 * share(regulatedHits)),
    mvpSize: BIG_SCOPE.test(corpus) ? 0.4 : NARROW_THEMES.test(cluster.label) ? 0.8 : 0.65,
    flaggedSignalIds: flagged.map((m) => m.id),
  };
  const notes =
    `Heuristic estimate. Reuses ${reuse.length ? reuse.join(", ") : "the base Next.js + GraphQL stack"}. ` +
    (integrationHits
      ? `${integrationHits} signal(s) mention hardware/POS/ERP integrations. `
      : "No hard integrations mentioned. ") +
    (regulatedHits || proposal.regulatorySimplicity < 0.5
      ? "Possible regulated data — check before building."
      : "No regulated-data flags.");
  return { proposal, notes };
};
