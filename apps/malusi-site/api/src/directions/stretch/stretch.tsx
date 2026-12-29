import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { SocialLinks } from "~/components/social-links";
import { toRows } from "~/lib/rows";
import { cycle } from "~/lib/seeded";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import s from "./stretch.module.css";

const href = (slug: string) => categoryHref("stretch", slug);
const place = (index: number) => ({ "--index": index }) as CSSProperties;

/**
 * Words that fill whatever box they are given, in both directions. The typeface's width
 * axis goes as far as it can and the drawing is stretched the rest of the way.
 */
function Stretched({ children }: { children: string }) {
  const long = children.length > 14;
  const width = children.length * (long ? 58 : 92);
  return (
    <span className={s.stretched}>
      <span className="sr-only">{children}</span>
      <svg viewBox={`0 0 ${width} 100`} preserveAspectRatio="none" aria-hidden>
        <text
          y="99"
          textLength={width}
          lengthAdjust="spacingAndGlyphs"
          style={{ fontStretch: long ? "80%" : "150%" }}
        >
          {children}
        </text>
      </svg>
    </span>
  );
}

const shapes = [
  "M50 4A46 46 0 1 1 50 96A46 46 0 1 1 50 4Z",
  "M50 0L100 50L50 100L0 50Z",
  "M0 100C0 40 25 0 50 0S100 40 100 100Z",
  "M0 0H100L50 50L100 100H0L50 50Z",
  "M0 25C25-10 25 60 50 25S75-10 100 25V75C75 110 75 40 50 75S25 110 0 75Z",
] as const;

/** Fills a placeholder and deforms with it, so the stretch shows before real pictures do. */
const Shape = ({ index }: { index: number }) => (
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={s.shape} aria-hidden>
    <path d={cycle(shapes, index)} />
  </svg>
);

function Foot({ content }: HomeProps) {
  return (
    <footer className={s.foot}>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

function Rows({
  content,
  current,
  label = "Categories",
}: HomeProps & { current?: string; label?: string }) {
  return (
    <nav aria-label={label} className={s.rows}>
      {content.categories.map(
        ({ slug, title }, index) =>
          slug !== current && (
            <Link key={slug} href={href(slug)} style={place(index)}>
              <Stretched>{title}</Stretched>
            </Link>
          ),
      )}
    </nav>
  );
}

export function StretchHome({ content }: HomeProps) {
  const { profile, featured } = content;
  const [first, ...rest] = profile.name.split(" ");
  return (
    <div className={s.root}>
      <main>
        <div className={s.stack}>
          <h1 className={s.name} aria-label={profile.name}>
            <Stretched>{first ?? profile.name}</Stretched>
            {rest.length > 0 && <Stretched>{rest.join(" ")}</Stretched>}
          </h1>
          <Rows content={content} />
        </div>
        <section className={s.say}>
          <p>
            <Copy>{profile.headline}</Copy>
          </p>
          <p className={s.bio}>
            <Copy>{profile.bio}</Copy>
          </p>
        </section>
        <ul className={s.lines} aria-label="Featured">
          {featured.map((item, index) => (
            <li key={item.id} style={place(index)}>
              <Link href={`${href(item.categorySlug)}#${item.id}`}>
                <Stretched>{item.title}</Stretched>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Foot content={content} />
    </div>
  );
}

function Line({ item, index }: { item: Item; index: number }) {
  const words = <Stretched>{item.title}</Stretched>;
  return (
    <li id={item.id} style={place(index)}>
      {item.url ? (
        <a href={item.url} target="_blank" rel="noopener noreferrer">
          {words}
        </a>
      ) : (
        <div>{words}</div>
      )}
      {item.summary && (
        <p>
          <Copy>{item.summary}</Copy>
        </p>
      )}
    </li>
  );
}

export function StretchCategory({ content, category }: CategoryProps) {
  const listed = category.layout === "list" || category.layout === "links";
  return (
    <div className={s.root}>
      <main>
        <header className={s.header}>
          <Link href={homeHref("stretch")} className={s.home}>
            {content.profile.name}
          </Link>
          <p>
            <Copy>{category.description}</Copy>
          </p>
          <h1 className={s.title} aria-label={category.title}>
            <Stretched>{category.title}</Stretched>
          </h1>
        </header>
        {listed ? (
          <ul className={s.lines}>
            {category.items.map((item, index) => (
              <Line key={item.id} item={item} index={index} />
            ))}
          </ul>
        ) : (
          <div className={s.slats}>
            {toRows(category.items, 3.4).map((row, at) => (
              <ul key={row[0]?.id}>
                {row.map((item, index) => (
                  <li key={item.id} id={item.id} tabIndex={0} style={ratioStyle(item.image)}>
                    {item.image && (
                      <Frame image={item.image} className={s.slat} label={false}>
                        {item.image.kind === "placeholder" && <Shape index={at * 3 + index} />}
                      </Frame>
                    )}
                    <h2>
                      <ItemTitle item={item} />
                    </h2>
                    {item.summary && (
                      <p>
                        <Copy>{item.summary}</Copy>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        )}
      </main>
      <Rows content={content} current={category.slug} label="Other categories" />
      <Foot content={content} />
    </div>
  );
}
