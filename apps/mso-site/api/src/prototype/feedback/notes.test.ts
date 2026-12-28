import { describe, expect, it } from "vitest";
import { type FeedbackNote, notesToMarkdown, parseNotes } from "./notes";

const note = (overrides: Partial<FeedbackNote> = {}): FeedbackNote => ({
  id: "1",
  createdAt: "2026-01-01T10:00:00.000Z",
  direction: "Register",
  page: "Home",
  path: "/prototype/register",
  viewport: { width: 1440, height: 900 },
  target: {
    section: "Services",
    label: "Heading “Services”",
    selector: "#services > h2",
    x: 10,
    y: 50,
  },
  text: "Make this bigger",
  ...overrides,
});

describe("notesToMarkdown", () => {
  it("records direction, page, target and viewport for each note", () => {
    const markdown = notesToMarkdown([
      note(),
      note({
        id: "2",
        direction: "Studio",
        page: "Contact",
        path: "/prototype/studio/contact",
        viewport: { width: 390, height: 844 },
      }),
    ]);
    expect(markdown).toContain("## Direction: Register");
    expect(markdown).toContain("### Home (`/prototype/register`)");
    expect(markdown).toContain("## Direction: Studio");
    expect(markdown).toContain("390×844 (mobile)");
    expect(markdown).toContain("`#services > h2`");
  });

  it("keeps multi-line notes inside the quote", () => {
    expect(notesToMarkdown([note({ text: "One\n# Two" })])).toContain("> One\n> # Two");
  });
});

describe("parseNotes", () => {
  it("round-trips stored notes", () => {
    expect(parseNotes(JSON.stringify([note()]))).toEqual([note()]);
  });

  it.each([null, "", "not json", "{}", '[{"id":1}]'])("treats %s as empty", (stored) => {
    expect(parseNotes(stored)).toEqual([]);
  });
});
