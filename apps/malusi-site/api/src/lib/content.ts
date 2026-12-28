import { Content, ContentLive } from "@malusi-site/core/content";
import { Effect, ManagedRuntime, Option } from "effect";

/**
 * Pages read content through these. The layer validates every content file on first
 * use, which for statically generated pages is `next build`: bad content fails it.
 */
const runtime = ManagedRuntime.make(ContentLive);

export const getContent = () => runtime.runSync(Content);

export const findCategory = (slug: string) =>
  runtime.runSync(
    Effect.flatMap(Content, (content) => Effect.option(content.category(slug))).pipe(
      Effect.map(Option.getOrUndefined),
    ),
  );
