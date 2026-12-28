"use client";

import type { DiscoverySession } from "@idea-discovery/core/models";
import { useMachine } from "@xstate/react";
import { useCallback } from "react";
import { sessionRunMachine, stageOf } from "~/machines/session-run";

export function useSessionRun(sessionId: string) {
  const [snapshot, send] = useMachine(sessionRunMachine, { input: { sessionId } });
  const sync = useCallback((session: DiscoverySession) => send({ type: "SYNC", session }), [send]);
  return {
    stage: stageOf(snapshot.value),
    session: snapshot.context.session,
    error: snapshot.context.error,
    cancel: () => send({ type: "CANCEL" }),
    sync,
  };
}
