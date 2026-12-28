import { screenshotDataUrlMaxLength } from "../schema";

const ATTEMPTS = [
  { width: 1080, quality: 0.7 },
  { width: 720, quality: 0.6 },
  { width: 480, quality: 0.5 },
] as const;

/**
 * A JPEG of the whole screen as a data URL via react-native-view-shot, or `null` when the
 * native module is missing (an old dev client) or capture fails. Loaded lazily so the
 * module is only touched when a reviewer actually asks for a screenshot.
 */
export async function captureNativeScreen(screenWidth: number): Promise<string | null> {
  try {
    const { captureScreen } = await import("react-native-view-shot");
    for (const attempt of ATTEMPTS) {
      const uri = await captureScreen({
        format: "jpg",
        quality: attempt.quality,
        result: "data-uri",
        width: Math.min(screenWidth, attempt.width),
      });
      // view-shot reports JPEG as image/jpg on some platforms; the API expects image/jpeg.
      const dataUrl = uri.replace(/^data:image\/jpg;/, "data:image/jpeg;");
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
