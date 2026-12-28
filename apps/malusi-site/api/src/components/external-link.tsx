import type { LabelledLink } from "@malusi-site/core/content";
import { Copy } from "./copy";

/** A link out of the site, or its plain label while the URL is still to be supplied. */
export function ExternalLink({ link, className }: { link: LabelledLink; className?: string }) {
  if (!link.url) {
    return (
      <span className={className}>
        <Copy>{link.label}</Copy>
      </span>
    );
  }
  return (
    <a className={className} href={link.url} target="_blank" rel="noopener noreferrer">
      <Copy>{link.label}</Copy>
    </a>
  );
}
