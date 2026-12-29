import { useAuth } from "@clerk/clerk-expo";
import { Redirect, Stack } from "expo-router";
import { clerkConfigured } from "~/lib/auth";

/** Sign-in and sign-up. A signed-in user never lands here; without Clerk there is nothing to show. */
export default function AuthLayout() {
  if (!clerkConfigured) return <Redirect href="/(tabs)" />;
  return <SignedOutOnly />;
}

function SignedOutOnly() {
  const { isLoaded, isSignedIn } = useAuth();
  if (isLoaded && isSignedIn) return <Redirect href="/(tabs)" />;
  return <Stack screenOptions={{ headerShown: false, animation: "fade" }} />;
}
