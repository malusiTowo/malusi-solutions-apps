import { type CurrentTenant, DbError, type TenantError } from "@repo/db";
import { desc, sql } from "@repo/db/orm";
import { Effect } from "effect";
import type { Habit } from "../models/habit";
import { type Database, scopedQuery, unsafeUnscopedQuery } from "./client";
import { toHabit } from "./mappers";
import { habits } from "./schema";
import { habitScope, type NewHabit } from "./scopes";

/**
 * Habit data access. One module per aggregate; routers stay transport-only. Every
 * habit is the current tenant's: the owner is never a parameter.
 */

export const listHabits = (): Effect.Effect<
  ReadonlyArray<Habit>,
  DbError | TenantError,
  Database | CurrentTenant
> =>
  scopedQuery("habit.list", habitScope, (t) => t.select().orderBy(desc(habits.createdAt))).pipe(
    Effect.map((rows) => rows.map(toHabit)),
  );

/** `userId` may be omitted; it is stamped from the tenant and refused if it differs. */
export const createHabit = (
  input: NewHabit,
): Effect.Effect<Habit, DbError | TenantError, Database | CurrentTenant> =>
  scopedQuery("habit.create", habitScope, (t) => t.insert(input).returning()).pipe(
    Effect.flatMap((rows) => {
      const row = rows[0];
      // `noUncheckedIndexedAccess` makes this `Habit | undefined`. RETURNING always
      // yields the inserted row, so an empty result means the write did not happen.
      return row === undefined
        ? Effect.fail(new DbError({ operation: "habit.create", cause: "no row returned" }))
        : Effect.succeed(toHabit(row));
    }),
  );

/** Readiness probe. Cheapest possible statement that proves the HTTP driver works. */
export const ping = (): Effect.Effect<{ readonly ok: true }, DbError, Database> =>
  unsafeUnscopedQuery("db.ping", "readiness probe: reads no table", ({ read }) =>
    read.execute(sql`select 1`),
  ).pipe(Effect.as({ ok: true } as const));
