import { darkTheme } from "@repo/design/unistyles";
import { StyleSheet } from "react-native-unistyles";

/**
 * Unistyles registration. Imported first by the app entry (`index.ts`), ahead of
 * `expo-router/entry`, so it runs before any route's `StyleSheet.create`. The theme is generated from the shared `@repo/design` tokens, so
 * every product using Unistyles stays visually consistent by default.
 */
const themes = {
  dark: darkTheme,
};

type AppThemes = typeof themes;

declare module "react-native-unistyles" {
  export interface UnistylesThemes extends AppThemes {}
}

StyleSheet.configure({
  themes,
  settings: {
    initialTheme: "dark",
  },
});
