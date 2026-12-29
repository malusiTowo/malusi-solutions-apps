import type { CategoryWithItems, Item } from "@malusi-site/core/content";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { SocialLinks } from "~/components/social-links";
import { toRows } from "~/lib/rows";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import s from "./metro.module.css";
import { laneY, MAP, roundedPath, routeOf } from "./route";

const LINES = 5;
const href = (slug: string) => categoryHref("metro", slug);

/** Line colour comes from position, so a new category is a new line with no other change. */
const line = (index: number) => {
  const colour = (index % LINES) + 1;
  return {
    "--line": `var(--line-${colour})`,
    "--on-line": `var(--on-line-${colour})`,
    "--index": index,
  } as CSSProperties;
};

const Bullet = ({ title }: { title: string }) => (
  <span className={s.bullet} aria-hidden>
    {title.charAt(0)}
  </span>
);

function Map({ categories }: { categories: ReadonlyArray<CategoryWithItems> }) {
  const count = categories.length;
  const top = laneY(count, 0) - 26;
  const height = laneY(count, count - 1) + 26 - top;
  const routes = categories.map((category, index) => ({
    category,
    index,
    route: routeOf(count, index, category.items.length),
  }));
  return (
    <svg
      viewBox={`0 0 ${MAP.width} ${MAP.height}`}
      className={s.map}
      role="group"
      aria-label="Map of categories"
    >
      <g aria-hidden>
        <path className={s.zone} d="M250-20H1190L1470 250V520L1190 790H250L-30 520V250Z" />
        <path className={s.zoneInner} d="M420 110H1020L1190 280V480L1020 650H420L250 480V280Z" />
        <path
          className={s.water}
          d={roundedPath(
            [
              { x: -40, y: 610 },
              { x: 300, y: 610 },
              { x: 480, y: 790 },
            ],
            90,
          )}
        />
        <path
          className={s.water}
          d={roundedPath(
            [
              { x: 960, y: -40 },
              { x: 960, y: 60 },
              { x: 1130, y: 230 },
              { x: 1480, y: 230 },
            ],
            90,
          )}
        />
        <rect className={s.park} x="1120" y="330" width="150" height="104" rx="22" />
        <rect className={s.park} x="140" y="258" width="118" height="82" rx="22" />
      </g>
      {routes.map(({ category, index, route }) => (
        <g key={category.slug} style={line(index)} aria-hidden>
          <path className={s.track} d={route.path} pathLength={1} />
          <rect
            className={s.train}
            x="-17"
            y="-5"
            width="34"
            height="10"
            rx="4"
            style={{ offsetPath: `path("${route.path}")` }}
          />
        </g>
      ))}
      <rect
        className={s.interchange}
        x={MAP.width / 2 - 22}
        y={top}
        width="44"
        height={height}
        rx="22"
        aria-hidden
      />
      {routes.map(({ category, index, route }) => (
        <g key={category.slug} style={line(index)}>
          {category.items.map((item, stop) => {
            const at = route.stops[stop];
            if (!at) return null;
            // Labels near the right edge open to the left, so none is cut off.
            const flip = at.x > MAP.width - 330;
            return (
              <Link
                key={item.id}
                href={`${href(category.slug)}#${item.id}`}
                className={s.stop}
                aria-label={`${item.title}, ${category.title}`}
              >
                <circle className={s.hit} cx={at.x} cy={at.y} r="22" />
                <circle className={s.dot} cx={at.x} cy={at.y} r="10" />
                <foreignObject
                  className={s.label}
                  data-flip={flip || undefined}
                  x={flip ? at.x - 322 : at.x + 22}
                  y={at.y - 60}
                  width="300"
                  height="60"
                >
                  <span>{item.title}</span>
                </foreignObject>
              </Link>
            );
          })}
          <Link href={href(category.slug)} className={s.plate}>
            <foreignObject x="34" y={route.terminal.y - 34} width="230" height="68">
              <span>
                <Bullet title={category.title} />
                {category.title}
              </span>
            </foreignObject>
          </Link>
        </g>
      ))}
    </svg>
  );
}

