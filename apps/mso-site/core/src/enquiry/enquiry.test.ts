import { Effect, Either } from "effect";
import { describe, expect, it } from "vitest";
import { emptyEnquiry, type EnquiryErrors, MESSAGE_MAX_LENGTH, validateEnquiry } from "./index";

const valid = {
  ...emptyEnquiry,
  name: "Test Person",
  email: "person@example.com",
  message: "We need a booking tool.",
  consent: true,
};

const errorsFor = (draft: unknown): EnquiryErrors => {
  const result = Effect.runSync(Effect.either(validateEnquiry(draft)));
  return Either.isLeft(result) ? result.left.errors : {};
};

describe("validateEnquiry", () => {
  it("accepts the required fields alone and trims them", () => {
    const enquiry = Effect.runSync(validateEnquiry({ ...valid, name: "  Test Person " }));
    expect(enquiry.name).toBe("Test Person");
    expect(enquiry.service).toBe("");
  });

  it("reports every missing required field at once", () => {
    expect(new Set(Object.keys(errorsFor(emptyEnquiry)))).toEqual(
      new Set(["name", "email", "message", "consent"]),
    );
  });

  it("treats whitespace as empty", () => {
    expect(errorsFor({ ...valid, message: " \n " }).message).toMatch(/Tell us/);
  });

  it.each(["person", "person@", "@example.com", "a b@example.com", "person@example"])(
    "rejects %s as an email",
    (email) => {
      expect(errorsFor({ ...valid, email }).email).toMatch(/name@example.com/);
    },
  );

  it("rejects line breaks in fields that become email headers", () => {
    expect(errorsFor({ ...valid, name: "A\r\nBcc: b@example.com" }).name).toMatch(/one line/);
  });

  it("limits the message length", () => {
    expect(errorsFor({ ...valid, message: "a".repeat(MESSAGE_MAX_LENGTH) })).toEqual({});
    expect(errorsFor({ ...valid, message: "a".repeat(MESSAGE_MAX_LENGTH + 1) }).message).toMatch(
      /5,000/,
    );
  });

  it("requires consent and a known service", () => {
    expect(errorsFor({ ...valid, consent: false }).consent).toMatch(/Tick the box/);
    expect(errorsFor({ ...valid, service: "plumbing" }).service).toMatch(/listed services/);
  });

  it("rejects unexpected fields", () => {
    const result = Effect.runSync(Effect.either(validateEnquiry({ ...valid, admin: true })));
    expect(Either.isLeft(result)).toBe(true);
  });
});
