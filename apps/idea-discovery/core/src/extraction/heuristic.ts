import type { RawSignal, SignalExtraction, SignalKind } from "../models/discovery";
import { truncate } from "../sources/text";

/**
 * Deterministic, key-free extraction. Used when no ANTHROPIC_API_KEY is set, for
 * the demo session, and for any batch whose AI output fails validation. It is a
 * lexicon matcher, not a model — the UI labels its output accordingly.
 */

export const HEURISTIC_PROMPT_VERSION = "heuristic-v1";

export const THEMES: ReadonlyArray<{ readonly label: string; readonly pattern: RegExp }> = [
  {
    label: "Inventory & ordering",
    pattern:
      /\b(inventor\w*|stock\w*|suppliers?|purchas\w*|re-?order\w*|food waste|wastage|par levels?|counts?)\b/i,
  },
  {
    label: "Scheduling & staffing",
    pattern: /\b(schedul\w*|shifts?|rotas?|roster\w*|staff\w*|timesheets?|clock(ing)? in|swap)\b/i,
  },
  {
    label: "Invoicing & payments",
    pattern:
      /\b(invoic\w*|billing|payments?|payroll|accounting|receipts?|expenses?|quickbooks|xero|bookkeep\w*)\b/i,
  },
  {
    label: "Pricing & value",
    pattern:
      /\b(pric\w*|expensive|overpriced|subscription|fees?|paywall|cost\w*|refund|charg\w*)\b/i,
  },
  {
    label: "Sync & data loss",
    pattern: /\b(sync\w*|lost (my|all)|data loss|disappear\w*|backups?|deleted my|wiped)\b/i,
  },
  {
    label: "Bugs & crashes",
    pattern:
      /\b(crash\w*|bugs?|buggy|freez\w*|glitch\w*|broken|stopped working|doesn'?t work|won'?t (load|open))\b/i,
  },
  {
    label: "Speed & performance",
    pattern: /\b(slow\w*|lag\w*|takes forever|performance|loading)\b/i,
  },
  {
    label: "Login & accounts",
    pattern: /\b(log ?in|sign ?in|passwords?|locked out|2fa|verification code|accounts?)\b/i,
  },
  {
    label: "Integrations & export",
    pattern: /\b(integrat\w*|api|zapier|exports?|imports?|csv|spreadsheets?|excel|pos)\b/i,
  },
  {
    label: "Reporting & insight",
    pattern: /\b(reports?|reporting|analytics|dashboards?|insights?|metrics|kpis?)\b/i,
  },
  {
    label: "Ease of use",
    pattern:
      /\b(confusing|clunky|hard to use|unintuitive|learning curve|interface|ui|ux|too many (steps|clicks))\b/i,
  },
  {
    label: "Support & service",
    pattern: /\b(support|customer service|no response|never (replied|responded)|help ?desk)\b/i,
  },
  { label: "Ads & upsells", pattern: /\b(ads|adverts?|upsell\w*|pop-?ups?)\b/i },
  { label: "Notifications & reminders", pattern: /\b(notifications?|reminders?|alerts?|push)\b/i },
];

const PAIN =
  /\b(frustrat\w*|annoy\w*|hate|terrible|awful|useless|nightmare|painful|broken|crash\w*|waste|struggl\w*|impossible|worst|fail\w*|problem|issue|headache|tedious|manual(ly)?)\b/gi;
const FEATURE =
  /\b(i wish|wish (it|there|they)|please add|would (be nice|love)|feature request|is there (a|any) (tool|app|way)|looking for (a|an)|missing|no way to|should (have|add|let))\b/i;
const WTP =
  /\b(would pay|i'?d pay|happy to pay|willing to pay|pay for|paying (for|\$)|worth (paying|the money)|take my money|switched from|cancel(l?ed)? (my )?subscription|\$\d+)/gi;
const WORKAROUND =
  /\b(spreadsheets?|excel|google sheets|by hand|manually|pen and paper|whiteboard|cobbled|hacked together|scripts?)\b/i;
const PRAISE = /\b(love|great|awesome|amazing|perfect|excellent|fantastic)\b/i;

const KNOWN_COMPETITORS =
  /\b(Toast|Square|Lightspeed|7shifts|Deputy|Homebase|MarketMan|Restaurant365|QuickBooks|Xero|Notion|Airtable|Salesforce|HubSpot|Shopify|Excel|Google Sheets|Slack|Jira|Asana|Trello|Zapier|Stripe)\b/g;

export const themesFor = (text: string): string[] => {
  const scored = THEMES.map((t) => ({
    label: t.label,
    hits: (text.match(new RegExp(t.pattern, "gi")) ?? []).length,
  }))
    .filter((t) => t.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  return scored.slice(0, 3).map((t) => t.label);
};

export const extractHeuristic = (signal: RawSignal): SignalExtraction => {
  const text = `${signal.title ?? ""}. ${signal.excerpt}`;
  const painHits = (text.match(PAIN) ?? []).length;
  const wtpCues = [...new Set((text.match(WTP) ?? []).map((m) => m.toLowerCase().trim()))].slice(
    0,
    5,
  );
  const isFeature = FEATURE.test(text);
  const isWorkaround = WORKAROUND.test(text);
  const ratingPain = signal.rating !== null ? (5 - signal.rating) / 4 : 0;

  let kind: SignalKind;
  if (wtpCues.length > 0 && painHits === 0 && !isFeature) kind = "willingness_to_pay";
  else if (isFeature) kind = "feature_request";
  else if (painHits > 0 || ratingPain >= 0.5) kind = "pain";
  else if (isWorkaround) kind = "workaround";
  else if (PRAISE.test(text)) kind = "praise";
  else kind = "pain";

  const painIntensity = Math.min(
    1,
    Math.max(ratingPain, 0.2 + 0.18 * painHits + (isFeature ? 0.15 : 0)),
  );
  const competitors = [
    ...new Set([
      ...(text.match(KNOWN_COMPETITORS) ?? []),
      ...(signal.competitor ? [signal.competitor] : []),
    ]),
  ].slice(0, 5);

  return {
    signalId: signal.id,
    kind,
    summary: truncate(
      signal.title && signal.title.length > 12 ? signal.title : signal.excerpt,
      140,
    ),
    painIntensity: Math.round(painIntensity * 100) / 100,
    wtpCues,
    competitors,
    themes: themesFor(text),
    method: "heuristic",
    model: null,
    promptVersion: HEURISTIC_PROMPT_VERSION,
  };
};
