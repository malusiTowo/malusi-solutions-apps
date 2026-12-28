"use client";

import { type ApiKeyCreated, type ApiKeyDraft, apiKeyFlowMachine } from "@repo/auth/flows";
import {
  type Permission,
  permissionEnumName,
  permissionFromEnumName,
  PermissionLabels,
} from "@repo/auth/permissions";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from "@repo/ui";
import { useMachine } from "@xstate/react";
import { Check, Copy, KeyRound, TriangleAlert } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { fromPromise } from "xstate";
import { request } from "~/lib/graphql";
import {
  API_KEYS,
  type ApiKey,
  ApiKeysData,
  CREATE_API_KEY,
  CreateApiKeyData,
  REVOKE_API_KEY,
  RevokeApiKeyData,
} from "./queries";

const EXPIRY_OPTIONS = [
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "1 year", days: 365 },
  { label: "Never", days: null },
] as const;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const formatDate = (iso: string | null, empty: string) =>
  iso === null ? empty : dateFormat.format(new Date(iso));

const status = (
  key: ApiKey,
): { readonly label: string; readonly tone: "success" | "danger" | "neutral" } => {
  if (key.revokedAt !== null) return { label: "Revoked", tone: "danger" };
  if (key.expiresAt !== null && new Date(key.expiresAt) <= new Date()) {
    return { label: "Expired", tone: "neutral" };
  }
  return { label: "Active", tone: "success" };
};

