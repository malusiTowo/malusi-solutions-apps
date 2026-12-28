import { useEffect, useState } from "react";

const POLL_MS = 400;

/**
 * `location.pathname`, kept current across client-side navigations. Framework routers
 * push history entries without emitting an event, so this listens where it can
 * (popstate, the Navigation API) and polls as the fallback. Framework-agnostic on
 * purpose: the overlay must not depend on Next's router.
 */
export function useLocationPathname(): string {
  const [pathname, setPathname] = useState(() =>
    typeof window === "undefined" ? "/" : window.location.pathname,
  );

  useEffect(() => {
    const sync = () => setPathname(window.location.pathname);
    sync();
    window.addEventListener("popstate", sync);
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    navigation?.addEventListener("navigatesuccess", sync);
    const timer = window.setInterval(sync, POLL_MS);
    return () => {
      window.removeEventListener("popstate", sync);
      navigation?.removeEventListener("navigatesuccess", sync);
      window.clearInterval(timer);
    };
  }, []);

  return pathname;
}
