import type { PlanDefinition } from "@repo/payments";

/**
 * Habitual's plans. Dependency-free so the GraphQL enum and any UI read the same
 * tuple. Which Stripe price sells `pro` is per environment (`STRIPE_PRICE_ID`).
 *
 * Features are recorded as entitlements on sync. Enforcing them is opt-in per
 * resolver (`requireEntitlement` / `requirePlan`), turned on once subscriptions
 * are syncing in an environment.
 */
export const HabitualPlans = ["free", "pro"] as const;
export type HabitualPlan = (typeof HabitualPlans)[number];

export const HabitualFeatures = ["coach.unlimited", "sms.reminders"] as const;
export type HabitualFeature = (typeof HabitualFeatures)[number];

export const HabitualPlanDefinitions: Readonly<Record<HabitualPlan, PlanDefinition>> = {
  free: { rank: 0, features: [] },
  pro: { rank: 1, features: HabitualFeatures },
};
