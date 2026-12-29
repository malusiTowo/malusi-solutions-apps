import type { Metadata } from "next";
import { Carousel } from "~/components/carousel";
import { LinerNotes } from "~/components/liner-notes";
import { Picture } from "~/components/picture";
import { Singles } from "~/components/singles";
import { categoryPath } from "~/lib/routes";
import { pageMetadata, site } from "~/lib/site";
import { iconFor } from "~/theme/crate";
import styles from "./page.module.css";

export const metadata: Metadata = pageMetadata({ path: "/", ...site.settings.defaultSeo });

export default function HomePage() {
  const { profile, categories } = site;
  return (
    <>
      <main id="main" tabIndex={-1}>
        <header className={styles.masthead}>
          <h1>{profile.name}</h1>
          <div className={styles.intro}>
            {profile.avatar && (
              <Picture image={profile.avatar} className={styles.portrait} sizes="96px" />
            )}
            <p className={styles.headline} dir="auto">
              {profile.headline}
            </p>
            <p dir="auto">{profile.bio}</p>
          </div>
        </header>
        <Carousel
          label="Categories"
          entries={categories.map((category, index) => ({
            title: category.title,
            description: category.description,
            href: categoryPath(category.slug),
            icon: iconFor(category, index),
          }))}
        />
        <Singles site={site} />
      </main>
      <LinerNotes profile={profile} />
    </>
  );
}
