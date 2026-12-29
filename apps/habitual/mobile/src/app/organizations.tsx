import { useOrganizationFlow } from "@repo/auth/expo";
import { MAX_ORG_NAME_LENGTH } from "@repo/auth/flows";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import {
  Card,
  ErrorText,
  H1,
  H2,
  Muted,
  PrimaryButton,
  Screen,
  SettingRow,
  TextField,
} from "~/components/ui";
import { clerkConfigured } from "~/lib/auth";

const ROLE_LABELS = { owner: "Owner", admin: "Admin", member: "Member" } as const;

/**
 * The org switcher. Choosing an organization makes it active on the session, so
 * the next API request acts for it; the API client drops its cache on the change.
 */
export default function Organizations() {
  if (!clerkConfigured) return <Redirect href="/(tabs)/profile" />;
  return <OrganizationSwitcher />;
}

function OrganizationSwitcher() {
  const router = useRouter();
  const { state, send, organizations, invitations, ready } = useOrganizationFlow();
  const [name, setName] = useState("");
  const busy = state.value !== "idle";
  const active = state.context.activeOrgId;

  return (
    <Screen scroll>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <H1>Workspace</H1>
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.done}>Done</Text>
          </Pressable>
        </View>
        <Muted>
          Your habits are yours everywhere. Keys and members belong to the organization.
        </Muted>

        <View style={styles.section}>
          <SettingRow
            label="Personal"
            value={active === null ? "Active" : ""}
            onPress={busy ? undefined : () => send({ type: "SELECT", orgId: null })}
          />
          {organizations.map((organization) => (
            <SettingRow
              key={organization.id}
              label={organization.name}
              value={
                organization.id === active
                  ? "Active"
                  : organization.role
                    ? ROLE_LABELS[organization.role]
                    : ""
              }
              onPress={busy ? undefined : () => send({ type: "SELECT", orgId: organization.id })}
            />
          ))}
          {!ready ? <Muted>Loading your organizations…</Muted> : null}
        </View>

        {invitations.length > 0 ? (
          <View style={styles.section}>
            <H2>Invitations</H2>
            {invitations.map((invitation) => (
              <Card key={invitation.id}>
                <Text style={styles.invite}>{invitation.organizationName}</Text>
                <PrimaryButton
                  label="Accept and switch"
                  disabled={busy}
                  onPress={() => send({ type: "ACCEPT_INVITATION", invitationId: invitation.id })}
                />
              </Card>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <H2>New organization</H2>
          <TextField
            label="Name"
            value={name}
            onChangeText={setName}
            maxLength={MAX_ORG_NAME_LENGTH}
            placeholder="e.g. Acme Running Club"
            returnKeyType="done"
          />
          <PrimaryButton
            label={state.value === "creating" ? "Creating…" : "Create and switch"}
            disabled={busy}
            onPress={() => {
              send({ type: "CREATE", name });
              setName("");
            }}
          />
        </View>

        {state.context.error ? <ErrorText>{state.context.error}</ErrorText> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  content: { gap: theme.spacing.lg, paddingBottom: theme.spacing["3xl"] },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  done: {
    color: theme.colors.accent,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
  },
  section: { gap: theme.spacing.md },
  invite: {
    color: theme.colors.text,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
  },
}));
