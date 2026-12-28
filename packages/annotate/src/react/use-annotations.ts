import { Effect } from "effect";
import { useCallback, useEffect, useState } from "react";
import type { AnnotationClient } from "../client";
import type { Annotation, AnnotationStatus } from "../schema";

export interface AnnotationsState {
  readonly notes: ReadonlyArray<Annotation>;
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
  /** Moves a note to `status`, updating the list optimistically and rolling back on error. */
  readonly setStatus: (id: string, status: AnnotationStatus) => Promise<void>;
}

/**
 * Notes for one route, refetched whenever the route, `enabled` or `refreshKey` changes.
 * Requests are cancelled when superseded, so a slow response never overwrites a newer
 * route's notes.
 */
export function useAnnotations(
  client: AnnotationClient,
  route: string,
  enabled: boolean,
  refreshKey: number,
): AnnotationsState {
  const [notes, setNotes] = useState<ReadonlyArray<Annotation>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true);
    Effect.runPromise(
      client.list({ route }).pipe(
        Effect.match({
          onSuccess: (list) => ({ list, failure: null }),
          onFailure: (failure) => ({ list: null, failure: failure.message }),
        }),
      ),
      { signal: controller.signal },
    )
      .then(({ list, failure }) => {
        if (controller.signal.aborted) return;
        if (list) setNotes(list);
        setError(failure);
        setLoading(false);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [client, route, enabled, refreshKey, reloadCount]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  const setStatus = useCallback(
    async (id: string, status: AnnotationStatus) => {
      let previous: ReadonlyArray<Annotation> = [];
      setNotes((current) => {
        previous = current;
        return current.map((note) => (note.id === id ? { ...note, status } : note));
      });
      const result = await Effect.runPromise(Effect.either(client.update({ id, status })));
      if (result._tag === "Left") {
        setNotes(previous);
        setError(result.left.message);
        return;
      }
      setNotes((current) => current.map((note) => (note.id === id ? result.right : note)));
      setError(null);
    },
    [client],
  );

  return { notes, loading, error, reload, setStatus };
}
