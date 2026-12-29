import type { ContactField, FieldErrors } from "@mso-site/core/contact";
import { MIN_FILL_MS } from "@mso-site/core/contact/limits";
import type { Locale } from "@mso-site/core/content";
import { useEffect, useRef, useState } from "react";
import { analytics } from "~/lib/analytics";
import { loadRules, type SendResult, sendEnquiry } from "./send-enquiry";

/** What is in the form right now, before any rule has looked at it. */
type Draft = Readonly<Record<Exclude<ContactField, "consent"> | "website", string>> & {
  readonly consent: boolean;
};

export type Failure = Exclude<SendResult, { status: "accepted" | "demo" | "invalid" }>;

type FormState =
  | { readonly kind: "editing"; readonly failure?: Failure }
  | { readonly kind: "sending" }
  | { readonly kind: "done"; readonly demo: boolean };

const emptyDraft: Draft = {
  name: "",
  email: "",
  company: "",
  service: "",
  budget: "",
  message: "",
  consent: false,
  website: "",
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const check = async ({ website: _, ...fields }: Draft) => (await loadRules()).decodeFields(fields);

/** The form's behaviour, apart from how it looks. */
export const useContactForm = (service: string, locale: Locale) => {
  const [draft, setDraft] = useState<Draft>({ ...emptyDraft, service });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [state, setState] = useState<FormState>({ kind: "editing" });
  const [ready, setReady] = useState(false);
  const openedAt = useRef(0);
  const started = useRef(false);
  const attempted = useRef(false);
  /** Kept until an answer changes, so sending the same answers again can't store them twice. */
  const submissionId = useRef<string | undefined>(undefined);

  useEffect(() => {
    openedAt.current = performance.now();
    setReady(true);
  }, []);

  const start = () => {
    if (started.current) return;
    started.current = true;
    analytics().capture("contact_form_started", { locale });
    // Submitting tries again, and says so if it still fails.
    loadRules().catch(() => {});
  };

  const change = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    submissionId.current = undefined;
    setDraft(next);
    if (attempted.current) {
      check(next).then(
        (result) => setErrors(result._tag === "Left" ? result.left : {}),
        () => {},
      );
    }
  };

  const fail = (failure: Failure) => {
    analytics().capture("contact_form_failed", { outcome: failure.status, locale });
    setState({ kind: "editing", failure });
  };

  /** Resolves to the errors to fix, if that is why it stopped. */
  const submit = async (challenge: string | undefined): Promise<FieldErrors> => {
    if (state.kind === "sending") return {};
    attempted.current = true;
    setState({ kind: "sending" });

    const checked = await check(draft).catch(() => undefined);
    if (checked === undefined) {
      fail({ status: "network" });
      return {};
    }
    if (checked._tag === "Left") {
      setErrors(checked.left);
      setState({ kind: "editing" });
      return checked.left;
    }
    setErrors({});

    await pause(openedAt.current + MIN_FILL_MS - performance.now());
    submissionId.current ??= crypto.randomUUID();
    const result = await sendEnquiry({
      ...checked.right,
      website: draft.website,
      elapsedMs: Math.round(performance.now() - openedAt.current),
      submissionId: submissionId.current,
      locale,
      ...(challenge === undefined ? {} : { challenge }),
    });

    switch (result.status) {
      case "accepted":
        analytics().capture("contact_form_submitted", {
          service: draft.service || "none",
          locale,
        });
        setState({ kind: "done", demo: false });
        return {};
      case "demo":
        setState({ kind: "done", demo: true });
        return {};
      case "invalid":
        analytics().capture("contact_form_failed", { outcome: "invalid", locale });
        setErrors(result.fields);
        setState({ kind: "editing" });
        return result.fields;
      default:
        fail(result);
        return {};
    }
  };

  const reset = () => {
    submissionId.current = undefined;
    attempted.current = false;
    openedAt.current = performance.now();
    setDraft({ ...emptyDraft, service });
    setErrors({});
    setState({ kind: "editing" });
  };

  return { draft, errors, state, ready, start, change, submit, reset };
};
