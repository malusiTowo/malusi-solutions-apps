import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Copy } from "~/components/copy";
import { Frame } from "~/components/frame";
import { ExternalLink } from "~/components/external-link";
import { ItemTitle } from "~/components/item-title";
import { ratioOf } from "~/lib/ratio";
import { toRows } from "~/lib/rows";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import { Patch, Patches, Quilt, Reshuffle } from "./patches";
import { CLOTHS, fitRow, leftover, letterSpan } from "./patchwork";
import s from "./quilt.module.css";

const href = (slug: string) => categoryHref("quilt", slug);

/** `data-cloth` sets a tile's ground together with the ink that reads on it. */
const cloth = (index: number) => (index % CLOTHS) + 1;

/** A word with one letter to a tile; patches finish the row. */
function Word({ children, at }: { children: string; at: number }) {
  const letters = [...children];
  const span = letterSpan(children);
  return (
    <>
      {letters.map((letter, index) => (
        <span
          key={index}
          className={s.letter}
          data-cloth={cloth(at + index * 3)}
          data-span={span}
          aria-hidden
        >
          {letter}
        </span>
      ))}
      <span className={s.filler} data-span={span}>
        <Patches from={at * 31} count={leftover(letters.length, span) * span} />
      </span>
      {/* The narrow grid is six wide, so a word finishes its row somewhere else. */}
      <span className={s.narrowFiller}>
        <Patches from={at * 31 + 9} count={leftover(letters.length, 1, 6)} />
      </span>
    </>
  );
}

function Foot({ content }: HomeProps) {
  return (
    <footer className={s.grid}>
      {content.profile.socialLinks.map((link, index) => (
        <div key={link.label} className={s.social} data-cloth={cloth(index * 2 + 4)}>
          <ExternalLink link={link} />
        </div>
      ))}
    </footer>
  );
}

export function QuiltHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  return (
    <Quilt>
      <div className={s.root}>
        <main>
          <h1 className={s.grid} aria-label={profile.name}>
            {profile.name.split(" ").map((word, index) => (
              <Word key={word} at={index * 4 + 1}>
                {word}
              </Word>
            ))}
          </h1>
          <nav aria-label="Categories" className={s.grid}>
            {categories.map(({ slug, title }, index) => (
              <Link key={slug} href={href(slug)} className={s.door} data-cloth={cloth(index + 1)}>
                <Patch place={index * 17 + 5} />
                <Patch place={index * 17 + 6} />
                <span>{title}</span>
              </Link>
            ))}
            <Reshuffle />
          </nav>
          <section className={s.grid}>
            <div className={s.about} data-cloth={5}>
              <p className={s.headline}>
                <Copy>{profile.headline}</Copy>
              </p>
              <p>
                <Copy>{profile.bio}</Copy>
              </p>
            </div>
            <span className={s.block}>
              <Patches from={300} count={8} />
            </span>
          </section>
          <ul className={s.grid} aria-label="Featured">
            {featured.map((item, index) => (
              <li key={item.id} className={s.featured} data-cloth={cloth(index * 2)}>
                <Link href={`${href(item.categorySlug)}#${item.id}`}>
                  <Patch place={400 + index} />
                  <span>
                    <Copy>{item.title}</Copy>
                  </span>
                </Link>
              </li>
            ))}
            <li className={s.block} aria-hidden>
              <Patches from={500} count={8} />
            </li>
          </ul>
        </main>
        <Foot content={content} />
      </div>
    </Quilt>
  );
}

function Pictures({ items, at }: { items: ReadonlyArray<Item>; at: number }) {
  const { height, widths } = fitRow(items.map(({ image }) => (image ? ratioOf(image) : 1)));
  return (
    <>
      <ul className={s.pictures}>
        {items.map((item, index) => (
          <li
            key={item.id}
            id={item.id}
            style={{ "--wide": widths[index], "--tall": height } as CSSProperties}
          >
            {item.image && (
              <Frame image={item.image} className={s.picture} label={false}>
                {item.image.kind === "placeholder" && <Patch place={at * 41 + index} quiet />}
              </Frame>
            )}
            <div className={s.caption} data-cloth={cloth(at + index * 2)}>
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
      <div className={s.grid}>
        <span className={s.strip}>
          <Patches from={at * 53 + 700} count={12} />
        </span>
      </div>
    </>
  );
}

export function QuiltCategory({ content, category }: CategoryProps) {
  const listed = category.layout === "list" || category.layout === "links";
  return (
    <Quilt>
      <div className={s.root}>
        <header className={s.bar}>
          <Link href={homeHref("quilt")}>{content.profile.name}</Link>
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
          <h1 className={s.grid} aria-label={category.title}>
            {category.title.split(" ").map((word, index) => (
              <Word key={word} at={index * 5 + 2}>
                {word}
              </Word>
            ))}
          </h1>
          <div className={s.grid}>
            <p className={s.intro} data-cloth={5}>
              <Copy>{category.description}</Copy>
            </p>
            <Reshuffle />
            <span className={s.introPatches}>
              <Patches from={610} count={4} />
            </span>
          </div>
          {listed ? (
            <ul>
              {category.items.map((item, index) => (
                <li key={item.id} id={item.id} className={s.row} data-cloth={cloth(index * 2 + 3)}>
                  <Patch place={index * 13 + 800} />
                  <div>
                    <h2>
                      <ItemTitle item={item} />
                    </h2>
                    {item.summary && (
                      <p>
                        <Copy>{item.summary}</Copy>
                      </p>
                    )}
                  </div>
                  <span className={s.rowPatches}>
                    <Patches from={index * 29 + 900} count={3} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            toRows(category.items, 3.4).map((row, at) => (
              <Pictures key={row[0]?.id} items={row} at={at} />
            ))
          )}
        </main>
        <Foot content={content} />
      </div>
    </Quilt>
  );
}
