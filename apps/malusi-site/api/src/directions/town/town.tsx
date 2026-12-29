import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { SocialLinks } from "~/components/social-links";
import { toRows } from "~/lib/rows";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import { Block, Box } from "./buildings";
import { BLOCK, blockAt, outline, planFor, project, ROAD, viewBoxFor } from "./iso";
import { Furniture } from "./rooms";
import s from "./town.module.css";

const href = (slug: string) => categoryHref("town", slug);
const HEAD = 6.4;

/** A car driving the length of a street that runs across the town. */
function Car({ y, length, index }: { y: number; length: number; index: number }) {
  const [from, to] = [project([-0.4, y, 0]), project([length - 1.2, y, 0])];
  const back = index % 2 === 1;
  const [start, end] = back ? [to, from] : [from, to];
  return (
    <g
      className={s.car}
      style={
        {
          "--from": `translate(${start.x}px, ${start.y}px)`,
          "--to": `translate(${end.x}px, ${end.y}px)`,
          "--at": index,
        } as CSSProperties
      }
    >
      <Box at={[0, 0, 0.12]} size={[1.5, 0.7, 0.38]} paint={((index * 2) % 5) + 1 === 3 ? 4 : 2} />
      <Box at={[0.35, 0.08, 0.5]} size={[0.8, 0.54, 0.32]} paint="glass" />
    </g>
  );
}

function Town({ content }: HomeProps) {
  const { categories } = content;
  // At least one spare block, so there is always a park.
  const plan = planFor(categories.length + 1);
  const { columns, rows, width, depth } = plan;
  return (
    <svg
      viewBox={viewBoxFor(plan, HEAD)}
      className={s.town}
      role="group"
      aria-label="Map of categories"
    >
      <Box at={[0, 0, -1.2]} size={[width, depth, 1.2]} paint="road" />
      <g className={s.marks}>
        {Array.from({ length: rows + 1 }, (_, row) => {
          const y = row * (BLOCK + ROAD) + ROAD / 2;
          return Array.from({ length: Math.floor(width / 2) }, (_, dash) => (
            <path
              key={`${row}-${dash}`}
              d={outline(
                [dash * 2 + 0.5, y - 0.06, 0],
                [dash * 2 + 1.5, y - 0.06, 0],
                [dash * 2 + 1.5, y + 0.06, 0],
                [dash * 2 + 0.5, y + 0.06, 0],
              )}
            />
          ));
        })}
      </g>
      {/* Back street first, so nearer buildings cover farther ones and their traffic. */}
      {Array.from({ length: rows }, (_, row) => (
        <g key={row}>
          <Car y={row * (BLOCK + ROAD) + (row % 2 ? 1.15 : 0.2)} length={width} index={row} />
          {Array.from({ length: columns }, (_, column) => {
            const index = row * columns + column;
            const category = categories[index];
            const at = blockAt(plan, index);
            const corner = project([at.x, at.y, 0]);
            const style = {
              transform: `translate(${corner.x}px, ${corner.y}px)`,
              "--index": index,
            } as CSSProperties;
            if (!category) {
              return (
                <g key={index} style={style}>
                  <Block park />
                </g>
              );
            }
            return (
              <g key={category.slug} style={style}>
                {/* The name plate drawn last is the link people and keyboards reach. */}
                <Link
                  href={href(category.slug)}
                  className={s.plot}
                  tabIndex={-1}
                  aria-hidden="true"
                >
                  <g className={s.lift}>
                    <Block icon={category.icon} />
                  </g>
                </Link>
              </g>
            );
          })}
        </g>
      ))}
      <Car y={rows * (BLOCK + ROAD) + 1.1} length={width} index={rows} />
      {categories.map(({ slug, title }, index) => {
        const { x, y } = blockAt(plan, index);
        const front = project([x + BLOCK, y + BLOCK, 0]);
        return (
          <foreignObject key={slug} x={front.x - 190} y={front.y - 52} width="380" height="74">
            <Link href={href(slug)} className={s.plotName}>
              {title}
            </Link>
          </foreignObject>
        );
      })}
    </svg>
  );
}

