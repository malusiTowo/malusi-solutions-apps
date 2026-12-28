import type { OverlayCapture } from "../machine";
import { SOURCE_ATTRIBUTE } from "../markers";
import { AnnotationLimits, type BoundingBox, type Locator, type SourceLocation } from "../schema";
import { parseSourceAttribute } from "../source";

/** Set on every element the overlay renders, so hit-testing and screenshots skip them. */
export const OVERLAY_ATTRIBUTE = "data-annotate-overlay";

const MAX_SELECTOR_DEPTH = 12;

const ELEMENT_NODE = 1;
const DOCUMENT_NODE = 9;
const DOCUMENT_FRAGMENT_NODE = 11;

/**
 * Node-type checks rather than `instanceof`, which fails for nodes from another realm
 * (iframes, test DOMs).
 */
export const isElement = (value: unknown): value is Element =>
  typeof value === "object" && value !== null && (value as Partial<Node>).nodeType === ELEMENT_NODE;

const isShadowRoot = (node: Node): node is ShadowRoot =>
  node.nodeType === DOCUMENT_FRAGMENT_NODE && "host" in node;

export function isOverlayNode(node: EventTarget | null | undefined): boolean {
  return isElement(node) && node.closest(`[${OVERLAY_ATTRIBUTE}]`) !== null;
}

/**
 * The innermost element an event hit, looking through open shadow roots. `null` when the
 * event happened inside the overlay itself, so the overlay's own controls keep working.
 */
export function targetFromEvent(event: Event): Element | null {
  const path = event.composedPath();
  if (path.some(isOverlayNode)) return null;
  for (const node of path) {
    if (isElement(node)) return node;
  }
  return null;
}

/** The parent element, stepping out of a shadow root to its host. */
export function parentAcrossShadow(element: Element): Element | null {
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return isShadowRoot(root) ? root.host : null;
}

/** The nearest `data-source` on the element or an ancestor (across shadow roots). */
export function findSource(element: Element): SourceLocation | undefined {
  for (
    let current: Element | null = element;
    current !== null;
    current = parentAcrossShadow(current)
  ) {
    const source = parseSourceAttribute(current.getAttribute(SOURCE_ATTRIBUTE));
    if (source) return source;
  }
  return undefined;
}

/** CSSOM "serialize an identifier", so ids and test ids of any shape stay valid selectors. */
export function escapeIdentifier(value: string): string {
  let result = "";
  for (let index = 0; index < value.length; index++) {
    const char = value.charAt(index);
    const code = value.charCodeAt(index);
    if (code === 0) {
      result += "\uFFFD";
    } else if (
      (code >= 0x01 && code <= 0x1f) ||
      code === 0x7f ||
      (index === 0 && code >= 0x30 && code <= 0x39) ||
      (index === 1 && code >= 0x30 && code <= 0x39 && value.charCodeAt(0) === 0x2d)
    ) {
      result += `\\${code.toString(16)} `;
    } else if (index === 0 && value.length === 1 && code === 0x2d) {
      result += `\\${char}`;
    } else if (
      code >= 0x80 ||
      code === 0x2d ||
      code === 0x5f ||
      (code >= 0x30 && code <= 0x39) ||
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a)
    ) {
      result += char;
    } else {
      result += `\\${char}`;
    }
  }
  return result;
}

/** Quote an attribute value, preferring the quote style the value does not contain. */
const quoteAttribute = (value: string): string => {
  const escaped = value.replace(/\\/g, "\\\\").replace(/\n/g, "\\a ");
  return escaped.includes('"') && !escaped.includes("'")
    ? `'${escaped}'`
    : `"${escaped.replace(/"/g, '\\"')}"`;
};

export const testIdSelector = (testId: string): string => `[data-testid=${quoteAttribute(testId)}]`;

type QueryRoot = Document | ShadowRoot;

const queryRootOf = (element: Element): QueryRoot | null => {
  const root = element.getRootNode();
  if (root.nodeType === DOCUMENT_NODE) return root as Document;
  return isShadowRoot(root) ? root : null;
};

const isUnique = (root: QueryRoot, selector: string, element: Element): boolean => {
  try {
    const matches = root.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === element;
  } catch {
    return false;
  }
};

function segmentFor(element: Element): string {
  const tag = escapeIdentifier(element.localName);
  const parent = element.parentElement;
  if (!parent) return tag;
  const sameTag = Array.from(parent.children).filter(
    (sibling) => sibling.localName === element.localName,
  );
  return sameTag.length > 1 ? `${tag}:nth-of-type(${sameTag.indexOf(element) + 1})` : tag;
}

