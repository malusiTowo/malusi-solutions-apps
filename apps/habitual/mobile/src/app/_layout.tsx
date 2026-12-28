import "~/theme/unistyles";

import { StatusBar } from "expo-status-bar";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AnalyticsProvider } from "~/lib/analytics";
import { Annotate } from "~/lib/annotate";
import { ApiProvider } from "~/lib/api";
import { AuthProvider } from "~/lib/auth";
import { initSentry, Sentry } from "~/lib/sentry";

initSentry();

function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <AnalyticsProvider>
            <ApiProvider>
              <StatusBar style="light" />
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: "#0A0A0A" },
                }}
              >
                <Stack.Screen name="index" />
                <Stack.Screen name="(auth)" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="organizations" options={{ presentation: "modal" }} />
                <Stack.Screen name="habit/[id]" />
                <Stack.Screen name="new-habit" options={{ presentation: "modal" }} />
              </Stack>
            </ApiProvider>
          </AnalyticsProvider>
        </AuthProvider>
      </SafeAreaProvider>
      <Annotate />
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
