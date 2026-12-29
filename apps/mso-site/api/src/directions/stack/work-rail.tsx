"use client";

import { findService, work } from "@mso-site/core/content";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef } from "react";
import { Placeholder, PlaceholderBlock } from "~/prototype/placeholder";
import { LayerStack } from "./layer-stack";
import styles from "./stack.module.css";

export function WorkRail() {
  const rail = useRef<HTMLUListElement>(null);
  const move = (direction: 1 | -1) => {
    const width = rail.current?.firstElementChild?.clientWidth ?? 0;
    rail.current?.scrollBy({ left: direction * width });
  };
  return (
    <section id="work" className={styles.work} data-section="Selected work">
      <div className={styles.workHead}>
        <h2>Selected work</h2>
        <div>
          <button type="button" aria-label="Previous project" onClick={() => move(-1)}>
            <ArrowLeft aria-hidden size={22} />
          </button>
          <button type="button" aria-label="Next project" onClick={() => move(1)}>
            <ArrowRight aria-hidden size={22} />
          </button>
        </div>
      </div>
      {/* A scrolling region has to be reachable without a mouse. */}
      <ul ref={rail} className={styles.rail} tabIndex={0} aria-label="Projects">
        {work.map((slot) => (
          <li key={slot.id} data-layer={slot.service}>
            <div className={styles.railArt}>
              <LayerStack only={slot.service} />
            </div>
            <div className={styles.railCopy}>
              <h3>
                <Placeholder value={slot.project} />
              </h3>
              <p>
                <Placeholder value={slot.client} />, {findService(slot.service)?.name}
              </p>
              <p>
                <PlaceholderBlock value={slot.outcome} />
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
