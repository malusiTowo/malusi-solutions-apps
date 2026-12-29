import { about } from "@mso-site/core/content";
import { Copy } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { pageMetadata } from "~/lib/site";
import styles from "./about.module.css";

export const metadata = pageMetadata({
  path: "/about",
  title: "About",
  description: "Who runs Malusi Solutions, where it is, and who it works with.",
});

export default function AboutPage() {
  return (
    <>
      <PageHead
        title="Who you’d be building with."
        lead="An IT services firm that makes mobile apps, web apps, AI automation and bespoke systems."
      >
        <StartProject placement="about-head" />
      </PageHead>
      <section className={styles.about}>
        <div className={styles.story}>
          <h2>The company</h2>
          <p>
            <Copy value={about.story} hint />
          </p>
        </div>
        <div className={styles.founder}>
          <h2>
            <Copy value={about.founder.name} />
          </h2>
          <p>
            <Copy value={about.founder.role} />
          </p>
          <p>
            <Copy value={about.founder.bio} hint />
          </p>
        </div>
        <dl>
          {about.facts.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <Copy value={value} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <Closing />
    </>
  );
}
