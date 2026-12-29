import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import type { ReactNode } from "react";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { SocialLinks } from "~/components/social-links";
import { toRows } from "~/lib/rows";
import { round, seeded } from "~/lib/seeded";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import s from "./daylight.module.css";
import { forest, HOURS, hourOf, nextHour, ridge, SCENE } from "./land";
import { Landmark } from "./landmark";

const href = (slug: string) => categoryHref("daylight", slug);

/** Where the light hangs at each hour: up from the horizon, over the top, down, then the moon. */
const lightAt = [640, 500, 350, 430, 590, 330];

function Stars() {
  const random = seeded(40);
  return (
    <g className={s.stars}>
      {Array.from({ length: 110 }, (_, index) => (
        <circle
          key={index}
          cx={round(random() * SCENE.width)}
          cy={round(random() ** 1.5 * 620)}
          r={round(0.8 + random() ** 3 * 3)}
        />
      ))}
    </g>
  );
}

/** The picture behind a scene. `side` keeps the landmark in view when a phone crops it. */
function Land({
  hour,
  seed,
  side,
  children,
}: {
  hour: number;
  seed: number;
  side: "left" | "right";
  children?: ReactNode;
}) {
  const x = side === "right" ? 1300 : 300;
  const far = ridge(seed * 7 + 1, { base: 720, rise: 260, sharp: true });
  const near = ridge(seed * 7 + 2, { base: 800, rise: 150 });
  const front = ridge(seed * 7 + 3, { base: 1000, rise: 170 });
  const night = hour === HOURS;
  return (
    <svg
      viewBox={`0 0 ${SCENE.width} ${SCENE.height}`}
      preserveAspectRatio={side === "right" ? "xMaxYMax slice" : "xMinYMax slice"}
      className={s.land}
      aria-hidden
    >
      <defs>
        <radialGradient id={`glow-${seed}`}>
          <stop offset="0" className={s.glowIn} />
          <stop offset="1" className={s.glowOut} />
        </radialGradient>
        <linearGradient id={`far-${seed}`} x1="0" y1="0.2" x2="0" y2="1">
          <stop offset="0" className={s.farTop} />
          <stop offset="1" className={s.farLow} />
        </linearGradient>
      </defs>
      {night && <Stars />}
      <g className={s.sun}>
        <circle cx={x} cy={lightAt[hour - 1]} r="460" fill={`url(#glow-${seed})`} />
        <circle className={s.disc} cx={x} cy={lightAt[hour - 1]} r={night ? 70 : 128} />
      </g>
      <g className={s.far}>
        <path d={far.path} fill={`url(#far-${seed})`} />
      </g>
      <g className={s.near}>
        <path d={near.path + forest(seed + 20, near, 26, 78)} />
        {children && <g transform={`translate(${x} ${near.at(x) + 6})`}>{children}</g>}
      </g>
      {/* The front hill is already the next scene's sky, so the page never breaks. */}
      <path
        className={s.front}
        data-hour={nextHour(hour)}
        d={front.path + forest(seed + 50, front, 15, 170)}
      />
    </svg>
  );
}

function Nav({ content, current }: HomeProps & { current?: string }) {
  return (
    <nav aria-label="Categories" className={s.nav}>
      {content.categories.map(({ slug, title }) => (
        <Link key={slug} href={href(slug)} aria-current={slug === current ? "page" : undefined}>
          {title}
        </Link>
      ))}
    </nav>
  );
}

