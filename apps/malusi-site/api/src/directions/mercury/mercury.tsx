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
import s from "./mercury.module.css";
import { Stage } from "./stage";

const href = (slug: string) => categoryHref("mercury", slug);

/** Position along a slow wave, −1 to 1, so neighbours drift apart instead of lining up. */
const drift = (index: number) =>
  ({ "--drift": Math.sin(index * 1.9 + 0.6).toFixed(3) }) as CSSProperties;

function Foot({ content }: HomeProps) {
  return (
    <footer className={s.foot}>
      <p>{content.profile.name}</p>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

export function MercuryHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  return (
    <div className={s.root}>
      <main>
        <section className={s.hero}>
          <h1>{profile.name}</h1>
          <Stage moons={categories.map(({ slug, title }) => ({ slug, title, href: href(slug) }))} />
        </section>
        <section className={s.about}>
          <p className={s.headline}>
            <Copy>{profile.headline}</Copy>
          </p>
          <p>
            <Copy>{profile.bio}</Copy>
          </p>
        </section>
        <ul className={s.drops} aria-label="Featured">
          {featured.map((item, index) => (
            <li key={item.id} style={drift(index)}>
              <Link href={`${href(item.categorySlug)}#${item.id}`}>
                <Copy>{item.title}</Copy>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Foot content={content} />
    </div>
  );
}

function Pebble({ item, index }: { item: Item; index: number }) {
  return (
    <li id={item.id} style={{ ...ratioStyle(item.image), ...drift(index) }}>
      {item.image && <Frame image={item.image} className={s.pebble} label={false} />}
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

export function MercuryCategory({ content, category }: CategoryProps) {
  const listed = category.layout === "list" || category.layout === "links";
  return (
    <div className={s.root}>
      <header className={s.top}>
        <Link href={homeHref("mercury")}>{content.profile.name}</Link>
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
      <main>
        <section className={s.banner}>
          <Stage moons={[]} />
          <h1>{category.title}</h1>
          <p>
            <Copy>{category.description}</Copy>
          </p>
        </section>
        {listed ? (
          <ul className={s.drops}>
            {category.items.map((item, index) => (
              <li key={item.id} id={item.id} style={drift(index)}>
                <div>
                  {item.image && <Frame image={item.image} className={s.bead} label={false} />}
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
            ))}
          </ul>
        ) : (
          <div className={s.flow}>
            {toRows(category.items, 3.4).map((row, at) => (
              <ul key={row[0]?.id}>
                {row.map((item, index) => (
                  <Pebble key={item.id} item={item} index={at * 3 + index} />
                ))}
              </ul>
            ))}
          </div>
        )}
      </main>
      <Foot content={content} />
    </div>
  );
}
