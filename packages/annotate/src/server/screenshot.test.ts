import { Effect, Either } from "effect";
import { describe, expect, it } from "vitest";
import { TINY_PNG_DATA_URL } from "../testing";
import { decodeScreenshot } from "./screenshot";

const decode = (dataUrl: string, maxBytes?: number) =>
  Effect.runSync(Effect.either(decodeScreenshot(dataUrl, maxBytes)));

/** `bytes` as a byte array, or a latin1 string so `\x89` stays one byte. */
const dataUrl = (subtype: string, bytes: ReadonlyArray<number> | string) => {
  const buffer =
    typeof bytes === "string" ? Buffer.from(bytes, "latin1") : Buffer.from(Uint8Array.from(bytes));
  return `data:image/${subtype};base64,${buffer.toString("base64")}`;
};

describe("decodeScreenshot", () => {
  it("decodes a real PNG and names it .png", () => {
    const result = decode(TINY_PNG_DATA_URL);
    expect(Either.isRight(result) && result.right.extension).toBe("png");
  });

  it("accepts JPEG and WebP signatures", () => {
    const jpeg = decode(dataUrl("jpeg", [0xff, 0xd8, 0xff, 0xe0, 0, 0x10]));
    expect(Either.isRight(jpeg) && jpeg.right.extension).toBe("jpg");
    const webp = decode(dataUrl("webp", "RIFF\x24\0\0\0WEBPVP8 "));
    expect(Either.isRight(webp) && webp.right.extension).toBe("webp");
  });

  it("rejects content that does not match the declared type", () => {
    expect(Either.isLeft(decode(dataUrl("png", "<svg onload=alert(1)>")))).toBe(true);
    expect(Either.isLeft(decode(dataUrl("jpeg", "\x89PNG\r\n\x1a\n")))).toBe(true);
    expect(Either.isLeft(decode(dataUrl("webp", "RIFF0000WAVE")))).toBe(true);
  });

  it("rejects other image types, truncated base64 and empty payloads", () => {
    expect(Either.isLeft(decode(dataUrl("gif", "GIF89a")))).toBe(true);
    expect(Either.isLeft(decode("data:image/png;base64,iVBORw0KGgo"))).toBe(true);
    expect(Either.isLeft(decode("data:image/png;base64,"))).toBe(true);
  });

  it("enforces the decoded size limit", () => {
    const big = dataUrl("png", [
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      ...Array.from({ length: 100 }, () => 0),
    ]);
    expect(Either.isLeft(decode(big, 64))).toBe(true);
    expect(Either.isRight(decode(big, 1024))).toBe(true);
  });
});
