import { MIN_PASSWORD_LENGTH } from "@repo/auth/flows";
import { useSignUpFlow } from "@repo/auth/expo";
import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { ErrorText, H1, Muted, PrimaryButton, Screen, TextField } from "~/components/ui";

export default function SignUp() {
  const router = useRouter();
  const { state, send, ready } = useSignUpFlow();
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const step = state.value;
  const verifying =
    step === "verifying" ||
    step === "checkingCode" ||
    step === "resending" ||
    step === "activating";
  const busy =
    step === "creating" || step === "checkingCode" || step === "resending" || step === "activating";

  useEffect(() => {
    if (step === "signedUp") router.replace("/(tabs)");
  }, [step, router]);

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.copy}>
          <H1>{verifying ? "Check your email" : "Create your account"}</H1>
          <Muted>
            {verifying
              ? `We sent a code to ${state.context.emailAddress}.`
              : "Start tracking a habit in under a minute."}
          </Muted>
        </View>

        {verifying ? (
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
              label={busy ? "Verifying…" : "Verify email"}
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
        ) : (
          <View style={styles.form}>
            <TextField
              label="Email"
              value={emailAddress}
              onChangeText={setEmailAddress}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            />
            <PrimaryButton
              label={busy ? "Creating account…" : "Create account"}
              disabled={!ready || busy}
              onPress={() => send({ type: "SUBMIT_DETAILS", emailAddress, password })}
            />
          </View>
        )}

        {state.context.error ? <ErrorText>{state.context.error}</ErrorText> : null}

        <View style={styles.footer}>
          {verifying ? (
            <PrimaryButton
              label="Use a different email"
              variant="outline"
              onPress={() => send({ type: "BACK" })}
            />
          ) : (
            <Link href="/(auth)/sign-in" replace>
              <Muted>Already have an account? Sign in</Muted>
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
