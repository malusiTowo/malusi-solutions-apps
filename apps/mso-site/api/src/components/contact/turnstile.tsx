"use client";

import { useEffect, useRef } from "react";

interface TurnstileApi {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      language?: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  remove: (widget: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading: Promise<TurnstileApi> | undefined;

const loadTurnstile = () =>
  (loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const fail = () => {
      loading = undefined;
      reject(new Error("Turnstile did not load"));
    };
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.addEventListener("load", () =>
      window.turnstile === undefined ? fail() : resolve(window.turnstile),
    );
    script.addEventListener("error", fail);
    document.head.append(script);
  }));

/** Cloudflare's check. Remount it (with a new `key`) for a fresh token: each works once. */
export function Turnstile({
  siteKey,
  language,
  onToken,
  onUnavailable,
}: {
  siteKey: string;
  /** Turnstile language code (`en`, `fr`, `es`, `zh-CN`, …). */
  language?: string;
  onToken: (token: string | undefined) => void;
  onUnavailable: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onToken, onUnavailable });
  useEffect(() => {
    handlers.current = { onToken, onUnavailable };
  });

  useEffect(() => {
    let widget: string | undefined;
    let unmounted = false;
    loadTurnstile()
      .then((turnstile) => {
        if (unmounted || box.current === null) return;
        widget = turnstile.render(box.current, {
          sitekey: siteKey,
          ...(language === undefined ? {} : { language }),
          callback: (token) => handlers.current.onToken(token),
          "expired-callback": () => handlers.current.onToken(undefined),
          "error-callback": () => handlers.current.onUnavailable(),
        });
      })
      .catch(() => handlers.current.onUnavailable());
    return () => {
      unmounted = true;
      if (widget !== undefined) window.turnstile?.remove(widget);
      handlers.current.onToken(undefined);
    };
  }, [siteKey, language]);

  return <div ref={box} />;
}
