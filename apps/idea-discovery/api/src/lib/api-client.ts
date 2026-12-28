import type { DiscoverySession, SessionSummary } from "@idea-discovery/core/models";
import type { TriageEvent } from "@idea-discovery/core/machines";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok)
    throw new ApiError(body?.error ?? `Request failed (${response.status})`, response.status);
  return body as T;
}

export interface StatusInfo {
  readonly aiAvailable: boolean;
  readonly accessMode: "dev-local" | "clerk";
}

export const api = {
  status: () => request<StatusInfo>("/api/discovery/status"),
  listSessions: () => request<SessionSummary[]>("/api/discovery/sessions"),
  createSession: (input: unknown) =>
    request<SessionSummary>("/api/discovery/sessions", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  createDemo: () => request<SessionSummary>("/api/discovery/demo", { method: "POST" }),
  getSession: (id: string) =>
    request<DiscoverySession>(`/api/discovery/sessions/${encodeURIComponent(id)}`),
  cancelSession: (id: string) =>
    request<DiscoverySession>(`/api/discovery/sessions/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
    }),
  decide: (sessionId: string, opportunityId: string, event: TriageEvent) =>
    request<DiscoverySession>(
      `/api/discovery/sessions/${encodeURIComponent(sessionId)}/opportunities/${encodeURIComponent(opportunityId)}/decision`,
      { method: "POST", body: JSON.stringify(event) },
    ),
};
