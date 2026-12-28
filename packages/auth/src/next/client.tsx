"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef } from "react";

/**
 * Client hooks for Next.js. Kept apart from `@repo/auth/next` so that module can
 * stay a server module.
 */

/**
 * The verified active organization as the browser's session currently sees it,
 * and a callback whenever it changes (another tab, the switcher, an invitation).
 * Use it to refetch data: requests after a change carry the new `org_id`.
 */
export const useActiveOrganization = (onChange?: (orgId: string | null) => void) => {
  const { isLoaded, orgId, orgRole } = useAuth();
  const previous = useRef<string | null | undefined>(undefined);
  const callback = useRef(onChange);
  callback.current = onChange;

  useEffect(() => {
    if (!isLoaded) return;
    const current = orgId ?? null;
    if (previous.current !== undefined && previous.current !== current) {
      callback.current?.(current);
    }
    previous.current = current;
  }, [isLoaded, orgId]);

  return { isLoaded, orgId: orgId ?? null, orgRole: orgRole ?? null };
};