function Night({ content, hour }: HomeProps & { hour: number }) {
  return (
    <footer className={s.foot} data-hour={hour}>
      <p>{content.profile.name}</p>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

export function DaylightHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  return (
    <div className={s.root}>
      <main>
        <section className={`${s.scene} ${s.dawn}`} data-hour={1}>
          <Land hour={1} seed={5} side="right" />
          <Nav content={content} />
          <h1>{profile.name}</h1>
          <p className={s.headline}>
            <Copy>{profile.headline}</Copy>
          </p>
          <p>
            <Copy>{profile.bio}</Copy>
          </p>
        </section>
        {categories.map((category, index) => {
          const hour = hourOf(index, categories.length);
          const side = index % 2 ? "left" : "right";
          return (
            <section key={category.slug} className={s.scene} data-hour={hour} data-side={side}>
              <Land hour={hour} seed={index + 11} side={side}>
                <Landmark icon={category.icon} />
              </Land>
              <div className={s.words}>
                <h2>
                  <Link href={href(category.slug)}>{category.title}</Link>
                </h2>
                <p>
                  <Copy>{category.description}</Copy>
                </p>
                <ul>
                  {featured
                    .filter(({ categorySlug }) => categorySlug === category.slug)
                    .map((item) => (
                      <li key={item.id}>
                        <Link href={`${href(category.slug)}#${item.id}`}>
                          <Copy>{item.title}</Copy>
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
            </section>
          );
        })}
      </main>
      <Night content={content} hour={HOURS} />
    </div>
  );
}

function Billboard({ item }: { item: Item }) {
  return (
    <li id={item.id} className={s.billboard} style={ratioStyle(item.image)}>
      {item.image && <Frame image={item.image} className={s.board} label={false} />}
      <div className={s.caption}>
        <h2>
          <ItemTitle item={item} />
        </h2>
        {item.summary && (
          <p>
            <Copy>{item.summary}</Copy>
          </p>
        )}
      </div>
    </li>
  );
}

/** The ground under a row of billboards, ending on the next row's sky. */
function Knoll({ seed, hour }: { seed: number; hour: number }) {
  const far = ridge(seed, { base: 340, rise: 230, sharp: true });
  const near = ridge(seed + 1, { base: 200, rise: 70 });
  const front = ridge(seed + 2, { base: 1000, rise: 900 });
  return (
    <>
      <svg
        viewBox={`0 0 ${SCENE.width} 420`}
        preserveAspectRatio="xMidYMax slice"
        className={s.knoll}
        aria-hidden
      >
        <path className={s.knollFar} d={far.path} />
        <path className={s.near} d={near.path + forest(seed + 3, near, 22, 96)} />
      </svg>
      <svg
        viewBox={`0 0 ${SCENE.width} ${SCENE.height}`}
        preserveAspectRatio="none"
        className={s.edge}
        data-hour={nextHour(hour)}
        aria-hidden
      >
        <path className={s.front} d={front.path} />
      </svg>
    </>
  );
}

export function DaylightCategory({ content, category }: CategoryProps) {
  const { categories } = content;
  const index = categories.findIndex(({ slug }) => slug === category.slug);
  const hour = hourOf(index, categories.length);
  const rows = toRows(category.items, 3.4);
  // Time keeps moving as the rows go by: each is set an hour after the last.
  const hourOfRow = (row: number) => ((hour + row) % HOURS) + 1;
  return (
    <div className={s.root}>
      <main>
        <section className={`${s.scene} ${s.banner}`} data-hour={hour}>
          <Land hour={hour} seed={index + 11} side="right">
            <Landmark icon={category.icon} />
          </Land>
          <div className={s.top}>
            <Link href={homeHref("daylight")}>{content.profile.name}</Link>
            <Nav content={content} current={category.slug} />
          </div>
          <div className={s.words}>
            <h1>{category.title}</h1>
            <p>
              <Copy>{category.description}</Copy>
            </p>
          </div>
        </section>
        {rows.map((row, at) => (
          <section key={row[0]?.id} className={s.verge} data-hour={hourOfRow(at)}>
            <Knoll seed={at * 9 + index} hour={hourOfRow(at)} />
            <ul>
              {row.map((item) => (
                <Billboard key={item.id} item={item} />
              ))}
            </ul>
          </section>
        ))}
      </main>
      <Night content={content} hour={hourOfRow(rows.length)} />
    </div>
  );
}
