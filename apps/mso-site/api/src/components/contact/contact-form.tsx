"use client";

import { type ContactField, type FieldErrorCode, localizeFieldError } from "@mso-site/core/contact";
import { MESSAGE_MAX_LENGTH } from "@mso-site/core/contact/limits";
import { BudgetOptions, contentFor, copyText, type Locale, uiFor } from "@mso-site/core/content";
import Link from "next/link";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import button from "~/components/cta-link.module.css";
import { localizedPath } from "~/lib/i18n";
import { reportMissingTranslation } from "~/lib/missing-translation";
import styles from "./contact-form.module.css";
import { reportWidgetFailure } from "./send-enquiry";
import { Turnstile } from "./turnstile";
import { type Failure, useContactForm } from "./use-contact-form";

const turnstileLanguage = (locale: Locale): string => (locale === "zh" ? "zh-CN" : locale);

const offersDirectContact = (failure: Failure) =>
  failure.status === "unavailable" || failure.status === "network";

export function ContactForm({
  locale,
  service,
  turnstileSiteKey,
  details,
}: {
  locale: Locale;
  /** Chosen on the way here, or empty. */
  service: string;
  turnstileSiteKey?: string | undefined;
  /** Other ways to get in touch, for when the form can't help. */
  details: ReactNode;
}) {
  const ui = uiFor(locale);
  const { company, services, budgetLabels } = contentFor(locale);
  const errorDictionary = useMemo(() => {
    const errors = ui.contact.errors;
    const dict: Partial<Record<FieldErrorCode, string>> = {
      name_required: errors.name_required,
      name_too_long: errors.name_too_long,
      name_plain: errors.name_plain,
      email_required: errors.email_required,
      email_invalid: errors.email_invalid,
      email_too_long: errors.email_too_long,
      company_too_long: errors.company_too_long,
      company_plain: errors.company_plain,
      service_invalid: errors.service_invalid,
      budget_invalid: errors.budget_invalid,
      message_required: errors.message_required,
      message_too_long: errors.message_too_long(MESSAGE_MAX_LENGTH),
      message_plain: errors.message_plain,
      consent_required: errors.consent_required,
    };
    return dict;
  }, [ui]);

  const localize = (codeOrMessage: string) =>
    localizeFieldError(codeOrMessage, errorDictionary, (key) =>
      reportMissingTranslation(locale, `contact.errors.${key}`),
    );

  const { draft, errors, state, ready, start, change, submit, reset } = useContactForm(
    service,
    locale,
  );
  const [token, setToken] = useState<string | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [checkUnavailable, setCheckUnavailable] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const failureBox = useRef<HTMLDivElement>(null);
  const id = useId();
  const failure = state.kind === "editing" && !checkUnavailable ? state.failure : undefined;
  const sending = state.kind === "sending";

  const failureText = (value: Failure): string => {
    switch (value.status) {
      case "rate_limited": {
        const minutes = Math.ceil(value.retryAfterSeconds / 60);
        return ui.contact.failures.rateLimited(minutes);
      }
      case "challenge_failed":
        return ui.contact.failures.challengeFailed;
      case "rejected":
        return ui.contact.failures.rejected;
      case "unavailable":
        return ui.contact.failures.unavailable;
      case "network":
        return ui.contact.failures.network;
      default:
        reportMissingTranslation(locale, `contact.failures.${String((value as Failure).status)}`);
        return ui.contact.failures.unavailable;
    }
  };

  useEffect(() => {
    if (state.kind !== "done") return;
    doneHeading.current?.focus({ preventScroll: true });
    doneHeading.current?.parentElement?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [state.kind]);

  useEffect(() => {
    if (state.kind === "editing" && state.failure !== undefined) failureBox.current?.focus();
  }, [state]);

  if (state.kind === "done") {
    return (
      <div className={styles.done} data-demo={state.demo}>
        {state.demo && <p className={styles.notice}>{ui.contact.done.demoNotice}</p>}
        <h2 ref={doneHeading} tabIndex={-1}>
          {state.demo ? ui.contact.done.demoHeading : ui.contact.done.thanks(draft.name)}
        </h2>
        <p>
          {state.demo ? ui.contact.done.demoLead : ui.contact.done.liveLead}{" "}
          {ui.contact.done.personReads(draft.email)}
        </p>
        <button type="button" className={button.button} onClick={reset}>
          {ui.contact.sendAnother}
        </button>
      </div>
    );
  }

  const errorCount = Object.keys(errors).length;
  const localizedErrors = Object.fromEntries(
    Object.entries(errors).map(([field, message]) => [field, localize(message ?? "")]),
  ) as Partial<Record<ContactField, string>>;

  const control = (name: ContactField, hinted = false) => ({
    id: `${id}-${name}`,
    name,
    "aria-invalid": localizedErrors[name] !== undefined,
    "aria-describedby":
      [hinted && `${id}-${name}-hint`, localizedErrors[name] !== undefined && `${id}-${name}-error`]
        .filter(Boolean)
        .join(" ") || undefined,
  });
  const field = (name: ContactField) => ({
    name,
    id: `${id}-${name}`,
    error: localizedErrors[name],
  });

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
        {ui.contact.formTitle}
      </h2>
      <noscript>
        <div className={styles.failure}>
          <p>{ui.contact.noscript}</p>
          {details}
        </div>
      </noscript>
      <div role="alert" className={styles.summary}>
        {errorCount > 0 &&
          !sending &&
          (errorCount === 1 ? ui.contact.summaryOne : ui.contact.summaryMany(errorCount))}
      </div>

      <Field
        {...field("name")}
        label={ui.contact.fields.name}
        optionalLabel={ui.contact.fields.optional}
      >
        <input
          {...control("name")}
          autoComplete="name"
          required
          value={draft.name}
          onChange={(event) => change({ name: event.target.value })}
        />
      </Field>
      <Field
        {...field("email")}
        label={ui.contact.fields.email}
        optionalLabel={ui.contact.fields.optional}
      >
        <input
          {...control("email")}
          type="email"
          autoComplete="email"
          required
          value={draft.email}
          onChange={(event) => change({ email: event.target.value })}
        />
      </Field>
      <Field
        {...field("company")}
        label={ui.contact.fields.company}
        optional
        optionalLabel={ui.contact.fields.optional}
      >
        <input
          {...control("company")}
          autoComplete="organization"
          value={draft.company}
          onChange={(event) => change({ company: event.target.value })}
        />
      </Field>
      <Field
        {...field("service")}
        label={ui.contact.fields.service}
        optional
        optionalLabel={ui.contact.fields.optional}
      >
        <select
          {...control("service")}
          value={draft.service}
          onChange={(event) => change({ service: event.target.value })}
        >
          <option value="">{ui.contact.fields.serviceDefault}</option>
          {services.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.name}
            </option>
          ))}
        </select>
      </Field>
      <Field
        {...field("budget")}
        label={ui.contact.fields.budget}
        optional
        optionalLabel={ui.contact.fields.optional}
      >
        <select
          {...control("budget")}
          value={draft.budget}
          onChange={(event) => change({ budget: event.target.value })}
        >
          <option value="">{ui.contact.fields.budgetDefault}</option>
          {BudgetOptions.map((option) => (
            <option key={option} value={option}>
              {copyText(budgetLabels[option])}
            </option>
          ))}
        </select>
      </Field>
      <Field
        {...field("message")}
        label={ui.contact.fields.message}
        optionalLabel={ui.contact.fields.optional}
        hint={ui.contact.fields.messageHint(MESSAGE_MAX_LENGTH)}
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
        <label htmlFor={`${id}-website`}>{ui.contact.fields.honeypot}</label>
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
          {ui.contact.fields.consent(company.name)}{" "}
          <Link href={localizedPath(locale, "/privacy")} target="_blank">
            {ui.shell.privacyPolicy}
            <span className="sr-only"> {ui.contact.fields.privacyOpensNewTab}</span>
          </Link>
          .
        </label>
        <FieldError id={`${id}-consent`} error={localizedErrors.consent} />
      </div>

      {turnstileSiteKey !== undefined && ready && (
        <div>
          <Turnstile
            key={attempt}
            siteKey={turnstileSiteKey}
            language={turnstileLanguage(locale)}
            onToken={(next) => {
              setToken(next);
              if (next !== undefined) setCheckUnavailable(false);
            }}
            onUnavailable={() => {
              setCheckUnavailable(true);
              reportWidgetFailure();
            }}
          />
          {checkUnavailable && (
            <div className={styles.failure} role="alert">
              <p>{ui.contact.failures.turnstileUnavailable}</p>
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
          {sending ? ui.contact.sending : ui.contact.send}
        </button>
        <p id={`${id}-progress`} role="status" className="sr-only">
          {sending && ui.contact.sendingStatus}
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
  optionalLabel,
  hint,
  error,
  children,
}: {
  id: string;
  name: ContactField;
  label: string;
  optional?: boolean;
  optionalLabel: string;
  hint?: string;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={styles.field} data-field={name}>
      <label htmlFor={id}>
        {label} {optional && <span>{optionalLabel}</span>}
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
