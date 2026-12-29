// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import {
  buildSelector,
  captureElement,
  escapeIdentifier,
  findSource,
  locateNote,
  OVERLAY_ATTRIBUTE,
  targetFromEvent,
} from "./dom";

afterEach(() => {
  document.body.innerHTML = "";
});

/** Build DOM from trusted test markup. */
function mount(markup: string): void {
  const template = document.createElement("template");
  template.innerHTML = markup;
  document.body.append(template.content);
}

const byId = (id: string) => document.getElementById(id) as HTMLElement;

describe("findSource", () => {
  it("reads the element's own data-source", () => {
    mount(`<button id="b" data-source="apps/demo/api/src/app/page.tsx:12">Go</button>`);
    expect(findSource(byId("b"))).toEqual({ file: "apps/demo/api/src/app/page.tsx", line: 12 });
  });

  it("falls back to the nearest tagged ancestor", () => {
    mount(`<main data-source="apps/demo/page.tsx:3"><div><span id="s">x</span></div></main>`);
    expect(findSource(byId("s"))?.line).toBe(3);
  });

  it("returns nothing when no ancestor is tagged", () => {
    mount(`<div><span id="s">x</span></div>`);
    expect(findSource(byId("s"))).toBeUndefined();
  });

  it("ignores malformed or traversal values and keeps looking", () => {
    mount(
      `<section data-source="apps/ok.tsx:5"><div data-source="../../etc/passwd:1"><i id="i" data-source="nonsense"></i></div></section>`,
    );
    expect(findSource(byId("i"))).toEqual({ file: "apps/ok.tsx", line: 5 });
  });

  it("walks out of shadow roots to the host", () => {
    mount(`<div id="host" data-source="apps/demo/widget.tsx:9"></div>`);
    const shadow = byId("host").attachShadow({ mode: "open" });
    const inner = document.createElement("span");
    shadow.append(inner);
    expect(findSource(inner)?.line).toBe(9);
  });

  it("finds sources for SVG elements", () => {
    mount(`<svg data-source="apps/demo/icon.tsx:2"><path id="p" d="M0 0"></path></svg>`);
    expect(findSource(byId("p"))?.line).toBe(2);
  });
});

describe("buildSelector", () => {
  it("anchors on data-testid", () => {
    mount(`<div data-testid="card"><p>a</p><p id="x">b</p></div>`);
    expect(buildSelector(byId("x"))).toBe(`#x`);
    mount(`<div data-testid='q"uote'><span id="y"></span></div>`);
    expect(buildSelector(byId("y"))).toBe(`#y`);
  });

  it("builds a unique nth-of-type path without ids", () => {
    mount(`<main><ul><li>a</li><li>b</li></ul></main>`);
    const second = document.querySelectorAll("li")[1] as Element;
    const selector = buildSelector(second) as string;
    expect(document.querySelectorAll(selector)).toHaveLength(1);
    expect(document.querySelector(selector)).toBe(second);
  });

  it("escapes awkward ids and test ids so the selector stays valid", () => {
    mount(`<div id="1st:item.value"></div><div data-testid='a"b\\c'><b></b></div>`);
    const idSelector = buildSelector(byId("1st:item.value")) as string;
    expect(document.querySelector(idSelector)).toBe(byId("1st:item.value"));
    const bold = document.querySelector("b") as Element;
    const testIdSelector = buildSelector(bold) as string;
    expect(document.querySelector(testIdSelector)).toBe(bold);
  });

  it("does not anchor on a duplicated id", () => {
    mount(`<div id="dup"><span></span></div><div id="dup"><span></span></div>`);
    const span = document.querySelectorAll("span")[1] as Element;
    const selector = buildSelector(span) as string;
    expect(document.querySelector(selector)).toBe(span);
  });
});

describe("escapeIdentifier", () => {
  it("follows CSS.escape for edge cases", () => {
    expect(escapeIdentifier("1a")).toBe("\\31 a");
    expect(escapeIdentifier("-")).toBe("\\-");
    expect(escapeIdentifier("-1")).toBe("-\\31 ");
    expect(escapeIdentifier("a b")).toBe("a\\ b");
    expect(escapeIdentifier("ünï")).toBe("ünï");
  });
});

describe("targetFromEvent", () => {
  it("returns the innermost element, through open shadow roots", () => {
    mount(`<div id="host"></div>`);
    const shadow = byId("host").attachShadow({ mode: "open" });
    const button = document.createElement("button");
    shadow.append(button);
    let seen: Element | null = null;
    window.addEventListener("click", (event) => (seen = targetFromEvent(event)), {
      once: true,
      capture: true,
    });
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    expect(seen).toBe(button);
  });

  it("returns null for events inside the overlay", () => {
    mount(`<div ${OVERLAY_ATTRIBUTE}="x"><button id="mine"></button></div>`);
    let seen: Element | null | undefined;
    window.addEventListener("click", (event) => (seen = targetFromEvent(event)), {
      once: true,
      capture: true,
    });
    byId("mine").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(seen).toBeNull();
  });
});

describe("captureElement", () => {
  it("records route, selector, test id, text, source and geometry", () => {
    mount(
      `<main data-source="apps/demo/api/src/app/page.tsx:4"><button data-testid="save" aria-label="Save habit">Save</button></main>`,
    );
    const button = document.querySelector("button") as Element;
    const capture = captureElement(button, "/habits/42");
    expect(capture).toMatchObject({
      surface: "web",
      route: "/habits/42",
      locator: { selector: `[data-testid="save"]`, testId: "save", text: "Save habit" },
      source: { file: "apps/demo/api/src/app/page.tsx", line: 4 },
    });
    expect(capture.boundingBox.width).toBeGreaterThanOrEqual(0);
    expect(capture.viewport.width).toBeGreaterThan(0);
  });

  it("still captures elements with no source and zero size", () => {
    mount(`<div><span id="empty"></span></div>`);
    const capture = captureElement(byId("empty"), "/");
    expect(capture.source).toBeUndefined();
    expect(capture.locator.selector).toBeDefined();
  });
});

describe("locateNote", () => {
  it("falls back to the stored box when the element is gone or the selector is invalid", () => {
    const rect = locateNote(document, {
      locator: { selector: "div:::bad" },
      boundingBox: { x: 50, y: 60, width: 10, height: 10 },
    });
    expect(rect).toMatchObject({ left: 50, top: 60, width: 10, height: 10 });
  });
});
