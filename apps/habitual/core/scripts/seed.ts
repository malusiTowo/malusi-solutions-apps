import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { provideTenant } from "@repo/db";
import { Effect } from "effect";
import { createHabit, DatabaseLive, listHabits, unsafeUnscopedQuery, users } from "../src/db";

/**
 * Development seed: one demo user and a few habits, idempotent so it can be re-run
 * against a Neon branch as often as you like.
 *
 *   pnpm --filter @habitual/core db:seed
 */
loadEnv({ path: fileURLToPath(new URL("../api/.env", import.meta.url)) });

const DEMO_CLERK_ID = "user_seed_demo";

const HABITS = [
  {
    name: "Morning run",
    color: "lime",
    repeatDays: [1, 3, 5],
    dailyGoal: "5 km",
    reminderAt: null,
  },
  {
    name: "Read",
    color: "purple",
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    dailyGoal: "20 pages",
    reminderAt: null,
  },
  {
    name: "Meditate",
    color: "blue",
    repeatDays: [1, 2, 3, 4, 5],
    dailyGoal: null,
    reminderAt: "7:00 AM",
  },
] as const;

const program = Effect.gen(function* () {
  yield* unsafeUnscopedQuery(
    "seed.user",
    "seed: users is the identity table, keyed by Clerk id rather than owned by a tenant",
    ({ db }) =>
      db
        .insert(users)
        .values({ clerkId: DEMO_CLERK_ID, displayName: "Demo" })
        .onConflictDoNothing({ target: users.clerkId }),
  );

  // Habits have no natural key, so dedupe by name to keep re-runs a no-op.
  const existing = yield* listHabits();
  const present = new Set(existing.map((habit) => habit.name));

  for (const habit of HABITS) {
    if (present.has(habit.name)) continue;
    yield* createHabit({
      name: habit.name,
      color: habit.color,
      repeatDays: [...habit.repeatDays],
      reminderAt: habit.reminderAt,
      dailyGoal: habit.dailyGoal,
    });
  }

  const all = yield* listHabits();
  console.log(`seeded ${DEMO_CLERK_ID}: ${all.length} habits`);
}).pipe(provideTenant({ tenantId: DEMO_CLERK_ID, kind: "user" }));

const exit = await Effect.runPromiseExit(Effect.scoped(Effect.provide(program, DatabaseLive)));
if (exit._tag === "Failure") {
  console.error("seed failed:", exit.cause);
  process.exitCode = 1;
}