const Cloud = ({ className = "" }: { className?: string | undefined }) => (
  <svg viewBox="0 0 200 80" className={`${s.cloud} ${className}`} aria-hidden>
    <path d="M30 80A30 30 0 0 1 34 20A44 44 0 0 1 112 16A34 34 0 0 1 166 34A24 24 0 0 1 170 80Z" />
  </svg>
);

function Foot({ content }: HomeProps) {
  return (
    <footer className={s.foot}>
      <p>{content.profile.name}</p>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

export function TownHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  return (
    <div className={s.root}>
      <main>
        <section className={s.hero}>
          <Cloud className={s.cloudFar} />
          <Cloud />
          <h1>{profile.name}</h1>
          <Town content={content} />
          <ul className={s.islands}>
            {categories.map(({ slug, title, description, icon }) => (
              <li key={slug}>
                <Link href={href(slug)}>
                  <svg viewBox={viewBoxFor({ width: BLOCK, depth: BLOCK }, 6.7)} aria-hidden>
                    <Box at={[0, 0, -0.9]} size={[BLOCK, BLOCK, 0.9]} paint="road" />
                    <Block icon={icon} />
                  </svg>
                  <span>
                    <strong>{title}</strong>
                    <Copy>{description}</Copy>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className={s.words}>
            <p className={s.headline}>
              <Copy>{profile.headline}</Copy>
            </p>
            <p>
              <Copy>{profile.bio}</Copy>
            </p>
          </div>
        </section>
        <section className={s.stops} aria-labelledby="stops">
          <h2 id="stops">Worth a visit</h2>
          <ul>
            {featured.map((item, index) => (
              <li key={item.id} style={{ "--index": index } as CSSProperties}>
                <Link href={`${href(item.categorySlug)}#${item.id}`} data-paint={(index % 5) + 1}>
                  <Copy>{item.title}</Copy>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Foot content={content} />
    </div>
  );
}

function Room({ item, index }: { item: Item; index: number }) {
  return (
    <li
      id={item.id}
      className={s.room}
      data-paper={(index % 5) + 1}
      style={{ ...ratioStyle(item.image), "--index": index } as CSSProperties}
    >
      {item.image && <Frame image={item.image} className={s.picture} label={false} />}
      <div className={s.plaque}>
        <h2>
          <ItemTitle item={item} />
        </h2>
        {item.summary && (
          <p>
            <Copy>{item.summary}</Copy>
          </p>
        )}
      </div>
      <Furniture index={index} />
    </li>
  );
}

export function TownCategory({ content, category }: CategoryProps) {
  let room = 0;
  return (
    <div className={s.root}>
      <header className={s.top}>
        <Link href={homeHref("town")}>{content.profile.name}</Link>
        <nav aria-label="Categories">
          {content.categories.map(({ slug, title }) => (
            <Link
              key={slug}
              href={href(slug)}
              aria-current={slug === category.slug ? "page" : undefined}
            >
              {title}
            </Link>
          ))}
        </nav>
      </header>
      <main className={s.street}>
        <Cloud className={s.cloudFar} />
        <Cloud />
        <div className={s.sign}>
          <h1>{category.title}</h1>
          <svg viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden>
            <path
              d={Array.from({ length: 12 }, (_, bay) => {
                const x = bay * 100;
                return `M${x + 4} 0L${x + 96} 60M${x + 96} 0L${x + 4} 60M${x + 4} 0V60M${x + 96} 0V60`;
              }).join("")}
            />
          </svg>
        </div>
        <div className={s.house}>
          <p className={s.lintel}>
            <Copy>{category.description}</Copy>
          </p>
          <div className={s.inside}>
            <div className={s.floors}>
              {toRows(category.items, 3.2).map((row) => (
                <ul key={row[0]?.id} className={s.floor}>
                  {row.map((item) => (
                    <Room key={item.id} item={item} index={room++} />
                  ))}
                </ul>
              ))}
            </div>
            <div className={s.shaft} aria-hidden>
              <span className={s.cab}>
                <svg viewBox="0 0 60 80">
                  <circle cx="30" cy="30" r="11" />
                  <path d="M12 80V62A18 18 0 0 1 48 62V80Z" />
                </svg>
              </span>
            </div>
          </div>
        </div>
      </main>
      <Foot content={content} />
    </div>
  );
}
