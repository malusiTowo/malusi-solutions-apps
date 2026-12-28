import { createTailwindPreset } from "@repo/design/tailwind";
import type { Config } from "tailwindcss";

/** Tailwind v4 still supports a JS config via the `@config` directive in CSS.
 *  Spacing/radii/type sizes come from the shared design preset; colors, fonts and
 *  radii resolve through `--id-*` custom properties so the visual directions in
 *  `src/design/directions.ts` can be switched live. */
export default {
  presets: [createTailwindPreset() as Config],
  content: ["./src/**/*.{ts,tsx}", "../../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "var(--id-bg)",
        surface: "var(--id-surface)",
        "surface-elevated": "var(--id-surface-2)",
        "surface-muted": "var(--id-surface-3)",
        border: "var(--id-border)",
        foreground: "var(--id-fg)",
        "muted-foreground": "var(--id-fg-muted)",
        subtle: "var(--id-fg-subtle)",
        accent: {
          DEFAULT: "var(--id-accent)",
          muted: "var(--id-accent-muted)",
          foreground: "var(--id-accent-fg)",
        },
        success: "var(--id-success)",
        warning: "var(--id-warning)",
        danger: "var(--id-danger)",
        pain: "var(--id-c-pain)",
        wtp: "var(--id-c-wtp)",
        gap: "var(--id-c-gap)",
        build: "var(--id-c-build)",
      },
      borderRadius: {
        card: "var(--id-radius-card)",
        control: "var(--id-radius-control)",
        field: "var(--id-radius-field)",
      },
      fontFamily: {
        sans: "var(--id-font-sans)",
        display: "var(--id-font-display)",
        figures: "var(--id-font-figures)",
      },
    },
  },
} satisfies Config;
