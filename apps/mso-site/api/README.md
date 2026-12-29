# Malusi Solutions website

The company site: `core/` holds the content and the contact form's logic, `api/` is the
Next.js app that serves the pages and the form's endpoint. There is no mobile app, no
GraphQL and no sign-in.

```bash
cp apps/mso-site/api/.env.example apps/mso-site/api/.env
pnpm --filter @mso-site/api dev     # http://localhost:3010, with the form as a demo
```

## Changing the content

Everything the site says about the company lives in `../core/src/content/`:

| File              | Holds                                                       |
| ----------------- | ----------------------------------------------------------- |
| `company.ts`      | Name, contact details, reply time                           |
| `services.ts`     | The four services                                           |
| `work.ts`         | Projects                                                    |
| `testimonials.ts` | Quotes. The section stays hidden while the list is empty    |
| `process.ts`      | The five steps                                              |
| `about.ts`        | Story, founder, facts                                       |
| `faqs.ts`         | Questions and answers                                       |
| `budgets.ts`      | Budget ranges in the form                                   |
| `legal.ts`        | Privacy policy, legal notice, how long enquiries are kept   |
| `drafts.ts`       | "Draft" labels. Set one to `null` once its text is approved |

`placeholder("What goes here")` marks missing content, and the site shows it in brackets.
Replace the call with a plain string to fill it in. `content.test.ts` lists every
placeholder, so shorten that list as the real content arrives. When the privacy policy
changes, change `PRIVACY_POLICY_VERSION` too: each enquiry records the version it agreed to.

## What each kind of deployment does

| Deployment                                  | Contact form                                    | Analytics     | Search engines |
| ------------------------------------------- | ----------------------------------------------- | ------------- | -------------- |
| Production                                  | Live                                            | After consent | Indexed        |
| Production, configuration missing           | The build stops                                 | n/a           | n/a            |
| Preview with `SITE_PREVIEW_MODE=1`          | Demo: checks answers, stores and sends nothing  | Off           | Kept out       |
| Preview with neither flag                   | Closed, showing the contact details             | Off           | Kept out       |
| Preview with `SITE_PREVIEW_LIVE_SERVICES=1` | Live if fully configured, otherwise unavailable | After consent | Kept out       |

A Vercel preview ignores any database, Resend, Turnstile and PostHog keys it was given unless
`SITE_PREVIEW_LIVE_SERVICES` is exactly `1`. If both flags are set, preview mode wins. To test
the real form on a preview, set that flag on the Preview environment along with keys of its
own: a separate Neon branch and a test recipient, never production's.

Production ignores `SITE_PREVIEW_MODE`. An environment that can't be recognised counts as
the real site, so a mistake makes the form unavailable and never makes it a demo.
`SKIP_ENV_VALIDATION` doesn't switch the production check off.

## Deploying to Vercel

Create one Vercel project for the repository with these settings:

| Setting                                           | Value               |
| ------------------------------------------------- | ------------------- |
| Root Directory                                    | `apps/mso-site/api` |
| Include files outside the root directory          | On (the default)    |
| Framework, install and build commands, daily cron | From `vercel.json`  |
| Node.js version                                   | 22.x                |
| Production Branch                                 | Your release branch |
| Automatically expose System Environment Variables | On (the default)    |

### A private preview first

1. Import the project. Under Environment Variables, add `SITE_PREVIEW_MODE` = `1` for the
   **Preview** environment only. Nothing else is needed.
2. Under Deployment Protection, turn on **Vercel Authentication** with **Standard
   Protection**. Every preview address then asks for a Vercel login. To show it to someone
   without an account, use a shareable link from the deployment's Share menu.
3. Deploy a branch other than the production branch. If Vercel starts a production
   deployment on import, its build stops with the list of missing variables, as intended.

Standard Protection covers previews and generated addresses but not a custom domain on
production, so don't attach a public domain to the preview. Every page also sends
`noindex`. That only keeps it out of search results: the login is what keeps it private.

### Production

1. Create a Neon database, then run the **Migrate** workflow with `product=mso-site`. Its
   GitHub environment needs `DATABASE_URL_UNPOOLED`. Migrate before each deployment that
   needs a new table or column.
2. Verify the sending domain in Resend.
3. Set the variables below for the **Production** environment only, then deploy.
4. Send yourself an enquiry. Check that it arrives and that its row in `contact_leads` says
   `notified`.

To undo a release, use Instant Rollback in Vercel. To take only the form down, set
`CONTACT_FORM_ENABLED=0` and redeploy: the contact page then shows the contact details.

### Environment variables

`.env.example` describes each one.

