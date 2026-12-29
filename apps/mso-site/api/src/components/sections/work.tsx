import { findService, type Project, projects } from "@mso-site/core/content";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Copy } from "~/components/copy";
import { Quilt } from "~/components/toys/quilt";
import styles from "./work.module.css";

function ProjectCard({
  project,
  heading: Heading,
  across,
  down,
  full = false,
}: {
  project: Project;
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
          <Copy value={project.name} />
        </Heading>
        <p>
          <Copy value={project.client} />
        </p>
        <p className={styles.tag}>{findService(project.service)?.name}</p>
        {full && (
          <p>
            <Copy value={project.brief} hint />
          </p>
        )}
        <p>
          <Copy value={project.outcome} hint />
        </p>
      </div>
    </article>
  );
}

const SELECTED = 3;

export function SelectedWork() {
  return (
    <section className={styles.selected}>
      <h2 className="sr-only">Selected work</h2>
      {projects.slice(0, SELECTED).map((project, index) => {
        const patches = index === 0 ? 6 : 4;
        return (
          <ProjectCard
            key={project.id}
            project={project}
            heading="h3"
            across={patches}
            down={patches}
          />
        );
      })}
      <Link href="/work" className={styles.more}>
        See the work in full <ArrowRight aria-hidden size={26} strokeWidth={2.5} />
      </Link>
    </section>
  );
}

export function AllWork() {
  return (
    <section className={styles.all}>
      {projects.map((project) => (
        <ProjectCard key={project.id} project={project} heading="h2" across={8} down={5} full />
      ))}
    </section>
  );
}
