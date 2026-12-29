import type { Metadata } from "next";
import Link from "next/link";
import {
  categoryHref,
  directionInfo,
  directions,
  homeHref,
  numberOf,
} from "~/directions/directions";
import { directionFonts } from "~/directions/fonts";
import { getContent } from "~/lib/content";
import s from "./index.module.css";

export const metadata: Metadata = { title: "Prototype directions" };

export default function PrototypeIndex() {
  const { profile, categories } = getContent();
  const photography = categories.find(({ slug }) => slug === "photography") ?? categories[0];
  return (
    <main className={s.main}>
      <h1 className={s.title}>{directions.length} directions, same content</h1>
      <p className={s.intro}>
        Open any one, then use the bar at the top to step through the rest. Switching keeps you on
        the same page.
      </p>
      <ol className={s.list}>
        {directions.map((direction) => {
          const { name, summary } = directionInfo[direction];
          return (
            <li
              key={direction}
              data-direction={direction}
              data-look={direction}
              className={`${s.card} ${directionFonts[direction]}`}
            >
              <span className={s.sample} aria-hidden>
                {profile.name}
              </span>
              <span className={s.swatches} aria-hidden>
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              <h2>
                <Link href={homeHref(direction)} className={s.open}>
                  {numberOf(direction)}. {name}
                </Link>
              </h2>
              <p>{summary}</p>
              {photography && (
                <Link href={categoryHref(direction, photography.slug)} className={s.also}>
                  {photography.title} page
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
