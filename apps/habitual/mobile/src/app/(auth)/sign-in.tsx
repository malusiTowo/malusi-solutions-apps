import { useSignInFlow } from "@repo/auth/expo";
import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { ErrorText, H1, Muted, PrimaryButton, Screen, TextField } from "~/components/ui";

export default function SignIn() {
  const router = useRouter();
  const { state, send, ready } = useSignInFlow();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const step = state.value;
  const busy =
    step === "starting" ||
    step === "checkingPassword" ||
    step === "sendingCode" ||
    step === "checkingCode" ||
    step === "activating";

  useEffect(() => {
    if (step === "signedIn") router.replace("/(tabs)");
  }, [step, router]);

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.copy}>
          <H1>Welcome back</H1>
          <Muted>
            {step === "code" || step === "checkingCode"
              ? `Enter the code we emailed to ${state.context.identifier}.`
              : "Sign in to pick up your streak where you left it."}
          </Muted>
        </View>

        {step === "identifier" || step === "starting" ? (
          <View style={styles.form}>
            <TextField
              testID="sign-in-identifier"
              label="Email or username"
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="username"
              returnKeyType="next"
              onSubmitEditing={() => send({ type: "SUBMIT_IDENTIFIER", identifier })}
            />
            <PrimaryButton
              testID="sign-in-continue"
              label={busy ? "Checking…" : "Continue"}
              disabled={!ready || busy}
              onPress={() => send({ type: "SUBMIT_IDENTIFIER", identifier })}
            />
          </View>
        ) : null}

        {step === "password" || step === "checkingPassword" ? (
          <View style={styles.form}>
            <TextField
              testID="sign-in-password"
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => send({ type: "SUBMIT_PASSWORD", password })}
            />
            <PrimaryButton
              testID="sign-in-submit"
              label={busy ? "Signing in…" : "Sign in"}
              disabled={busy}
              onPress={() => send({ type: "SUBMIT_PASSWORD", password })}
            />
            <PrimaryButton
              label="Email me a code instead"
              variant="outline"
              disabled={busy}
              onPress={() => send({ type: "USE_EMAIL_CODE" })}
            />
          </View>
        ) : null}

        {step === "code" || step === "checkingCode" || step === "sendingCode" ? (
          <View style={styles.form}>
            <TextField
              label="Verification code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={8}
            />
            <PrimaryButton
              label={busy ? "Verifying…" : "Verify"}
              disabled={busy}
              onPress={() => send({ type: "SUBMIT_CODE", code })}
            />
            <PrimaryButton
              label="Send a new code"
              variant="outline"
              disabled={busy}
              onPress={() => send({ type: "RESEND_CODE" })}
            />
          </View>
        ) : null}

        {step === "secondFactor" ? (
          <View style={styles.form}>
            <Muted>
              This account uses two-step verification, which the app doesn&apos;t support yet. Sign
              in on the web instead.
            </Muted>
            <PrimaryButton label="Back" variant="outline" onPress={() => send({ type: "BACK" })} />
          </View>
        ) : null}

        {state.context.error ? <ErrorText>{state.context.error}</ErrorText> : null}

        <View style={styles.footer}>
          {step === "password" || step === "code" ? (
            <PrimaryButton
              label="Use a different account"
              variant="outline"
              onPress={() => send({ type: "BACK" })}
            />
          ) : (
            <Link href="/(auth)/sign-up" replace>
              <Muted>New here? Create an account</Muted>
            </Link>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  body: { flex: 1, justifyContent: "center", gap: theme.spacing.xl },
  copy: { gap: theme.spacing.md },
  form: { gap: theme.spacing.md },
  footer: { alignItems: "center", paddingBottom: theme.spacing.xl },
}));