/** `#id` when the id is a plain identifier, otherwise the always-parseable `[id="…"]`. */
const idSelectorFor = (id: string): string =>
  escapeIdentifier(id) === id ? `#${id}` : `[id=${quoteAttribute(id)}]`;

function selectorPath(element: Element, root: QueryRoot | null, useAnchors: boolean): string {
  const parts: string[] = [];
  let current: Element | null = element;
  for (let depth = 0; current !== null && depth < MAX_SELECTOR_DEPTH; depth++) {
    if (useAnchors) {
      const testId = current.getAttribute("data-testid");
      if (testId) {
        parts.unshift(testIdSelector(testId));
        break;
      }
      if (current.id) {
        const idSelector = idSelectorFor(current.id);
        if (root === null || isUnique(root, idSelector, current)) {
          parts.unshift(idSelector);
          break;
        }
      }
    }
    parts.unshift(segmentFor(current));
    if (current.localName === "body" || current.localName === "html") break;
    current = current.parentElement;
  }
  return parts.join(" > ");
}

/**
 * A selector that finds `element` again: anchored on the nearest `data-testid` or unique
 * id, otherwise a `tag:nth-of-type` path. Built within the element's own root (document
 * or shadow root) and verified to match only this element — a duplicated test id falls
 * back to a structural path. Capped in length.
 */
export function buildSelector(element: Element): string | undefined {
  const root = queryRootOf(element);
  let selector = selectorPath(element, root, true);
  if (root !== null && !isUnique(root, selector, element)) {
    selector = selectorPath(element, root, false);
  }
  return selector.length > 0 && selector.length <= AnnotationLimits.selectorMaxLength
    ? selector
    : undefined;
}

export function textSnippet(element: Element): string | undefined {
  const raw = element.getAttribute("aria-label") ?? element.textContent ?? "";
  const text = raw.replace(/\s+/g, " ").trim().slice(0, 120);
  return text.length > 0 ? text : undefined;
}

/** A short label for the hover chip: `button#save` or `div.card`. */
export function describeElement(element: Element): string {
  if (element.id) return `${element.localName}#${element.id}`;
  const firstClass = element.classList.item(0);
  return firstClass ? `${element.localName}.${firstClass}` : element.localName;
}

export interface ViewportRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function viewportRect(element: Element): ViewportRect {
  const rect = element.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/** Viewport rect → page coordinates, which survive scrolling. */
export function toPageBox(rect: ViewportRect, scrollX: number, scrollY: number): BoundingBox {
  return {
    x: rect.left + scrollX,
    y: rect.top + scrollY,
    width: Math.max(0, rect.width),
    height: Math.max(0, rect.height),
  };
}

/** Everything a note records about `element`, at the moment it was picked. */
export function captureElement(element: Element, route: string): OverlayCapture {
  const view = element.ownerDocument.defaultView;
  const scrollX = view?.scrollX ?? 0;
  const scrollY = view?.scrollY ?? 0;
  const testId = element.getAttribute("data-testid") ?? undefined;
  const selector = buildSelector(element);
  const text = textSnippet(element);
  const locator: Locator = {
    ...(selector ? { selector } : { component: element.localName }),
    ...(testId && testId.length <= AnnotationLimits.identifierMaxLength ? { testId } : {}),
    ...(text ? { text } : {}),
  };
  const source = findSource(element);
  return {
    surface: "web",
    route,
    locator,
    ...(source ? { source } : {}),
    boundingBox: toPageBox(viewportRect(element), scrollX, scrollY),
    viewport: {
      width: view?.innerWidth ?? 0,
      height: view?.innerHeight ?? 0,
      scrollX,
      scrollY,
      pixelRatio: view?.devicePixelRatio ?? 1,
    },
  };
}

/**
 * Where a saved note's element is now: found again by test id or selector when it is
 * still on the page, otherwise its recorded box shifted by the current scroll.
 */
export function locateNote(
  document: Document,
  note: { readonly locator: Locator; readonly boundingBox: BoundingBox },
): ViewportRect {
  const view = document.defaultView;
  const candidates = [
    note.locator.testId ? testIdSelector(note.locator.testId) : undefined,
    note.locator.selector,
  ];
  for (const selector of candidates) {
    if (!selector) continue;
    try {
      const element = document.querySelector(selector);
      if (element) return viewportRect(element);
    } catch {
      // A selector recorded on another page shape can be invalid here; fall through.
    }
  }
  return {
    left: note.boundingBox.x - (view?.scrollX ?? 0),
    top: note.boundingBox.y - (view?.scrollY ?? 0),
    width: note.boundingBox.width,
    height: note.boundingBox.height,
  };
}
