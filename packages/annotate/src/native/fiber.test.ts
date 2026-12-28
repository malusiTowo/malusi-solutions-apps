import { describe, expect, it } from "vitest";
import { componentName, describeFiberChain, type FiberLike, findHostFiber } from "./fiber";

type MutableFiber = {
  type?: unknown;
  memoizedProps?: unknown;
  return?: MutableFiber | null;
  child?: MutableFiber | null;
  sibling?: MutableFiber | null;
  stateNode?: unknown;
};

/** Build a parent → child chain; returns the innermost fiber. */
function chain(...fibers: MutableFiber[]): FiberLike {
  for (let index = 1; index < fibers.length; index++) {
    const parent = fibers[index - 1] as MutableFiber;
    const child = fibers[index] as MutableFiber;
    child.return = parent;
    parent.child = child;
  }
  return fibers.at(-1) as FiberLike;
}

function Screen() {}
function HabitCard() {}
function Pressable() {}
const Memoized = { type: function Inner() {} };
const Forwarded = { render: function Button() {} };

describe("describeFiberChain", () => {
  it("collects the nearest testID, nativeID, data-source, label and component path", () => {
    const touched = chain(
      {
        type: Screen,
        memoizedProps: { "data-source": "apps/demo/mobile/src/app/index.tsx:30" },
      },
      {
        type: HabitCard,
        memoizedProps: {
          testID: "habit-card",
          "data-source": "apps/demo/mobile/src/app/index.tsx:42",
        },
      },
      { type: Pressable, memoizedProps: { accessibilityLabel: "Open habit" } },
      { type: "RCTView", memoizedProps: { nativeID: "card-root" } },
      { type: "RCTText", memoizedProps: { children: "Drink water" } },
    );
    const description = describeFiberChain(touched);
    expect(description.locator).toEqual({
      testId: "habit-card",
      nativeId: "card-root",
      component: "Screen > HabitCard > Pressable",
      text: "Drink water",
    });
    expect(description.source).toEqual({ file: "apps/demo/mobile/src/app/index.tsx", line: 42 });
  });

  it("marks the fiber that carried the first identifier", () => {
    const card: MutableFiber = { type: HabitCard, memoizedProps: { testID: "habit-card" } };
    const touched = chain(card, { type: "RCTView", memoizedProps: {} });
    expect(describeFiberChain(touched).identified).toBe(card);
  });

  it("still produces a locator for elements without testID (component path only)", () => {
    const touched = chain(
      { type: Forwarded, memoizedProps: {} },
      { type: "RCTView", memoizedProps: {} },
    );
    const description = describeFiberChain(touched);
    expect(description.locator).toEqual({ component: "Button" });
    expect(description.identified).toBeNull();
    expect(description.source).toBeUndefined();
  });

  it("uses the innermost testID for nested touchables", () => {
    const touched = chain(
      { type: Pressable, memoizedProps: { testID: "outer" } },
      { type: Pressable, memoizedProps: { testID: "inner" } },
      { type: "RCTView", memoizedProps: {} },
    );
    expect(describeFiberChain(touched).locator.testId).toBe("inner");
  });

  it("ignores hostile or malformed props without throwing", () => {
    const touched = chain(
      { type: null, memoizedProps: { testID: 42, "data-source": "../../etc/passwd:1" } },
      { type: Symbol("x"), memoizedProps: "not an object" },
      { type: "RCTView", memoizedProps: null },
    );
    const description = describeFiberChain(touched);
    expect(description.locator.testId).toBeUndefined();
    expect(description.source).toBeUndefined();
  });

  it("stops on cyclic or very deep chains", () => {
    const a: MutableFiber = { type: HabitCard, memoizedProps: {} };
    a.return = a;
    expect(() => describeFiberChain(a)).not.toThrow();
  });
});

describe("componentName", () => {
  it("reads functions, memo and forwardRef wrappers", () => {
    expect(componentName(HabitCard)).toBe("HabitCard");
    expect(componentName(Memoized)).toBe("Inner");
    expect(componentName(Forwarded)).toBe("Button");
    expect(componentName({ displayName: "Named" })).toBe("Named");
    expect(componentName("RCTView")).toBeUndefined();
  });
});

describe("findHostFiber", () => {
  it("finds the first host descendant depth-first", () => {
    const host: MutableFiber = { type: "RCTView", stateNode: { canonical: {} } };
    const root: MutableFiber = { type: HabitCard, child: { type: Pressable, child: host } };
    expect(findHostFiber(root, (node) => node !== undefined && node !== null)).toBe(host);
  });
});
