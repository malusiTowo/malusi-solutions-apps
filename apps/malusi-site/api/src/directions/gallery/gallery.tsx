import type { CategoryWithItems } from "@malusi-site/core/content";
import Link from "next/link";
import { Copy } from "~/components/copy";
import { ExternalLink } from "~/components/external-link";
import { Frame, ratioStyle } from "~/components/frame";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import s from "./gallery.module.css";
import { LightboxWall } from "./lightbox";
import { toneStyle } from "./tone";

const href = (slug: string) => categoryHref("gallery", slug);

/** Offsets each category's placeholder tones so stacked reels do not line up. */
const seedOf = (categoryIndex: number) => categoryIndex * 2;

function Header({ content, current }: HomeProps & { current?: string }) {
  return (
    <header className={s.header}>
      <Link href={homeHref("gallery")} className={s.wordmark}>
        {content.profile.name}
      </Link>
      <nav aria-label="Categories" className={s.nav}>
        {content.categories.map(({ slug, title }) => (
          <Link key={slug} href={href(slug)} aria-current={slug === current ? "page" : undefined}>
            {title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function Footer({ content }: HomeProps) {
  return (
    <footer className={s.footer}>
      <p className={s.bio}>
        <Copy>{content.profile.bio}</Copy>
      </p>
      <ul className={s.footerLinks}>
        {content.profile.socialLinks.map((link) => (
          <li key={link.label}>
            <ExternalLink link={link} />
          </li>
        ))}
      </ul>
    </footer>
  );
}

function Reel({ category, seed }: { category: CategoryWithItems; seed: number }) {
  const headingId = `reel-${category.slug}`;
  return (
    <section aria-labelledby={headingId} className={s.reel}>
      <div className={s.reelHead}>
        <h2 id={headingId} className={s.reelTitle}>
          {category.title}
        </h2>
        <Link href={href(category.slug)} className={s.viewAll}>
          View all {category.items.length}
          <span className="sr-only"> in {category.title}</span>
        </Link>
      </div>
      <ul className={s.track} data-layout={category.layout}>
        {category.items.map((item, index) => (
          <li key={item.id} className={s.trackItem} style={ratioStyle(item.image)}>
            <Link href={`${href(category.slug)}#${item.id}`} className={s.trackLink}>
              {item.image && (
                <Frame image={item.image} className={s.frame} style={toneStyle(seed + index)} />
              )}
              <span className={s.caption}>
                <Copy>{item.title}</Copy>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GalleryHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  // Lead with a picture from an image-first category when there is one.
  const imageFirst = new Set(
    categories.filter(({ layout }) => layout === "gallery").map(({ slug }) => slug),
  );
  const cover = featured.find((item) => imageFirst.has(item.categorySlug)) ?? featured[0];
  return (
    <div className={s.root}>
      <section className={s.hero}>
        {cover?.image && (
          <Frame
            image={cover.image}
            className={`${s.frame} ${s.heroFrame}`}
            style={toneStyle(0)}
            sizes="100vw"
            label={false}
          />
        )}
        <Header content={content} />
        <div className={s.heroText}>
          <h1 className={s.name}>{profile.name}</h1>
          <p className={s.headline}>
            <Copy>{profile.headline}</Copy>
          </p>
          {cover?.image?.kind === "placeholder" && (
            <p className={s.heroNote}>
              <Copy>[Cover image — to be supplied]</Copy>
            </p>
          )}
        </div>
      </section>
      <main>
        {categories.map((category, index) => (
          <Reel key={category.slug} category={category} seed={seedOf(index) + 1} />
        ))}
      </main>
      <Footer content={content} />
    </div>
  );
}

export function GalleryCategory({ content, category }: CategoryProps) {
  const position = content.categories.findIndex(({ slug }) => slug === category.slug);
  const others = content.categories.filter(({ slug }) => slug !== category.slug);
  return (
    <div className={s.root}>
      <Header content={content} current={category.slug} />
      <main>
        <div className={s.categoryHead}>
          <h1 className={s.categoryTitle}>{category.title}</h1>
          <p className={s.headline}>
            <Copy>{category.description}</Copy>
          </p>
        </div>
        <LightboxWall items={category.items} seed={seedOf(position) + 1} layout={category.layout} />
        <nav aria-label="More categories" className={s.more}>
          {others.map((other, index) => (
            <Link key={other.slug} href={href(other.slug)} className={s.moreLink}>
              <span className={s.frame} style={toneStyle(position + index + 3)} aria-hidden />
              <span className={s.moreTitle}>{other.title}</span>
            </Link>
          ))}
        </nav>
      </main>
      <Footer content={content} />
    </div>
  );
}
