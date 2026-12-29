"use client";

import type { ContactField } from "@mso-site/core/contact";
import { MESSAGE_MAX_LENGTH } from "@mso-site/core/contact/limits";
import { BudgetOptions, budgetLabels, company, copyText, services } from "@mso-site/core/content";
import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import button from "~/components/cta-link.module.css";
import { Copy } from "~/components/copy";
import styles from "./contact-form.module.css";
import { reportWidgetFailure } from "./send-enquiry";
import { Turnstile } from "./turnstile";
import { type Failure, useContactForm } from "./use-contact-form";

const failureText = (failure: Failure): string => {
  switch (failure.status) {
    case "rate_limited": {
      const minutes = Math.ceil(failure.retryAfterSeconds / 60);
      return `That’s several enquiries in a short time. Please try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
    }
    case "challenge_failed":
      return "The spam check didn’t go through. Please complete it again, then send.";
    case "rejected":
      return "This page is out of date. Copy your message, reload the page and try again.";
    case "unavailable":
      return "Your enquiry didn’t get through, and that’s our fault. Your answers are still here, so you can try again or reach us directly:";
    case "network":
      return "We couldn’t tell whether your enquiry arrived. Check your connection and send it again. We’ll only count it once. Or reach us directly:";
  }
};

const offersDirectContact = (failure: Failure) =>
  failure.status === "unavailable" || failure.status === "network";

export function ContactForm({
  service,
  turnstileSiteKey,
  details,
}: {
  /** Chosen on the way here, or empty. */
  service: string;
  turnstileSiteKey?: string | undefined;
  /** Other ways to get in touch, for when the form can't help. */
  details: ReactNode;
}) {
  const { draft, errors, state, ready, start, change, submit, reset } = useContactForm(service);
  const [token, setToken] = useState<string | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [checkUnavailable, setCheckUnavailable] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const failureBox = useRef<HTMLDivElement>(null);
  const id = useId();
  // Every failure message suggests sending again, which can't work without the check.
  const failure = state.kind === "editing" && !checkUnavailable ? state.failure : undefined;
  const sending = state.kind === "sending";

  useEffect(() => {
    if (state.kind !== "done") return;
    // The confirmation is much shorter than the form, so the page jumps as it swaps
    // in. A smooth focus scroll gets lost in that jump.
    doneHeading.current?.focus({ preventScroll: true });
    doneHeading.current?.parentElement?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [state.kind]);

  useEffect(() => {
    if (state.kind === "editing" && state.failure !== undefined) failureBox.current?.focus();
  }, [state]);

  if (state.kind === "done") {
    return (
      <div className={styles.done} data-demo={state.demo}>
        {state.demo && <p className={styles.notice}>Demo: nothing was sent or saved.</p>}
        <h2 ref={doneHeading} tabIndex={-1}>
          {state.demo
            ? "This is where your confirmation would be."
            : `Thanks, ${draft.name.trim()}. We have your enquiry.`}
        </h2>
        <p>
          {state.demo ? "Your answers passed every check. On the live site, a" : "A"} person reads
          it and replies to {draft.email.trim()}. We reply within:{" "}
          <Copy value={company.responseTime} />.
        </p>
        <button type="button" className={button.button} onClick={reset}>
          Send another
        </button>
      </div>
    );
  }

  const errorCount = Object.keys(errors).length;
  const control = (name: ContactField, hinted = false) => ({
    id: `${id}-${name}`,
    name,
    "aria-invalid": errors[name] !== undefined,
    "aria-describedby":
      [hinted && `${id}-${name}-hint`, errors[name] !== undefined && `${id}-${name}-error`]
        .filter(Boolean)
        .join(" ") || undefined,
  });
  const field = (name: ContactField) => ({ name, id: `${id}-${name}`, error: errors[name] });

  return (
    <form
      ref={form}
      className={`${styles.form} ph-no-capture`}
      method="post"
      noValidate
      aria-labelledby={`${id}-title`}
      onFocus={start}
      onSubmit={(event) => {
        event.preventDefault();
        void submit(token).then((found) => {
          setAttempt((count) => count + 1);
          const first = [...(form.current?.elements ?? [])].find(
            (element) => (element.getAttribute("name") ?? "") in found,
          );
          if (first instanceof HTMLElement) first.focus();
        });
      }}
    >
      <h2 id={`${id}-title`} className="sr-only">
        Project enquiry
      </h2>
      <noscript>
        <div className={styles.failure}>
          <p>The form needs JavaScript. You can reach us directly instead:</p>
          {details}
        </div>
      </noscript>
      <div role="alert" className={styles.summary}>
        {errorCount > 0 &&
          !sending &&
          `${errorCount} ${errorCount === 1 ? "answer needs" : "answers need"} another look.`}
      </div>

      <Field {...field("name")} label="Name">
        <input
          {...control("name")}
          autoComplete="name"
          required
          value={draft.name}
          onChange={(event) => change({ name: event.target.value })}
        />
      </Field>
      <Field {...field("email")} label="Email">
        <input
          {...control("email")}
          type="email"
          autoComplete="email"
          required
          value={draft.email}
          onChange={(event) => change({ email: event.target.value })}
        />
      </Field>
      <Field {...field("company")} label="Company" optional>
        <input
          {...control("company")}
          autoComplete="organization"
          value={draft.company}
          onChange={(event) => change({ company: event.target.value })}
        />
      </Field>
      <Field {...field("service")} label="What do you need?" optional>
        <select
          {...control("service")}
          value={draft.service}
          onChange={(event) => change({ service: event.target.value })}
        >
          <option value="">Not sure yet</option>
          {services.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.name}
            </option>
          ))}
        </select>
      </Field>
      <Field {...field("budget")} label="Budget" optional>
        <select
          {...control("budget")}
          value={draft.budget}
          onChange={(event) => change({ budget: event.target.value })}
        >
          <option value="">Choose a range</option>
          {BudgetOptions.map((option) => (
            <option key={option} value={option}>
              {copyText(budgetLabels[option])}
            </option>
          ))}
        </select>
      </Field>
      <Field
        {...field("message")}
        label="Your project"
        hint={`What’s slowing you down, and who it affects. Up to ${MESSAGE_MAX_LENGTH.toLocaleString("en")} characters.`}
      >
        <textarea
          {...control("message", true)}
          rows={5}
          required
          value={draft.message}
          onChange={(event) => change({ message: event.target.value })}
        />
      </Field>

      <div className={styles.trap} aria-hidden>
        <label htmlFor={`${id}-website`}>Leave this empty</label>
        <input
          id={`${id}-website`}
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={draft.website}
          onChange={(event) => change({ website: event.target.value })}
        />
      </div>

      <div className={styles.consent}>
        <input
          {...control("consent")}
          type="checkbox"
          required
          checked={draft.consent}
          onChange={(event) => change({ consent: event.target.checked })}
        />
        <label htmlFor={`${id}-consent`}>
          {company.name} may use these details to reply to this enquiry, as described in the{" "}
          <Link href="/privacy" target="_blank">
            privacy policy<span className="sr-only"> (opens in a new tab)</span>
          </Link>
          .
        </label>
        <FieldError id={`${id}-consent`} error={errors.consent} />
      </div>

      {turnstileSiteKey !== undefined && ready && (
        <div>
          <Turnstile
            key={attempt}
            siteKey={turnstileSiteKey}
            onToken={(next) => {
              setToken(next);
              // Turnstile retries by itself, so a failed check can still come good.
              if (next !== undefined) setCheckUnavailable(false);
            }}
            onUnavailable={() => {
              setCheckUnavailable(true);
              reportWidgetFailure();
            }}
          />
          {checkUnavailable && (
            <div className={styles.failure} role="alert">
              <p>
                The spam check isn’t working, so the form can’t be sent. Copy your message, reload
                the page and try again, or reach us directly:
              </p>
              {details}
            </div>
          )}
        </div>
      )}

      {failure !== undefined && (
        <div ref={failureBox} className={styles.failure} role="alert" tabIndex={-1}>
          <p>{failureText(failure)}</p>
          {offersDirectContact(failure) && details}
        </div>
      )}

      <div className={styles.submit}>
        <button
          type="submit"
          className={button.button}
          disabled={!ready || checkUnavailable}
          data-blocked={checkUnavailable}
          aria-disabled={sending}
          aria-describedby={`${id}-progress`}
        >
          {sending ? "Sending…" : "Send enquiry"}
        </button>
        <p id={`${id}-progress`} role="status" className="sr-only">
          {sending && "Sending your enquiry"}
        </p>
      </div>
    </form>
  );
}

function FieldError({ id, error }: { id: string; error: string | undefined }) {
  if (error === undefined) return null;
  return (
    <p id={`${id}-error`} className={styles.error}>
      {error}
    </p>
  );
}

function Field({
  id,
  name,
  label,
  optional = false,
  hint,
  error,
  children,
}: {
  id: string;
  name: ContactField;
  label: string;
  optional?: boolean;
  hint?: string;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={styles.field} data-field={name}>
      <label htmlFor={id}>
        {label} {optional && <span>(optional)</span>}
      </label>
      {hint !== undefined && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {children}
      <FieldError id={id} error={error} />
    </div>
  );
}
