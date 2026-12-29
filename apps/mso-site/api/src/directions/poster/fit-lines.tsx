import styles from "./poster.module.css";

/**
 * A line set to fill its container exactly. `stretch` is the font's width axis
 * and `size` a share of the container's width, so one pair fits every viewport.
 */
export interface FitLine {
  readonly text: string;
  readonly stretch: number;
  readonly size: number;
}

export interface FittedText {
  readonly wide: readonly FitLine[];
  readonly narrow: readonly FitLine[];
}

/** Two settings of the same words: long lines for wide screens, short for narrow. */
export function FitLines({ text }: { text: FittedText }) {
  return (
    <>
      <Setting lines={text.wide} width="wide" />
      <Setting lines={text.narrow} width="narrow" />
    </>
  );
}

export const spoken = (text: FittedText) => text.wide.map((line) => line.text).join(" ");

function Setting({ lines, width }: { lines: readonly FitLine[]; width: "wide" | "narrow" }) {
  return (
    <span className={styles.fit} data-width={width} aria-hidden>
      {lines.map((line) => (
        <span
          key={line.text}
          style={{ "--stretch": `${line.stretch}%`, "--size": `${line.size}cqw` }}
        >
          {/* Archivo kerns some capitals tight against a normal space, closing the gap. */}
          {line.text.replaceAll(" ", "\u00a0")}
        </span>
      ))}
    </span>
  );
}
