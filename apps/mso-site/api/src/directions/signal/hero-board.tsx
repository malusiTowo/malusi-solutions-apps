"use client";

import { type ServiceSlug, services } from "@mso-site/core/content";
import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { DotBoard } from "./dot-board";
import styles from "./signal.module.css";
import { usePitch } from "./use-pitch";

const boards: Record<ServiceSlug, { words: readonly string[]; label: string }> = {
  "mobile-apps": {
    words: ["Mobile", "apps"],
    label: "Dot display: Mobile apps, with a pocket-sized screen scrolling",
  },
  "web-apps": {
    words: ["Web", "apps"],
    label: "Dot display: Web apps, with windows taking turns at the front",
  },
  "ai-automation": {
    words: ["AI auto-", "mation"],
    label: "Dot display: AI automation, with scattered dots falling into straight rows",
  },
  "bespoke-systems": {
    words: ["Bespoke", "systems"],
    label: "Dot display: Bespoke systems, with odd blocks sliding together into a square",
  },
};

/** The display, plus the buttons that choose what it shows. */
export function HeroBoard({ only }: { only?: ServiceSlug }) {
  const [service, setService] = useState<ServiceSlug>(only ?? "ai-automation");
  const [playing, setPlaying] = useState(true);
  const [touring, setTouring] = useState(only === undefined);
  const pitch = usePitch(7, 11);

  useEffect(() => {
    if (!touring || !playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const timer = setInterval(() => {
      setService((current) => {
        const at = services.findIndex((item) => item.slug === current);
        return services[(at + 1) % services.length]?.slug ?? current;
      });
    }, 5200);
    return () => clearInterval(timer);
  }, [touring, playing]);

  return (
    <div className={styles.heroBoard} data-section="Dot display">
      <DotBoard
        film={service}
        words={boards[service].words}
        label={boards[service].label}
        pitch={pitch}
        playing={playing}
        className={styles.board}
      />
      <div className={styles.controls}>
        {only === undefined &&
          services.map((item) => (
            <button
              key={item.slug}
              type="button"
              aria-pressed={item.slug === service}
              onClick={() => {
                setService(item.slug);
                setTouring(false);
              }}
            >
              {item.name}
            </button>
          ))}
        <button
          type="button"
          className={styles.pause}
          onClick={() => setPlaying((current) => !current)}
        >
          {playing ? <Pause aria-hidden size={18} /> : <Play aria-hidden size={18} />}
          {playing ? "Pause" : "Play"}
        </button>
      </div>
    </div>
  );
}
