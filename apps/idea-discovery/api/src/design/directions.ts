import { palette, radii } from "@repo/design/tokens";

/**
 * Visual directions for the prototype, switchable live so they can be compared on
 * real screens. `signal` is the house look — every value comes from @repo/design.
 * The other two are proposals; whichever wins should move into @repo/design rather
 * than stay here.
 *
 * Each direction becomes a block of `--id-*` custom properties keyed by
 * `[data-direction]`. Tailwind's semantic colors (and therefore @repo/ui's Button and
 * Card) read those properties, so one set of components renders all three.
 */

export const Directions = ["signal", "field-notes", "atlas"] as const;
export type Direction = (typeof Directions)[number];
export const DEFAULT_DIRECTION: Direction = "signal";

export const DirectionMeta: Record<Direction, { name: string; summary: string }> = {
  signal: {
    name: "Signal",
    summary:
      "House style. @repo/design tokens and @repo/ui primitives: near-black, lime accent, pill controls.",
  },
  "field-notes": {
    name: "Field Notes",
    summary:
      "A research journal. Warm paper, serif headings, oxblood accent, hairline rules for long reading.",
  },
  atlas: {
    name: "Atlas",
    summary:
      "An analyst's workbench. Cool daylight, cobalt accent, dense rows and tabular figures for scanning.",
  },
};

interface DirectionTokens {
  readonly scheme: "dark" | "light";
  readonly color: {
    readonly bg: string;
    readonly surface: string;
    readonly surface2: string;
    readonly surface3: string;
    readonly border: string;
    readonly fg: string;
    readonly fgMuted: string;
    readonly fgSubtle: string;
    readonly accent: string;
    readonly accentMuted: string;
    readonly accentFg: string;
    readonly success: string;
    readonly warning: string;
    readonly danger: string;
    readonly pain: string;
    readonly wtp: string;
    readonly gap: string;
    readonly build: string;
  };
  readonly radiusCard: string;
  readonly radiusControl: string;
  /** Text fields and boxed options; never a pill, even where buttons are. */
  readonly radiusField: string;
  readonly fontSans: string;
  readonly fontDisplay: string;
  /** Face for scores and counts, always set with tabular figures. */
  readonly fontFigures: string;
  readonly headingWeight: string;
  readonly headingTracking: string;
  readonly rowPy: string;
  readonly shadow: string;
}

const SANS_FALLBACK = "ui-sans-serif, system-ui, sans-serif";

