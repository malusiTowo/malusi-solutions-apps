import { SOURCE_ATTRIBUTE } from "../markers";
import { AnnotationLimits, type Locator, type SourceLocation } from "../schema";
import { parseSourceAttribute } from "../source";

/**
 * The slice of a React fiber the native inspector reads. React does not export this
 * shape; it is the same structure React Native's own element inspector walks, kept
 * minimal and probed defensively so a renderer change degrades to "no locator" instead
 * of a crash.
 */
export interface FiberLike {
  readonly type?: unknown;
  readonly memoizedProps?: unknown;
  readonly return?: FiberLike | null;
  readonly child?: FiberLike | null;
  readonly sibling?: FiberLike | null;
  readonly stateNode?: unknown;
}

export interface FiberDescription {
  readonly locator: Locator;
  readonly source?: SourceLocation;
  /** The fiber that carried the `testID`/`nativeID`, if any — measured for the box. */
  readonly identified: FiberLike | null;
}

const MAX_DEPTH = 80;
const MAX_COMPONENTS = 4;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const stringProp = (props: unknown, key: string): string | undefined => {
  if (!isRecord(props)) return undefined;
  const value = props[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

/** Display name of a composite component type; `undefined` for host components. */
export function componentName(type: unknown): string | undefined {
  if (typeof type === "function") {
    const named = type as { displayName?: unknown; name?: unknown };
    if (typeof named.displayName === "string" && named.displayName) return named.displayName;
    if (typeof named.name === "string" && named.name) return named.name;
    return undefined;
  }
  if (isRecord(type)) {
    if (typeof type.displayName === "string" && type.displayName) return type.displayName;
    // forwardRef stores the render function, memo the wrapped type.
    return componentName(type.render) ?? componentName(type.type);
  }
  return undefined;
}

/** Text a reviewer would recognise the element by: its label or literal text children. */
function textOf(props: unknown): string | undefined {
  const label = stringProp(props, "accessibilityLabel") ?? stringProp(props, "aria-label");
  if (label) return label;
  if (!isRecord(props)) return undefined;
  const children = props.children;
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) {
    const text = children
      .filter((child) => typeof child === "string" || typeof child === "number")
      .join("");
    return text.length > 0 ? text : undefined;
  }
  return undefined;
}

const clip = (value: string, max: number): string | undefined => {
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (trimmed.length === 0) return undefined;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
};

/**
 * Walk from the touched host fiber up to the root, collecting the nearest `testID`,
 * `nativeID`, `data-source` (stamped by the dev Babel plugin), a readable label, and
 * the innermost few component names.
 */
export function describeFiberChain(start: FiberLike): FiberDescription {
  let testId: string | undefined;
  let nativeId: string | undefined;
  let source: SourceLocation | undefined;
  let text: string | undefined;
  let identified: FiberLike | null = null;
  const components: string[] = [];

  let fiber: FiberLike | null | undefined = start;
  for (let depth = 0; fiber && depth < MAX_DEPTH; depth++, fiber = fiber.return) {
    const props = fiber.memoizedProps;
    if (testId === undefined) {
      testId = stringProp(props, "testID");
      if (testId !== undefined && identified === null) identified = fiber;
    }
    if (nativeId === undefined) {
      nativeId = stringProp(props, "nativeID");
      if (nativeId !== undefined && identified === null) identified = fiber;
    }
    source ??= parseSourceAttribute(stringProp(props, SOURCE_ATTRIBUTE));
    text ??= textOf(props);
    const name = componentName(fiber.type);
    // Walking outward, so each name goes in front: the path reads outer > inner.
    if (name && components.length < MAX_COMPONENTS && components[0] !== name) {
      components.unshift(name);
    }
  }

  const component = components.join(" > ");
  const limits = AnnotationLimits;
  const locator: Locator = {
    ...(testId ? { testId: testId.slice(0, limits.identifierMaxLength) } : {}),
    ...(nativeId ? { nativeId: nativeId.slice(0, limits.identifierMaxLength) } : {}),
    component: component.length > 0 ? component.slice(0, limits.componentMaxLength) : "View",
    ...(text && clip(text, limits.textMaxLength) ? { text: clip(text, limits.textMaxLength) } : {}),
  };
  return { locator, ...(source ? { source } : {}), identified };
}

/** First fiber at or below `fiber` whose state node satisfies `isHost` (depth-first). */
export function findHostFiber(
  fiber: FiberLike,
  isHost: (stateNode: unknown) => boolean,
): FiberLike | null {
  const stack: FiberLike[] = [fiber];
  let visited = 0;
  while (stack.length > 0 && visited < 500) {
    const current = stack.pop();
    visited++;
    if (!current) continue;
    if (isHost(current.stateNode)) return current;
    if (current.sibling && current !== fiber) stack.push(current.sibling);
    if (current.child) stack.push(current.child);
  }
  return null;
}
