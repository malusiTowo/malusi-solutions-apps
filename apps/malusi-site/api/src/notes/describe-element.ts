import type { NoteTarget } from "./note";

const MAX_LABEL = 80;

/** CSS path from `root` down to `element`, by position: class names are hashed. */
export const selectorWithin = (root: Element, element: Element): string => {
  const steps: Array<string> = [];
  for (let node: Element | null = element; node && node !== root; node = node.parentElement) {
    const tag = node.localName;
    const twins = [...(node.parentElement?.children ?? [])].filter((el) => el.localName === tag);
    steps.unshift(twins.length > 1 ? `${tag}:nth-of-type(${twins.indexOf(node) + 1})` : tag);
  }
  return steps.join(" > ");
};

export const describeElement = (root: Element, element: Element): NoteTarget => {
  const name = element.getAttribute("aria-label") ?? element.textContent ?? "";
  const text = name.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL);
  return {
    path: window.location.pathname,
    selector: selectorWithin(root, element),
    label: text ? `${element.localName}: ${text}` : element.localName,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
  };
};
