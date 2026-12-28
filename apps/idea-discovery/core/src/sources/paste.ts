import type { RawSignal } from "../models/discovery";
import { contentHash, excerpt } from "./text";

const MAX_PASTED = 80;

/** Basic paste import: one signal per paragraph (or per line when there are no blank lines). */
export const parsePastedText = (text: string, label: string | null): RawSignal[] => {
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];
  const blocks = /\n\s*\n/.test(normalized) ? normalized.split(/\n\s*\n/) : normalized.split("\n");
  const seen = new Set<string>();
  const signals: RawSignal[] = [];
  for (const block of blocks) {
    const body = excerpt(block);
    if (body.length < 15) continue;
    const hash = contentHash(body);
    if (seen.has(hash)) continue;
    seen.add(hash);
    signals.push({
      id: `paste:${hash}`,
      sourceKey: "paste",
      externalId: hash,
      url: null,
      urlLabel: label ? `Pasted — ${label}` : "Pasted text (no link)",
      title: null,
      excerpt: body,
      rating: null,
      publishedAt: null,
      points: null,
      comments: null,
      threadId: `paste:${hash}`,
      competitor: null,
      contentHash: hash,
      demo: false,
    });
    if (signals.length >= MAX_PASTED) break;
  }
  return signals;
};
