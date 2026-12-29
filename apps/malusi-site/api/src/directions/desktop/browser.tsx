"use client";

import type { CategoryLayout, Item } from "@malusi-site/core/content";
import { useMachine } from "@xstate/react";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { browserMachine, type View } from "./browser.machine";
import s from "./desktop.module.css";

const views: ReadonlyArray<{ view: View; label: string; icon: string }> = [
  { view: "icons", label: "Icons", icon: "M1 1h6v6h-6zM9 1h6v6h-6zM1 9h6v6h-6zM9 9h6v6h-6z" },
  { view: "list", label: "List", icon: "M1 2h14v3h-14zM1 7h14v3h-14zM1 12h14v3h-14z" },
];

/** The files in a category, with the selected one shown large beside them. */
export function Browser({ items, layout }: { items: ReadonlyArray<Item>; layout: CategoryLayout }) {
  const [state, send] = useMachine(browserMachine, {
    input: {
      selected: items[0]?.id,
      view: layout === "list" || layout === "links" ? "list" : "icons",
    },
  });
  const selected = items.find(({ id }) => id === state.context.selected);

  return (
    <div className={s.browser}>
      <div className={s.toolbar}>
        <p>
          {items.length} {items.length === 1 ? "item" : "items"}
        </p>
        <div role="group" aria-label="View as">
          {views.map(({ view, label, icon }) => (
            <button
              key={view}
              type="button"
              aria-pressed={state.matches(view)}
              onClick={() => send({ type: "SHOW", view })}
            >
              <svg viewBox="0 0 16 16" aria-hidden>
                <path d={icon} />
              </svg>
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul className={s.files} data-view={state.matches("list") ? "list" : "icons"}>
        {items.map((item) => (
          <li key={item.id} id={item.id} style={ratioStyle(item.image)}>
            <button
              type="button"
              aria-pressed={item.id === selected?.id}
              onClick={() => send({ type: "SELECT", id: item.id })}
              onFocus={() => send({ type: "SELECT", id: item.id })}
            >
              {item.image && (
                <span className={s.thumb}>
                  <Frame image={item.image} className={s.shot} label={false} />
                </span>
              )}
              <span className={s.fileName}>
                <Copy>{item.title}</Copy>
                {item.summary && (
                  <span className={s.fileNote}>
                    <Copy>{item.summary}</Copy>
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <section className={s.info} aria-live="polite" aria-label="Selected item">
          {selected.image && (
            <Frame key={selected.id} image={selected.image} className={s.preview} label={false} />
          )}
          <h2>
            <ItemTitle item={selected} />
          </h2>
          {selected.summary && (
            <p>
              <Copy>{selected.summary}</Copy>
            </p>
          )}
          {selected.date && <p>{selected.date}</p>}
        </section>
      )}
    </div>
  );
}
