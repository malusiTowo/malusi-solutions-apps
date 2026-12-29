import { type CategoryLayout, findCategory, type Item } from "@malusi-site/core/content";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ComponentType } from "react";
import { Gatefold } from "~/components/gatefold";
import { LinerNotes } from "~/components/liner-notes";
import { Rack } from "~/components/rack";
import { Spines } from "~/components/spines";
import { TrackList } from "~/components/track-list";
import { categoryPath } from "~/lib/routes";
import { pageMetadata, site } from "~/lib/site";
import { iconFor, sleeveStyle } from "~/theme/crate";
import styles from "./page.module.css";

type Props = { params: Promise<{ category: string }> };

const layouts: Readonly<Record<CategoryLayout, ComponentType<{ items: ReadonlyArray<Item> }>>> = {
  grid: Rack,
  gallery: Rack,
  list: TrackList,
  links: TrackList,
};

/** The content decides which pages exist. Any other address is a 404. */
export const dynamicParams = false;

export const generateStaticParams = () => site.categories.map(({ slug }) => ({ category: slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = findCategory(site, (await params).category);
  if (category === undefined) return {};
  const { title, description } = category.seo ?? category;
  return { title, ...pageMetadata({ path: categoryPath(category.slug), title, description }) };
}

export default async function CategoryPage({ params }: Props) {
  const category = findCategory(site, (await params).category);
  if (category === undefined) notFound();
  const icon = iconFor(category, site.categories.indexOf(category));
  const Layout = layouts[category.layout];
  return (
    <>
      <main id="main" tabIndex={-1} style={sleeveStyle(icon)}>
        <Gatefold owner={site.profile.name} title={category.title} icon={icon}>
          <p dir="auto">{category.description}</p>
        </Gatefold>
        {category.items.length > 0 ? (
          <Layout items={category.items} />
        ) : (
          <p className={styles.empty}>Nothing in this sleeve yet.</p>
        )}
      </main>
      <Spines site={site} except={category.slug} />
      <LinerNotes profile={site.profile} />
    </>
  );
}
