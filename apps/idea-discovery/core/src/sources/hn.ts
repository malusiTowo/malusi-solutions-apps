import { Effect } from "effect";
import type { RawSignal } from "../models/discovery";
import { SourceHttp } from "./http";
import { contentHash, excerpt, tokenize } from "./text";

/**
 * Hacker News via its two official public APIs: HN Search by Algolia for keyword
 * and pain-phrase queries, and the Firebase API for current Ask HN stories.
 * Author handles are never read into a signal.
 */

const PAIN_SUFFIXES = ["", "is there a tool", "frustrated", "I would pay"] as const;
const MAX_TERMS = 2;
const HITS_PER_QUERY = 20;
const ASK_STORIES = 25;
const MAX_SIGNALS = 120;
const LOOKBACK_SECONDS = 3 * 365 * 24 * 3600;

export const algoliaSearchUrl = (query: string, tags: string, sinceEpoch: number): URL => {
  const url = new URL("https://hn.algolia.com/api/v1/search");
  url.searchParams.set("query", query);
  url.searchParams.set("tags", tags);
  url.searchParams.set("hitsPerPage", String(HITS_PER_QUERY));
  url.searchParams.set("numericFilters", `created_at_i>${Math.floor(sinceEpoch)}`);
  return url;
};

export const firebaseUrl = (path: "askstories" | { item: number }): URL =>
  new URL(
    typeof path === "string"
      ? `https://hacker-news.firebaseio.com/v0/${path}.json`
      : `https://hacker-news.firebaseio.com/v0/item/${Math.trunc(path.item)}.json`,
  );

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const toSignal = (fields: {
  id: string;
  title: string | null;
  text: string;
  createdAt: number | null;
  points: number | null;
  comments: number | null;
  threadId: string | null;
}): RawSignal | null => {
  const body = excerpt(fields.text);
  const title = fields.title ? excerpt(fields.title, 200) : null;
  if ((body + (title ?? "")).length < 25) return null;
  return {
    id: `hn:${fields.id}`,
    sourceKey: "hn",
    externalId: fields.id,
    url: `https://news.ycombinator.com/item?id=${encodeURIComponent(fields.id)}`,
    urlLabel: "Hacker News",
    title,
    excerpt: body || title || "",
    rating: null,
    publishedAt: fields.createdAt ? new Date(fields.createdAt * 1000).toISOString() : null,
    points: fields.points,
    comments: fields.comments,
    threadId: fields.threadId,
    competitor: null,
    contentHash: contentHash(`${title ?? ""} ${body}`),
    demo: false,
  };
};

export const normalizeAlgoliaHit = (hit: unknown): RawSignal | null => {
  if (typeof hit !== "object" || hit === null) return null;
  const h = hit as Record<string, unknown>;
  const id = str(h.objectID);
  if (!id || !/^\d+$/.test(id)) return null;
  return toSignal({
    id,
    title: str(h.title) ?? str(h.story_title),
    text: str(h.comment_text) ?? str(h.story_text) ?? "",
    createdAt: num(h.created_at_i),
    points: num(h.points),
    comments: num(h.num_comments),
    threadId: h.story_id != null ? String(h.story_id) : id,
  });
};

export const normalizeFirebaseItem = (item: unknown): RawSignal | null => {
  if (typeof item !== "object" || item === null) return null;
  const i = item as Record<string, unknown>;
  const id = num(i.id);
  if (id === null || i.dead === true || i.deleted === true) return null;
  return toSignal({
    id: String(id),
    title: str(i.title),
    text: str(i.text) ?? "",
    createdAt: num(i.time),
    points: num(i.score),
    comments: num(i.descendants),
    threadId: String(id),
  });
};

export interface IngestResult {
  readonly signals: ReadonlyArray<RawSignal>;
  readonly fetched: number;
  readonly failures: number;
}

export const ingestHackerNews = (params: {
  readonly topic: string;
  readonly keywords: ReadonlyArray<string>;
  readonly now?: Date;
}): Effect.Effect<IngestResult, never, SourceHttp> =>
  Effect.gen(function* () {
    const http = yield* SourceHttp;
    const since = (params.now ?? new Date()).getTime() / 1000 - LOOKBACK_SECONDS;
    const terms = [params.topic, ...params.keywords].slice(0, MAX_TERMS);
    let failures = 0;
    let fetched = 0;

    const queries = terms.flatMap((term) =>
      PAIN_SUFFIXES.map((suffix) => ({
        q: suffix ? `${term} ${suffix}` : term,
        tags: suffix ? "comment" : "(story,ask_hn,show_hn)",
      })),
    );

    const searchHits = yield* Effect.forEach(
      queries,
      ({ q, tags }) =>
        http.getJson(algoliaSearchUrl(q, tags, since)).pipe(
          Effect.map((body) => {
            const hits = (body as { hits?: unknown }).hits;
            return Array.isArray(hits) ? hits : [];
          }),
          Effect.catchAll(() => Effect.sync(() => (failures++, [] as unknown[]))),
        ),
      { concurrency: 2 },
    );
    const fromSearch = searchHits.flat().map((h) => (fetched++, normalizeAlgoliaHit(h)));

    const topicTokens = new Set(terms.flatMap((t) => tokenize(t)));
    const askIds = yield* http.getJson(firebaseUrl("askstories")).pipe(
      Effect.map((ids) =>
        Array.isArray(ids) ? ids.filter((x): x is number => typeof x === "number") : [],
      ),
      Effect.catchAll(() => Effect.sync(() => (failures++, [] as number[]))),
    );
    const askItems = yield* Effect.forEach(
      askIds.slice(0, ASK_STORIES),
      (id) =>
        http.getJson(firebaseUrl({ item: id })).pipe(
          Effect.map(normalizeFirebaseItem),
          Effect.catchAll(() => Effect.sync(() => (failures++, null))),
        ),
      { concurrency: 3 },
    );
    fetched += askItems.length;
    const relevantAsk = askItems.filter(
      (s) =>
        s !== null && tokenize(`${s.title ?? ""} ${s.excerpt}`).some((t) => topicTokens.has(t)),
    );

    const seen = new Set<string>();
    const signals: RawSignal[] = [];
    for (const s of [...fromSearch, ...relevantAsk]) {
      if (!s || seen.has(s.externalId) || seen.has(s.contentHash)) continue;
      seen.add(s.externalId);
      seen.add(s.contentHash);
      signals.push(s);
      if (signals.length >= MAX_SIGNALS) break;
    }
    return { signals, fetched, failures };
  });
