import { useQuery } from "@apollo/client/react";
import { useAuth, useOrganization, useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Card, H1, Muted, PrimaryButton, Screen, SettingRow } from "~/components/ui";
import { clerkConfigured } from "~/lib/auth";
import { ViewerQuery } from "~/lib/queries";

const ROLE_LABELS = { owner: "Owner", admin: "Admin", member: "Member" } as const;

export default function Profile() {
  return clerkConfigured ? <SignedInProfile /> : <UnconfiguredProfile />;
}

function SignedInProfile() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { user } = useUser();
  const { organization } = useOrganization();
  const viewer = useQuery(ViewerQuery, { errorPolicy: "all" });
  const name = user?.fullName ?? user?.username ?? user?.primaryEmailAddress?.emailAddress ?? "You";
  const role = viewer.data?.viewer.orgRole;

  return (
    <Screen>
      <H1>Profile</H1>
      <Card>
        <View style={styles.avatarRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.identity}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <Muted>
              {organization
                ? `${organization.name}${role ? ` · ${ROLE_LABELS[role]}` : ""}`
                : "Personal workspace"}
            </Muted>
          </View>
        </View>
      </Card>

      <SettingRow
        label="Workspace"
        value={organization?.name ?? "Personal"}
        onPress={() => router.push("/organizations")}
      />

      <Card>
        <Muted>
          {viewer.loading
            ? "Checking with the server…"
            : viewer.data
              ? `The API sees you as ${viewer.data.viewer.authMethod === "session" ? "signed in" : "signed out"}${viewer.data.viewer.orgId ? `, acting for ${organization?.name ?? "your organization"}` : ""}.`
              : "Couldn't reach the API."}
        </Muted>
      </Card>

      <View style={styles.spacer} />
      <PrimaryButton
        label="Sign out"
        variant="outline"
        onPress={() => {
          void signOut().then(() => router.replace("/"));
        }}
      />
    </Screen>
  );
}

function UnconfiguredProfile() {
  const router = useRouter();
  return (
    <Screen>
      <H1>Profile</H1>
      <Card>
        <Muted>Auth is not configured — add Clerk keys to sign in and use organizations.</Muted>
      </Card>
      <View style={styles.spacer} />
      <PrimaryButton
        label="Back to onboarding"
        variant="outline"
        onPress={() => router.replace("/")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  avatarRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing.lg },
  identity: { flex: 1, gap: theme.spacing.xs },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: theme.colors.onAccent,
    fontSize: theme.fontSize["2xl"],
    fontWeight: theme.fontWeight.bold,
  },
  name: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xl,
    fontWeight: theme.fontWeight.semibold,
  },
  spacer: { flex: 1 },
}));
