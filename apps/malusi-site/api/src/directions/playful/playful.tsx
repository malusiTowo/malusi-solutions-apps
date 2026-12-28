import type { CategoryWithItems, Item } from "@malusi-site/core/content";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Copy } from "~/components/copy";
import { ExternalLink } from "~/components/external-link";
import { Frame, ratioStyle } from "~/components/frame";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import { Glyph } from "./glyph";
import s from "./playful.module.css";

const BLOCKS = 5;
const href = (slug: string) => categoryHref("playful", slug);

/** Colour comes from position, so a new category gets a block without being listed here. */
const block = (index: number, extra?: CSSProperties) =>
  ({ ...extra, "--block": `var(--block-${(index % BLOCKS) + 1})` }) as CSSProperties;

function Pills({ content, current }: HomeProps & { current?: string }) {
  return (
    <header className={s.header}>
      <Link href={homeHref("playful")} className={s.wordmark}>
        {content.profile.name}
      </Link>
      <nav aria-label="Categories" className={s.pills}>
        {content.categories.map(({ slug, title }, index) => (
          <Link
            key={slug}
            href={href(slug)}
            style={block(index)}
            aria-current={slug === current ? "page" : undefined}
          >
            {title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function CategoryTile({ category, index }: { category: CategoryWithItems; index: number }) {
  return (
    <Link href={href(category.slug)} className={`${s.tile} ${s.category}`} style={block(index)}>
      <Glyph icon={category.icon} className={s.glyph} />
      <span className={s.categoryName}>{category.title}</span>
      <span className={s.categoryText}>
        <Copy>{category.description}</Copy>
      </span>
    </Link>
  );
}

function ItemTile({ item, index }: { item: Item; index: number }) {
  return (
    <li className={`${s.tile} ${s.item}`} style={block(index, ratioStyle(item.image))}>
      {item.image && <Frame image={item.image} className={s.frame} label={false} />}
      <span className={s.label}>
        <Copy>{item.title}</Copy>
      </span>
    </li>
  );
}

function Links({ content }: HomeProps) {
  return (
    <footer className={`${s.tile} ${s.links}`}>
      <p className={s.linksTitle}>Say hello</p>
      <ul>
        {content.profile.socialLinks.map((link) => (
          <li key={link.label}>
            <ExternalLink link={link} />
          </li>
        ))}
      </ul>
    </footer>
  );
}

const Page = ({ children }: { children: ReactNode }) => <div className={s.root}>{children}</div>;

export function PlayfulHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  const positions = new Map(categories.map(({ slug }, index) => [slug, index]));
  return (
    <Page>
      <main className={s.main}>
        <div className={s.board}>
          <section className={`${s.tile} ${s.hero}`}>
            <div className={s.confetti} aria-hidden>
              {categories.map(({ slug }, index) => (
                <i key={slug} style={block(index)} />
              ))}
            </div>
            <h1 className={s.name}>{profile.name}</h1>
            <p className={s.headline}>
              <Copy>{profile.headline}</Copy>
            </p>
          </section>
          {profile.avatar && (
            <div className={`${s.tile} ${s.portrait}`} style={block(3)}>
              <Frame image={profile.avatar} className={s.frame} label={false} />
              {profile.avatar.kind === "placeholder" && (
                <span className={s.label}>
                  <Copy>[Portrait — to be supplied]</Copy>
                </span>
              )}
            </div>
          )}
          <p className={`${s.tile} ${s.bio}`}>
            <Copy>{profile.bio}</Copy>
          </p>
        </div>

        <nav aria-label="Browse categories" className={s.categories}>
          {categories.map((category, index) => (
            <CategoryTile key={category.slug} category={category} index={index} />
          ))}
        </nav>

        <section aria-labelledby="picks">
          <h2 id="picks" className={s.sectionTitle}>
            Picks from the board
          </h2>
          <ul className={s.items}>
            {featured.map((item) => (
              <ItemTile key={item.id} item={item} index={positions.get(item.categorySlug) ?? 0} />
            ))}
          </ul>
        </section>
      </main>
      <Links content={content} />
    </Page>
  );
}

function ItemBar({ item, index }: { item: Item; index: number }) {
  return (
    <li className={`${s.tile} ${s.bar}`} style={block(index)}>
      {item.image && <Frame image={item.image} className={s.barFrame} label={false} />}
      <h2 className={s.barTitle}>
        {item.url ? (
          <ExternalLink link={{ label: item.title, url: item.url }} />
        ) : (
          <Copy>{item.title}</Copy>
        )}
      </h2>
      <p>{item.summary && <Copy>{item.summary}</Copy>}</p>
    </li>
  );
}

export function PlayfulCategory({ content, category }: CategoryProps) {
  const position = content.categories.findIndex(({ slug }) => slug === category.slug);
  const nextIndex = (position + 1) % content.categories.length;
  const next = content.categories[nextIndex];
  const asBars = category.layout === "list" || category.layout === "links";
  return (
    <Page>
      <Pills content={content} current={category.slug} />
      <main className={s.main}>
        <div className={`${s.tile} ${s.banner}`} style={block(position)}>
          <h1 className={s.bannerTitle}>{category.title}</h1>
          <p className={s.headline}>
            <Copy>{category.description}</Copy>
          </p>
          <Glyph icon={category.icon} className={s.bannerGlyph} />
        </div>
        <ul className={asBars ? s.bars : s.items}>
          {category.items.map((item, index) =>
            asBars ? (
              <ItemBar key={item.id} item={item} index={position + index + 1} />
            ) : (
              <ItemTile key={item.id} item={item} index={position + index + 1} />
            ),
          )}
        </ul>
        {next && next.slug !== category.slug && (
          <div className={s.next}>
            <CategoryTile category={next} index={nextIndex} />
          </div>
        )}
      </main>
      <Links content={content} />
    </Page>
  );
}
