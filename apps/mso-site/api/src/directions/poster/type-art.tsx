import type { ServiceSlug } from "@mso-site/core/content";
import styles from "./poster.module.css";

const ramp = (from: number, to: number, steps: number) =>
  Array.from({ length: steps }, (_, index) => from + ((to - from) * index) / (steps - 1));

const automation = ramp(62, 125, 9);
const taps = [1, 1.6, 2.6, 4.2];
const open = ramp(100, 900, 7);
const fit = [125, 104, 78, 62, 78, 104, 125];

/**
 * Each service drawn with one axis of the typeface: width, height, weight, or two
 * words trading width so the pair always fits.
 */
export function TypeArt({ service }: { service: ServiceSlug }) {
  return (
    <div className={styles.art} data-service={service} aria-hidden>
      {service === "ai-automation" &&
        automation.map((stretch) => (
          <span key={stretch} style={{ "--stretch": `${stretch}%` }}>
            Automation
          </span>
        ))}
      {service === "mobile-apps" &&
        taps.map((tall) => (
          <span key={tall} style={{ "--tall": tall }}>
            Tap
          </span>
        ))}
      {service === "web-apps" &&
        open.map((weight) => (
          <span key={weight} style={{ "--weight": weight }}>
            Open
          </span>
        ))}
      {service === "bespoke-systems" &&
        fit.map((stretch, index) => (
          <span key={index} style={{ "--stretch": `${stretch}%`, "--rest": `${187 - stretch}%` }}>
            <b>Made</b>
            <i>fit</i>
          </span>
        ))}
    </div>
  );
}
