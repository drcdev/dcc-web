# Architecture

How the site runs, in short. Each statement below was checked against the file it names. The rules
behind it are in the constitution (`.specify/memory/constitution.md`: IV, VI, VII, VIII). Operating
steps are in `docs/operations.md` and testing is in `docs/testing.md`. Secret names appear here,
never values, and database ids are left out.

## One Worker

`wrangler.jsonc` names one Worker, `dcc-web`, with the entry `src/worker.ts`. The entry is built by
`src/lib/worker-entry.ts`. A path under `/api/` goes to the API router in `worker/src/index.ts`.
Every other path goes to EmDash's Worker fetch, which runs the Astro site. The Worker has no
`scheduled` handler, and `triggers.crons` in `wrangler.jsonc` is empty.

## Static files and when the Worker runs

Built files in `dist/client` are served as static assets. `assets.run_worker_first` in
`wrangler.jsonc` lists `/api/*`, `/_emdash/*` and `/_image`, so those always reach the Worker. The
asset config has no `not_found_handling`, so any address with no static file also reaches the
Worker.

## Group 1: public routes

Every file under `src/pages` exports `prerender = false`, so the Worker draws each public page on
request (`tests/unit/site/prerender.test.ts` checks it). By role:

- Pages: the catch-all `src/pages/[...slug].astro`, `src/pages/404.astro` and `src/pages/500.astro`. Every shell page carries the
  `emdash:settings` cache tag with the menu tags, so a settings save purges it; the 500 page draws the code values when the
  settings read fails.
- Widgets: the shell reads the `footer-note` area in `getSiteNavigation()` (the 500 page passes `footerNote: false` and
  makes no widget read), the post route reads `views-note` and the home route reads `recent-writing-intro`, all through
  `readWidgetText` in `src/lib/cms/widget-text.ts`. Each page carries `emdash:widget-area:<name>` beside
  `emdash:settings`, and an admin save of an area or widget purges that tag. A failed read gives the error page.
- Projects: `src/pages/projects/index.astro` and `src/pages/projects/[slug].astro`.
- Writing: `src/pages/writing/index.astro`, `src/pages/writing/[slug].astro` and the listings under
  `src/pages/writing/all` and `src/pages/writing/topics`, and the series pages from
  `src/routes/writing-series.astro`, registered once per series in `astro.config.mjs`. The pages that show
  a topic read the Category terms (`src/lib/cms/topic-terms.ts`) for its name and description, and carry the
  `emdash:taxonomy:category` cache tag, so a saved edit to a term shows at once.
  An address with no term is not a topic. The pill row on `/writing/` and the all-posts pages is built by
  `pillRowIds` from the posts the page already reads, so its counts do not come from EmDash's term counts.
  A topic page and a sitemap entry exist for every non-series Category term, with or without posts. The
  sitemap carries the same cache tag and leaves out a topic or series with no term.
- Feed, sitemaps and robots: `src/pages/writing/rss.xml.ts`, `src/pages/sitemap.xml.ts`,
  `src/pages/sitemap-[collection].xml.ts` and `src/pages/robots.txt.ts`.
- The assessment page: `src/pages/interactive/wayfinder.astro`.
- The post text for the questions API: `src/pages/writing/[slug]/question-source.json.ts`.

Two more routes come from the platform: `/_image` (picture resizing, through the `IMAGES`
binding) and EmDash's media route, `/_emdash/api/media/file/`.

Pages with a rule in `src/config/cache.ts` are cached at the edge for 5 minutes, plus 30 days of
stale-while-revalidate: after the 5 minutes the stored copy is served at once while a fresh one is drawn
in the background. A deploy starts with an empty cache (Cloudflare keys the
Worker cache per Worker version), so the first visit to each page after a deploy is a full draw. The 404 and 500 pages and the per-collection sitemap are not cached. The
cache comment says EmDash purges the affected entries on every publish, edit and unpublish. Routes
added by integrations are classified in `src/config/injected-routes.ts`; the series listing routes the `series-pages` integration injects are named there from `seriesIds`. Old addresses redirect
through `src/config/redirects.ts`. Response headers come from `src/lib/header-contract.ts`, which
`src/lib/header-middleware.ts` applies to every page and which a parity test holds equal to `public/_headers`, the file
the asset layer applies to static files.

## Group 2: the CMS admin

The admin lives under `/_emdash/`, behind Cloudflare Access. Its options are in
`src/lib/emdash-options.ts`. The MCP endpoint, co-editing and the plugin registry are off. A person
Access admits who has no account gets the lowest role, Subscriber.

## Group 3: the API

`worker/src/index.ts` answers two paths. Any other `/api/` path gets a JSON 404.
`src/lib/worker-entry.ts` marks every API response `no-store`.

- **Contact**, `POST /api/contact` (`worker/src/contact/`). It checks the request is same-origin
  (`worker/src/same-origin.ts`), caps the body size, checks a hidden trap field, applies the field
  rules and verifies the Turnstile token on the server. It then sends one plain-text email through
  the `CONTACT_EMAIL` `send_email` binding to the one destination in `wrangler.jsonc`, from the
  drc.dev sending address. It logs one outcome line per request and never a field value. It stores
  nothing.
- **Questions**, `POST /api/questions` (`worker/src/questions/`). It checks same-origin and takes
  `{ slug, hash, fresh }`. It reads the post text from the question-source route by an in-process
  call (`src/lib/worker-entry.ts`), never from the caller. It then returns a cached set from the
  `DB` database, or takes a token from a site-wide bucket and asks Workers AI (the `AI` binding)
  for new questions. Limits, the model and the bucket sizing rule are in
  `worker/src/questions/config.ts`. The tables come from `migrations/`.

## Bindings and storage

| Binding | What it is | Production | Preview |
|---|---|---|---|
| `DB` | Site D1: question sets and the usage bucket | `dcc-web` | `dcc-web-preview` |
| `CONTENT_DB` | EmDash content D1 | `dcc-web-content` | `dcc-web-content-preview` |
| `MEDIA` | R2 media | `dcc-web-media` | `dcc-web-media-preview` |
| `SESSION` | KV, admin sessions | one namespace | its own namespace |
| `IMAGES` | Picture resizing | yes | yes |
| `AI` | Workers AI | yes | yes |
| `CONTACT_EMAIL` | `send_email` | yes | yes |
| `ASSETS` | Static files in `dist/client` | yes | yes |

Required secrets, by name: `TURNSTILE_SECRET_KEY`, `EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE`.
A preview inherits nothing, so the `previews` block in `wrangler.jsonc` repeats what it needs and
binds the preview copies.
