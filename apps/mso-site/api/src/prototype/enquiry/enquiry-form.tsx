"use client";

import {
  type EnquiryDraft,
  type EnquiryErrors,
  type EnquiryField,
  emptyEnquiry,
  MESSAGE_MAX_LENGTH,
  validateEnquiry,
} from "@mso-site/core/enquiry";
import { company, findService, placeholder, services } from "@mso-site/core/content";
import { Effect, Either } from "effect";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { DirectionSlug } from "../directions";
import { Placeholder } from "../placeholder";
import { takeDraftMessage } from "./draft-message";
import styles from "./enquiry-form.module.css";

const budgets = [
  { value: "unsure", label: "Not sure yet" },
  { value: "range-1", label: "[Budget range 1 — to be supplied]" },
  { value: "range-2", label: "[Budget range 2 — to be supplied]" },
  { value: "range-3", label: "[Budget range 3 — to be supplied]" },
];

const errorsIn = (draft: EnquiryDraft): EnquiryErrors =>
  Either.match(Effect.runSync(Effect.either(validateEnquiry(draft))), {
    onLeft: ({ errors }) => errors,
    onRight: () => ({}),
  });

/** Preview only: it validates in the browser and goes no further. */
export function EnquiryForm({
  direction,
  service = "",
}: {
  direction: DirectionSlug;
  service?: string | undefined;
}) {
  const [draft, setDraft] = useState<EnquiryDraft>({ ...emptyEnquiry, service });
  const [errors, setErrors] = useState<EnquiryErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [done, setDone] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const message = takeDraftMessage();
    if (message !== "") setDraft((current) => ({ ...current, message }));
  }, []);

  useEffect(() => {
    if (!done) return;
    // The confirmation is much shorter than the form, so the page jumps as it
    // swaps in. A smooth focus scroll gets lost in that jump.
    doneHeading.current?.focus({ preventScroll: true });
    doneHeading.current?.parentElement?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [done]);

  const change = (patch: Partial<EnquiryDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (attempted) setErrors(errorsIn(next));
  };

  if (done) {
    const chosen = findService(draft.service);
    return (
      <div className={styles.done} data-variant={direction} data-section="Contact confirmation">
        <p className={styles.notice}>Prototype: nothing was sent or saved.</p>
        <h2 ref={doneHeading} tabIndex={-1}>
          Thanks, {draft.name.trim()}. Your enquiry is ready.
        </h2>
        <p>
          On the finished site, this message confirms that the enquiry arrived. It can also say when
          to expect a reply: <Placeholder value={placeholder("Response time")} />.
        </p>
        <dl>
          <div>
            <dt>Reply to</dt>
            <dd>{draft.email.trim()}</dd>
          </div>
          <div>
            <dt>Service</dt>
            <dd>{chosen?.name ?? "Not chosen"}</dd>
          </div>
          <div>
            <dt>Message</dt>
            <dd>{draft.message.trim()}</dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={() => {
            setDraft({ ...emptyEnquiry, service });
            setErrors({});
            setAttempted(false);
            setDone(false);
          }}
        >
          Fill in the form again
        </button>
      </div>
    );
  }

  const errorCount = Object.keys(errors).length;
  const control = (name: EnquiryField, hint = false) => ({
    id: `enquiry-${name}`,
    name,
    "aria-invalid": errors[name] !== undefined,
    "aria-describedby":
      [hint && `enquiry-${name}-hint`, errors[name] !== undefined && `enquiry-${name}-error`]
        .filter(Boolean)
        .join(" ") || undefined,
  });

  return (
    <form
      ref={form}
      className={styles.form}
      data-variant={direction}
      data-section="Contact form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const found = errorsIn(draft);
        setAttempted(true);
        setErrors(found);
        if (Object.keys(found).length === 0) return setDone(true);
        const first = [...(form.current?.elements ?? [])].find(
          (element) => (element.getAttribute("name") ?? "") in found,
        );
        if (first instanceof HTMLElement) first.focus();
      }}
    >
      <p className={styles.notice}>Prototype form. It checks your answers but sends nothing.</p>
      <div role="alert" className={styles.summary}>
        {errorCount > 0 &&
          `${errorCount} ${errorCount === 1 ? "answer needs" : "answers need"} another look.`}
      </div>

      <Field name="name" label="Name" error={errors.name}>
        <input
          {...control("name")}
          autoComplete="name"
          required
          value={draft.name}
          onChange={(event) => change({ name: event.target.value })}
        />
      </Field>
      <Field name="email" label="Email" error={errors.email}>
        <input
          {...control("email")}
          type="email"
          autoComplete="email"
          required
          value={draft.email}
          onChange={(event) => change({ email: event.target.value })}
        />
      </Field>
      <Field name="company" label="Company" optional error={errors.company}>
        <input
          {...control("company")}
          autoComplete="organization"
          value={draft.company}
          onChange={(event) => change({ company: event.target.value })}
        />
      </Field>
      <Field name="service" label="What do you need?" optional error={errors.service}>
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
      <Field name="budget" label="Budget" optional error={errors.budget}>
        <select
          {...control("budget")}
          value={draft.budget}
          onChange={(event) => change({ budget: event.target.value })}
        >
          <option value="">Choose a range</option>
          {budgets.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </Field>
      <Field
        name="message"
        label="Your project"
        error={errors.message}
        hint={`What's slowing you down, and who it affects. Up to ${MESSAGE_MAX_LENGTH.toLocaleString("en")} characters.`}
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
        <label htmlFor="enquiry-website">Leave this empty</label>
        <input
          id="enquiry-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={draft.website}
          onChange={(event) => change({ website: event.target.value })}
        />
      </div>

      <div className={styles.consent} data-invalid={errors.consent !== undefined}>
        <input
          {...control("consent")}
          type="checkbox"
          required
          checked={draft.consent}
          onChange={(event) => change({ consent: event.target.checked })}
        />
        <label htmlFor="enquiry-consent">
          {company.name} may use these details to reply to this enquiry.{" "}
          <Placeholder value={company.privacyPolicy} />
        </label>
        <FieldError name="consent" error={errors.consent} />
      </div>

      <div className={styles.submit}>
        <button type="submit">Send enquiry</button>
      </div>
    </form>
  );
}

function FieldError({ name, error }: { name: EnquiryField; error: string | undefined }) {
  if (error === undefined) return null;
  return (
    <p id={`enquiry-${name}-error`} className={styles.error}>
      {error}
    </p>
  );
}

function Field({
  name,
  label,
  optional = false,
  hint,
  error,
  children,
}: {
  name: EnquiryField;
  label: string;
  optional?: boolean;
  hint?: string;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={styles.field} data-field={name} data-invalid={error !== undefined}>
      <label htmlFor={`enquiry-${name}`}>
        {label} {optional && <span>(optional)</span>}
      </label>
      <div>
        {hint !== undefined && (
          <p id={`enquiry-${name}-hint`} className={styles.hint}>
            {hint}
          </p>
        )}
        {children}
        <FieldError name={name} error={error} />
      </div>
    </div>
  );
}
