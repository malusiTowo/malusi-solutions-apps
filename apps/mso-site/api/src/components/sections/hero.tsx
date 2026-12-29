import { uiFor } from "@mso-site/core/content";
import { Actions } from "~/components/cta-link";
import { ToyPit } from "~/components/toys/toy-pit";
import type { Locale } from "~/lib/i18n";
import { localizedPath } from "~/lib/i18n";
import styles from "./hero.module.css";

export function Hero({ locale }: { locale: Locale }) {
  const ui = uiFor(locale);
  return (
    <section className={styles.hero} data-cta-zone>
      <div className={styles.pitch}>
        <h1>{ui.hero.headline}</h1>
        <div>
          <p className={styles.lead}>{ui.hero.lead}</p>
          <Actions
            locale={locale}
            placement="hero"
            secondary={{ href: localizedPath(locale, "/process"), label: ui.cta.seeHowWeWork }}
          />
        </div>
      </div>
      <ToyPit className={styles.pit} />
    </section>
  );
}
