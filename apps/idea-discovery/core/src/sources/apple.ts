import { Effect, Schema } from "effect";
import { AppId, Storefront } from "../models/input";
import type { RawSignal } from "../models/discovery";
import { SourceHttp } from "./http";
import type { IngestResult } from "./hn";
import { contentHash, excerpt } from "./text";

/**
 * Apple App Store reviews for user-supplied app ids, from the public
 * customer-reviews feed, plus the official iTunes lookup endpoint for the app's
 * name, rating and price (the competitor context). Reviewer names are never read.
 * Only 1–3 star reviews and feature requests are kept for analysis.
 */

const PAGES = 3;
const FEATURE_REQUEST =
  /\b(wish|please add|would be (nice|great)|missing|needs? (a|an|to)|feature request|should (have|add)|no way to|can'?t even)\b/i;

const isAppId = Schema.is(AppId);
const isStorefront = Schema.is(Storefront);

const assertIds = (country: string, appId: string) => {
  if (!isAppId(appId) || !isStorefront(country)) throw new Error("Invalid app id or storefront");
};

export const reviewsFeedUrl = (country: string, appId: string, page: number): URL => {
  assertIds(country, appId);
  return new URL(
    `https://itunes.apple.com/${country}/rss/customerreviews/page=${Math.trunc(page)}/id=${appId}/sortBy=mostRecent/json`,
  );
};

export const lookupUrl = (country: string, appId: string): URL => {
  assertIds(country, appId);
  const url = new URL("https://itunes.apple.com/lookup");
  url.searchParams.set("id", appId);
  url.searchParams.set("country", country);
  return url;
};

export const appListingUrl = (country: string, appId: string) =>
  `https://apps.apple.com/${country}/app/id${appId}?see-all=reviews`;

export interface AppInfo {
  readonly name: string;
  readonly averageRating: number | null;
  readonly price: number | null;
}

export const parseLookup = (body: unknown, appId: string): AppInfo => {
  const result = (body as { results?: unknown })?.results;
  const first = Array.isArray(result)
    ? (result[0] as Record<string, unknown> | undefined)
    : undefined;
  return {
    name: typeof first?.trackName === "string" ? first.trackName.slice(0, 80) : `App ${appId}`,
    averageRating: typeof first?.averageUserRating === "number" ? first.averageUserRating : null,
    price: typeof first?.price === "number" ? first.price : null,
  };
};

const label = (v: unknown): string | null => {
  const l = (v as { label?: unknown } | null)?.label;
  return typeof l === "string" ? l : null;
};

/** Normalise one feed entry. The feed returns an object (not an array) for a single entry. */
export const parseReviewFeed = (
  body: unknown,
  ctx: { appId: string; country: string; app: AppInfo },
): { reviews: number; signals: RawSignal[] } => {
  const raw = (body as { feed?: { entry?: unknown } } | null)?.feed?.entry;
  const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const signals: RawSignal[] = [];
  let reviews = 0;
  for (const entry of entries) {
    const id = label((entry as Record<string, unknown>)?.id);
    const ratingText = label((entry as Record<string, unknown>)?.["im:rating"]);
    // The leading app-metadata entry some feed variants include has no rating.
    if (!id || !/^\d+$/.test(id) || ratingText === null) continue;
    reviews++;
    const rating = Number(ratingText);
    const title = label((entry as Record<string, unknown>).title);
    const content = label((entry as Record<string, unknown>).content) ?? "";
    const text = `${title ?? ""} ${content}`;
    if (!(rating >= 1 && rating <= 5)) continue;
    if (rating > 3 && !FEATURE_REQUEST.test(text)) continue;
    const reviewText = excerpt(content);
    if (reviewText.length < 15) continue;
    const updated = label((entry as Record<string, unknown>).updated);
    const published =
      updated && !Number.isNaN(Date.parse(updated)) ? new Date(updated).toISOString() : null;
    signals.push({
      id: `apple:${ctx.appId}:${id}`,
      sourceKey: "apple_app_store",
      externalId: `${ctx.appId}:${id}`,
      url: appListingUrl(ctx.country, ctx.appId),
      urlLabel: `${ctx.app.name} · App Store listing`,
      title: title ? excerpt(title, 160) : null,
      excerpt: reviewText,
      rating,
      publishedAt: published,
      points: null,
      comments: null,
      threadId: `app:${ctx.appId}`,
      competitor: ctx.app.name,
      contentHash: contentHash(`${title ?? ""} ${reviewText}`),
      demo: false,
    });
  }
  return { reviews, signals };
};

export const ingestAppStore = (params: {
  readonly appIds: ReadonlyArray<string>;
  readonly country: string;
}): Effect.Effect<
  IngestResult & { readonly apps: ReadonlyArray<AppInfo & { id: string }> },
  never,
  SourceHttp
> =>
  Effect.gen(function* () {
    const http = yield* SourceHttp;
    let failures = 0;
    let fetched = 0;
    const apps: Array<AppInfo & { id: string }> = [];
    const signals: RawSignal[] = [];
    const seen = new Set<string>();

    for (const appId of params.appIds.filter(isAppId)) {
      const app = yield* http.getJson(lookupUrl(params.country, appId)).pipe(
        Effect.map((body) => parseLookup(body, appId)),
        Effect.catchAll(() => Effect.sync(() => (failures++, parseLookup(null, appId)))),
      );
      apps.push({ ...app, id: appId });
      for (let page = 1; page <= PAGES; page++) {
        const parsed = yield* http.getJson(reviewsFeedUrl(params.country, appId, page)).pipe(
          Effect.map((body) => parseReviewFeed(body, { appId, country: params.country, app })),
          Effect.catchAll(() => Effect.sync(() => (failures++, null))),
        );
        if (!parsed || parsed.reviews === 0) break;
        fetched += parsed.reviews;
        for (const s of parsed.signals) {
          if (seen.has(s.externalId) || seen.has(s.contentHash)) continue;
          seen.add(s.externalId);
          seen.add(s.contentHash);
          signals.push(s);
        }
      }
    }
    return { signals, fetched, failures, apps };
  });
