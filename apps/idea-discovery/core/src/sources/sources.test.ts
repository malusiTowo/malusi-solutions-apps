import { Effect, Exit } from "effect";
import { describe, expect, it, vi } from "vitest";
import { lookupUrl, parseLookup, parseReviewFeed, reviewsFeedUrl } from "./apple";
import { algoliaSearchUrl, normalizeAlgoliaHit, normalizeFirebaseItem } from "./hn";
import { isAllowedUrl, makeSourceHttp } from "./http";
import { parsePastedText } from "./paste";
import { excerpt, toPlainText } from "./text";

describe("outbound allow-list", () => {
  it("accepts only the fixed https hosts", () => {
    expect(isAllowedUrl(new URL("https://hn.algolia.com/api/v1/search"))).toBe(true);
    expect(isAllowedUrl(new URL("https://itunes.apple.com/lookup?id=1"))).toBe(true);
    expect(isAllowedUrl(new URL("http://hn.algolia.com/api/v1/search"))).toBe(false);
    expect(isAllowedUrl(new URL("https://hn.algolia.com:8443/"))).toBe(false);
    expect(isAllowedUrl(new URL("https://evil.com/?h=hn.algolia.com"))).toBe(false);
    expect(isAllowedUrl(new URL("https://hn.algolia.com.evil.com/"))).toBe(false);
    expect(isAllowedUrl(new URL("https://user@hn.algolia.com/"))).toBe(false);
    expect(isAllowedUrl(new URL("https://127.0.0.1/"))).toBe(false);
  });

  it("refuses a disallowed host without calling fetch, and never follows redirects", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const http = makeSourceHttp(fetchImpl as unknown as typeof fetch);
    const refused = await Effect.runPromiseExit(http.getJson(new URL("https://example.com/")));
    expect(Exit.isFailure(refused)).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();

    await Effect.runPromise(http.getJson(new URL("https://hn.algolia.com/api/v1/search?query=x")));
    const init = (fetchImpl.mock.calls[0] as unknown as [URL, RequestInit])[1];
    expect(init.redirect).toBe("error");
  });

  it("rejects an HTML error page served with 200", async () => {
    const http = makeSourceHttp(
      (async () => new Response("<html>oops</html>", { status: 200 })) as unknown as typeof fetch,
    );
    const exit = await Effect.runPromiseExit(
      http.getJson(new URL("https://hn.algolia.com/api/v1/search?query=y")),
    );
    expect(Exit.isFailure(exit)).toBe(true);
  });
});

describe("Hacker News normalisation", () => {
  it("encodes keywords as parameters", () => {
    const url = algoliaSearchUrl("a&tags=evil hello", "comment", 0);
    expect(url.hostname).toBe("hn.algolia.com");
    expect(url.searchParams.get("query")).toBe("a&tags=evil hello");
    expect(url.searchParams.get("tags")).toBe("comment");
  });

  it("drops the author, strips markup and links to the item", () => {
    const s = normalizeAlgoliaHit({
      objectID: "123",
      author: "someone",
      comment_text:
        "<p>I wish there was a tool for <i>inventory</i> &amp; ordering</p><script>x</script>",
      created_at_i: 1_700_000_000,
      story_id: 99,
    });
    expect(s).not.toBeNull();
    expect(JSON.stringify(s)).not.toContain("someone");
    expect(s?.excerpt).not.toContain("<");
    expect(s?.excerpt).toContain("inventory & ordering");
    expect(s?.url).toBe("https://news.ycombinator.com/item?id=123");
    expect(s?.threadId).toBe("99");
  });

  it("skips dead, deleted and malformed items", () => {
    expect(
      normalizeFirebaseItem({ id: 1, dead: true, title: "A long enough title for a signal" }),
    ).toBeNull();
    expect(normalizeFirebaseItem({ id: 2, deleted: true })).toBeNull();
    expect(normalizeFirebaseItem("nope")).toBeNull();
    expect(
      normalizeAlgoliaHit({ objectID: "../etc", comment_text: "long enough text here for sure" }),
    ).toBeNull();
  });
});

describe("App Store normalisation", () => {
  const app = { name: "StockPot", averageRating: 3.1, price: 0 };

  it("only builds URLs from validated ids", () => {
    expect(reviewsFeedUrl("us", "1452013231", 1).hostname).toBe("itunes.apple.com");
    expect(lookupUrl("gb", "1452013231").searchParams.get("id")).toBe("1452013231");
    expect(() => reviewsFeedUrl("us", "123/../../x", 1)).toThrow();
    expect(() => reviewsFeedUrl("u.s", "1452013231", 1)).toThrow();
  });

  it("keeps 1–3 star reviews and feature requests, and drops reviewer names", () => {
    const feed = {
      feed: {
        entry: [
          {
            id: { label: "1" },
            author: { name: { label: "Jane Doe" } },
            "im:rating": { label: "1" },
            title: { label: "Crashes" },
            content: { label: "Crashes every time I count the walk-in." },
          },
          {
            id: { label: "2" },
            author: { name: { label: "Bob" } },
            "im:rating": { label: "5" },
            title: { label: "Great" },
            content: { label: "Works perfectly for our team every day." },
          },
          {
            id: { label: "3" },
            author: { name: { label: "Al" } },
            "im:rating": { label: "5" },
            title: { label: "Love it" },
            content: { label: "I wish it had par levels per weekday though." },
          },
          {
            id: { label: "4" },
            "im:rating": { label: "two" },
            content: { label: "Rating is not a number at all here." },
          },
        ],
      },
    };
    const { reviews, signals } = parseReviewFeed(feed, { appId: "1452013231", country: "us", app });
    expect(reviews).toBe(4);
    expect(signals.map((s) => s.externalId)).toEqual(["1452013231:1", "1452013231:3"]);
    expect(JSON.stringify(signals)).not.toMatch(/Jane|Bob|Al"/);
    expect(signals[0]?.competitor).toBe("StockPot");
  });

  it("handles a single-entry object and empty feeds", () => {
    const one = {
      feed: {
        entry: {
          id: { label: "9" },
          "im:rating": { label: "2" },
          content: { label: "Sync keeps failing on my iPad." },
        },
      },
    };
    expect(parseReviewFeed(one, { appId: "12345", country: "us", app }).signals).toHaveLength(1);
    expect(parseReviewFeed({}, { appId: "12345", country: "us", app }).reviews).toBe(0);
    expect(parseLookup({ results: [] }, "12345").name).toBe("App 12345");
  });
});

describe("paste import and text", () => {
  it("splits paragraphs and dedupes", () => {
    const signals = parsePastedText(
      "First complaint about ordering.\n\nFirst complaint about ordering.\n\nSecond one about rotas and swaps.",
      "Interviews",
    );
    expect(signals).toHaveLength(2);
    expect(signals[0]?.urlLabel).toContain("Interviews");
  });

  it("removes control characters and bounds excerpts", () => {
    expect(toPlainText("a\u0000b\u0007c")).toBe("abc");
    expect(excerpt("word ".repeat(500), 100).length).toBeLessThanOrEqual(101);
  });
});
