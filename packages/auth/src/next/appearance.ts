import { palette, radii } from "@repo/design/tokens";
import type { SignIn } from "@clerk/nextjs";
import type { ComponentProps } from "react";

export type ClerkAppearance = NonNullable<ComponentProps<typeof SignIn>["appearance"]>;

/**
 * Clerk's prebuilt components themed from `@repo/design`, so sign-in, sign-up and
 * the organization switcher match the rest of the product without hardcoding a
 * colour. Pass `overrides` to adjust per product.
 */
export const clerkAppearance = (overrides: ClerkAppearance = {}): ClerkAppearance => ({
  ...overrides,
  variables: {
    colorPrimary: palette.accent,
    colorPrimaryForeground: palette.onAccent,
    colorBackground: palette.surface,
    colorForeground: palette.textPrimary,
    colorMutedForeground: palette.textSecondary,
    colorMuted: palette.surfaceElevated,
    colorInput: palette.surfaceElevated,
    colorInputForeground: palette.textPrimary,
    colorBorder: palette.border,
    colorNeutral: palette.white,
    colorDanger: palette.danger,
    colorSuccess: palette.success,
    colorWarning: palette.warning,
    colorRing: palette.accent,
    borderRadius: `${radii.md}px`,
    ...overrides.variables,
  },
});
