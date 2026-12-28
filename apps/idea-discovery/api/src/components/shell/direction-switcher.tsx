"use client";

import { cn } from "@repo/ui";
import { useEffect, useState } from "react";
import {
  DEFAULT_DIRECTION,
  DIRECTION_STORAGE_KEY,
  type Direction,
  DirectionMeta,
  Directions,
  DirectionTokens,
} from "~/design/directions";

export function useDirection(): Direction {
  const [direction, setDirection] = useState<Direction>(DEFAULT_DIRECTION);
  useEffect(() => {
    const read = () =>
      setDirection((document.documentElement.dataset.direction as Direction) ?? DEFAULT_DIRECTION);
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-direction"],
    });
    return () => observer.disconnect();
  }, []);
  return direction;
}

export function DirectionSwitcher() {
  const current = useDirection();
  const choose = (d: Direction) => {
    document.documentElement.dataset.direction = d;
    try {
      localStorage.setItem(DIRECTION_STORAGE_KEY, d);
    } catch {
      // Private mode: the choice just won't persist.
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label="Visual direction"
      className="flex items-center gap-1 rounded-control border border-border bg-surface p-1"
    >
      {Directions.map((d) => {
        const t = DirectionTokens[d];
        const active = d === current;
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={active}
            title={DirectionMeta[d].summary}
            onClick={() => choose(d)}
            className={cn(
              "inline-flex items-center gap-2 rounded-control px-2.5 py-1 text-xs font-medium transition-colors",
              active
                ? "bg-surface-muted text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span
              aria-hidden
              className="flex size-3.5 overflow-hidden rounded-full ring-1 ring-border"
              style={{
                background: `linear-gradient(135deg, ${t.color.bg} 0 50%, ${t.color.accent} 50% 100%)`,
              }}
            />
            {DirectionMeta[d].name}
          </button>
        );
      })}
    </div>
  );
}
