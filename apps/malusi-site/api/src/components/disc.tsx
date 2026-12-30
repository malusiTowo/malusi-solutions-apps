import styles from "./disc.module.css";

/** A vinyl record, for decoration. Its label takes the colours of the sleeve around it. */
export function Disc({ className = "" }: { className?: string | undefined }) {
  return <span className={`${styles.disc} ${className}`} aria-hidden />;
}
