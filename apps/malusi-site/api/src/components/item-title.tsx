import type { Item } from "@malusi-site/core/content";
import { Copy } from "./copy";
import { ExternalLink } from "./external-link";

/** An item's title, linked once it has somewhere to go. */
export function ItemTitle({ item }: { item: Item }) {
  if (item.url) return <ExternalLink link={{ label: item.title, url: item.url }} />;
  return <Copy>{item.title}</Copy>;
}
