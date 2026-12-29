"use client";

import { findService, type ServiceSlug, services } from "@mso-site/core/content";
import { MESSAGE_MAX_LENGTH } from "@mso-site/core/enquiry";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { paths } from "~/prototype/directions";
import { keepDraftMessage } from "~/prototype/enquiry/draft-message";
import styles from "./horizon.module.css";

/** The first line of the enquiry, written before anyone has to open a form. */
export function Composer() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [service, setService] = useState<ServiceSlug | undefined>();
  return (
    <form
      className={styles.composer}
      data-section="Hero: message box"
      onSubmit={(event) => {
        event.preventDefault();
        if (message.trim() !== "") keepDraftMessage(message.trim());
        router.push(paths("horizon").contact(service));
      }}
    >
      <label htmlFor="horizon-message">What takes up too much of your day?</label>
      <textarea
        id="horizon-message"
        rows={2}
        maxLength={MESSAGE_MAX_LENGTH}
        placeholder="We retype every order into two systems…"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
      <div>
        <fieldset>
          <legend className="sr-only">What do you need? (optional)</legend>
          {services.map((item) => (
            <label key={item.slug}>
              <input
                type="checkbox"
                checked={service === item.slug}
                onChange={(event) =>
                  setService(event.target.checked ? findService(item.slug)?.slug : undefined)
                }
              />
              {item.name}
            </label>
          ))}
        </fieldset>
        <button type="submit">
          Start a project <ArrowRight aria-hidden size={20} />
        </button>
      </div>
    </form>
  );
}
