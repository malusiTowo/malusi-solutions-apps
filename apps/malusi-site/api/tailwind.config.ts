import { palette } from "@repo/design/tokens";
import { createTailwindPreset } from "@repo/design/tailwind";
import type { Config } from "tailwindcss";

/**
 * The shared preset with this site's palette swapped in. Each value is a custom
 * property, set per direction in `src/theme/directions.css`, so utilities and
 * `@repo/ui` components follow whichever direction wraps them.
 */
const sitePalette = {
  ...palette,
  black: "var(--site-bg)",
  surface: "var(--site-surface)",
  surfaceElevated: "var(--site-surface)",
  surfaceMuted: "var(--site-surface)",
  border: "var(--site-line)",
  textPrimary: "var(--site-ink)",
  textSecondary: "var(--site-muted)",
  accent: "var(--site-accent)",
  accentMuted: "var(--site-accent)",
  onAccent: "var(--site-on-accent)",
};

export default {
  presets: [createTailwindPreset({ palette: sitePalette as unknown as typeof palette }) as Config],
  content: ["./src/**/*.{ts,tsx}", "../../../packages/ui/src/**/*.{ts,tsx}"],
} satisfies Config;
