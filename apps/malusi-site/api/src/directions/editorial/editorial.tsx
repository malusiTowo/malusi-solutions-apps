import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import { Copy } from "~/components/copy";
import { ExternalLink } from "~/components/external-link";
import { Frame } from "~/components/frame";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import s from "./editorial.module.css";

const href = (slug: string) => categoryHref("editorial", slug);

function Header({ content, current }: HomeProps & { current?: string }) {
  return (
    <header className={s.header}>
      <Link href={homeHref("editorial")} className={s.wordmark}>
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
      <p className={s.footerName}>{content.profile.name}</p>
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

function Plate({ item }: { item: Item }) {
  return (
    <figure className={s.plate}>
      {item.image && <Frame image={item.image} className={s.frame} />}
      <figcaption className={s.caption}>
        <span className={s.captionTitle}>
          <Copy>{item.title}</Copy>
        </span>
        {item.summary && <Copy>{item.summary}</Copy>}
      </figcaption>
    </figure>
  );
}

export function EditorialHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  const [lead, ...rest] = featured;
  return (
    <div className={s.root}>
      <Header content={content} />
      <main>
        <section className={s.hero}>
          <h1 className={s.name}>{profile.name}</h1>
          <div className={s.intro}>
            <p className={s.headline}>
              <Copy>{profile.headline}</Copy>
            </p>
            <p className={s.bio}>
              <Copy>{profile.bio}</Copy>
            </p>
          </div>
        </section>

        {lead?.image && (
          <section className={s.lead} aria-label="Lead feature">
            <Frame image={lead.image} className={s.leadFrame} sizes="100vw" />
            <div className={s.leadText}>
              <h2>
                <Copy>{lead.title}</Copy>
              </h2>
              {lead.summary && (
                <p>
                  <Copy>{lead.summary}</Copy>
                </p>
              )}
              <Link href={href(lead.categorySlug)} className={s.textLink}>
                See all {lead.categorySlug.replaceAll("-", " ")}
              </Link>
            </div>
          </section>
        )}

        <nav aria-label="Browse categories" className={s.index}>
          {categories.map(({ slug, title, description, items }) => (
            <Link key={slug} href={href(slug)} className={s.indexRow}>
              <span className={s.indexTitle}>{title}</span>
              <span className={s.indexText}>
                <Copy>{description}</Copy>
              </span>
              <span className={s.indexCount} aria-label={`${items.length} entries`}>
                {items.length}
              </span>
            </Link>
          ))}
        </nav>

        <section aria-labelledby="selected" className={s.selected}>
          <h2 id="selected" className={s.sectionTitle}>
            Selected
          </h2>
          <div className={s.spread}>
            {rest.map((item) => (
              <Plate key={item.id} item={item} />
            ))}
          </div>
        </section>
      </main>
      <Footer content={content} />
    </div>
  );
}

function Rows({ items }: { items: ReadonlyArray<Item> }) {
  return (
    <ul className={s.rows}>
      {items.map((item) => (
        <li key={item.id} className={s.row}>
          {item.image && <Frame image={item.image} className={s.thumb} label={false} />}
          <h2 className={s.rowTitle}>
            {item.url ? (
              <ExternalLink link={{ label: item.title, url: item.url }} />
            ) : (
              <Copy>{item.title}</Copy>
            )}
          </h2>
          <p className={s.rowText}>{item.summary && <Copy>{item.summary}</Copy>}</p>
          <p className={s.rowDate}>{item.date && <Copy>{item.date}</Copy>}</p>
        </li>
      ))}
    </ul>
  );
}

export function EditorialCategory({ content, category }: CategoryProps) {
  const { categories } = content;
  const position = categories.findIndex(({ slug }) => slug === category.slug);
  const next = categories[(position + 1) % categories.length];
  const asRows = category.layout === "list" || category.layout === "links";
  return (
    <div className={s.root}>
      <Header content={content} current={category.slug} />
      <main>
        <section className={s.categoryHero}>
          <h1 className={s.categoryTitle}>{category.title}</h1>
          <p className={s.headline}>
            <Copy>{category.description}</Copy>
          </p>
        </section>
        {asRows ? (
          <Rows items={category.items} />
        ) : (
          <div className={s.spread}>
            {category.items.map((item) => (
              <Plate key={item.id} item={item} />
            ))}
          </div>
        )}
        {next && next.slug !== category.slug && (
          <Link href={href(next.slug)} className={s.next}>
            <span>Next</span>
            <span className={s.nextTitle}>{next.title}</span>
          </Link>
        )}
      </main>
      <Footer content={content} />
    </div>
  );
}
