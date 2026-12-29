import type { LabelledLink } from "@malusi-site/core/content";

/** A link out of the site, or its plain label while the address is still to be supplied. */
export function ExternalLink({ label, url }: LabelledLink) {
  const text = <bdi>{label}</bdi>;
  if (url === undefined) return text;
  if (new URL(url).protocol === "mailto:") return <a href={url}>{text}</a>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {text}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
