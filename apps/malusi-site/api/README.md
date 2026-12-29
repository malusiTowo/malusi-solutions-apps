# Malusi Towo's website

`core/` holds the content and the rules it must follow. `api/` is the Next.js app that turns
it into static pages, in the "Crate" design: every category is a record sleeve. There is no
mobile app, database, sign-in or contact form.

```bash
pnpm --filter @malusi-site/api dev     # http://localhost:3001
```

## Changing the content

Everything the site says lives in `../core/src/content/data/`:

| File            | Holds                                                     |
| --------------- | --------------------------------------------------------- |
| `profile.ts`    | Name, headline, bio, optional portrait, social links      |
| `categories.ts` | The sleeves: title, intro, artwork, layout, order         |
| `items.ts`      | What is in each sleeve                                    |
| `settings.ts`   | The site's address, and its default title and description |

**To add a category**, add an entry to `categories.ts` and its items to `items.ts`. Its page,
its sleeve on the home page, its links, its share image and its sitemap entry all follow. No
component changes.

- `layout`: `grid` or `gallery` hangs pictures in rows; `list` or `links` prints a track list.
- `icon`: `arches`, `halves`, `aperture`, `levels` or `flower` sets the artwork and colours.
  Leave it out to get one by position.
- `featured: true` on an item puts it in "The singles" on the home page.
- `visible: false` keeps a category, its page and its items off the site.

**To add a picture**, put the file in `public/` (create the folder) and use
`{ kind: "asset", src: "/photos/name.jpg", alt: "What it shows", aspect: "3:2" }`. It must be an
avif, webp, jpg or png under 10 MB, and `alt` is required.

`toSupply("…")` marks missing content, and the site shows it in brackets. Replace the call with
a plain string. A link without a `url` shows as plain text.

Every build checks the content first and stops with a list of what is wrong, such as
`categories.1.slug: must be lowercase words separated by single hyphens`. Links may only use
`https:` or `mailto:`.

## Deploying to Vercel

Create one Vercel project for the repository with these settings:

| Setting                                           | Value                  |
| ------------------------------------------------- | ---------------------- |
| Root Directory                                    | `apps/malusi-site/api` |
| Include files outside the root directory          | On (the default)       |
| Framework, install and build commands             | From `vercel.json`     |
| Node.js version                                   | 22.x                   |
| Production Branch                                 | Your release branch    |
| Automatically expose System Environment Variables | On (the default)       |

The build command is `pnpm exec next build`, not `vp run build`, which fails on Vercel with
`Exec format error`. Nothing is skipped: `next.config.ts` checks the content, the pictures and
the site's address before anything compiles, whichever command starts the build.

### Environment variables

Nothing is needed for a preview. None of these is a secret except `SENTRY_AUTH_TOKEN`.

| Variable                                              | Production                            | Preview  |
| ----------------------------------------------------- | ------------------------------------- | -------- |
| `NEXT_PUBLIC_SITE_URL`, e.g. `https://example.com`    | Required, unless `settings.ts` has it | Optional |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`                | Recommended                           | Optional |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`   | Optional, for readable stack traces   | Optional |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | Optional                              | Ignored  |

Only `VERCEL_ENV=production`, which Vercel sets itself, counts as the public site. Everything
else sends `noindex` as a header and a tag, has an empty sitemap and never loads analytics.
`noindex` only keeps a preview out of search results. To make it private, turn on **Vercel
Authentication** under Deployment Protection.

### Before launch

1. Replace every `toSupply(…)` and `placeholderItems(…)`:
   `rg "toSupply|placeholderItems" apps/malusi-site/core/src/content/data`.
2. Choose the domain, attach it in Vercel, and set `NEXT_PUBLIC_SITE_URL`.
3. In Sentry, add an alert for new issues where `environment` is `production`.

To undo a release, use Instant Rollback in Vercel. To undo a content change, revert its commit.

## When something goes wrong

| Failure                                        | What happens                                                          |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| Invalid content, a missing picture, no address | The build stops and lists the problems; the live site stays as it was |
| A page breaks in the browser                   | The visitor gets a "try again" page; Sentry gets the error            |
| An uncaught error or rejection in the browser  | Sentry gets it, even if it happened before Sentry loaded              |
| An error on the server                         | Next logs it; Sentry gets it                                          |
| PostHog or Sentry is blocked or down           | Nothing changes for the visitor                                       |

Reports carry the error and the page's address without its query. `src/lib/scrub.ts` removes
the visitor's address, headers, cookies and clicks.

## Tests

```bash
pnpm test                                  # unit and property tests
pnpm test:fuzz                             # property tests, 1000 cases each
pnpm --filter @malusi-site/api e2e         # browser tests, needs `playwright install chromium`
```

The browser tests make a real production build twice, as production and as a preview, and run
it at desktop and phone sizes. Any console error or 5xx response fails them. Recordings land in
`test-results/`, which is never committed. Set `E2E_SLOW_MO=250` to slow them down for viewing.

The same CI job then starts that production build again and runs Lighthouse three times each as
desktop and as a phone. Accessibility, best practices and SEO must reach 90 on both; so must
desktop performance. Phone performance is reported too.
