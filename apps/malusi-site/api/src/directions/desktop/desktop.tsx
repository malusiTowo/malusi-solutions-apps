import type { Category } from "@malusi-site/core/content";
import Link from "next/link";
import { Copy } from "~/components/copy";
import { Frame, ratioStyle } from "~/components/frame";
import { SocialLinks } from "~/components/social-links";
import { categoryHref, homeHref } from "../directions";
import type { CategoryProps, HomeProps } from "../views";
import { Browser } from "./browser";
import s from "./desktop.module.css";
import { Pixels, Wallpaper } from "./pixels";
import { type Program, Workspace } from "./workspace";

const href = (slug: string) => categoryHref("desktop", slug);
const iconOf = ({ icon }: Pick<Category, "icon">) => icon ?? "folder";

function MenuBar({ content, current }: HomeProps & { current?: string }) {
  return (
    <header className={s.menu}>
      <Link href={homeHref("desktop")}>{content.profile.name}</Link>
      <nav aria-label="Categories">
        {content.categories.map(({ slug, title }) => (
          <Link key={slug} href={href(slug)} aria-current={slug === current ? "page" : undefined}>
            {title}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function DesktopHome({ content }: HomeProps) {
  const { profile, categories, featured } = content;
  const programs: ReadonlyArray<Program> = [
    {
      id: "about",
      title: "About me",
      icon: "about",
      body: (
        <div className={s.about}>
          {profile.avatar && <Frame image={profile.avatar} className={s.portrait} label={false} />}
          <div>
            <p className={s.headline}>
              <Copy>{profile.headline}</Copy>
            </p>
            <p>
              <Copy>{profile.bio}</Copy>
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "featured",
      title: "Favourites",
      icon: "featured",
      body: (
        <ul className={s.featured}>
          {featured.map((item) => {
            const category = categories.find(({ slug }) => slug === item.categorySlug);
            return (
              <li key={item.id}>
                <Link href={`${href(item.categorySlug)}#${item.id}`}>
                  <Pixels name={iconOf(category ?? {})} />
                  <Copy>{item.title}</Copy>
                </Link>
              </li>
            );
          })}
        </ul>
      ),
    },
    ...categories.map((category): Program => ({
      id: category.slug,
      title: category.title,
      icon: iconOf(category),
      body: (
        <div className={s.folder}>
          <p>
            <Copy>{category.description}</Copy>
          </p>
          <ul>
            {category.items.map((item) => (
              <li key={item.id} style={ratioStyle(item.image)}>
                {item.image && <Frame image={item.image} className={s.shot} label={false} />}
              </li>
            ))}
          </ul>
          <Link href={href(category.slug)} className={s.button}>
            Open {category.title}
          </Link>
        </div>
      ),
    })),
    {
      id: "contact",
      title: "Contact",
      icon: "contact",
      body: <SocialLinks profile={profile} className={s.contact} />,
    },
  ];
  return (
    <div className={s.root}>
      <Wallpaper />
      <MenuBar content={content} />
      <main>
        <h1 className={s.name}>{profile.name}</h1>
        <Workspace programs={programs} open={["contact", "about", "featured"]} />
      </main>
    </div>
  );
}

export function DesktopCategory({ content, category }: CategoryProps) {
  return (
    <div className={s.root}>
      <Wallpaper />
      <MenuBar content={content} current={category.slug} />
      <main className={s.maximised}>
        <section className={s.window} data-top>
          <div className={s.tab}>
            <Link href={homeHref("desktop")} className={s.close} aria-label="Close and go home" />
            <span className={s.tabTitle}>
              <Pixels name={iconOf(category)} />
              {category.title}
            </span>
          </div>
          <div className={s.pane}>
            <div className={s.split}>
              <nav className={s.sidebar} aria-label="Folders">
                {content.categories.map((other) => (
                  <Link
                    key={other.slug}
                    href={href(other.slug)}
                    aria-current={other.slug === category.slug ? "page" : undefined}
                  >
                    <Pixels name={iconOf(other)} />
                    {other.title}
                  </Link>
                ))}
              </nav>
              <div className={s.contents}>
                <header className={s.heading}>
                  <h1>{category.title}</h1>
                  <p>
                    <Copy>{category.description}</Copy>
                  </p>
                </header>
                <Browser key={category.slug} items={category.items} layout={category.layout} />
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className={s.taskbar}>
        <SocialLinks profile={content.profile} />
      </footer>
    </div>
  );
}
