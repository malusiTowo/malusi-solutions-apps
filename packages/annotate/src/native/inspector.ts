// The deep RN module is untyped, and an ambient declaration only reaches apps that
// compile this file (the mobile app's tsc) through a path reference.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./rn-inspector.d.ts" />
import type { TouchedViewData } from "react-native/src/private/devsupport/devmenu/elementinspector/getInspectorDataForViewAtPoint";
import type { BoundingBox, Locator, SourceLocation } from "../schema";
import { describeFiberChain, type FiberLike, findHostFiber } from "./fiber";

export interface NativeHit {
  readonly locator: Locator;
  readonly source?: SourceLocation;
  readonly boundingBox: BoundingBox;
}

export type InspectResult =
  | { readonly ok: true; readonly hit: NativeHit }
  | { readonly ok: false; readonly reason: string };

interface Measurable {
  measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void;
}

const HIT_TEST_TIMEOUT_MS = 400;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isMeasurable = (value: unknown): value is Measurable =>
  isRecord(value) && typeof value.measureInWindow === "function";

const isArrayLike = (value: unknown): value is ArrayLike<unknown> =>
  isRecord(value) && typeof value.length === "number";

const isFiber = (value: unknown): value is FiberLike =>
  isRecord(value) && "memoizedProps" in value && "return" in value;

/** The fiber behind a Fabric public instance (`ReactNativeElement`). */
function fiberOf(publicInstance: unknown): FiberLike | null {
  if (!isRecord(publicInstance)) return null;
  const handle = publicInstance.__internalInstanceHandle ?? publicInstance._internalInstanceHandle;
  return isFiber(handle) ? handle : null;
}

/** The measurable host instance a host fiber's state node points at. */
function publicInstanceOf(stateNode: unknown): Measurable | null {
  if (isMeasurable(stateNode)) return stateNode;
  if (isRecord(stateNode) && isRecord(stateNode.canonical)) {
    const instance = stateNode.canonical.publicInstance;
    return isMeasurable(instance) ? instance : null;
  }
  return null;
}

function measureInWindow(instance: Measurable): Promise<BoundingBox | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), HIT_TEST_TIMEOUT_MS);
    instance.measureInWindow((x, y, width, height) => {
      clearTimeout(timer);
      resolve(
        [x, y, width, height].every(Number.isFinite)
          ? { x, y, width: Math.max(0, width), height: Math.max(0, height) }
          : null,
      );
    });
  });
}

/**
 * The views to search: every sibling of the overlay's root view, topmost first. The
 * overlay is mounted as the last child of the app root, so this is the app without the
 * overlay's own capture layer (which would otherwise win every hit test).
 */
function inspectionRoots(overlayHost: unknown): ReadonlyArray<unknown> {
  if (!isRecord(overlayHost)) return [];
  const parent = overlayHost.parentNode;
  if (!isRecord(parent)) return [];
  const children = parent.childNodes;
  if (!isArrayLike(children)) return [];
  const roots: unknown[] = [];
  for (let index = children.length - 1; index >= 0; index--) {
    const child = children[index];
    if (child !== overlayHost) roots.push(child);
  }
  return roots;
}

type HitTest =
  (typeof import("react-native/src/private/devsupport/devmenu/elementinspector/getInspectorDataForViewAtPoint"))["default"];

async function loadHitTest(): Promise<HitTest | null> {
  try {
    const module =
      await import("react-native/src/private/devsupport/devmenu/elementinspector/getInspectorDataForViewAtPoint");
    return typeof module.default === "function" ? module.default : null;
  } catch {
    return null;
  }
}

function hitTest(
  getInspectorDataForViewAtPoint: HitTest,
  root: unknown,
  x: number,
  y: number,
): Promise<TouchedViewData | null> {
  return new Promise((resolve) => {
    // The renderer only calls back when something is under the point.
    const timer = setTimeout(() => resolve(null), HIT_TEST_TIMEOUT_MS);
    try {
      getInspectorDataForViewAtPoint(root, x, y, (viewData) => {
        clearTimeout(timer);
        resolve(viewData);
        return true;
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

/**
 * Identify the element under window point (`x`, `y`): React Native's dev inspector finds
 * the touched host view, then the fiber chain above it supplies `testID`/`nativeID`,
 * the `data-source` the dev Babel plugin stamped, and component names. The box is the
 * element carrying the identifier when there is one, else the touched view.
 */
export async function inspectAtPoint(
  overlayHost: unknown,
  x: number,
  y: number,
): Promise<InspectResult> {
  const getInspectorDataForViewAtPoint = await loadHitTest();
  if (getInspectorDataForViewAtPoint === null) {
    return { ok: false, reason: "React Native's element inspector is unavailable in this build" };
  }
  const roots = inspectionRoots(overlayHost);
  if (roots.length === 0) {
    return { ok: false, reason: "Could not find the app's root view to inspect" };
  }

  for (const root of roots) {
    const viewData = await hitTest(getInspectorDataForViewAtPoint, root, x, y);
    if (viewData === null) continue;
    const touchedBox: BoundingBox = {
      x: viewData.frame.left,
      y: viewData.frame.top,
      width: Math.max(0, viewData.frame.width),
      height: Math.max(0, viewData.frame.height),
    };
    const fiber = fiberOf(viewData.closestPublicInstance);
    if (fiber === null) {
      return { ok: true, hit: { locator: { component: "View" }, boundingBox: touchedBox } };
    }
    const description = describeFiberChain(fiber);
    let boundingBox = touchedBox;
    if (description.identified !== null && description.identified !== fiber) {
      const host = findHostFiber(description.identified, (node) => publicInstanceOf(node) !== null);
      const instance = host ? publicInstanceOf(host.stateNode) : null;
      boundingBox = (instance ? await measureInWindow(instance) : null) ?? touchedBox;
    }
    return {
      ok: true,
      hit: {
        locator: description.locator,
        ...(description.source ? { source: description.source } : {}),
        boundingBox,
      },
    };
  }
  return { ok: false, reason: "Nothing to annotate under that point" };
}
