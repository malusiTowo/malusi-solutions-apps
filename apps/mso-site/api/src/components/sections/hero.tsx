import { Actions } from "~/components/cta-link";
import { ToyPit } from "~/components/toys/toy-pit";
import styles from "./hero.module.css";

export function Hero() {
  return (
    <section className={styles.hero} data-cta-zone>
      <div className={styles.pitch}>
        <h1>Let’s build the thing your work is missing.</h1>
        <div>
          <p className={styles.lead}>
            Mobile apps, web apps, AI automation and bespoke systems, made to fit the way you
            already do things.
          </p>
          <Actions placement="hero" secondary={{ href: "/process", label: "See how we work" }} />
        </div>
      </div>
      <ToyPit className={styles.pit} />
    </section>
  );
}
