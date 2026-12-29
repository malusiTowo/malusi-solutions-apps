import type { FeedbackTarget } from "./notes";

const clean = (text: string | null | undefined, max = 70) => {
  const line = (text ?? "").replaceAll(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

const kinds: Record<string, string> = {
  A: "Link",
  BUTTON: "Button",
  SUMMARY: "Disclosure",
  INPUT: "Field",
  SELECT: "Field",
  TEXTAREA: "Field",
  LABEL: "Label",
  IMG: "Image",
  svg: "Illustration",
  P: "Text",
};

const describe = (element: Element) => {
  const control = element.closest(
    "a, button, summary, input, select, textarea, label, h1, h2, h3, h4, img, [role='img'], svg, p",
  );
  const subject = control ?? element;
  const kind = /^H[1-4]$/.test(subject.tagName) ? "Heading" : (kinds[subject.tagName] ?? "Area");
  const labels =
    "labels" in subject ? (subject.labels as NodeListOf<HTMLLabelElement> | null) : null;
  const name =
    clean(subject.getAttribute("aria-label")) ||
    clean(subject.getAttribute("alt")) ||
    clean(labels?.[0]?.textContent) ||
    clean(subject.textContent);
  return name === "" ? kind : `${kind} “${name}”`;
};

const step = (element: Element) => {
  if (element.id !== "") return `#${CSS.escape(element.id)}`;
  const tag = element.tagName.toLowerCase();
  const twins = [...(element.parentElement?.children ?? [])].filter(
    (sibling) => sibling.tagName === element.tagName,
  );
  return twins.length > 1 ? `${tag}:nth-of-type(${twins.indexOf(element) + 1})` : tag;
};

/** Class names are hashed per build, so the path uses ids and positions only. */
const selectorFor = (element: Element) => {
  const parts: string[] = [];
  let current: Element | null = element;
  while (current !== null && current !== document.body) {
    const part = step(current);
    parts.unshift(part);
    if (part.startsWith("#")) break;
    current = current.parentElement;
  }
  return parts.join(" > ");
};

const percent = (offset: number, size: number) =>
  size === 0 ? 0 : Math.min(100, Math.max(0, Math.round((offset / size) * 100)));

export const describeTarget = (
  element: Element,
  clientX: number,
  clientY: number,
): FeedbackTarget => {
  const rect = element.getBoundingClientRect();
  const section = element.closest<HTMLElement>("[data-section]")?.dataset.section;
  return {
    section: section ?? "Page",
    label: describe(element),
    selector: selectorFor(element),
    x: percent(clientX - rect.left, rect.width),
    y: percent(clientY - rect.top, rect.height),
  };
};
