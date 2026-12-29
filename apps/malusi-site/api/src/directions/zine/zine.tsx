import type { Item } from "@malusi-site/core/content";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { ItemTitle } from "~/components/item-title";
import { SocialLinks } from "~/components/social-links";
import { toRows } from "~/lib/rows";
import { round, seeded } from "~/lib/seeded";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import { Press } from "./press";
import { Ball, Doodle, Fill, Screens, Scribble, torn } from "./print";
import s from "./zine.module.css";

const href = (slug: string) => categoryHref("zine", slug);

/** Stuck down by hand: a small tilt and a nudge, never the same twice running. */
const stuck = (index: number) => {
  const random = seeded(index + 61);
  const lean = index % 2 ? 1 : -1;
  return {
    "--tilt": `${round(lean * (0.8 + random() * 2.4))}deg`,
    "--nudge": `${Math.round((random() - 0.5) * 40)}px`,
  } as CSSProperties;
};

/** Text printed once in each ink, slightly out of register. */
function TwoInk({ children }: { children: string }) {
  return (
    <span className={s.twoInk}>
      <span className={`${s.under} ${s.plate}`} aria-hidden>
        {children}
      </span>
      <span className={s.over}>{children}</span>
    </span>
  );
}

function Foot({ content }: HomeProps) {
  return (
    <footer className={s.foot}>
      <p>{content.profile.name}</p>
      <SocialLinks profile={content.profile} />
    </footer>
  );
}

export function ZineHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  return (
    <Press>
      <Screens />
      <main>
        <section className={s.cover}>
          <Ball ink="pink" className={`${s.sun} ${s.plate}`} />
          <Ball ink="blue" className={s.moon} />
          <h1 aria-label={profile.name}>
            {profile.name.split(" ").map((word) => (
              <TwoInk key={word}>{word}</TwoInk>
            ))}
          </h1>
          <nav aria-label="Categories" className={s.scraps}>
            {categories.map(({ slug, title, icon }, index) => (
              <Link key={slug} href={href(slug)} className={s.scrap} style={stuck(index)}>
                <span className={s.paper} style={{ clipPath: torn(index) }}>
                  <Doodle icon={icon} />
                  <span className={s.scrapTitle}>{title}</span>
                </span>
                <span className={s.tape} aria-hidden />
              </Link>
            ))}
          </nav>
        </section>
        <section className={s.spread}>
          <div className={s.words}>
            <p className={s.headline}>
              <Copy>{profile.headline}</Copy>
            </p>
            <p>
              <Copy>{profile.bio}</Copy>
            </p>
          </div>
          <ul aria-label="Featured">
            {featured.map((item, index) => (
              <li key={item.id}>
                <Link href={`${href(item.categorySlug)}#${item.id}`}>
                  <Copy>{item.title}</Copy>
                  <Scribble seed={index} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Foot content={content} />
    </Press>
  );
}

function Cutting({ item, index }: { item: Item; index: number }) {
  return (
    <li id={item.id} style={{ ...ratioStyle(item.image), ...stuck(index + 9) }}>
      <div className={s.cutting}>
        {item.image && (
          <Frame image={item.image} className={s.picture} label={false}>
            {item.image.kind === "placeholder" && <Fill index={index} />}
          </Frame>
        )}
        <span className={s.tape} aria-hidden />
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
  );
}

export function ZineCategory({ content, category }: CategoryProps) {
  const listed = category.layout === "list" || category.layout === "links";
  return (
    <Press>
      <Screens />
      <header className={s.top}>
        <Link href={homeHref("zine")}>{content.profile.name}</Link>
        <nav aria-label="Categories">
          {content.categories.map(({ slug, title }, index) => (
            <Link
              key={slug}
              href={href(slug)}
              aria-current={slug === category.slug ? "page" : undefined}
            >
              {title}
              {slug === category.slug && <Scribble seed={index + 20} />}
            </Link>
          ))}
        </nav>
      </header>
      <main>
        <section className={s.opener}>
          <Ball ink="pink" className={`${s.openerSun} ${s.plate}`} />
          <h1 aria-label={category.title}>
            <TwoInk>{category.title}</TwoInk>
          </h1>
          <p>
            <Copy>{category.description}</Copy>
          </p>
        </section>
        {listed ? (
          <ol className={s.list}>
            {category.items.map((item, index) => (
              <li key={item.id} id={item.id} style={stuck(index + 30)}>
                {item.image && (
                  <Frame image={item.image} className={s.thumb} label={false}>
                    {item.image.kind === "placeholder" && <Fill index={index} />}
                  </Frame>
                )}
                <div>
                  <h2>
                    <ItemTitle item={item} />
                  </h2>
                  {item.summary && (
                    <p>
                      <Copy>{item.summary}</Copy>
                    </p>
                  )}
                  <Scribble seed={index + 40} />
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className={s.board}>
            {toRows(category.items, 3.4).map((row, at) => (
              <ul key={row[0]?.id}>
                {row.map((item, index) => (
                  <Cutting key={item.id} item={item} index={at * 3 + index} />
                ))}
              </ul>
            ))}
          </div>
        )}
      </main>
      <Foot content={content} />
    </Press>
  );
}
