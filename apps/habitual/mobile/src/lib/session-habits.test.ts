import { describe, expect, it } from "vitest";
import {
  habitNameForCreate,
  MAX_SESSION_HABITS,
  recordHabit,
  type SessionHabit,
  sessionHabitMeta,
} from "./session-habits";

const habit = (key: string, name = key): SessionHabit => ({
  key,
  name,
  color: "#C8F135",
  status: "not-synced",
});

describe("habitNameForCreate", () => {
  it("rejects empty and whitespace-only names", () => {
    expect(habitNameForCreate("")).toBeNull();
    expect(habitNameForCreate("   ")).toBeNull();
    expect(habitNameForCreate("\n\t ")).toBeNull();
  });

  it("trims leading and trailing whitespace only", () => {
    expect(habitNameForCreate("  Stretch  5 min ")).toBe("Stretch  5 min");
  });

  it("keeps unicode, emoji and RTL text intact", () => {
    expect(habitNameForCreate(" 🧘 تأمل ")).toBe("🧘 تأمل");
  });
});

describe("recordHabit", () => {
  it("puts the newest habit first", () => {
    const list = recordHabit(recordHabit([], habit("a")), habit("b"));
    expect(list.map((h) => h.key)).toEqual(["b", "a"]);
  });

  it("keeps duplicate names as separate entries", () => {
    const list = recordHabit(recordHabit([], habit("a", "Journal")), habit("b", "Journal"));
    expect(list).toHaveLength(2);
  });

  it("replaces an entry with the same key rather than duplicating it", () => {
    const list = recordHabit(recordHabit([], habit("a", "old")), habit("a", "new"));
    expect(list).toEqual([habit("a", "new")]);
  });

  it("caps the list", () => {
    let list: readonly SessionHabit[] = [];
    for (let i = 0; i < MAX_SESSION_HABITS + 5; i++) list = recordHabit(list, habit(`k${i}`));
    expect(list).toHaveLength(MAX_SESSION_HABITS);
    expect(list[0]?.key).toBe(`k${MAX_SESSION_HABITS + 4}`);
  });
});

describe("sessionHabitMeta", () => {
  it("tells a saved habit from one the API never received", () => {
    expect(sessionHabitMeta("saved")).not.toBe(sessionHabitMeta("not-synced"));
    expect(sessionHabitMeta("not-synced")).toMatch(/^Not synced/);
  });
});
