import { ClerkProvider } from "@clerk/clerk-expo";
import { createSecureTokenCache } from "@repo/auth/expo";
import * as SecureStore from "expo-secure-store";
import type { ReactNode } from "react";

/** Session tokens live in the device keychain, never in AsyncStorage. */
const tokenCache = createSecureTokenCache(SecureStore);

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

/** True when Clerk keys are present. Screens can relax the auth gate otherwise. */
export const clerkConfigured = !!publishableKey;

/** Wraps the app in Clerk when configured; a transparent pass-through otherwise
 *  so the skeleton still boots without keys. */
export function AuthProvider({ children }: { children: ReactNode }) {
  if (!publishableKey) return <>{children}</>;
  return (
    <ClerkProvider tokenCache={tokenCache} publishableKey={publishableKey}>
      {children}
    </ClerkProvider>
  );
}
