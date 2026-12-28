/** Storage and export for the dev feedback overlay. Browser-only, kept in localStorage. */

export interface FeedbackNote {
  readonly id: string;
  readonly n: number;
  readonly route: string;
  readonly direction: string;
  readonly selector: string;
  readonly element: string;
  /** Click position within the element, 0–1, so pins survive layout changes. */
  readonly relX: number;
  readonly relY: number;
  /** Fallback page position when the element is gone. */
  readonly pageX: number;
  readonly pageY: number;
  readonly text: string;
  readonly createdAt: string;
}

export const NOTES_STORAGE_KEY = "idea-discovery:feedback-notes:v1";

export const loadNotes = (): FeedbackNote[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? (raw as FeedbackNote[]) : [];
  } catch {
    return [];
  }
};

export const saveNotes = (notes: ReadonlyArray<FeedbackNote>) => {
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Storage full or disabled: notes stay in memory for this tab.
  }
};

const cssEscape = (s: string) =>
  typeof CSS !== "undefined" && CSS.escape ? CSS.escape(s) : s.replace(/[^\w-]/g, "\\$&");

/** A short, reasonably stable CSS path for an element. */
export const selectorFor = (el: Element): string => {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node !== document.body && parts.length < 6) {
    if (node.id) {
      parts.unshift(`#${cssEscape(node.id)}`);
      break;
    }
    const tag = node.tagName.toLowerCase();
    const parent: Element | null = node.parentElement;
    const siblings = parent ? [...parent.children].filter((c) => c.tagName === node?.tagName) : [];
    parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${siblings.indexOf(node) + 1})` : tag);
    node = parent;
  }
  return parts.join(" > ");
};

export const describeElement = (el: Element): string => {
  const tag = el.tagName.toLowerCase();
  const label =
    el.getAttribute("aria-label") ??
    el.getAttribute("title") ??
    (el.textContent ?? "").replace(/\s+/g, " ").trim();
  return label ? `${tag} “${label.slice(0, 70)}${label.length > 70 ? "…" : ""}”` : tag;
};

export const notesToMarkdown = (notes: ReadonlyArray<FeedbackNote>): string => {
  const byRoute = new Map<string, FeedbackNote[]>();
  for (const n of notes) byRoute.set(n.route, [...(byRoute.get(n.route) ?? []), n]);
  const lines = [
    "# Idea Discovery prototype — feedback notes",
    "",
    `Exported ${new Date().toLocaleString()} · ${notes.length} note${notes.length === 1 ? "" : "s"}`,
  ];
  for (const [route, list] of byRoute) {
    lines.push("", `## ${route}`, "");
    for (const n of list) {
      lines.push(
        `${n.n}. **${n.element}** · ${n.direction} · ${new Date(n.createdAt).toLocaleString()}`,
        `   \`${n.selector}\``,
        ...n.text.split("\n").map((l) => `   > ${l}`),
      );
    }
  }
  return `${lines.join("\n")}\n`;
};
