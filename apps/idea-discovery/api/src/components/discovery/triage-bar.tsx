"use client";

import { triageMachine, type TriageEvent } from "@idea-discovery/core/machines";
import {
  type DiscoverySession,
  type DismissReason,
  DismissReasonLabels,
  DismissReasons,
  type Opportunity,
} from "@idea-discovery/core/models";
import { Button, cn } from "@repo/ui";
import { useMachine } from "@xstate/react";
import { Bookmark, BookmarkCheck, LoaderCircle, Undo2, X } from "lucide-react";
import { useState } from "react";
import { api } from "~/lib/api-client";
import { inputClass, TriageBadge } from "../ui";

/**
 * Save / dismiss / undo, driven by the shared triage machine. The machine starts
 * from the server's status (the parent re-keys this component when it changes) and
 * decides which actions are offered; the server applies the same machine and
 * rejects anything it disallows.
 */
export function TriageBar({
  sessionId,
  opportunity,
  onSession,
}: {
  sessionId: string;
  opportunity: Opportunity;
  onSession: (s: DiscoverySession) => void;
}) {
  const [snapshot, send] = useMachine(triageMachine, {
    snapshot: triageMachine.resolveState({ value: opportunity.status, context: {} }),
  });
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState<DismissReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (event: TriageEvent) => {
    if (!snapshot.can(event)) return;
    setBusy(true);
    setError(null);
    send(event);
    try {
      onSession(await api.decide(sessionId, opportunity.id, event));
      setDismissing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record the decision");
      onSession(await api.getSession(sessionId));
    } finally {
      setBusy(false);
    }
  };

  const status = snapshot.value;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Decision</p>
        <TriageBadge status={status} />
      </div>

      {!dismissing && (
        <div className="flex flex-wrap gap-2">
          {snapshot.can({ type: "SAVE" }) && (
            <Button
              size="sm"
              className="rounded-control"
              disabled={busy}
              onClick={() => act({ type: "SAVE" })}
            >
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <Bookmark className="size-4" aria-hidden />
              )}
              Save
            </Button>
          )}
          {snapshot.can({ type: "DISMISS", reason: "other" }) && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-control"
              disabled={busy}
              onClick={() => setDismissing(true)}
            >
              <X className="size-4" aria-hidden /> Dismiss…
            </Button>
          )}
          {snapshot.can({ type: "UNDO" }) && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-control"
              disabled={busy}
              onClick={() => act({ type: "UNDO" })}
            >
              <Undo2 className="size-4" aria-hidden /> Undo{" "}
              {status === "saved" ? "save" : "dismissal"}
            </Button>
          )}
          {status === "saved" && (
            <p className="flex w-full items-center gap-1.5 text-xs text-success">
              <BookmarkCheck className="size-3.5" aria-hidden /> Saved to your shortlist.
            </p>
          )}
        </div>
      )}

      {dismissing && (
        <div className="space-y-3 rounded-field border border-border p-3">
          <p className="text-xs text-muted-foreground">
            Why dismiss it? The reason is kept in the decision history.
          </p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Dismiss reason">
            {DismissReasons.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                onClick={() => setReason(r)}
                className={cn(
                  "rounded-control border px-2.5 py-1 text-xs transition-colors",
                  reason === r
                    ? "border-accent bg-accent/15 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {DismissReasonLabels[r]}
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note"
            className={cn(inputClass, "resize-none text-xs")}
          />
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="rounded-control"
              onClick={() => setDismissing(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="rounded-control"
              disabled={!reason || busy}
              onClick={() =>
                reason && act({ type: "DISMISS", reason, note: note.trim() || undefined })
              }
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
