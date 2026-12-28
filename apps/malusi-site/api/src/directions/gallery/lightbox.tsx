"use client";

import type { Item } from "@malusi-site/core/content";
import { useMachine } from "@xstate/react";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { Copy } from "~/components/copy";
import { ExternalLink } from "~/components/external-link";
import { Frame, ratioStyle } from "~/components/frame";
import s from "./gallery.module.css";
import { lightboxMachine } from "./lightbox.machine";
import { toneStyle } from "./tone";

export function LightboxWall({
  items,
  seed,
  layout,
}: {
  items: ReadonlyArray<Item>;
  seed: number;
  layout: string;
}) {
  const framed = items.filter((item) => item.image);
  const [state, send] = useMachine(lightboxMachine, { input: { count: framed.length } });
  const dialog = useRef<HTMLDialogElement>(null);
  const open = state.matches("open");
  const current = framed[state.context.index];

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") send({ type: "NEXT" });
    if (event.key === "ArrowLeft") send({ type: "PREVIOUS" });
  };

  return (
    <>
      <ul className={s.wall} data-layout={layout}>
        {framed.map((item, index) => (
          <li key={item.id} id={item.id} className={s.wallItem} style={ratioStyle(item.image)}>
            <button
              type="button"
              className={s.wallButton}
              onClick={() => send({ type: "OPEN", index })}
              aria-label={`Open ${item.title}`}
            >
              {item.image && (
                <Frame image={item.image} className={s.frame} style={toneStyle(seed + index)} />
              )}
            </button>
            <p className={s.caption}>
              <Copy>{item.title}</Copy>
            </p>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        className={s.lightbox}
        aria-label="Image viewer"
        onClose={() => send({ type: "CLOSE" })}
        onKeyDown={onKeyDown}
      >
        {open && current?.image && (
          <div className={s.lightboxBody}>
            <div className={s.stage}>
              <Frame
                key={current.id}
                image={current.image}
                className={`${s.frame} ${s.stageFrame}`}
                style={toneStyle(seed + state.context.index)}
                sizes="100vw"
              />
            </div>
            <div className={s.lightboxBar}>
              <div aria-live="polite">
                <p className={s.lightboxTitle}>
                  <Copy>{current.title}</Copy>
                </p>
                <p className={s.lightboxText}>
                  {current.summary && <Copy>{current.summary}</Copy>}
                </p>
                {current.url && <ExternalLink link={{ label: "Visit", url: current.url }} />}
              </div>
              <div className={s.controls}>
                <button type="button" onClick={() => send({ type: "PREVIOUS" })}>
                  Previous
                </button>
                <button type="button" onClick={() => send({ type: "NEXT" })}>
                  Next
                </button>
                <button type="button" onClick={() => send({ type: "CLOSE" })}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