/** The narrow map: every line runs down the page and turns off at its own stop. */
function Strip({ categories }: { categories: ReadonlyArray<CategoryWithItems> }) {
  return (
    <ol
      className={s.strip}
      style={{ "--count": categories.length } as CSSProperties}
      aria-label="Categories"
    >
      {categories.map((category, index) => (
        <li key={category.slug} style={line(index)}>
          {categories.slice(index + 1).map((other, offset) => (
            <i key={other.slug} className={s.lane} style={line(index + offset + 1)} aria-hidden />
          ))}
          <i className={s.turn} aria-hidden />
          <div className={s.turnRow}>
            <Link href={href(category.slug)} className={s.turnPlate}>
              {category.title}
            </Link>
            <span className={s.turnStops} aria-hidden>
              {category.items.map((item) => (
                <i key={item.id} />
              ))}
            </span>
          </div>
          <p>
            <Copy>{category.description}</Copy>
          </p>
        </li>
      ))}
    </ol>
  );
}

function Lines({ content, current }: HomeProps & { current: string }) {
  return (
    <header className={s.header}>
      <Link href={homeHref("metro")} className={s.wordmark}>
        {content.profile.name}
      </Link>
      <nav aria-label="Categories" className={s.lines}>
        {content.categories.map(({ slug, title }, index) => (
          <Link
            key={slug}
            href={href(slug)}
            style={line(index)}
            aria-current={slug === current ? "page" : undefined}
          >
            <Bullet title={title} />
            {title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function WayOut({ content }: HomeProps) {
  return (
    <footer className={s.wayOut}>
      <svg viewBox="0 0 48 48" aria-hidden>
        <path d="M6 24h34M26 9l15 15-15 15" />
      </svg>
      <p>Way out</p>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

export function MetroHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  const positions = new globalThis.Map(categories.map(({ slug }, index) => [slug, index]));
  return (
    <div className={s.root}>
      <main>
        <section className={s.hero}>
          <Map categories={categories} />
          <h1 className={s.name}>{profile.name}</h1>
          <div className={s.intro}>
            <p className={s.headline}>
              <Copy>{profile.headline}</Copy>
            </p>
            <p>
              <Copy>{profile.bio}</Copy>
            </p>
          </div>
          <Strip categories={categories} />
        </section>
        <section className={s.board} aria-labelledby="departures">
          <h2 id="departures">Next departures</h2>
          <ul>
            {featured.map((item, index) => {
              const position = positions.get(item.categorySlug) ?? 0;
              const category = categories[position];
              return (
                <li key={item.id} style={{ ...line(position), "--row": index } as CSSProperties}>
                  <Link href={`${href(item.categorySlug)}#${item.id}`}>
                    <Bullet title={category?.title ?? item.title} />
                    <span className={s.destination}>
                      <Copy>{item.title}</Copy>
                    </span>
                    <span className={s.via}>{category?.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
      <WayOut content={content} />
    </div>
  );
}

function Platform({ item }: { item: Item }) {
  return (
    <li id={item.id} className={s.platform} style={ratioStyle(item.image)}>
      <span className={s.dotHtml} aria-hidden />
      {item.image && <Frame image={item.image} className={s.poster} label={false} />}
      <h2>
        <ItemTitle item={item} />
      </h2>
      {item.summary && (
        <p>
          <Copy>{item.summary}</Copy>
        </p>
      )}
    </li>
  );
}

export function MetroCategory({ content, category }: CategoryProps) {
  const position = content.categories.findIndex(({ slug }) => slug === category.slug);
  const listed = category.layout === "list" || category.layout === "links";
  return (
    <div className={s.root} style={line(position)}>
      <Lines content={content} current={category.slug} />
      <main>
        <div className={s.nameboard}>
          <span className={s.giant} aria-hidden>
            {category.title.charAt(0)}
          </span>
          <h1>{category.title}</h1>
          <p>
            <Copy>{category.description}</Copy>
          </p>
        </div>
        {listed ? (
          <ol className={s.stopping}>
            {category.items.map((item) => (
              <Platform key={item.id} item={item} />
            ))}
          </ol>
        ) : (
          <div className={s.serpent}>
            {toRows(category.items, 3.4).map((row) => (
              <ol key={row[0]?.id} className={s.row}>
                {row.map((item) => (
                  <Platform key={item.id} item={item} />
                ))}
              </ol>
            ))}
          </div>
        )}
        <nav className={s.change} aria-labelledby="change">
          <h2 id="change">Change here for</h2>
          <ul>
            {content.categories.map(
              ({ slug, title }, index) =>
                slug !== category.slug && (
                  <li key={slug}>
                    <Link href={href(slug)} style={line(index)}>
                      <Bullet title={title} />
                      {title}
                    </Link>
                  </li>
                ),
            )}
          </ul>
        </nav>
      </main>
      <WayOut content={content} />
    </div>
  );
}
