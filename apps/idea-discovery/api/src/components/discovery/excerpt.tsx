import type { RawSignal, SourceKey } from "@idea-discovery/core/models";
import { ExternalLink } from "lucide-react";
import { DemoBadge, formatDate, SourceBadge } from "../ui";

/**
 * One piece of evidence. Ingested text is rendered as a plain React text node —
 * never as HTML — and links open the original with no referrer.
 */
export function Excerpt({
  text,
  source,
  url,
  urlLabel,
  demo,
  signal,
}: {
  text: string;
  source: SourceKey;
  url: string | null;
  urlLabel: string;
  demo: boolean;
  signal?: RawSignal;
}) {
  return (
    <figure className="space-y-2">
      <blockquote className="border-l border-border pl-3 text-sm leading-relaxed text-foreground">
        {text}
      </blockquote>
      <figcaption className="flex flex-wrap items-center gap-2 pl-3 text-xs text-muted-foreground">
        <SourceBadge source={source} />
        {signal?.rating != null && (
          <span className="tabular" title={`${signal.rating} out of 5 stars`}>
            {signal.rating}/5
          </span>
        )}
        {signal?.publishedAt && <span>{formatDate(signal.publishedAt)}</span>}
        {demo ? (
          <DemoBadge />
        ) : url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1 text-foreground underline decoration-border hover:decoration-accent"
          >
            {urlLabel}
            <ExternalLink className="size-3" aria-hidden />
          </a>
        ) : (
          <span>{urlLabel}</span>
        )}
      </figcaption>
    </figure>
  );
}
