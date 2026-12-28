import type { RawSignal, SourceKey } from "../models/discovery";
import { contentHash } from "../sources/text";

/**
 * Synthetic signals for the seeded demo session. Every one is invented — the
 * competitor apps (StockPot, ShiftLoop, LedgerLite) are fictional and no link
 * points at a real post — and each carries `demo: true`, which the UI renders as a
 * "Synthetic demo data" label wherever the signal appears.
 */

export const DEMO_TOPIC = "restaurant back-office";
export const DEMO_ICP = "Independent restaurants with 1–5 locations";
export const DEMO_KEYWORDS = ["inventory", "staff scheduling", "supplier invoices"];

type Seed = readonly [
  source: SourceKey,
  daysAgo: number,
  text: string,
  extra?: { rating?: number; app?: string; thread?: string; title?: string },
];

const SEEDS: ReadonlyArray<Seed> = [
  // inventory & ordering
  [
    "hn",
    12,
    "We still do weekly inventory counts on a clipboard and then type them into a spreadsheet. Takes my kitchen manager four hours every Sunday. Is there a tool that just lets you count stock on a phone?",
    { thread: "t1", title: "Ask HN: How do small restaurants handle inventory?" },
  ],
  [
    "hn",
    12,
    "Same here. Every inventory app we tried assumes you have a barcode on everything. Half our stock is produce and prep containers. I would pay for something that handles par levels for prep.",
    { thread: "t1" },
  ],
  [
    "hn",
    11,
    "The real pain isn't counting, it's reordering. I wish the count turned straight into a supplier order draft instead of me emailing three suppliers manually.",
    { thread: "t1" },
  ],
  [
    "hn",
    40,
    "Food waste tracking is the thing nobody does well. We throw out stock every week and have no idea what it costs us until month end.",
    { thread: "t2", title: "Restaurant owners: what software do you actually pay for?" },
  ],
  [
    "hn",
    39,
    "We pay for StockPot and honestly it's frustrating — the count screen is slow and it crashes when the walk-in has no signal.",
    { thread: "t2" },
  ],
  [
    "apple_app_store",
    5,
    "Inventory counts take forever. Scrolling through 400 items to find shallots is painful. Needs search by storage area.",
    { rating: 2, app: "StockPot" },
  ],
  [
    "apple_app_store",
    9,
    "Used to love it, now the reorder suggestions are useless. Suggested 40kg of butter. Missing any way to set par levels per day of week.",
    { rating: 2, app: "StockPot" },
  ],
  [
    "apple_app_store",
    20,
    "Lost a whole inventory count when the app froze. Had to redo the walk-in by hand. Terrible.",
    { rating: 1, app: "StockPot" },
  ],
  [
    "apple_app_store",
    33,
    "Please add the ability to count by storage location. We count dry store, walk-in and bar separately and the app mixes them.",
    { rating: 3, app: "StockPot" },
  ],
  [
    "apple_app_store",
    61,
    "Too expensive for a single site. $189 a month for inventory and I still export to Excel to see food cost.",
    { rating: 2, app: "StockPot" },
  ],
  [
    "hn",
    70,
    "Built a Google Sheets + Apps Script hack for our supplier orders because nothing on the market fit a 30-cover restaurant. Would happily pay $50/month to stop maintaining it.",
    {
      thread: "t3",
      title: "Show HN: I automated my restaurant's supplier orders with a spreadsheet",
    },
  ],
  [
    "hn",
    70,
    "This is a real gap. Every supplier has a different ordering portal, and none of them talk to the inventory tool.",
    { thread: "t3" },
  ],
  [
    "paste",
    3,
    "Interview, Bistro owner (2 sites): 'Ordering is the job I hate most. I do it at midnight after service, from memory, and I always forget something.'",
  ],
  [
    "paste",
    6,
    "Interview, kitchen manager: 'We over-order dairy every week because nobody trusts the stock count. I'd pay for counts I could trust.'",
  ],
  [
    "apple_app_store",
    15,
    "Stock counts don't carry over between locations. We run two sites and have to count everything twice.",
    { rating: 2, app: "StockPot" },
  ],
  [
    "hn",
    55,
    "Inventory software for restaurants is priced for chains. A single site doesn't need forecasting, it needs a fast count and a supplier order.",
    { thread: "t2" },
  ],

  // scheduling & staffing
  [
    "hn",
    8,
    "Staff scheduling for a restaurant is a nightmare. People swap shifts over WhatsApp and the rota on the wall is always wrong.",
    { thread: "t4", title: "Ask HN: Is there a simple shift scheduling app for small teams?" },
  ],
  [
    "hn",
    8,
    "We tried ShiftLoop. It's fine for big chains but the per-seat pricing kills you when half your staff are part-time. I'd pay per location, not per head.",
    { thread: "t4" },
  ],
  [
    "hn",
    7,
    "Biggest issue is last-minute cover. I wish I could text everyone available and let the first yes take the shift automatically.",
    { thread: "t4" },
  ],
  [
    "apple_app_store",
    4,
    "Shift swap requests never notify the manager. Found out someone swapped when they didn't show up. Useless.",
    { rating: 1, app: "ShiftLoop" },
  ],
  [
    "apple_app_store",
    14,
    "Clocking in fails half the time because of location permissions. Staff end up writing times on paper anyway.",
    { rating: 2, app: "ShiftLoop" },
  ],
  [
    "apple_app_store",
    26,
    "Pricing went up again. Paying per employee for 25 part-timers is crazy for a small restaurant.",
    { rating: 2, app: "ShiftLoop" },
  ],
  [
    "apple_app_store",
    45,
    "Schedules look great on desktop but the phone view is confusing. Staff can't find their own shifts.",
    { rating: 3, app: "ShiftLoop" },
  ],
  [
    "hn",
    95,
    "We moved our schedule back to a shared Google Sheet. Clunky but at least everyone can see it.",
    { thread: "t5", title: "What tools do you use to run a small hospitality business?" },
  ],
  [
    "paste",
    3,
    "Interview, café manager: 'I spend Thursday afternoons building next week's rota and then redo it Saturday when two people swap.'",
  ],
  [
    "paste",
    2,
    "Interview, head chef: 'If someone calls in sick at 5pm I'm phoning people one by one. It's the worst part of the job.'",
  ],
  [
    "apple_app_store",
    3,
    "Can't see who is available before publishing the rota. I wish staff availability showed up while I schedule.",
    { rating: 2, app: "ShiftLoop" },
  ],
  [
    "hn",
    9,
    "Rota tools assume everyone works fixed shifts. Restaurants run split shifts and nobody handles them well.",
    { thread: "t4" },
  ],

  // invoicing & payments
  [
    "hn",
    15,
    "Supplier invoices are a mess. Prices creep up a few pence at a time and nobody notices until the margin is gone.",
    { thread: "t6", title: "Ask HN: Tools for tracking supplier price changes?" },
  ],
  [
    "hn",
    15,
    "I'd pay for something that reads supplier invoices and flags price changes before I approve payment. Right now it's a shoebox and my accountant.",
    { thread: "t6" },
  ],
  [
    "hn",
    14,
    "Matching invoices to deliveries is manual and painful. Short deliveries get paid in full all the time.",
    { thread: "t6" },
  ],
  [
    "apple_app_store",
    6,
    "Invoice scanning gets totals wrong constantly. I end up retyping every invoice into LedgerLite by hand.",
    { rating: 2, app: "LedgerLite" },
  ],
  [
    "apple_app_store",
    18,
    "Syncing to my accounting software duplicates bills. Spent an evening deleting duplicates.",
    { rating: 1, app: "LedgerLite" },
  ],
  [
    "apple_app_store",
    52,
    "Missing any way to compare invoice prices against last month. That's the one thing I need.",
    { rating: 3, app: "LedgerLite" },
  ],
  [
    "paste",
    4,
    "Accountant (serves 12 restaurants): 'Every client sends invoices differently — photos, emails, paper. Reconciliation is most of my bill to them.'",
  ],

  // pricing & value of incumbents
  [
    "apple_app_store",
    10,
    "Way overpriced for what it does. Cancelled my subscription and went back to spreadsheets.",
    { rating: 1, app: "StockPot" },
  ],
  [
    "apple_app_store",
    22,
    "The subscription costs more than my dishwasher lease. Features are fine, price is not.",
    { rating: 2, app: "ShiftLoop" },
  ],
  [
    "apple_app_store",
    37,
    "Charged me after I cancelled and support never replied about the refund.",
    { rating: 1, app: "LedgerLite" },
  ],

  // reporting & insight
  [
    "hn",
    30,
    "What I actually want is a weekly report with three numbers: food cost %, labour cost %, and waste. Every dashboard gives me forty charts instead.",
    { thread: "t7", title: "Ask HN: What metrics do restaurant owners actually look at?" },
  ],
  [
    "hn",
    29,
    "Our POS has reports but they don't include labour or inventory, so I'm stitching exports together in Excel every Monday.",
    { thread: "t7" },
  ],
  [
    "apple_app_store",
    48,
    "Reports are buried three menus deep and can't be exported. Please add a simple weekly summary email.",
    { rating: 3, app: "StockPot" },
  ],

  // sync & reliability
  [
    "apple_app_store",
    7,
    "Data disappeared after the update. Two weeks of counts gone and no backup.",
    { rating: 1, app: "StockPot" },
  ],
  [
    "apple_app_store",
    28,
    "Doesn't sync between my phone and the office iPad. Two different stock levels for the same item.",
    { rating: 2, app: "StockPot" },
  ],

  // noise and praise (kept to show they don't cluster)
  [
    "hn",
    60,
    "Honestly the hardest part of running a restaurant is the hours, not the software.",
    { thread: "t8", title: "Running a restaurant as a software engineer" },
  ],
  [
    "apple_app_store",
    12,
    "Love the new recipe costing screen, great update!",
    { rating: 5, app: "LedgerLite" },
  ],
  [
    "hn",
    200,
    "Has anyone used a POS that integrates with a delivery platform without double-entering menus?",
    { thread: "t9", title: "Ask HN: Restaurant POS recommendations" },
  ],
];

export const demoSignals = (now = new Date()): RawSignal[] =>
  SEEDS.map(([source, daysAgo, text, extra], i) => {
    const id = `demo-${i + 1}`;
    return {
      id: `demo:${id}`,
      sourceKey: source,
      externalId: id,
      url: null,
      urlLabel: "Synthetic demo signal — no original source",
      title: extra?.title ?? null,
      excerpt: text,
      rating: extra?.rating ?? null,
      publishedAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
      points: source === "hn" && extra?.title ? 40 + ((i * 37) % 200) : null,
      comments: source === "hn" && extra?.title ? 10 + ((i * 13) % 80) : null,
      threadId: extra?.thread ? `demo-${extra.thread}` : extra?.app ? `demo-app-${extra.app}` : id,
      competitor: extra?.app ?? null,
      contentHash: contentHash(text),
      demo: true,
    };
  });
