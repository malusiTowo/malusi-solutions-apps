import { useSyncExternalStore } from "react";

/**
 * Habits created on this device since launch, shown at the top of Home's "Today"
 * list. Home has no server-backed list yet, so without this a create had no
 * visible outcome at all, and a failed create was indistinguishable from a
 * successful one. Kept free of React Native imports so it runs under Vitest.
 */

export type SessionHabitStatus = "saved" | "not-synced";

export type SessionHabit = {
  /** Server id when saved; a device-local id otherwise. Unique within the list. */
  readonly key: string;
  readonly name: string;
  readonly color: string;
  readonly status: SessionHabitStatus;
};

/** Older entries fall off so a long session cannot grow Home without bound. */
export const MAX_SESSION_HABITS = 20;

/** The name a create submits, or `null` when there is nothing to create. */
export function habitNameForCreate(raw: string): string | null {
  const name = raw.trim();
  return name.length > 0 ? name : null;
}

/** Newest first, capped, and never two entries with the same key. */
export function recordHabit(
  list: readonly SessionHabit[],
  habit: SessionHabit,
): readonly SessionHabit[] {
  return [habit, ...list.filter((h) => h.key !== habit.key)].slice(0, MAX_SESSION_HABITS);
}

export function sessionHabitMeta(status: SessionHabitStatus): string {
  return status === "saved" ? "Just created · +10 XP" : "Not synced · API unavailable";
}

let habits: readonly SessionHabit[] = [];
let localIds = 0;
const listeners = new Set<() => void>();

export function addSessionHabit(habit: Omit<SessionHabit, "key"> & { key?: string }) {
  habits = recordHabit(habits, { ...habit, key: habit.key ?? `local-${++localIds}` });
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => habits;

export function useSessionHabits(): readonly SessionHabit[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
