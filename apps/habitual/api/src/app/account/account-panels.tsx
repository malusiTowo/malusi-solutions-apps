"use client";

import { FlowError } from "@repo/auth/flows";
import { useActiveOrganization } from "@repo/auth/next/client";
import {
  ApiKeyScopes,
  type Permission,
  permissionFromEnumName,
  PermissionLabels,
} from "@repo/auth/permissions";
import { Badge, Card, CardDescription, CardHeader, CardTitle } from "@repo/ui";
import { Building2, ShieldCheck, UserRound } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { GraphQLRequestError, request } from "~/lib/graphql";
import { ApiKeysPanel } from "./api-keys-panel";
import { ORGANIZATION, OrganizationData, SessionData, VIEWER, type Viewer } from "./queries";

type Loaded =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly message: string }
  | {
      readonly status: "ready";
      readonly viewer: Viewer;
      readonly organization: (typeof OrganizationData.Type)["organization"];
    };

const load = async (): Promise<Loaded> => {
  const { viewer } = await request(SessionData, VIEWER);
  const organization =
    viewer.orgId === null ? null : (await request(OrganizationData, ORGANIZATION)).organization;
  return { status: "ready", viewer, organization };
};

const ROLE_LABELS = { owner: "Owner", admin: "Admin", member: "Member" } as const;

/**
 * Everything below the header reads from the API, not from Clerk's client state,
 * so what it shows is exactly what the server authorizes — switching organization
 * refetches, and the values change because the next request's token changed.
 */
export function AccountPanels() {
  const [state, setState] = useState<Loaded>({ status: "loading" });

  const refresh = useCallback(() => {
    setState({ status: "loading" });
    load().then(setState, (error: unknown) =>
      setState({
        status: "error",
        message:
          error instanceof GraphQLRequestError
            ? error.message
            : "Couldn't reach the API. Try again.",
      }),
    );
  }, []);

  useEffect(refresh, [refresh]);
  useActiveOrganization(refresh);

  if (state.status === "loading") return <PanelsSkeleton />;
  if (state.status === "error") {
    return (
      <Card role="alert">
        <CardTitle className="text-base">Couldn&apos;t load your account</CardTitle>
        <CardDescription className="mt-1">{state.message}</CardDescription>
      </Card>
    );
  }

  const { viewer, organization } = state;
  const permissions = viewer.permissions
    .map(permissionFromEnumName)
    .filter((permission): permission is Permission => permission !== null);
  const canManageKeys = permissions.includes("api_keys:manage");
  const grantable = ApiKeyScopes.filter((scope) => permissions.includes(scope));

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">What the API sees</CardTitle>
          <CardDescription>Read back from the server on every organization switch.</CardDescription>
        </CardHeader>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Fact icon={<UserRound className="size-4" aria-hidden />} label="Signed in as">
            <span className="font-mono text-xs">{viewer.userId ?? "—"}</span>
          </Fact>
          <Fact icon={<Building2 className="size-4" aria-hidden />} label="Organization">
            {organization ? (
              <span className="flex flex-wrap items-center gap-2">
                {organization.name}
                <Badge>{organization.plan}</Badge>
              </span>
            ) : viewer.orgId ? (
              <span className="text-muted-foreground">Syncing from Clerk…</span>
            ) : (
              <span className="text-muted-foreground">Personal workspace</span>
            )}
          </Fact>
          <Fact icon={<ShieldCheck className="size-4" aria-hidden />} label="Role">
            {viewer.orgRole ? ROLE_LABELS[viewer.orgRole] : "—"}
          </Fact>
        </dl>
        {permissions.length > 0 ? (
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Permissions">
            {permissions.map((permission) => (
              <li key={permission}>
                <Badge tone="success">{PermissionLabels[permission]}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {viewer.orgId === null ? (
        <Card>
          <CardTitle className="text-base">API keys belong to an organization</CardTitle>
          <CardDescription className="mt-1">
            Create or switch to an organization with the switcher above to issue keys for its
            integrations.
          </CardDescription>
        </Card>
      ) : canManageKeys ? (
        <ApiKeysPanel
          key={viewer.orgId}
          grantable={grantable}
          toFlowError={(error) =>
            error instanceof GraphQLRequestError ? new FlowError(error.message) : error
          }
        />
      ) : (
        <Card>
          <CardTitle className="text-base">API keys</CardTitle>
          <CardDescription className="mt-1">
            Only owners and admins can manage this organization&apos;s keys.
          </CardDescription>
        </Card>
      )}
    </div>
  );
}

function Fact(props: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {props.icon}
        {props.label}
      </dt>
      <dd className="text-sm">{props.children}</dd>
    </div>
  );
}

function PanelsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading account">
      {[0, 1].map((index) => (
        <div
          key={index}
          className="h-40 animate-pulse rounded-2xl border border-border bg-surface"
        />
      ))}
    </div>
  );
}
