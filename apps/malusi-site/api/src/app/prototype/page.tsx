import type { Metadata } from "next";
import Link from "next/link";
import { directionInfo, directions, homeHref } from "~/directions/directions";
import { directionFonts } from "~/directions/fonts";
import { getContent } from "~/lib/content";
import s from "./index.module.css";

export const metadata: Metadata = { title: "Prototype directions" };

export default function PrototypeIndex() {
  const { profile } = getContent();
  return (
    <main className={s.main}>
      <h1 className={s.title}>Three directions, same content</h1>
      <ul className={s.list}>
        {directions.map((direction) => (
          <li key={direction} data-direction={direction} className={directionFonts[direction]}>
            <Link href={homeHref(direction)} className={s.card} data-look={direction}>
              <span className={s.sample} aria-hidden>
                {profile.name}
              </span>
              <span className={s.name}>{directionInfo[direction].name}</span>
              <span className={s.summary}>{directionInfo[direction].summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