export const DirectionTokens: Record<Direction, DirectionTokens> = {
  signal: {
    scheme: "dark",
    color: {
      bg: palette.black,
      surface: palette.surface,
      surface2: palette.surfaceElevated,
      surface3: palette.surfaceMuted,
      border: palette.border,
      fg: palette.textPrimary,
      fgMuted: palette.textSecondary,
      fgSubtle: palette.textMuted,
      accent: palette.accent,
      accentMuted: palette.accentMuted,
      accentFg: palette.onAccent,
      success: palette.success,
      warning: palette.warning,
      danger: palette.danger,
      pain: palette.orange,
      wtp: palette.accent,
      gap: palette.blue,
      build: palette.purple,
    },
    radiusCard: `${radii.lg}px`,
    radiusControl: `${radii.full}px`,
    radiusField: `${radii.md}px`,
    fontSans: `"Geist Variable", ${SANS_FALLBACK}`,
    fontDisplay: `"Geist Variable", ${SANS_FALLBACK}`,
    fontFigures: `"JetBrains Mono Variable", ui-monospace, monospace`,
    headingWeight: "650",
    headingTracking: "-0.02em",
    rowPy: "14px",
    shadow: "none",
  },
  "field-notes": {
    scheme: "light",
    color: {
      bg: "#F3EEE4",
      surface: "#FBF8F1",
      surface2: "#EEE7DA",
      surface3: "#E4DBCB",
      border: "#D8CDB9",
      fg: "#211C16",
      fgMuted: "#544A3E",
      fgSubtle: "#6F6455",
      accent: "#9C3A26",
      accentMuted: "#7E2D1D",
      accentFg: "#FFF8EF",
      success: "#3D6B47",
      warning: "#94661B",
      danger: "#A3301F",
      pain: "#9C3A26",
      wtp: "#3D6B47",
      gap: "#2D5A86",
      build: "#8A6A1F",
    },
    radiusCard: "3px",
    radiusControl: "3px",
    radiusField: "3px",
    fontSans: `"IBM Plex Sans Variable", ${SANS_FALLBACK}`,
    fontDisplay: `"Source Serif 4 Variable", Georgia, serif`,
    fontFigures: `"Source Serif 4 Variable", Georgia, serif`,
    headingWeight: "600",
    headingTracking: "-0.01em",
    rowPy: "16px",
    shadow: "0 1px 0 rgba(33, 28, 22, 0.04)",
  },
  atlas: {
    scheme: "light",
    color: {
      bg: "#F4F6F9",
      surface: "#FFFFFF",
      surface2: "#EDF0F5",
      surface3: "#E1E6EE",
      border: "#D3DAE4",
      fg: "#0E1628",
      fgMuted: "#45526A",
      fgSubtle: "#5D6A80",
      accent: "#2A4FD6",
      accentMuted: "#1F3EAF",
      accentFg: "#FFFFFF",
      success: "#0F7A5C",
      warning: "#A35A00",
      danger: "#C0362C",
      pain: "#D2491E",
      wtp: "#0F8A68",
      gap: "#2A4FD6",
      build: "#7A42D8",
    },
    radiusCard: "8px",
    radiusControl: "6px",
    radiusField: "6px",
    fontSans: `"Inter Variable", ${SANS_FALLBACK}`,
    fontDisplay: `"Inter Variable", ${SANS_FALLBACK}`,
    fontFigures: `"Inter Variable", ${SANS_FALLBACK}`,
    headingWeight: "650",
    headingTracking: "-0.015em",
    rowPy: "9px",
    shadow: "0 1px 2px rgba(14, 22, 40, 0.06), 0 1px 1px rgba(14, 22, 40, 0.03)",
  },
};

const block = (t: DirectionTokens) =>
  [
    `color-scheme:${t.scheme}`,
    ...Object.entries({
      bg: t.color.bg,
      surface: t.color.surface,
      "surface-2": t.color.surface2,
      "surface-3": t.color.surface3,
      border: t.color.border,
      fg: t.color.fg,
      "fg-muted": t.color.fgMuted,
      "fg-subtle": t.color.fgSubtle,
      accent: t.color.accent,
      "accent-muted": t.color.accentMuted,
      "accent-fg": t.color.accentFg,
      success: t.color.success,
      warning: t.color.warning,
      danger: t.color.danger,
      "c-pain": t.color.pain,
      "c-wtp": t.color.wtp,
      "c-gap": t.color.gap,
      "c-build": t.color.build,
      "radius-card": t.radiusCard,
      "radius-control": t.radiusControl,
      "radius-field": t.radiusField,
      "font-sans": t.fontSans,
      "font-display": t.fontDisplay,
      "font-figures": t.fontFigures,
      "heading-weight": t.headingWeight,
      "heading-tracking": t.headingTracking,
      "row-py": t.rowPy,
      shadow: t.shadow,
    }).map(([k, v]) => `--id-${k}:${v}`),
  ].join(";");

/** The stylesheet for every direction; `signal` doubles as the default. */
export const directionStylesheet = (): string =>
  Directions.map((d) => {
    const selector =
      d === DEFAULT_DIRECTION ? `:root,[data-direction="${d}"]` : `[data-direction="${d}"]`;
    return `${selector}{${block(DirectionTokens[d])}}`;
  }).join("\n");

export const DIRECTION_STORAGE_KEY = "idea-discovery:direction";

/** Inline, pre-hydration: apply the saved direction before first paint. */
export const directionBootScript = `try{var d=localStorage.getItem(${JSON.stringify(DIRECTION_STORAGE_KEY)});if(${JSON.stringify(Directions)}.indexOf(d)>-1)document.documentElement.dataset.direction=d}catch(e){}`;
