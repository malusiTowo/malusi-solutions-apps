import { and, count, eq, lt, sql } from "@repo/db/orm";
import { Context, Effect, Layer } from "effect";
import type { Locale } from "../content/locales";
import { DEFAULT_LOCALE, normalizeSubmittedLocale } from "../content/locales";
import { LEAD_RETENTION_MONTHS, PRIVACY_POLICY_VERSION } from "../content/en/legal";
import { contactLeads, Database } from "../db";
import type { ContactDetails } from "./fields";
import { makeStorage, type StorageError } from "./storage";

export interface Lead extends Omit<ContactDetails, "consent"> {
  readonly submissionId: string;
  readonly consentAt: Date;
  readonly policyVersion: string;
  /** Language the visitor was reading. Always one of the known locales. */
  readonly locale: Locale;
}

export const makeLead = (
  { consent: _, ...details }: ContactDetails,
  submissionId: string,
  consentAt: Date,
  locale: unknown = DEFAULT_LOCALE,
): Lead => ({
  ...details,
  submissionId,
  consentAt,
  policyVersion: PRIVACY_POLICY_VERSION,
  locale: normalizeSubmittedLocale(locale),
});

interface LeadStoreShape {
  /** `duplicate` when this submission is already stored. Exactly one caller sees `created`. */
  readonly save: (lead: Lead) => Effect.Effect<"created" | "duplicate", StorageError>;
  readonly markDelivery: (
    submissionId: string,
    status: "notified" | "undelivered",
  ) => Effect.Effect<void, StorageError>;
  /** Delete leads past the retention period, and say how many went. */
  readonly deleteExpired: Effect.Effect<number, StorageError>;
  /** Leads from the last day that were stored and then never settled. */
  readonly countStuck: Effect.Effect<number, StorageError>;
}

export class LeadStore extends Context.Tag("@mso-site/core/LeadStore")<
  LeadStore,
  LeadStoreShape
>() {}

const orNull = <A extends string>(value: A | "") => (value === "" ? null : value);

export const LeadStoreLive: Layer.Layer<LeadStore, never, Database> = Layer.effect(
  LeadStore,
  Effect.map(Database, (database) => {
    const run = makeStorage(database, "website enquiries belong to the company, not to a tenant");
    return {
      save: (lead) =>
        run("lead.save", (db) =>
          db
            .insert(contactLeads)
            .values({
              ...lead,
              company: orNull(lead.company),
              service: orNull(lead.service),
              budget: orNull(lead.budget),
              locale: lead.locale,
            })
            .onConflictDoNothing({ target: contactLeads.submissionId })
            .returning({ id: contactLeads.id }),
        ).pipe(Effect.map((rows) => (rows.length === 0 ? "duplicate" : "created"))),

      markDelivery: (submissionId, status) =>
        run("lead.markDelivery", (db) =>
          db
            .update(contactLeads)
            .set({ status, notifiedAt: status === "notified" ? sql`now()` : null })
            .where(eq(contactLeads.submissionId, submissionId)),
        ).pipe(Effect.asVoid),

      deleteExpired: run("lead.deleteExpired", (db) =>
        db
          .delete(contactLeads)
          .where(
            lt(
              contactLeads.createdAt,
              sql`now() - make_interval(months => ${LEAD_RETENTION_MONTHS}::int)`,
            ),
          )
          .returning({ id: contactLeads.id }),
      ).pipe(Effect.map((rows) => rows.length)),

      // The daily job looks back 25 hours and skips the last one, so it sees each
      // lead once and never one that is still being handled.
      countStuck: run("lead.countStuck", (db) =>
        db
          .select({ total: count() })
          .from(contactLeads)
          .where(
            and(
              eq(contactLeads.status, "received"),
              sql`${contactLeads.createdAt} between now() - interval '25 hours' and now() - interval '1 hour'`,
            ),
          ),
      ).pipe(Effect.map((rows) => rows[0]?.total ?? 0)),
    };
  }),
);
