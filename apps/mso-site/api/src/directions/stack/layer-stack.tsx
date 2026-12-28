import type { ServiceSlug } from "@mso-site/core/content";
import type { ReactNode } from "react";
import styles from "./layer-stack.module.css";

/** Top to bottom: what people touch first, down to what holds it all up. */
export const layerOrder: readonly ServiceSlug[] = [
  "mobile-apps",
  "web-apps",
  "ai-automation",
  "bespoke-systems",
];

const faces: Record<ServiceSlug, ReactNode> = {
  "mobile-apps": (
    <>
      <i style={{ gridArea: "2 / 2 / 12 / 5" }} data-shape="phone" />
      <i style={{ gridArea: "2 / 6 / 12 / 9" }} data-shape="phone" data-solid />
      <i style={{ gridArea: "2 / 10 / 12 / 13" }} data-shape="phone" />
    </>
  ),
  "web-apps": (
    <>
      <i style={{ gridArea: "2 / 2 / 3 / 13" }} data-solid />
      <i style={{ gridArea: "4 / 2 / 13 / 5" }} />
      <i style={{ gridArea: "4 / 6 / 8 / 13" }} data-solid />
      <i style={{ gridArea: "9 / 6 / 13 / 9" }} />
      <i style={{ gridArea: "9 / 10 / 13 / 13" }} />
    </>
  ),
  "ai-automation": (
    <svg viewBox="0 0 120 120" aria-hidden>
      <path d="M20 24C50 24 40 60 60 60M20 60H60M20 96C50 96 40 60 60 60M60 60C80 60 74 34 100 34M60 60C80 60 74 86 100 86" />
      {[
        [20, 24, 7],
        [20, 60, 7],
        [20, 96, 7],
        [60, 60, 14],
        [100, 34, 9],
        [100, 86, 9],
      ].map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
      ))}
    </svg>
  ),
  "bespoke-systems": (
    <>
      <i style={{ gridArea: "2 / 2 / 7 / 7" }} data-solid />
      <i style={{ gridArea: "2 / 8 / 5 / 13" }} />
      <i style={{ gridArea: "6 / 8 / 13 / 13" }} data-solid />
      <i style={{ gridArea: "8 / 2 / 13 / 4" }} />
      <i style={{ gridArea: "8 / 5 / 13 / 7" }} />
    </>
  ),
};

export function LayerStack({
  active,
  only,
  dim = false,
  className,
}: {
  active?: ServiceSlug | undefined;
  /** Draw a single layer rather than the whole stack. */
  only?: ServiceSlug | undefined;
  /** Quieten the layers that aren't active. */
  dim?: boolean;
  className?: string | undefined;
}) {
  const shown = only === undefined ? layerOrder : [only];
  return (
    <div
      className={`${styles.scene} ${className ?? ""}`}
      data-single={only !== undefined}
      data-dim={dim && active !== undefined}
      aria-hidden
    >
      <div className={styles.object}>
        {shown.map((slug, index) => (
          <div
            key={slug}
            className={styles.layer}
            data-layer={slug}
            data-active={slug === active}
            style={{ "--level": shown.length - 1 - index }}
          >
            <div className={styles.face}>{faces[slug]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
