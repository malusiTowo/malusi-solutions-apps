import { AnnotateNativeMount } from "@repo/annotate/native/mount";

function DevAnnotate() {
  const apiUrl =
    process.env.EXPO_PUBLIC_ANNOTATE_API_URL ??
    process.env.EXPO_PUBLIC_API_URL ??
    "http://localhost:3000";
  const token = process.env.EXPO_PUBLIC_ANNOTATE_TOKEN;
  return (
    <AnnotateNativeMount
      enabled={process.env.EXPO_PUBLIC_ANNOTATE !== "0"}
      apiUrl={apiUrl}
      {...(token ? { token } : {})}
    />
  );
}

/**
 * The dev annotation overlay (`@repo/annotate`). Metro folds `__DEV__` away in release
 * builds, taking this component — and the env values it reads — out of the bundle.
 * Point `EXPO_PUBLIC_ANNOTATE_API_URL` at your machine's LAN address when
 * `EXPO_PUBLIC_API_URL` targets a deployed api; set `EXPO_PUBLIC_ANNOTATE=0` to hide it.
 */
export const Annotate = __DEV__ ? DevAnnotate : () => null;
