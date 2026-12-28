import type { PainCluster, RawSignal, SignalExtraction } from "../models/discovery";
import { THEMES } from "../extraction/heuristic";
import { tokenize } from "../sources/text";

/**
 * Embedding-free grouping. Each non-praise signal joins the cluster for its primary
 * theme label (from the extractor); labels whose word sets overlap enough are then
 * merged, so "Inventory counts" and "Inventory counting" become one cluster.
 * Singletons are left unclustered.
 */

const MIN_CLUSTER = 2;
const MAX_CLUSTERS = 10;
const MERGE_JACCARD = 0.5;

const normalizeTheme = (theme: string) => tokenize(theme).join(" ");

const jaccard = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
};

const titleCase = (s: string) =>
  s.replace(/(^|\s)(\w)/g, (_m, sp: string, c: string) => sp + c.toUpperCase());

const topKeywords = (texts: ReadonlyArray<string>, exclude: ReadonlySet<string>, n = 6) => {
  const counts = new Map<string, number>();
  for (const t of texts)
    for (const w of new Set(tokenize(t)))
      if (!exclude.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, c]) => c > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([w]) => w);
};

export interface ClusterDraft {
  readonly key: string;
  readonly label: string;
  readonly signalIds: string[];
}

export const groupByTheme = (
  extractions: ReadonlyArray<SignalExtraction>,
): { drafts: ClusterDraft[]; unclustered: string[] } => {
  const groups = new Map<string, ClusterDraft>();
  for (const e of extractions) {
    if (e.kind === "praise") continue;
    const theme = e.themes[0] ?? "Other";
    const key = normalizeTheme(theme) || "other";
    const group = groups.get(key) ?? { key, label: theme, signalIds: [] };
    group.signalIds.push(e.signalId);
    groups.set(key, group);
  }

  const drafts = [...groups.values()].sort((a, b) => b.signalIds.length - a.signalIds.length);
  const merged: ClusterDraft[] = [];
  for (const d of drafts) {
    const tokens = new Set(d.key.split(" "));
    const into = merged.find((m) => {
      const other = new Set(m.key.split(" "));
      return (
        jaccard(tokens, other) >= MERGE_JACCARD || m.key.includes(d.key) || d.key.includes(m.key)
      );
    });
    if (into) into.signalIds.push(...d.signalIds);
    else merged.push({ ...d, signalIds: [...d.signalIds] });
  }

  const kept = merged
    .filter((m) => m.signalIds.length >= MIN_CLUSTER && m.key !== "other")
    .slice(0, MAX_CLUSTERS);
  const keptIds = new Set(kept.flatMap((k) => k.signalIds));
  return {
    drafts: [...kept].sort((a, b) => b.signalIds.length - a.signalIds.length),
    unclustered: extractions
      .filter((e) => e.kind !== "praise" && !keptIds.has(e.signalId))
      .map((e) => e.signalId),
  };
};

const KNOWN_LABELS = new Set(THEMES.map((t) => t.label));

export const buildClusters = (
  drafts: ReadonlyArray<ClusterDraft>,
  signals: ReadonlyMap<string, RawSignal>,
  extractions: ReadonlyMap<string, SignalExtraction>,
): PainCluster[] =>
  drafts.map((d, i) => {
    const members = d.signalIds.map((id) => signals.get(id)).filter((s): s is RawSignal => !!s);
    const dates = members
      .map((m) => m.publishedAt)
      .filter((x): x is string => !!x)
      .sort();
    const keywords = topKeywords(
      members.map((m) => `${m.title ?? ""} ${m.excerpt}`),
      new Set(tokenize(d.label)),
    );
    const label = KNOWN_LABELS.has(d.label) ? d.label : titleCase(d.label);
    const summaries = d.signalIds
      .map((id) => extractions.get(id)?.summary)
      .filter((s): s is string => !!s)
      .slice(0, 2);
    return {
      id: `c${i + 1}`,
      label,
      description:
        `${members.length} signals about ${label.toLowerCase()}` +
        (keywords.length ? `, often mentioning ${keywords.slice(0, 3).join(", ")}` : "") +
        (summaries[0] ? `. For example: “${summaries[0]}”` : "."),
      signalIds: d.signalIds,
      sources: [...new Set(members.map((m) => m.sourceKey))],
      keywords,
      firstSeen: dates[0] ?? null,
      lastSeen: dates[dates.length - 1] ?? null,
      labelMethod: "heuristic",
    };
  });
