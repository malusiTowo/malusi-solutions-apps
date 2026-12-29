import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { SocialLinks } from "~/components/social-links";
import { toRows } from "~/lib/rows";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import s from "./postage.module.css";
import { issue, Plates, Postmark, Rosette, Stamp, StampArt } from "./stamp";

const href = (slug: string) => categoryHref("postage", slug);

function Foot({ content }: HomeProps) {
  return (
    <footer className={s.foot}>
      <p>{content.profile.name}</p>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

export function PostageHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  return (
    <div className={s.root}>
      <Plates />
      <main>
        <section className={s.envelope}>
          <div className={s.face}>
            <nav aria-label="Categories" className={s.stamps}>
              {categories.map(({ slug, title, icon, items }, index) => (
                <Link key={slug} href={href(slug)} style={issue(index)}>
                  <Stamp>
                    <StampArt index={index} icon={icon} value={items.length} name={title} />
                  </Stamp>
                  <span className="sr-only">{title}</span>
                </Link>
              ))}
              <Postmark className={s.cancel}>{profile.name}</Postmark>
            </nav>
            <div className={s.address}>
              <h1>{profile.name}</h1>
              <p className={s.headline}>
                <Copy>{profile.headline}</Copy>
              </p>
              <p>
                <Copy>{profile.bio}</Copy>
              </p>
            </div>
          </div>
        </section>
        <section className={s.album} aria-labelledby="album">
          <h2 id="album">From the album</h2>
          <ul>
            {featured.map((item, at) => {
              const position = categories.findIndex(({ slug }) => slug === item.categorySlug);
              return (
                <li key={item.id} style={issue(position)}>
                  <Link href={`${href(item.categorySlug)}#${item.id}`}>
                    <Stamp>
                      {item.image?.kind === "asset" ? (
                        <Frame image={item.image} className={s.picture} />
                      ) : (
                        <StampArt
                          index={position}
                          plate={position + at + 1}
                          icon={categories[position]?.icon}
                          value={at + 1}
                          name={categories[position]?.title ?? ""}
                        />
                      )}
                    </Stamp>
                    <span>
                      <Copy>{item.title}</Copy>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
      <Foot content={content} />
    </div>
  );
}

function Plate({ index }: { index: number }) {
  return (
    <svg
      viewBox="-150 -150 300 300"
      preserveAspectRatio="xMidYMid slice"
      className={s.plate}
      aria-hidden
    >
      <Rosette index={index} radius={225} />
      <Rosette index={index + 2} radius={104} />
    </svg>
  );
}

function Specimen({ item, index }: { item: Item; index: number }) {
  return (
    <li id={item.id} style={{ ...ratioStyle(item.image), ...issue(index) }}>
      <Stamp className={s.large}>
        {item.image && (
          <Frame image={item.image} className={s.picture} label={false}>
            {item.image.kind === "placeholder" && <Plate index={index} />}
          </Frame>
        )}
        <div className={s.legend}>
          <h2>
            <ItemTitle item={item} />
          </h2>
          {item.summary && (
            <span>
              <Copy>{item.summary}</Copy>
            </span>
          )}
        </div>
      </Stamp>
    </li>
  );
}

export function PostageCategory({ content, category }: CategoryProps) {
  const { categories, profile } = content;
  const position = categories.findIndex(({ slug }) => slug === category.slug);
  const listed = category.layout === "list" || category.layout === "links";
  return (
    <div className={s.root}>
      <Plates />
      <header className={s.top}>
        <Link href={homeHref("postage")}>{profile.name}</Link>
        <nav aria-label="Categories">
          {categories.map(({ slug, title }) => (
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
        <section className={s.cover} style={issue(position)}>
          <div>
            <h1>{category.title}</h1>
            <p>
              <Copy>{category.description}</Copy>
            </p>
          </div>
          <div className={s.hero}>
            <Stamp>
              <StampArt
                index={position}
                icon={category.icon}
                value={category.items.length}
                name={category.title}
              />
            </Stamp>
            <Postmark className={s.cancel}>{profile.name}</Postmark>
          </div>
        </section>
        {listed ? (
          <ol className={s.ledger}>
            {category.items.map((item, index) => (
              <li key={item.id} id={item.id} style={issue(index)}>
                {item.image && (
                  <Stamp className={s.small}>
                    <Frame image={item.image} className={s.picture} label={false}>
                      {item.image.kind === "placeholder" && <Plate index={index} />}
                    </Frame>
                  </Stamp>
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
          </ol>
        ) : (
          <div className={s.sheet}>
            {toRows(category.items, 3.4).map((row, at) => (
              <ul key={row[0]?.id}>
                {row.map((item, index) => (
                  <Specimen key={item.id} item={item} index={at * 3 + index} />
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
