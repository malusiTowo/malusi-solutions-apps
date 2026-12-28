"use client";

import { SourceCatalog } from "@idea-discovery/core/models";
import { Button, cn } from "@repo/ui";
import { useMachine } from "@xstate/react";
import { Check, LoaderCircle, Lock, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { sessionRunMachine } from "~/machines/session-run";
import { useShell } from "../shell/app-shell";
import { Badge, Field, inputClass, PageHeader, Panel } from "../ui";

const EXAMPLE = {
  topic: "restaurant inventory",
  icp: "Independent restaurants with 1–5 locations",
  keywords: "supplier orders, food cost",
  appIds: "1452013231, 6504833048, 1327917494",
};

const STOREFRONTS = ["us", "gb", "fr", "de", "ca", "au", "ie", "nl", "es", "it"];

const splitList = (raw: string) =>
  raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
const splitIds = (raw: string) =>
  raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function NewSessionForm() {
  const router = useRouter();
  const { aiAvailable } = useShell();
  const [snapshot, send] = useMachine(sessionRunMachine, { input: { sessionId: null } });

  const [topic, setTopic] = useState("");
  const [icp, setIcp] = useState("");
  const [keywords, setKeywords] = useState("");
  const [includeHn, setIncludeHn] = useState(true);
  const [appIds, setAppIds] = useState("");
  const [country, setCountry] = useState("us");
  const [pasteText, setPasteText] = useState("");
  const [pasteLabel, setPasteLabel] = useState("");
  const [useAi, setUseAi] = useState(true);
  const [touched, setTouched] = useState(false);

  const ids = splitIds(appIds);
  const badIds = ids.filter((id) => !/^\d{5,12}$/.test(id));
  const noSource = !includeHn && ids.length === 0 && !pasteText.trim();
  const topicError = touched && topic.trim().length < 2 ? "Give the session a topic" : null;
  const submitting = snapshot.matches("submitting") || snapshot.matches("created");

  const createdId = snapshot.matches("created") ? snapshot.context.sessionId : null;
  useEffect(() => {
    if (createdId) router.push(`/sessions/${createdId}`);
  }, [createdId, router]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (topic.trim().length < 2 || badIds.length || noSource || ids.length > 5) return;
    send({
      type: "SUBMIT",
      input: {
        topic,
        icp: icp || undefined,
        keywords: splitList(keywords).slice(0, 8),
        appIds: ids,
        country,
        includeHn,
        pasteText: pasteText.trim() || undefined,
        pasteLabel: pasteLabel || undefined,
        useAi,
      },
    });
  };

  return (
    <div>
      <PageHeader
        title="New discovery session"
        description="Name a market or problem space. The run collects signals from the sources you pick, extracts pain points, clusters them and scores each cluster as an opportunity."
        actions={
          <Button
            variant="ghost"
            size="sm"
            className="rounded-control"
            type="button"
            onClick={() => {
              setTopic(EXAMPLE.topic);
              setIcp(EXAMPLE.icp);
              setKeywords(EXAMPLE.keywords);
              setAppIds(EXAMPLE.appIds);
            }}
          >
            Fill with an example
          </Button>
        }
      />

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Panel className="space-y-5 p-6">
            <h2 className="text-lg">What to research</h2>
            <Field
              label="Topic"
              htmlFor="topic"
              error={topicError}
              hint="A market, workflow or audience, e.g. “restaurant back-office” or “trade businesses in France”."
            >
              <input
                id="topic"
                className={inputClass}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={120}
                placeholder="restaurant back-office"
                autoFocus
              />
            </Field>
            <div className="grid gap-5 md:grid-cols-2">
              <Field
                label="Ideal customer (optional)"
                htmlFor="icp"
                hint="Used to frame opportunities, not to filter signals."
              >
                <input
                  id="icp"
                  className={inputClass}
                  value={icp}
                  onChange={(e) => setIcp(e.target.value)}
                  maxLength={200}
                  placeholder="Independent restaurants, 1–5 sites"
                />
              </Field>
              <Field
                label="Extra keywords (optional)"
                htmlFor="keywords"
                hint="Comma-separated. The first one is also searched on Hacker News."
              >
                <input
                  id="keywords"
                  className={inputClass}
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="inventory, rota, supplier invoices"
                />
              </Field>
            </div>
          </Panel>

          <Panel className="space-y-5 p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg">Sources</h2>
              {touched && noSource && (
                <span className="text-xs text-danger">Pick at least one source</span>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-field border border-border p-4 transition-colors hover:bg-surface-elevated">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--id-accent)]"
                checked={includeHn}
                onChange={(e) => setIncludeHn(e.target.checked)}
              />
              <span className="space-y-1">
                <span className="block text-sm font-medium">Hacker News</span>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  Keyword and pain-phrase searches (“is there a tool”, “frustrated”, “I would pay”)
                  via HN Search by Algolia, plus current Ask HN stories from the official API.
                </span>
              </span>
            </label>

            <div className="space-y-3 rounded-field border border-border p-4">
              <div className="grid gap-4 md:grid-cols-[1fr_120px]">
                <Field
                  label="App Store app ids (optional)"
                  htmlFor="appIds"
                  error={
                    badIds.length
                      ? `Not an app id: ${badIds.join(", ")}`
                      : ids.length > 5
                        ? "Up to 5 apps"
                        : null
                  }
                  hint="Competitor apps, up to 5. The id is the number in the App Store URL (…/id1452013231). 1–3 star reviews and feature requests are kept; reviewer names are dropped."
                >
                  <input
                    id="appIds"
                    className={cn(inputClass, "tabular")}
                    value={appIds}
                    onChange={(e) => setAppIds(e.target.value)}
                    placeholder="1452013231, 6504833048"
                  />
                </Field>
                <Field label="Storefront" htmlFor="country">
                  <select
                    id="country"
                    className={inputClass}
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                  >
                    {STOREFRONTS.map((c) => (
                      <option key={c} value={c}>
                        {c.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>

            <div className="space-y-3 rounded-field border border-border p-4">
              <div className="grid gap-4 md:grid-cols-[1fr_200px]">
                <Field
                  label="Paste notes (optional)"
                  htmlFor="paste"
                  hint="Interview notes, threads you collected by hand, exported reviews. One signal per paragraph; stored as short excerpts."
                >
                  <textarea
                    id="paste"
                    rows={4}
                    className={cn(inputClass, "resize-y")}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    maxLength={20000}
                    placeholder={
                      "“Ordering is the job I hate most…”\n\n“I'd pay to stop retyping invoices.”"
                    }
                  />
                </Field>
                <Field
                  label="Label for pasted text"
                  htmlFor="pasteLabel"
                  hint="Shown as the source, e.g. “Reddit (manual)”."
                >
                  <input
                    id="pasteLabel"
                    className={inputClass}
                    value={pasteLabel}
                    onChange={(e) => setPasteLabel(e.target.value)}
                    maxLength={60}
                    placeholder="Customer interviews"
                  />
                </Field>
              </div>
            </div>
          </Panel>

          <Panel className="flex flex-wrap items-center justify-between gap-4 p-6">
            <label className={cn("flex items-start gap-3", !aiAvailable && "opacity-70")}>
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--id-accent)]"
                checked={useAi && aiAvailable}
                disabled={!aiAvailable}
                onChange={(e) => setUseAi(e.target.checked)}
              />
              <span className="space-y-0.5">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Sparkles className="size-4" aria-hidden /> Use AI extraction
                </span>
                <span className="block text-xs text-muted-foreground">
                  {aiAvailable
                    ? "Claude via @repo/ai extracts and labels; output is schema-validated. Scores are always computed in code."
                    : "ANTHROPIC_API_KEY isn't set, so the deterministic heuristic extractor will be used. Results are labelled."}
                </span>
              </span>
            </label>
            <div className="flex items-center gap-3">
              {snapshot.context.error && (
                <span className="text-sm text-danger">{snapshot.context.error}</span>
              )}
              <Button type="submit" className="rounded-control" disabled={submitting}>
                {submitting && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
                Start discovery
              </Button>
            </div>
          </Panel>
        </div>

        <aside className="space-y-3">
          <Panel className="p-5">
            <h2 className="mb-1 text-base">Source access</h2>
            <p className="mb-4 text-xs leading-relaxed text-muted-foreground">
              Only sources whose terms permit it run automatically, and only against fixed hosts.
              Everything else is manual import.
            </p>
            <ul className="space-y-3">
              {SourceCatalog.map((s) => (
                <li key={s.key} className="flex items-start gap-2.5">
                  {s.automated ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  ) : (
                    <Lock className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm">
                      {s.label}
                      {!s.automated && s.key !== "paste" && (
                        <Badge tone="outline">Manual import only</Badge>
                      )}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{s.note}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </form>
    </div>
  );
}
