import { contentFor, findServiceFor, type Project } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Copy } from "~/components/copy";
import { Quilt } from "~/components/toys/quilt";
import type { Locale } from "~/lib/i18n";
import { localizedPath } from "~/lib/i18n";
import { uiFor } from "@mso-site/core/content";
import styles from "./work.module.css";

function ProjectCard({
  project,
  locale,
  heading: Heading,
  across,
  down,
  full = false,
}: {
  project: Project;
  locale: Locale;
  heading: "h2" | "h3";
  across: number;
  down: number;
  full?: boolean;
}) {
  return (
    <article className={styles.project}>
      <Quilt service={project.service} across={across} down={down} />
      <div>
        <Heading>
          <Copy value={project.name} locale={locale} />
        </Heading>
        <p>
          <Copy value={project.client} locale={locale} />
        </p>
        <p className={styles.tag}>{findServiceFor(locale, project.service)?.name}</p>
        {full && (
          <p>
            <Copy value={project.brief} hint locale={locale} />
          </p>
        )}
        {project.outcome !== undefined && (
          <p>
            <Copy value={project.outcome} hint locale={locale} />
          </p>
        )}
      </div>
    </article>
  );
}

const SELECTED = 3;

export function SelectedWork({ locale }: { locale: Locale }) {
  const { projects } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <section className={styles.selected}>
      <h2 className="sr-only">{ui.work.selectedSrOnly}</h2>
      {projects.slice(0, SELECTED).map((project, index) => {
        const patches = index === 0 ? 6 : 4;
        return (
          <ProjectCard
            key={project.id}
            project={project}
            locale={locale}
            heading="h3"
            across={patches}
            down={patches}
          />
        );
      })}
      <Link href={localizedPath(locale, "/work")} className={styles.more}>
        {ui.work.seeFull} <ArrowRight aria-hidden size={26} strokeWidth={2.5} />
      </Link>
    </section>
  );
}

export function AllWork({ locale }: { locale: Locale }) {
  const { projects } = contentFor(locale);
  const ui = uiFor(locale);
  return (
    <section className={styles.all}>
      <h2 className={styles.founderHeading}>{ui.work.founderHeading}</h2>
      {projects.map((project) => (
        <ProjectCard
          key={project.id}
          project={project}
          locale={locale}
          heading="h3"
          across={8}
          down={5}
          full
        />
      ))}
    </section>
  );
}
