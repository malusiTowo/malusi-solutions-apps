import { palette } from "@repo/design/tokens";
import { screenshotDataUrlMaxLength } from "../schema";
import { isElement, OVERLAY_ATTRIBUTE, type ViewportRect } from "./dom";

/** Encodings to try, largest first, until one fits the upload limit. */
const ATTEMPTS = [
  { scale: 1, quality: 0.82 },
  { scale: 1, quality: 0.6 },
  { scale: 0.6, quality: 0.6 },
] as const;

const excludeOverlay = (node: Node): boolean =>
  !(isElement(node) && node.hasAttribute(OVERLAY_ATTRIBUTE));

/**
 * A JPEG of the visible viewport with the picked element outlined, as a data URL, or
 * `null` if capture fails or cannot fit the upload limit. The note is saved either way.
 */
export async function captureViewport(highlight: ViewportRect): Promise<string | null> {
  try {
    const { toCanvas } = await import("html-to-image");
    const width = window.innerWidth;
    const height = window.innerHeight;
    const page = await toCanvas(document.documentElement, {
      filter: excludeOverlay,
      width,
      height,
      canvasWidth: width,
      canvasHeight: height,
      pixelRatio: 1,
      skipFonts: true,
      backgroundColor: getComputedStyle(document.body).backgroundColor,
      style: {
        transform: `translate(${-window.scrollX}px, ${-window.scrollY}px)`,
        transformOrigin: "top left",
      },
    });

    for (const attempt of ATTEMPTS) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * attempt.scale);
      canvas.height = Math.round(height * attempt.scale);
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.scale(attempt.scale, attempt.scale);
      context.drawImage(page, 0, 0, width, height);
      context.strokeStyle = palette.accent;
      context.lineWidth = 3 / attempt.scale;
      context.strokeRect(highlight.left, highlight.top, highlight.width, highlight.height);
      const dataUrl = canvas.toDataURL("image/jpeg", attempt.quality);
      if (
        dataUrl.startsWith("data:image/jpeg;base64,") &&
        dataUrl.length <= screenshotDataUrlMaxLength
      ) {
        return dataUrl;
      }
    }
    return null;
  } catch (error) {
    console.warn("[annotate] screenshot capture failed; saving the note without one", error);
    return null;
  }
}