export function ApiKeysPanel(props: {
  /** Scopes the signed-in member may delegate: delegable, and held by them. */
  readonly grantable: ReadonlyArray<Permission>;
  readonly toFlowError: (error: unknown) => unknown;
}) {
  const [keys, setKeys] = useState<ReadonlyArray<ApiKey> | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const reload = useCallback(() => {
    request(ApiKeysData, API_KEYS).then(
      (data) => {
        setKeys(data.apiKeys);
        setListError(null);
      },
      () => setListError("Couldn't load this organization's keys."),
    );
  }, []);
  useEffect(reload, [reload]);

  const { toFlowError } = props;
  const machine = useMemo(
    () =>
      apiKeyFlowMachine.provide({
        actors: {
          create: fromPromise<ApiKeyCreated, ApiKeyDraft>(async ({ input }) => {
            try {
              const { createApiKey } = await request(CreateApiKeyData, CREATE_API_KEY, {
                input: {
                  name: input.name,
                  scopes: input.scopes.map(permissionEnumName),
                  ...(input.expiresInDays === null ? {} : { expiresInDays: input.expiresInDays }),
                },
              });
              return { id: createApiKey.apiKey.id, secret: createApiKey.secret };
            } catch (error) {
              throw toFlowError(error);
            }
          }),
        },
      }),
    [toFlowError],
  );
  const [flow, send] = useMachine(machine);

  useEffect(() => {
    if (flow.value === "revealed") reload();
  }, [flow.value, reload]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="size-4 text-accent" aria-hidden />
          API keys
        </CardTitle>
        <CardDescription>
          For integrations that call the API without a person signed in. A key acts only for this
          organization, with only the scopes you give it.
        </CardDescription>
      </CardHeader>

      {flow.value === "revealed" && flow.context.secret !== null ? (
        <SecretReveal secret={flow.context.secret} onDone={() => send({ type: "ACKNOWLEDGE" })} />
      ) : (
        <CreateKeyForm
          grantable={props.grantable}
          busy={flow.value === "creating"}
          error={flow.context.error}
          onSubmit={(draft) => send({ type: "SUBMIT", ...draft })}
        />
      )}

      <div className="mt-8 border-t border-border pt-6">
        <h4 className="mb-3 text-sm font-semibold">Issued keys</h4>
        {listError ? (
          <p role="alert" className="text-sm text-danger">
            {listError}
          </p>
        ) : keys === null ? (
          <div className="h-16 animate-pulse rounded-xl bg-surface-elevated" aria-busy="true" />
        ) : keys.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No keys yet. The first one you create appears here, shown only by its last four
            characters.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {keys.map((key) => (
              <KeyRow key={key.id} apiKey={key} onRevoked={reload} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function CreateKeyForm(props: {
  readonly grantable: ReadonlyArray<Permission>;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSubmit: (draft: ApiKeyDraft) => void;
}) {
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<ReadonlyArray<Permission>>(
    props.grantable.includes("org:read") ? ["org:read"] : [],
  );
  const [expiresInDays, setExpiresInDays] = useState<number | null>(90);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    props.onSubmit({ name, scopes, expiresInDays });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="api-key-name">Name</Label>
        <Input
          id="api-key-name"
          placeholder="e.g. ERP sync"
          maxLength={64}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={props.error !== null && name.trim() === ""}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Scopes</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {props.grantable.map((scope) => (
            <label
              key={scope}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-sm transition-colors hover:border-surface-muted has-[:checked]:border-accent"
            >
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={scopes.includes(scope)}
                onChange={(event) =>
                  setScopes((current) =>
                    event.target.checked
                      ? [...current, scope]
                      : current.filter((existing) => existing !== scope),
                  )
                }
              />
              {PermissionLabels[scope]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Expires</legend>
        <div className="flex flex-wrap gap-2">
          {EXPIRY_OPTIONS.map((option) => (
            <Button
              key={option.label}
              type="button"
              size="sm"
              variant={expiresInDays === option.days ? "primary" : "secondary"}
              aria-pressed={expiresInDays === option.days}
              onClick={() => setExpiresInDays(option.days)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </fieldset>

      {props.error ? (
        <p role="alert" className="text-sm text-danger">
          {props.error}
        </p>
      ) : null}

      <div>
        <Button type="submit" disabled={props.busy}>
          {props.busy ? "Creating…" : "Create key"}
        </Button>
      </div>
    </form>
  );
}

function SecretReveal(props: { readonly secret: string; readonly onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(props.secret).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-accent/40 bg-surface-elevated p-5">
      <p className="flex items-start gap-2 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        Copy this key now. It is not stored and you won&apos;t be able to see it again.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <code
          className="flex-1 select-all break-all rounded-xl bg-background px-4 py-3 font-mono text-xs"
          aria-label="New API key"
        >
          {props.secret}
        </code>
        <Button type="button" variant="secondary" onClick={copy} className="shrink-0">
          {copied ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <div>
        <Button type="button" onClick={props.onDone}>
          I&apos;ve saved it
        </Button>
      </div>
    </div>
  );
}

function KeyRow(props: { readonly apiKey: ApiKey; readonly onRevoked: () => void }) {
  const { apiKey } = props;
  const [confirming, setConfirming] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = status(apiKey);

  const revoke = () => {
    setRevoking(true);
    request(RevokeApiKeyData, REVOKE_API_KEY, { id: apiKey.id }).then(
      () => {
        setConfirming(false);
        setRevoking(false);
        props.onRevoked();
      },
      () => {
        setRevoking(false);
        setError("Couldn't revoke this key. Try again.");
      },
    );
  };

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{apiKey.name}</span>
          <Badge tone={state.tone}>{state.label}</Badge>
        </div>
        <span className="font-mono text-xs text-muted-foreground">{apiKey.masked}</span>
        <span className="text-xs text-muted-foreground">
          Created {formatDate(apiKey.createdAt, "—")} · Last used{" "}
          {formatDate(apiKey.lastUsedAt, "never")} · Expires {formatDate(apiKey.expiresAt, "never")}
        </span>
        <ul className="flex flex-wrap gap-1.5" aria-label="Scopes">
          {apiKey.scopes
            .map(permissionFromEnumName)
            .filter((scope): scope is Permission => scope !== null)
            .map((scope) => (
              <li key={scope}>
                <Badge>{PermissionLabels[scope]}</Badge>
              </li>
            ))}
        </ul>
        {error ? (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : null}
      </div>
      {state.label === "Active" ? (
        confirming ? (
          <div className="flex shrink-0 gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
              Keep
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-danger text-danger hover:bg-danger/10"
              disabled={revoking}
              onClick={revoke}
            >
              {revoking ? "Revoking…" : "Revoke now"}
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={() => setConfirming(true)}
          >
            Revoke
          </Button>
        )
      ) : null}
    </li>
  );
}
