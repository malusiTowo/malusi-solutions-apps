import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { SocialLinks } from "~/components/social-links";
import { toRows } from "~/lib/rows";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import { Coverflow } from "./coverflow";
import s from "./crate.module.css";
import { Cover, Disc, sleeveColours } from "./sleeve";

const href = (slug: string) => categoryHref("crate", slug);

function LinerNotes({ content }: HomeProps) {
  return (
    <footer className={s.liner}>
      <p className={s.linerName}>{content.profile.name}</p>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

export function CrateHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  return (
    <div className={s.root}>
      <main>
        <header className={s.masthead}>
          <h1>{profile.name}</h1>
          <div>
            <p className={s.headline}>
              <Copy>{profile.headline}</Copy>
            </p>
            <p>
              <Copy>{profile.bio}</Copy>
            </p>
          </div>
        </header>
        <Coverflow
          records={categories.map(({ slug, title, description }) => ({
            slug,
            title,
            description,
            href: href(slug),
          }))}
        />
        <section className={s.singles} aria-labelledby="singles">
          <h2 id="singles">The singles</h2>
          <ul>
            {featured.map((item) => (
              <li
                key={item.id}
                style={sleeveColours(
                  categories.findIndex(({ slug }) => slug === item.categorySlug),
                )}
              >
                <Link href={`${href(item.categorySlug)}#${item.id}`}>
                  <Disc className={s.single} />
                  <span>
                    <Copy>{item.title}</Copy>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <LinerNotes content={content} />
    </div>
  );
}

function Track({ item }: { item: Item }) {
  return (
    <li id={item.id} className={s.track}>
      {item.image && <Frame image={item.image} className={s.stamp} label={false} />}
      <h3>
        <ItemTitle item={item} />
      </h3>
      {item.summary && (
        <p>
          <Copy>{item.summary}</Copy>
        </p>
      )}
    </li>
  );
}

function Tracklist({ items }: { items: ReadonlyArray<Item> }) {
  const half = Math.ceil(items.length / 2);
  return (
    <div className={s.tracklist}>
      {[items.slice(0, half), items.slice(half)].map((side, index) => (
        <section key={side[0]?.id ?? index} hidden={side.length === 0}>
          <h2>Side {index === 0 ? "A" : "B"}</h2>
          <ol>
            {side.map((item) => (
              <Track key={item.id} item={item} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Rack({ items }: { items: ReadonlyArray<Item> }) {
  return (
    <div className={s.rack}>
      {toRows(items, 3.4).map((row) => (
        <ul key={row[0]?.id}>
          {row.map((item) => (
            <li key={item.id} id={item.id} style={ratioStyle(item.image)}>
              <div className={s.album}>
                <Disc className={s.slide} />
                {item.image && <Frame image={item.image} className={s.print} label={false} />}
              </div>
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
  );
}

export function CrateCategory({ content, category }: CategoryProps) {
  const { categories, profile } = content;
  const position = categories.findIndex(({ slug }) => slug === category.slug);
  const listed = category.layout === "list" || category.layout === "links";
  return (
    <div className={s.root} style={sleeveColours(position)}>
      <main>
        <header className={s.gatefold}>
          <div className={s.notes}>
            <Link href={homeHref("crate")} className={s.home}>
              {profile.name}
            </Link>
            <h1>{category.title}</h1>
            <p>
              <Copy>{category.description}</Copy>
            </p>
          </div>
          <div className={s.art}>
            <Disc className={s.big} />
            <Cover index={position} />
          </div>
        </header>
        {listed ? <Tracklist items={category.items} /> : <Rack items={category.items} />}
      </main>
      <nav className={s.spines} aria-label="Categories">
        {categories.map(
          ({ slug, title }, index) =>
            slug !== category.slug && (
              <Link key={slug} href={href(slug)} style={sleeveColours(index)}>
                {title}
              </Link>
            ),
        )}
      </nav>
      <LinerNotes content={content} />
    </div>
  );
}
