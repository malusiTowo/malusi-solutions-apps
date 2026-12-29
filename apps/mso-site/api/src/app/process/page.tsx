import { processSteps } from "@mso-site/core/content";
import { DraftNote } from "~/components/copy";
import { StartProject } from "~/components/cta-link";
import { Closing } from "~/components/sections/closing";
import { PageHead } from "~/components/sections/page-head";
import { pageMetadata } from "~/lib/site";
import styles from "./process.module.css";

export const metadata = pageMetadata({
  path: "/process",
  title: "Process",
  description: "Five steps from the first conversation to a system people rely on.",
});

export default function ProcessPage() {
  return (
    <>
      <PageHead
        tone="pink"
        title="How we play it, step by step."
        lead="Five steps. Each one ends with something you can hold us to."
      >
        <StartProject placement="process-head" />
        <DraftNote of="process" />
      </PageHead>
      <ol className={styles.steps}>
        {processSteps.map((step) => (
          <li key={step.name}>
            <h2>{step.name}</h2>
            <div>
              <p>
                <strong>{step.summary}</strong>
              </p>
              <p>{step.detail}</p>
              <p className={styles.result}>
                <span>You end up with</span> {step.result}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <Closing />
    </>
  );
}
