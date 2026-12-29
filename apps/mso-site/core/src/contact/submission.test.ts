import { Either } from "effect";
import { describe, expect, it } from "vitest";
import { decodeFields, decodeSubmission } from "./submission";
import { validRequest } from "./testing";

const { website: _w, elapsedMs: _e, submissionId: _s, ...valid } = validRequest();
const errorsFor = (patch: object) => Either.getLeft(decodeFields({ ...valid, ...patch }));

describe("contact fields", () => {
  it("trims, and fills in the optional answers", () => {
    const result = decodeFields({
      name: "  Thandi  ",
      email: " thandi@example.com ",
      message: "\n Hello \n",
      consent: true,
    });
    expect(Either.getOrThrow(result)).toEqual({
      name: "Thandi",
      email: "thandi@example.com",
      company: "",
      service: "",
      budget: "",
      message: "Hello",
      consent: true,
    });
  });

  it("gives one message per field that needs attention", () => {
    expect(
      Either.getLeft(
        decodeFields({ ...valid, name: "", email: "", message: "  ", consent: false }),
      ),
    ).toMatchObject({
      value: {
        name: "Enter your name.",
        email: "Enter your email address.",
        message: "Tell us what you need, even in one sentence.",
        consent: "Tick the box so we can use these details to reply.",
      },
    });
  });

  it.each([
    "a@b.co",
    "first.last+tag@sub.example.co.za",
    "o'brien@example.com",
    "x_y-z@example-site.org",
    "1234567890@example.com",
    `${"a".repeat(64)}@example.com`,
  ])("accepts the address %s", (email) => {
    expect(Either.isRight(decodeFields({ ...valid, email }))).toBe(true);
  });

  it.each([
    "plain",
    "@example.com",
    "a@",
    "a@b",
    "a b@example.com",
    "a@example..com",
    "a@-example.com",
    "a@example.com,b@example.com",
    "Name <a@example.com>",
    '"quoted"@example.com',
    "a@example.com\r\nBcc: b@example.com",
    `${"a".repeat(65)}@example.com`,
    `a@${"b".repeat(250)}.com`,
  ])("refuses the address %j", (email) => {
    expect(errorsFor({ email })).toMatchObject({ value: { email: expect.any(String) } });
  });

  it.each(["Eve\r\nBcc: x@example.com", "Eve\nX", "a\u0000b", "a\u2028b", "\u202Eevil"])(
    "refuses hidden characters in a name: %j",
    (name) => {
      expect(errorsFor({ name })).toMatchObject({ value: { name: expect.any(String) } });
      expect(errorsFor({ company: name })).toMatchObject({
        value: { company: expect.any(String) },
      });
    },
  );

  it("accepts names and messages in any script", () => {
    for (const text of ["Zoë Müller", "محمد علي", "山田太郎", "Nqobile 👩🏾‍💻", "דנה"]) {
      expect(
        Either.isRight(decodeFields({ ...valid, name: text, message: `${text}\n\ttwo` })),
      ).toBe(true);
    }
  });

  it("counts a message up to 5,000 characters", () => {
    expect(Either.isRight(decodeFields({ ...valid, message: "a".repeat(5000) }))).toBe(true);
    expect(errorsFor({ message: "a".repeat(5001) })).toMatchObject({
      value: { message: "Use 5,000 characters or fewer." },
    });
  });

  it("refuses choices that aren't on the list", () => {
    expect(errorsFor({ service: "blockchain", budget: "a million" })).toMatchObject({
      value: {
        service: "Choose one of the listed services.",
        budget: "Choose one of the listed ranges.",
      },
    });
  });
});

describe("contact submission", () => {
  it("refuses an unexpected field without naming a visible one", () => {
    expect(decodeSubmission({ ...validRequest(), admin: true })).toEqual(Either.left({}));
  });

  it.each([{ submissionId: "1" }, { elapsedMs: -1 }, { elapsedMs: 1.5 }, { website: 1 }])(
    "refuses malformed form metadata: %j",
    (patch) => {
      expect(decodeSubmission({ ...validRequest(), ...patch })).toEqual(Either.left({}));
    },
  );
});