| Variable                                                          | Production                   | Preview mode |
| ----------------------------------------------------------------- | ---------------------------- | ------------ |
| `SITE_PREVIEW_MODE`                                               | Ignored                      | `1`          |
| `SITE_PREVIEW_LIVE_SERVICES`                                      | Ignored                      | Leave empty  |
| `NEXT_PUBLIC_SITE_URL`                                            | Required                     | Not needed   |
| `DATABASE_URL`                                                    | Required\*                   | Not needed   |
| `RESEND_API_KEY`, `CONTACT_RECIPIENT_EMAIL`, `CONTACT_FROM_EMAIL` | Required\*                   | Not needed   |
| `CONTACT_HASH_SECRET` (32+ characters), `CRON_SECRET` (16+)       | Required\*                   | Not needed   |
| `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`          | Recommended, both or neither | Not needed   |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`                            | Recommended                  | Optional     |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`               | Optional, for source maps    | Optional     |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`             | Optional                     | Optional     |
| `CONTACT_SEND_CONFIRMATION`, `CONTACT_FORM_ENABLED`               | Optional                     | Optional     |

\* Unless `CONTACT_FORM_ENABLED=0`.

The project factory's Vercel driver sets `NEXT_PUBLIC_APP_URL`. This site reads
`NEXT_PUBLIC_SITE_URL`, so set that by hand.

## How an enquiry is handled

1. The form checks the answers in the browser. The server checks them again with the same
   schema, along with the origin, size and shape of the request.
2. A filled-in hidden field, or a form sent within three seconds, gets the usual
   confirmation and goes no further.
3. Turnstile is checked, when configured. If it can't answer, the enquiry is refused. If its
   widget fails in the browser, the form can't be sent and says so, and the page tells
   `/api/contact/widget-failure`, which raises at most one alert an hour. Its
   content is never read, so it can't carry anything into a log.
4. The visitor's rate limit is checked: 5 enquiries per 10 minutes.
5. The enquiry is stored in `contact_leads` **before** any email is attempted. A repeat of
   the same submission is recognised and changes nothing.
6. Resend is asked to deliver it: up to three attempts of five seconds each, under one
   idempotency key. The row then becomes `notified` or `undelivered`.

The visitor sees a confirmation if the enquiry was stored **or** emailed. Otherwise the
form says it failed, keeps the answers and shows the other contact details.

**Rate limiting uses Postgres** (`contact_rate_limits`), because Vercel's instances share no
memory. It keeps one-way codes, never addresses. While the database is down, each instance
counts on its own, which is looser, and an alert goes out. At most 40 notifications are sent
per hour. Enquiries past that are stored as `undelivered` and raise `email_held`.

**A daily job** (`/api/cron/leads`, 03:17 UTC) deletes enquiries past the retention period and
old rate limit rows, and reports any enquiry that was stored but never settled.

### Alerts

Each alert is one JSON log line and one Sentry event, grouped by kind and reason. They hold
codes, stack frames and the enquiry's reference, never what a visitor typed.

| Alert                      | What to do                                                               |
| -------------------------- | ------------------------------------------------------------------------ |
| `storage_failed`           | Check Neon. The enquiry was still emailed unless `email_failed` came too |
| `email_failed`             | Check Resend, then answer the `undelivered` rows in `contact_leads`      |
| `email_held`               | Over 40 enquiries in an hour. Look for spam, and read the held rows      |
| `confirmation_failed`      | The visitor's copy failed. The enquiry itself is safe                    |
| `challenge_unavailable`    | Turnstile is down or its secret is wrong. Enquiries are being refused    |
| `rate_limiter_unavailable` | Check Neon. Limits are per instance until it is back                     |
| `misconfigured`            | Set the variables it names, then redeploy                                |
| `lead_stuck`               | Rows still say `received` after an hour. Answer them by hand             |
| `retention_failed`         | The daily clean-up failed. Check Neon, and that it passes the next day   |
| `unexpected`               | A bug. The stack frames say where                                        |

`challenge_unavailable` with the reason `widget` comes from a visitor's browser, and one alone
can be an ad blocker. Open the contact page: if the spam check fails for you too, check the site
key and its allowed hostnames in Cloudflare.

In Sentry, add an alert rule for new and recurring issues tagged `alert`.

## Tests

`pnpm test` and `pnpm test:fuzz` cover the logic, against a real Postgres in memory.

### End-to-end tests

```bash
cd apps/mso-site/api
pnpm exec playwright install chromium   # once
pnpm e2e                                # both modes, at desktop and phone sizes
```

They build and start the real production server twice. `live` is production with Neon, Resend
and Turnstile faked by `e2e/support/stand-ins.mjs`, and `preview` has no secrets at all. No
real email is sent. Every flow is recorded to `test-results/`, and fails on a console error or
a 5xx response that it didn't cause on purpose.

The setup is self-contained. To move to a shared `@repo/e2e` harness, replace
`e2e/support/test.ts` and `playwright.config.ts`; the specs import nothing else from Playwright
apart from types.
