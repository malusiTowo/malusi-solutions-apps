import { index, integer, pgTable, primaryKey, text, timestamp, uuid } from "@repo/db/pg";
import { BudgetOptions } from "../content/budgets";
import { ServiceSlugs } from "../content/services";

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/**
 * - `received`: stored, and nothing has been emailed yet.
 * - `notified`: the notification reached the email provider.
 * - `undelivered`: it didn't, so someone has to read the lead here.
 */
export const LeadStatuses = ["received", "notified", "undelivered"] as const;

/** Enquiries from the contact form. Personal data: deleted after the retention period. */
export const contactLeads = pgTable(
  "contact_leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Chosen by the browser for one set of answers, so a repeat can't store it twice. */
    submissionId: uuid("submission_id").notNull().unique(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    company: text("company"),
    service: text("service", { enum: ServiceSlugs }),
    budget: text("budget", { enum: BudgetOptions }),
    message: text("message").notNull(),
    /**
     * Page language when the visitor sent the enquiry (`en` | `fr` | `es` | `zh`).
     * Null on rows stored before the column existed; treat those as English.
     */
    locale: text("locale"),
    consentAt: instant("consent_at").notNull(),
    policyVersion: text("policy_version").notNull(),
    status: text("status", { enum: LeadStatuses }).notNull().default("received"),
    notifiedAt: instant("notified_at"),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (table) => [index("contact_leads_created_at_idx").on(table.createdAt)],
);

/** Fixed-window counters shared by every serverless instance. Keys are one-way codes. */
export const contactRateLimits = pgTable(
  "contact_rate_limits",
  {
    key: text("key").notNull(),
    windowEndsAt: instant("window_ends_at").notNull(),
    hits: integer("hits").notNull().default(1),
  },
  (table) => [
    primaryKey({ columns: [table.key, table.windowEndsAt] }),
    index("contact_rate_limits_window_ends_at_idx").on(table.windowEndsAt),
  ],
);
