import { Data, Effect } from "effect";
import {
  AnnotationLimits,
  type ScreenshotExtension,
  ScreenshotFormats,
  type ScreenshotMimeSubtype,
} from "../schema";

export class ScreenshotRejectedError extends Data.TaggedError("ScreenshotRejectedError")<{
  readonly message: string;
}> {}

export interface DecodedScreenshot {
  readonly bytes: Uint8Array;
  readonly extension: ScreenshotExtension;
}

const startsWith = (bytes: Uint8Array, signature: ReadonlyArray<number>, offset = 0): boolean =>
  bytes.length >= offset + signature.length &&
  signature.every((byte, index) => bytes[offset + index] === byte);

const ascii = (text: string): ReadonlyArray<number> => [...text].map((char) => char.charCodeAt(0));

/** Whether the decoded bytes really are the format the data URL claims. */
export function matchesSignature(bytes: Uint8Array, subtype: ScreenshotMimeSubtype): boolean {
  switch (subtype) {
    case "png":
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpeg":
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case "webp":
      return startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8);
  }
}

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * Decode an uploaded screenshot. The schema has already bounded the string; this checks
 * the decoded size and sniffs the magic bytes, so a renamed HTML or SVG file is never
 * written to disk under an image extension.
 */
export function decodeScreenshot(
  dataUrl: string,
  maxBytes: number = AnnotationLimits.screenshotMaxBytes,
): Effect.Effect<DecodedScreenshot, ScreenshotRejectedError> {
  return Effect.suspend(() => {
    const match = DATA_URL.exec(dataUrl);
    if (!match) {
      return Effect.fail(new ScreenshotRejectedError({ message: "screenshot is not a data URL" }));
    }
    const subtype = match[1] as ScreenshotMimeSubtype;
    const payload = match[2] ?? "";
    if (payload.length % 4 !== 0) {
      return Effect.fail(
        new ScreenshotRejectedError({ message: "screenshot base64 is truncated" }),
      );
    }
    if ((payload.length / 4) * 3 > maxBytes + 2) {
      return Effect.fail(
        new ScreenshotRejectedError({ message: `screenshot exceeds ${maxBytes} bytes` }),
      );
    }
    const bytes = new Uint8Array(Buffer.from(payload, "base64"));
    if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
      return Effect.fail(
        new ScreenshotRejectedError({ message: `screenshot exceeds ${maxBytes} bytes` }),
      );
    }
    if (!matchesSignature(bytes, subtype)) {
      return Effect.fail(
        new ScreenshotRejectedError({ message: `screenshot content is not ${subtype}` }),
      );
    }
    return Effect.succeed({ bytes, extension: ScreenshotFormats[subtype] });
  });
}
