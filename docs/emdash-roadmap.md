# EmDash roadmap: moving content into a CMS and previews onto one Worker

**Status:** draft for independent review, written 2026-12-01. Nothing in this plan has been
started. No code, configuration, content or Cloudflare resource has been changed.

This page plans two changes that Don asked for together:

1. Move the site's content out of Markdown files in the repository and into
   [EmDash](https://docs.emdashcms.com), a CMS that runs inside the Astro site on Cloudflare.
2. Retire the separate `dcc-web-preview` Worker and serve branch previews from `dcc-web` with
   Cloudflare's Worker Previews, even though the `wrangler preview` command is still labelled
   open beta. This waives the "wait until it leaves beta" condition in issue #82.

The goal of both is a smaller codebase and an easier way to write. The plan lists the slices of
work, what the site may lose, how the tests and documentation shrink, and what the constitution
has to say before any of it can start.

Terms used below:

- **Slice:** one piece of work that ends in one merged pull request (or one decision) and leaves
  production working.
- **Portable Text:** the structured format EmDash stores rich text in. It replaces Markdown and
  MDX bodies.
- **Seed file:** a JSON file EmDash reads once, on the first request to an empty database, to
  create collections, fields and optional starting content.
- **Worker Previews:** per-branch deployments under the production Worker, each with its own URL,
  configured by a `previews` block in `wrangler.jsonc`.

## Summary

- **It can be done, and it is a rebuild of how the site is served.** The site is fully static
  today: no Astro adapter, and the Worker runs only for `/api/*`. EmDash needs server rendering,
  so the site gains the Cloudflare adapter, a content database (D1), a media bucket (R2), a
  session store (KV) and an admin UI at `/_emdash/admin`.
- **The constitution forbids it as written.** Principle VI says "There is no CMS and no database
  for public content", and Principle V says every public page is prerendered. A major amendment
  (4.0.0 to 5.0.0) is the first real slice.
- **A throwaway spike comes before everything.** Twelve questions decide whether the plan holds,
  chiefly the performance budget under server rendering, the strict CSP, and Worker Previews
  with the full set of bindings. The spike has pass and fail criteria (see "Slice 0").
- **Fourteen slices in six groups:** prove it (0), ground rules (1), one Worker (2 and 3), CMS
  foundation (4 to 7), move content (8 to 11) and clean up (12 and 13). Production works after
  every slice, and each content slice deletes the files, validators and tests it replaces.
- **The largest losses** are build-time validation of content (about 30 rules), pull-request
  review and Git history for content, MDX components placed freely in a body, zero-compute
  static serving, and CI checks that run on the real content. "Functionality that may be lost"
  lists 33 items with what replaces each.
- **Tests:** about 6,000 of 38,500 lines are deleted outright, about 5,200 are rewritten against
  seeded data, and the `build` Vitest project (20 real Astro builds per gate) goes away.
- **Cost:** plan for Workers Paid, about USD 5 a month. It fits under the USD 13 ceiling only if
  current spend leaves that headroom, which Don needs to confirm.
- **Fourteen decisions need Don's answer** before execution. Each has a recommendation in
  "Decisions needed".

## Where the site is today

Facts from reading the repository at `main` 553cb617.

| Area | Today |
|---|---|
| Rendering | Astro 7.3.5, static output, no adapter. `wrangler.jsonc` serves `dist/` as static assets and runs the hand-written Worker (`worker/src/index.ts`) only for `/api/*`. |
| Worker endpoints | `/api/contact` (Turnstile, then `send_email`; stores nothing) and `/api/questions` (Workers AI, cached in D1). No cron. |
| Content | 8 pages and 2 menu-only landing files, 5 posts (one is a draft sample), 6 project stories and a template, 7 career steps, 2 reading paths, 1 Now file, 1 self-assessment, 34 images under `src/content`. |
| Content rules | 8 collections with strict schemas, about 30 build-time validators, 13 components usable inside MDX bodies, and a Markdown parser that reads each project story's Options table. |
| Environments | Two Workers. `dcc-web` serves production from `main`. `dcc-web-preview` builds every other branch at `<alias>-dcc-web-preview.drc-dev.workers.dev`, with its own D1 database and secret. |
| Databases | D1 `dcc-web` and `dcc-web-preview`, each holding only cached question sets and one usage-bucket row. No personal data. |
| Tests | 282 files, 38,553 lines. The last recorded gate ran about 2,570 Vitest cases, 132 Worker cases and about 1,400 Playwright tests. 156 visual baselines (78 per platform). |
| Headers and CSP | `public/_headers` for static assets; a per-page CSP `<meta>` with hashes and no `'unsafe-inline'`. |
| Budget | Per template on simulated slow 4G: LCP at most 2.5 s, CLS under 0.1, JS at most 10 KB, total at most 150 KB. |
| Authoring | Edit files on a branch (usually through the `/content` skill), open a pull request, check the branch preview, Don approves, CI gates the merge. |

Issue #82 describes a nightly clean-up and a contact database. Neither exists any more: the cron
array is empty and migration `0003` dropped the `messages` table. The single-Worker move is
smaller than the issue says, and the issue text needs rewriting in slice 2.

## What EmDash and Worker Previews are today

Checked on 2026-12-01 against the npm registry, the EmDash docs source, the Cloudflare docs and
the two projects' GitHub issues. "Sources and confidence" at the end says how.

**EmDash**

- Version 1.6.0, published 2026-11-22. Stable since 1.0.1 (2026-09-28), which states that
  breaking changes ship only in a new major version. MIT licence, led by Cloudflare staff, a
  minor release every one to two weeks, about 95 open issues.
- Supports Astro 6 and later, including Astro 7. Needs `@astrojs/cloudflare` and
  `output: "server"`. Individual routes may still opt into `prerender = true`.
- Needs a D1 database, an R2 bucket, the `IMAGES` binding for image transforms, and the `SESSION`
  KV namespace the adapter adds. Durable Objects (co-editing) and Worker Loader (sandboxed
  plugins) are optional, and this plan uses neither.
- Bodies are Portable Text. Markdown and MDX cannot be stored. There is no Markdown importer,
  but the `emdash/client` package converts Markdown to Portable Text on write (headings, lists,
  links, code, tables, images; no footnotes, no custom blocks, raw HTML becomes plain text).
- **The content model lives in the database, not in code.** A seed file applies once to an empty
  database. Later changes are made in the admin UI or with `emdash schema` commands, per
  environment, and are not idempotent.
- Built in: drafts, scheduling, revisions, signed preview links, menus, taxonomies, redirects,
  sitemap, robots, SEO fields, full-text search, a REST API, a CLI and an MCP server.
- Not built in: RSS, custom singletons, server-side code highlighting, footnotes.
- Custom rich-text blocks need a plugin for the editor side and a site component for rendering.
- Open issue [emdash#4218](https://github.com/emdash-cms/emdash/issues/4218) reports ordinary
  requests using the whole 10 ms CPU allowance of the Workers Free plan. Plan on Workers Paid.

**Worker Previews**

- Announced 2026-09-22. The docs carry no beta label, but Wrangler marks every `wrangler preview`
  command "open beta" (4.134.0 onward; the repository pins 4.149.0; current is 4.170.0).
  Minimum version 4.135.0.
- A top-level `previews` block declares what previews get. **Previews inherit no bindings, vars
  or secrets from production.** Every binding is repeated under `previews`, pointed at a
  preview-safe resource.
- **Isolation is not automatic.** All previews share whatever database, bucket and namespace the
  `previews` block names. That is the same isolation as today (one shared preview database),
  without the second Worker.
- Cron Triggers do not run in previews. Preview secrets are set with
  `wrangler preview base-config secret put`.
- URL: `<preview-name>-dcc-web.drc-dev.workers.dev`. Production has `workers_dev: false` and
  `preview_urls: false`; previews need `preview_urls: true` and one production deploy to apply it.
- Workers Builds runs `npx wrangler preview` for non-production branches by default and posts the
  URL as a pull-request comment. Clean-up when a pull request closes is not documented; the
  least recently deployed preview is removed when a Worker reaches 100 previews (Free plan).
- Open issue [workers-sdk#16775](https://github.com/cloudflare/workers-sdk/issues/16775):
  `wrangler preview` fails on Astro projects because the adapter's `SESSION` KV binding has no
  namespace id. The EmDash docs give the fix: create the namespace and declare its id under
  `previews`. The spike confirms this.

## Target state

| Thing | Where it lives after the move |
|---|---|
| Templates, components, styles, Worker endpoints | Git, reviewed by pull request, as today |
| Posts, pages, project stories, career steps, reading paths, Now | EmDash (D1 `dcc-web-content`), edited in the admin UI |
| Images in content | EmDash media library (R2 `dcc-web-media`), resized by the `IMAGES` binding |
| Content model (collections and fields) | The database, with a committed baseline: `seed/seed.json` plus the generated `.emdash/schema.json` and types, so a model change shows up as a diff in a pull request |
| Topic metadata, series images, blog settings | Git (`src/config/`), as today |
| Self-assessment definition, project diagrams | Git (see decisions 1 and 11) |
| Question cache and usage bucket | The existing D1 databases, unchanged |
| Branch previews | Worker Previews on `dcc-web`, sharing one preview content database, bucket and namespace |

After the last slice, `src/content/`, `src/content.config.ts`, the MDX integration, the two
Markdown plugins, the content validators, the fixture-site builder, the `build` Vitest project
and the `dcc-web-preview` Worker no longer exist.

## Decisions needed

Each row is a choice the plan depends on. The recommendation is what the slices below assume.

| # | Decision | Options | Recommendation and why |
|---|---|---|---|
| 1 | What moves into the CMS | (a) Everything authored. (b) Posts and pages only, with structured collections left as files. | **(a), except the self-assessment definition.** Reading paths and career steps point at posts; once posts leave the files, Astro can no longer check those links, so a half move keeps the cost of both systems. The assessment is a feature definition with a versioned result link, so it becomes a typed data module in the repository. |
| 2 | How public pages are rendered | (a) Server-rendered on request, served from the edge cache, purged on publish. (b) Prerendered at build, with a rebuild on every publish. | **(a).** It is EmDash's documented path, a publish is live at once, and preview links work. It uses Astro's route caching (added in Astro 7.0): a page sets `maxAge`, `swr` and tags, the first request renders it, later requests are "served straight from the CDN without invoking your server function", and a publish invalidates by tag. On Cloudflare this is `cacheCloudflare()` from `@astrojs/cloudflare/cache`, which the Astro docs still mark experimental. (b) keeps the static posture but needs a build that reads the production database (undocumented) and has a history of bugs. Fall back to (b) only if the spike fails the performance budget. |
| 3 | Components inside bodies | (a) Fixed templates place the single-use widgets. (b) A site plugin defines every component as a custom block. | **(a) with at most three custom blocks.** `Now`, `StartHere`, `RecentWriting`, `CareerTimeline` and `ContactForm` are each used on one page, so the home, About and contact templates place them. Custom blocks only for what must sit mid-body: a side image, and the two Wayfinder blocks. The spike prices a custom block; if it is expensive, the Wayfinder post is restructured instead. |
| 4 | Review of content changes | (a) Don publishes; agents may only create and edit drafts. (b) Agents may publish. | **(a).** It keeps the intent of Principle III (a person approves every change) without a pull request. An agent gets a token with no publish scope. |
| 5 | Git history for content | (a) None; rely on EmDash revisions and backups. (b) A scheduled export committed to the repository. | **(a).** A mirror adds a pipeline, a stored token and a second source of truth, which is the complexity this work removes. Backups cover recovery (slice 7). Say so if history in Git matters more than that. |
| 6 | Workers Paid | (a) Move to Workers Paid (about USD 5 a month). (b) Stay on Free. | **(a).** Server rendering on Free risks CPU-limit errors (emdash#4218), and Paid extends D1 Time Travel from 7 to 30 days. Needs confirmation that current spend leaves room under the USD 13 ceiling. |
| 7 | Admin sign-in | (a) Cloudflare Access in front of `/_emdash/*`. (b) EmDash passkeys. | **(a) if the spike passes it, otherwise (b).** Access hides the admin and its API from the internet, works on any hostname (passkeys are bound to one), and closes the "first visitor to an empty preview becomes administrator" hole. It needs bypass rules for media and may complicate agent tokens, so the spike tests it. |
| 8 | Preview address | (a) `workers.dev` preview URLs. (b) A custom preview domain. | **(a).** Turn `preview_urls` back on and leave `workers_dev` off. A custom wildcard two levels deep may need a paid certificate, which the cost ceiling does not allow. |
| 9 | Content shown on previews | (a) A copy of production content, refreshed by script when wanted. (b) Fixture content only. | **(a).** A preview check is useful only against real pages. The preview admin is not a supported place to edit; drafts are previewed on production with EmDash's signed preview links. |
| 10 | Databases | (a) A new D1 for content, existing D1 kept for the questions cache. (b) One shared D1. | **(a).** No data migration, no clash between EmDash's migrations and the site's own, and restoring content never rewinds the usage bucket. |
| 11 | Project diagrams | (a) SVG files stay in the repository. (b) Uploaded to the media library. | **(a).** The diagrams embed Inter glyph subsets made by `pnpm run fonts:diagrams` and are held to a 16 KB cap by tests. EmDash also refuses SVG uploads by default. A new diagram stays a pull request; photos go to the media library. |
| 12 | Topics | (a) An EmDash taxonomy for assignment, with colours and series flags kept in `src/config/topics.ts`. (b) All in code. | **(a).** Assigning a topic is writing; defining a series with a colour and a page is design. |
| 13 | Order of the two changes | (a) Worker Previews first, then the CMS. (b) CMS first. | **(a).** The preview move is small and independent. Doing it first means every CMS slice is reviewed on the new previews, and the CMS bindings are added to one Worker, once. |
| 14 | Agent access to content | (a) No agent token at first. (b) MCP or CLI token for drafting from day one. | **(a).** Start with the admin UI only and the MCP endpoint off. Add a draft-only token in slice 13 once the review rule (decision 4) is in the constitution. |

## Slices

Sizes are relative: S is a day or less of pipeline time, M is a normal feature, L is several
sessions. "Pipeline" names the skill that would run it.

| # | Slice | Size | Pipeline | Depends on | Production after it |
|---|---|---|---|---|---|
| 0 | Spike: prove the risky parts | M | none (throwaway branch) | Decisions 2, 3, 7 as hypotheses | Unchanged |
| 1 | Constitution 5.0.0 | S | `speckit-constitution` | 0, all decisions | Unchanged |
| 2 | Worker Previews on `dcc-web` | M | `/chore` | 0 | Unchanged; previews move |
| 3 | Retire `dcc-web-preview` | S | `/chore` plus Don in the dashboard | 2 and a soak period | Unchanged |
| 4 | Server foundation: adapter, no CMS | L | `/chore` | 1, 2 | Same pages, now built with the adapter |
| 5 | EmDash installed: model, admin, resources | L | `/deliver` | 4 | Admin live; public pages unchanged |
| 6 | Fixture seed, test harness, migration tools | L | `/chore` | 5 | Unchanged |
| 7 | Backups, restore drill, copying content between environments | M | `/chore` | 5 | Unchanged |
| 8 | Posts | L | `/deliver` | 6, 7 | Posts served from EmDash |
| 9 | Pages, menus and site chrome | L | `/deliver` | 8 | Pages served from EmDash |
| 10 | Project stories | L | `/deliver` | 8 | Projects served from EmDash |
| 11 | Career, reading paths, Now, assessment; remove file content | M | `/deliver` | 9, 10 | No file-based content left |
| 12 | Test suite consolidation and gate re-measure | M | `/chore` | 11 | Unchanged |
| 13 | Documentation, skills and issues | M | `/chore` | 11 | Unchanged |

Slices 2 and 3 can run alongside slice 1. Slices 9 and 10 can run in either order. Parts of 12
and 13 happen inside each content slice, which deletes what it replaces; the last two slices
finish the job and re-measure.

### Slice 0: spike

A throwaway branch that is never merged, deployed to a scratch Worker with scratch D1, R2 and KV
resources that are deleted afterwards. It never touches `dcc-web`. Creating the scratch resources
needs Don's go-ahead. It answers these questions, and the findings are added to this page:

| # | Question | Pass |
|---|---|---|
| 1 | Do `@astrojs/cloudflare` and EmDash 1.6 build and deploy with this site's Astro version, with the existing pages still prerendered? | Site builds; existing pages unchanged |
| 2 | How well does `emdash/client` convert the two hardest posts (the one with ten captioned code fences, and the Wayfinder post)? | A written list of what needs hand repair, short enough to do by hand for 5 posts |
| 3 | Does a server-rendered post meet the budget, cache warm and cold? What is the CPU time per request on the current plan? | LCP at most 2.5 s, JS at most 10 KB, total at most 150 KB; no CPU-limit errors on the chosen plan |
| 4 | Do public pages keep the hash-based CSP with no `'unsafe-inline'` while the admin works under its own policy? | Both true, with no CSP violations in the browser |
| 5 | Does `wrangler preview` work with every binding (two D1, R2, KV, `ai`, `send_email`, vars), with `workers_dev: false`, from Workers Builds, for a branch name containing a slash? | A preview URL in the pull-request comment; contact form and questions panel work on it |
| 6 | What does one custom block cost (editor side and renderer)? | Small enough to justify three, or a decision to restructure instead |
| 7 | Can a page live at a nested address such as `/privacy/tempo/`? | Yes, or a routing workaround that keeps the URL |
| 8 | Can Playwright run against a local D1 seeded from a file, in one server? | Seed and start in well under the current fixture build time |
| 9 | Can code blocks keep class-based Shiki highlighting when rendered on the server, and at what CPU cost? | Same markup classes; cost acceptable once cached |
| 10 | Does Cloudflare Access protect `/_emdash/*` on production and previews while public pages stay open to visitors and the CI crawl? | Yes, with documented bypass rules |
| 11 | Do image transforms give the widths and formats the budget was tuned for, and a 1200 px sharing image? | Yes, within the free transform allowance |
| 12 | Can `/api/questions` read a post's text from the site itself (a server route) in place of the built JSON file? | Yes, with the caller still unable to supply text |

If questions 3 or 4 fail, the plan switches to decision 2 option (b) for the failing templates,
or stops. If question 5 fails, slices 2 and 3 wait and the CMS slices use the existing
two-Worker shape (EmDash documents that shape as well).

### Slice 1: constitution 5.0.0

Made with the `speckit-constitution` skill, in its own pull request, before any slice that would
break the current text. "Constitution amendment" below lists the clauses. `CLAUDE.md` gets a
one-line pointer update. No code changes.

### Slice 2: Worker Previews on `dcc-web`

Rewrites issue #82 first, since its text is out of date.

- Update Wrangler to the current release.
- `wrangler.jsonc`: set `preview_urls: true`; add a `previews` block with the preview vars
  (`ALLOW_TURNSTILE_TESTING`, `SITE_ENVIRONMENT`), `ai`, `send_email`, and `DB` pointed at the
  existing `dcc-web-preview` database.
- `scripts/deploy/preview.ts`: apply migrations to the preview database, then run
  `wrangler preview --name <alias>`. Workers Builds on `dcc-web` gets this as its non-production
  command; builds on `dcc-web-preview` are switched off but the Worker is kept.
- `src/lib/site-origin.ts`, `scripts/site-check/preview.ts` and `setup/config.json`: new preview
  address, new check-run name (`Workers Builds: dcc-web`), new alias length.
- Don sets the preview Turnstile secret with `wrangler preview base-config secret put`.
- Setup check items 6, 9, 14, 15 and 16, their sections in `docs/setup.md`, the
  `setup-walkthrough` skill, and the tests that pin the two-Worker shape (`config-files`,
  `site-origin`, `deploy-preview`, `site-check/preview`, the setup-check tests, and the Worker
  `environments` test).
- Clean-up: rely on the 100-preview eviction. A clean-up job on pull-request close would need a
  Cloudflare token in GitHub, which the repository deliberately does not hold.

**Done when** a pull request's preview is served from `dcc-web`, the CI crawl passes against it,
a preview contact submission arrives marked as preview, and production is untouched.

### Slice 3: retire `dcc-web-preview`

After ten merged pull requests or two weeks on the new previews, whichever is later. Don deletes
the Worker in the dashboard; the pull request removes `env.preview`, `previewWorkerName` and the
last tests and docs that name it. The `dcc-web-preview` D1 database stays (D1 has no rename).
Closes #82.

### Slice 4: server foundation

Adds the adapter with no CMS, so adapter problems are found apart from CMS problems.

- `@astrojs/cloudflare`, `output: "server"`, and `prerender = true` on every existing route.
- One Worker entry: the adapter's, with `/api/contact` and `/api/questions` passed to the
  existing handlers. The handler code and its 171 Worker tests stay as they are.
- `wrangler.jsonc` follows the adapter (entry point, assets, `SESSION` KV in production and under
  `previews`); the generated e2e config follows.
- The header contract in `public/_headers` is applied to server-rendered responses by middleware
  as well, with a test that both paths send the same headers.

**Done when** the visual baselines, the budget and the API tests pass unchanged, and a preview
works.

### Slice 5: EmDash installed

- Packages: `emdash`, `@emdash-cms/cloudflare`, `@astrojs/react`, `react`, `react-dom`.
- Resources, created by Don through the setup walkthrough: D1 `dcc-web-content` and its preview
  twin, R2 `dcc-web-media` and its preview twin, KV session namespaces, the
  `EMDASH_ENCRYPTION_KEY` secret, `EMDASH_SITE_URL`, Workers Paid.
- `src/live.config.ts`, the Worker entry re-export, and the admin sign-in from decision 7.
- **The full content model, designed in this slice's plan** and committed as `seed/seed.json`
  (model only) with `docs/content-model.md`. It has to exist before the first production
  request, because the seed applies only to an empty database.
- Off by default: comments, co-editing, sandboxed plugins, the MCP endpoint. The EmDash cron is
  added only if scheduled publishing is wanted; the setup check that reports any cron as a
  problem changes with it.
- Don completes first-time setup on production straight after the deploy. The preview database
  is set up the same day so no empty preview is ever public.
- New setup-check items for the content database, bucket, namespace, secret and admin sign-in.
  The privacy policy gains a line only if anything about visitors changes (nothing should).

**Done when** Don can sign in at `/_emdash/admin` on production, no public route reads from the
content database, and the budget and CSP tests still pass.

### Slice 6: fixture seed, test harness and migration tools

- `seed/fixtures.json`: the fixture posts, projects, pages, career steps, reading paths and Now
  entry that today live as files under `tests/fixtures/`, loaded into a local D1 for Playwright.
- One Playwright server in place of two. The fixture-site build on port 4322 shrinks with each
  content slice and is deleted in slice 11.
- `scripts/migrate-content/`: one-off scripts that read the current files, convert bodies with
  `emdash/client`, upload and relink images, and write drafts. They can be re-run safely (matched
  by slug) and are deleted in slice 12.
- CI checks the committed seed with `emdash seed --validate`.

### Slice 7: backups and copying content

Before any real content depends on the database.

- A written restore procedure and one real restore drill: D1 Time Travel, an offsite SQL dump
  (EmDash documents a four-file export because of its full-text tables), and a copy of the media
  bucket. EmDash's own daily JSON backup cannot be restored, so it is not used.
- `pnpm content:pull`: copy production content to local development and to the preview database
  (decision 9), using EmDash's site package export and import.
- `docs/operations.md` holds all of it, plus the EmDash upgrade routine and how to change the
  content model on production and keep the committed baseline in step.

### Slices 8 to 11: move content

Every content slice follows the same order, so production never shows a gap:

1. Write the tests against the fixture seed (Principle I).
2. Build the templates' new data path (EmDash query, route cache, purge on publish).
3. Run the migration script against production. Entries arrive as drafts. Don checks each in the
   admin and publishes. Nothing public changes yet, because no template reads them.
4. Merge the switch-over pull request. The templates now read EmDash.
5. In the same pull request, delete that collection's files, validators, fixtures, tests and
   author docs.
6. Compare every address in the last static sitemap, and every line of `public/_redirects`,
   against the new site. Every old URL must answer as before.

Edits to a collection are frozen between steps 3 and 4.

**Slice 8, posts.** Body conversion and hand repair; images to the media library with stored
dimensions; code blocks with captions and class-based highlighting; tables in a scroll region;
figures as captioned images; topics (decision 12); listing, series, topic and paginated pages;
related posts; reading time computed from Portable Text; RSS as a server route; drafts and
signed preview links; the questions panel reading its source from a server route (the cache key
changes once, so every question set regenerates once within the usage bucket); the Wayfinder
post (decision 3). Heading anchors must keep their current ids.

**Slice 9, pages, menus and site chrome.** Page entries with a template choice (default, home,
About, contact); the home intro as fields; header and footer menus as EmDash menus, replacing
the `nav` fields and the two landing files; `visible` and `draft` collapse into EmDash's draft
and published states; the nested privacy page; the sitemap and `robots.txt` from EmDash (the
sitemap address changes to `/sitemap.xml`); old-site redirects moved from `public/_redirects` to
Astro's `redirects` config so they stay reviewed code; the 404 page; site-wide `noindex` on
previews decided at request time from `SITE_ENVIRONMENT`, not at build.

**Slice 10, project stories.** The four parts become four rich-text fields. The Options
comparison becomes structured fields (constraints, options, one marked as chosen, an answer per
cell, the "why" paragraph). That removes `validateProjectStory`, `checkOptions` and the
`project-parts` Markdown plugin. `replacedBy` becomes a relation. Diagrams follow decision 11.

**Slice 11, the rest.** Career steps, reading paths (relations to posts and projects) and the
Now entry move. The assessment definition becomes a data module. Then `src/content/`,
`src/content.config.ts`, `@astrojs/mdx`, `@astrojs/markdown-satteri`, `@astrojs/sitemap`, the
image-folder check, draft asset pruning, the fixture-site builder and `tests/helpers/content.ts`
are removed.

### Slice 12: test suite consolidation

See "Test simplification". Finishes the deletions, simplifies the CI tiers, regenerates the
visual baselines on both platforms once, re-measures the gate and rewrites `docs/testing.md`.

### Slice 13: documentation, skills and issues

See "Documentation overhaul". Also retires the `/content` skill, updates the other pipeline
skills and `CLAUDE.md`, decides on a draft-only agent token (decision 14), closes #122 (publishing
Work with me becomes a click) and re-scopes the open content issues (#160, #161, #164, #168,
#170, #171, #178, #189) so they are specified against the CMS.

## Functionality that may be lost

"After" is what the plan as recommended would leave. "Mitigation" is what the plan does about it;
"accepted" means nothing.

### Guarantees about content

| # | Today | After | Mitigation |
|---|---|---|---|
| 1 | Invalid content fails the build with a message naming the file. About 30 rules: strict schemas, real dates, topic typos, duplicate addresses, missing images, no level-1 heading, alt text on every image, and more. | A bad edit is caught only if a field rule catches it on save. EmDash fields support required, length, pattern, range, unique and fixed options. Everything else can reach the live page. | Field rules for what they cover. Templates render defensively (skip a missing reference, never error). The rest is accepted. |
| 2 | Cross-entry rules: a reading path cannot name a missing post, a career step cannot link a draft, a retired project's replacement must exist, menu positions cannot clash, at most four paths, exactly one Now entry. | Not enforced. Relations stop a link to a missing entry in the editor, but not a link to a draft. | Templates drop what they cannot resolve. Accepted otherwise. |
| 3 | A page address cannot collide with a code route (`prerenderConflictBehavior: "error"` and a file-system check). | A page slug could shadow or be shadowed by a route. | Reserved slugs as a field pattern. |
| 4 | Project stories are checked for shape: four parts in order, one Options table, exactly one chosen option, yes, partly or no in every cell. | The shape is the form itself, so most of this cannot be got wrong. Free-text cells lose the yes, partly or no check unless they become a select. | Structured fields. This is a net gain. |
| 5 | Wayfinder: the post's From and To lines must equal the assessment data, and anchors must match headings. | Not checked. | A unit test on the data module for what stays in code. The post text is accepted as unchecked. |
| 6 | Unused images, stray image folders and draft-only assets are detected or pruned at build. | Unused media stays in the bucket until removed by hand. | Accepted. |

### Review, history and recovery

| # | Today | After | Mitigation |
|---|---|---|---|
| 7 | Every content change is a pull request that Don approves, with a branch preview of exactly what will ship. | A change is live when Don presses Publish. No pull request, no CI run. | Decision 4: only Don publishes; signed preview links show a draft on the real site first. |
| 8 | Git history, blame and diff for every sentence; `git revert` undoes a change. | EmDash revisions per entry. One open bug (emdash#4028): saving a draft of a published entry puts its SEO fields and taxonomy terms live at once, and revisions do not record them. | Backups (slice 7). Accepted otherwise (decision 5). |
| 9 | One commit can change a template and the content that needs it, and one revert restores both. | Code and content change separately. Restoring the database to a point in time rewinds all content, not one entry. | Order of work in each slice (content first, code second). Accepted. |
| 10 | The content model is code, reviewed like code. | The model lives in each database and is changed by hand or by script per environment; environments can drift. | The committed seed and `schema.json` baseline, and a documented routine in `docs/operations.md`. Drift remains possible. |
| 11 | Content is in the repository, so an agent can read, search and edit it with no credentials, and Don can write offline. | Reading content needs the site and a token. No offline writing. | Decision 14, later. `pnpm content:pull` for local reading. |

### Writing features

| # | Today | After | Mitigation |
|---|---|---|---|
| 12 | Thirteen components can be placed anywhere in a body, with props and slots. | Single-use widgets are fixed in their template. At most three custom blocks. `WideImage`, `FullImage`, `Lead` and `CallToAction` are dropped unless a real page needs them (today only the sample post and the hidden Work with me page use them). | Decision 3. |
| 13 | Inline HTML in prose (`<kbd>`, `<abbr>`, `<sub>`, `<mark>` and so on) and footnotes. Only the sample post uses them. | Not available in the editor. HTML blocks exist but strip `style` and scripts. | Accepted; the sample post is retired. |
| 14 | Code blocks are highlighted at build by Shiki with class-based colours, and take a `caption`. | EmDash renders a plain `language-*` class. Highlighting needs our own renderer running on the server. | A renderer override, priced in the spike (question 9). If too slow, highlight once and cache. |
| 15 | Heading ids come from Astro's slugger; links to `#headings` and the Wayfinder anchors rely on them. | A different renderer may produce different ids, silently breaking inbound anchor links. | The heading renderer uses the same slugger; a test pins it. |
| 16 | Project stories are written as plain Markdown. | They are filled in as a form. | A change of habit, not a loss of output. |
| 17 | Diagrams with embedded Inter subsets can be added with any content change. | Still a pull request (decision 11); a story and its diagram ship separately. | Accepted. |
| 18 | The contact page's note and privacy link are written in MDX with exact markup, placed outside the form because of how Turnstile handles focus. | The contact template owns that markup; the note becomes a text field. | Template code. |

### Serving, performance and security

| # | Today | After | Mitigation |
|---|---|---|---|
| 19 | No page view runs code or touches a database. Nothing to be down except the asset layer. | An uncached view runs the Worker and reads D1. A D1 or Worker fault can now take pages down. Each deploy starts with an empty cache unless `cross_version_cache` is set. | Edge caching with purge on publish. Workers Paid. Spike question 3. |
| 20 | Published changes appear when the deploy finishes, deterministically. | A purge is rate limited (5 a minute, burst 25) and a limited purge fails silently, so a page may stay stale until its cache lifetime ends. | A short cache lifetime with revalidation. |
| 21 | Every image is resized at build by sharp, at widths and qualities tuned to the budget, with dimensions known. Sharing images are generated at 1200 px. | Images are resized on request by Cloudflare Images. The free allowance is 5,000 unique transformations a month; past it, originals are served. | The site has few images; watch the allowance. Budget re-tuned in slice 8. |
| 22 | One strict CSP everywhere: hashes, no `'unsafe-inline'`. | The public pages keep it. The admin under `/_emdash/` runs with EmDash's own policy, which allows inline scripts and styles. | Scoped to the admin path and behind sign-in. Spike question 4. Needs constitution wording. |
| 23 | `public/_headers`, `public/_redirects` and the static 404 page are applied by the asset layer for free. | Server-rendered responses get none of them automatically. | Middleware for headers, Astro `redirects`, a server 404; each with a test. |
| 24 | No sign-in surface. The only server code is two small endpoints. | An admin UI and about 216 API routes on the production hostname, plus React in the build and a dependency that releases every one to two weeks. No security advisories published so far. | Decision 7. Dependabot scope widened to npm for these packages. |
| 25 | Whether a build is indexable, and whether drafts exist in it, is fixed at build time and cannot be wrong at run time. | Both are request-time decisions. | A test that preview responses are `noindex` and never serve unpublished entries to visitors. |
| 26 | Runs within Cloudflare's free plans. | Workers Paid; possible Images charges if the allowance is exceeded. | Decision 6. |
| 27 | The only stored data is a question cache. | The content database also stores Don's admin account, sessions and an activity record. No visitor data, provided comments and forms plugins stay off. | Stated in the constitution and checked in slice 5. |

### Previews, tests and workflow

| # | Today | After | Mitigation |
|---|---|---|---|
| 28 | A branch preview shows that branch's content, drafts included, exactly as it would ship. | A preview shows the branch's code against the shared preview copy of content, which may be stale. Drafts are previewed on production by signed link. | `pnpm content:pull` to refresh. |
| 29 | Previews are fully separate from production (another Worker). | Previews are deployments of the production Worker in open beta. A fault in the feature, or a mistake in the `previews` block, is closer to production. | Slice 3 keeps the old Worker until the new path has soaked. Rollback below. |
| 30 | CI checks the real content on every change: accessibility of real pages, a link crawl of the preview, the budget on real templates. | CI sees fixture content only. Real content is checked by nobody unless we add a check. | Run the existing crawler against production on a schedule or by hand. Accessibility of real content is accepted as unchecked. |
| 31 | The `/content` skill and the content-only CI tier let an agent make a content change end to end. | Both retired. An agent drafts through a token at most. | Decision 14. |
| 32 | A menu change moves the shell baselines, which forces a reviewed visual diff. | A menu change is an admin edit with no visual check. | Accepted. |
| 33 | Local development needs nothing but the repository. | It needs a local database with content, and EmDash reports slow reloads on Cloudflare in development (emdash#4038). | `pnpm content:pull` and the fixture seed. |

### What does not change

Every public URL, the RSS address, the contact form and its Worker code, the questions panel's
behaviour, the self-assessment, the theme, the client scripts and the design. There is no search,
JSON-LD or view counter to lose.

### What is gained

Writing in an editor with drafts, revisions, scheduling and a live preview link; publishing in
seconds without a branch; an image library; a project form that cannot produce a malformed
story; built-in redirects when a slug changes; and, if wanted later, full-text search and
structured data. In the codebase: no content schemas, validators or Markdown plugins, one test
server in place of two, and no second Worker.

## Test simplification

Figures are from a count of the suite on 2026-12-01. Lines are exact; the split between groups is
a first pass and mixed files are estimated.

| Group | Files | Lines | Plan |
|---|---|---|---|
| Content validation (schemas, file rules, real-file readers, author-doc guards) | 40 | 4,537 | Delete, slice by slice. A handful of product rules survive as field rules in the seed. |
| Fixture and guard machinery (`fixture-site.ts`, the fixture-site tests, `helpers/content.ts` and its test, the real-content guard, the content-tier guard, `config-mdx`) | about 11 | about 1,450 | Delete in slices 11 and 12. With no real content in the repository, the rule "tests never name real content" enforces itself. |
| Content-coupled (7 build tests, 10 Playwright specs that derive expectations from real files) | 17 | 5,188 | Rewrite against the fixture seed, with fixed expectations. Aim to cut the two largest specs (`blog.spec.ts`, `self-assessment.spec.ts`) while doing so. |
| Two-Worker and preview shape (`config-files`, `site-origin`, deploy and setup-check tests) | about 12 | part of 10,267 | Rewrite in slices 2 and 3. |
| Rendering: component tests, pure logic, layout, theme, accessibility templates, visual | 128 | 14,632 | Keep. Fixture-site specs move to the seeded server. |
| Worker and API | 25 | 3,929 | Keep. One change: the questions source. |
| Setup check, CI and repository guards | about 60 | most of 10,267 | Keep; unrelated to content. |

What the gate looks like afterwards:

- **No `build` Vitest project.** Its 20 real Astro builds and 12 syncs exist to prove that file
  rules are wired into the loader. The behaviours it also covered (sitemap, feed, drafts per
  environment, indexing, question source) become integration tests against the running Worker.
- **One Playwright server**, seeded from `seed/fixtures.json`, replacing the real-content server
  on port 4321 and the fixture build on port 4322. This also ends the port collisions between
  parallel worktrees.
- **Three CI tiers, not four:** skip-safe, docs and full. The content-only tier has nothing left
  to classify. `changed-paths.ts` and its 545-line test shrink.
- **New, small:** the seed validates in CI; templates tolerate missing references; previews are
  `noindex` and hide unpublished entries; server responses carry the header contract.
- **Visual baselines:** all 156 are regenerated once, in slice 12, after the Portable Text
  renderer has settled. Until then each content slice refreshes only the shots it moves.
- **`docs/testing.md`** loses the 200-line contract-row mapping, the build budget and the dated
  gate-time history, and keeps the layer table, the placement rule and one current measurement.

The target is a gate that is shorter than today's (CI 6:15, local 5:39), measured in slice 12.
No number is promised before the spike shows how long a seeded server takes to start.

## Documentation overhaul

| File | Lines | Plan |
|---|---|---|
| `docs/posts.md`, `docs/pages.md`, `docs/projects.md` | 724 | Replace with one `docs/writing.md`: how to write, preview and publish in the admin, what each field is for, images, code blocks, drafts. Their guard tests go with them. |
| `docs/content-model.md` | new | Every collection and field, what the templates expect, and which rules are enforced on save. The reviewed description of a model that no longer lives in code. |
| `docs/operations.md` | new | Backups and restore, copying content between environments, changing the model on production, upgrading EmDash, what to check after a publish. |
| `docs/testing.md` | 631 | Rewrite, as above. |
| `docs/setup.md` | 785 | Rewrite the sections for the Worker, Workers Builds, preview no-index, analytics and contact bindings; add sections for the content database, media bucket, session store, encryption secret, admin sign-in and Workers Paid. Stays one section per setup-check item. |
| `docs/design-source.md` | 123 | Light edit: the "Content structure" section. |
| `docs/design/*` | 457 plus 60 images | Closed design comparisons with old preview addresses. Proposal: delete. Don's call. |
| `docs/emdash-roadmap.md` | this page | Delete when slice 13 merges; its lasting content moves to `docs/operations.md` and `docs/content-model.md`. |
| `CLAUDE.md` | 81 | Remove the `/content` pipeline; describe the one-Worker preview; add where content lives and that agents do not publish. |
| `.claude/skills/content` | 124 | Retire in slice 13. It stays usable for collections that have not yet moved. |
| `.claude/skills/{deliver,tweak,squash,chore}` and `_shared/` | | Light edits: preview address, the triage lines that mention content schemas and `/content`, the verify tiers, the fixture-site wording in `visual-baselines.md`. |
| `.claude/skills/setup-walkthrough` | 201 | Rewrite the database and secret steps. |
| `specs/` and `.specify/chores/` | | History. Left as they are; `docs/testing.md` stops pointing into them. |
| `VOICE.md` | 186 | No change. It still governs prose, wherever it is typed. |

## Constitution amendment

A major version (4.0.0 to 5.0.0), because two principles are redefined. It is made with the
`speckit-constitution` skill and reviewed as its own pull request. The table says what each
change must achieve; the skill produces the wording.

| Clause | Why it cannot stand | What the new text needs to say |
|---|---|---|
| VI. Content as Files: "All public content lives in the Git repository as Markdown or MDX", "There is no CMS and no database for public content", "Invalid content fails the build" | The plan is the opposite of each sentence. | Retitle. Authored content lives in EmDash (D1 and R2). Code, configuration and the model's baseline live in Git. Only Don publishes. Field rules replace build failure, and templates must not fail on bad content. Backups are required. |
| V. Static by Default: "Every public page is prerendered at build time. There is no server-side rendering for public content", and the closed list of `/api/` endpoints | Pages are rendered on request; the admin and its API are new server code. | Public pages are server-rendered and served from the edge cache, with the same no-JavaScript and minimal-script rules. Name the admin under `/_emdash/` as permitted server code, limited to signed-in use. Keep the endpoint list and add to it. |
| VIII. "Only `/api/*` invokes Worker code; every other request is served as a static asset" | False after slice 8. | Say what runs Worker code and that static files are still served directly. |
| VIII. "Worker configuration, D1 migrations and Cron Triggers are committed and applied through CI, never by hand" | Content and model changes are made in an admin UI; EmDash applies its own migrations. | Scope the rule to code and infrastructure. Say how the model is changed and recorded. |
| VIII. "Usage stays within Cloudflare's free plan limits" and the product list | Workers Paid, R2, KV and Images are added. | Name the products and the plan; keep the indexed-query rule. |
| II. Automated Release Gate: "Nothing reaches production unless…" and "Every branch gets a preview deployment" | A publish reaches production with no CI run. | Scope the gate to code and configuration. Keep the preview rule, worded without naming a mechanism. |
| III. Human Review of Every Change | Content changes are no longer pull requests. | Add: content is reviewed by the act of publishing, which only Don does; agents create drafts. |
| I. Test-First: "content schemas" and the list of layers | The schema and build layers lose their subject. | Replace with the seeded integration layer; keep everything else. |
| IV. First-Party Before Custom | EmDash replaces a first-party Astro feature. | No change to the principle. The amendment records the reason: content collections cannot give an editor, drafts with preview, or publishing without a deploy. |
| VII. Private Data | An admin account and sessions are stored. | Say that the only stored account is the site owner's and that no visitor data is added. |
| IX. Cost Ceiling | Workers Paid. | Probably no wording change; the amendment states the new monthly cost. |
| X. Accessible, Fast and Private | A new surface that is not a public page. | Say that the standards apply to public pages and that the admin is outside them. |
| Technology Constraints, Security Baseline, Development Workflow | They name static hosting, `public/_headers` and build tests. | Bring into line: adapter and EmDash in the stack, the header contract applied to both paths, admin sign-in as a control, the test placement wording. |

## Risks

| Risk | Likelihood | What it would cost | What the plan does |
|---|---|---|---|
| Server-rendered pages miss the performance budget or need `'unsafe-inline'` | Medium | The recommended rendering model | Spike questions 3 and 4; fallback to prerendering |
| Worker Previews breaks or changes while in beta | Medium | Blocked pull requests, since the preview crawl gates every merge | Soak before slice 3; rollback below; pin Wrangler and upgrade deliberately |
| EmDash changes faster than the site can follow | Medium | Upgrade work every few weeks, or falling behind on fixes | Stable 1.x policy; an upgrade routine; no plugins beyond our own blocks |
| Model drift between production, preview and local databases | High over time | Pages that work on a preview and fail on production | Committed baseline and a written routine; previews seeded from production |
| A bad publish with no gate | Certain to happen eventually | A broken or wrong page, live | Defensive templates, revisions, preview links |
| Monthly cost exceeds USD 13 | Low | A constitution breach | Decision 6 confirmed before slice 5 |
| The migration loses or mangles content | Medium for 5 posts with rich bodies | Hand repair | Drafts first, Don reads every entry before publishing, files are deleted only after the switch |
| The work stalls half way | Medium | Two content systems and two test fixtures at once, which is worse than either | Every slice leaves production working; slices 8 to 11 are planned as one run |

## Rollback

- **Slices 2 and 3.** Until slice 3, switch Workers Builds on `dcc-web-preview` back on and
  revert the slice 2 pull request. After slice 3, the fallback is EmDash's documented
  named-environment shape, which means recreating a preview Worker.
- **Slices 4 to 7.** Revert the pull request. No public page depends on the database yet. The
  Cloudflare resources can stay or be deleted.
- **Slices 8 to 11.** Each can be reverted on its own until the next one merges, because the
  revert restores that collection's files along with its templates. Edits made in the CMS after
  the switch would need copying back by hand. After slice 11 removes the file content system,
  going back means a new migration in the other direction.

The point of no easy return is the merge of slice 8. The spike and slices 1 to 7 are the time to
change course.

## Sources and confidence

- **Repository facts** come from four read-only inventories of `main` 553cb617 (content model,
  tests, docs and skills, Worker and deploy). The constitution clauses quoted here were read
  directly. Test classification is a first pass by file header and imports.
- **EmDash facts** come from the docs source in the `emdash-cms/emdash` repository at commit
  `35d40a3` (the folder that builds docs.emdashcms.com), the npm registry, and GitHub issues.
  The preview-deployments, field-validation and schema-evolution pages were read directly for
  this plan. Version 1.6.0 and the open state of emdash#4218 were confirmed by direct query.
- **Worker Previews facts** come from the Cloudflare docs and the Wrangler changelog, read
  through a tool that summarises pages, so exact wording should be rechecked against
  <https://developers.cloudflare.com/workers/previews/> before it is relied on. The open-beta
  label was confirmed in the installed Wrangler's own help output, and the open state of
  workers-sdk#16775 by direct query.
- **Not verified by anyone, and so in the spike:** performance and CPU cost of server rendering
  for this site; the size of the Worker bundle; whether the strict CSP survives; nested page
  addresses; seeding a local D1 for tests; whether Access can protect only `/_emdash/*` on
  previews; `send_email` under a `previews` block; how Workers Builds names a preview for a
  branch with a slash; whether a mistake in the `previews` block can fail a production deploy.
- **Current Cloudflare spend** against the USD 13 ceiling was not checked.

Key pages:
[EmDash on an existing project](https://docs.emdashcms.com/existing-project/),
[EmDash on Cloudflare](https://docs.emdashcms.com/deployment/cloudflare/),
[schema evolution](https://docs.emdashcms.com/deployment/schema-evolution/),
[route caching](https://docs.emdashcms.com/deployment/route-caching/),
[Astro route caching](https://docs.astro.build/en/guides/caching/),
[backups](https://docs.emdashcms.com/guides/backups/),
[why EmDash, and when it does not fit](https://docs.emdashcms.com/why-emdash/),
[Worker Previews](https://developers.cloudflare.com/workers/previews/),
[Previews resources and limitations](https://developers.cloudflare.com/workers/previews/resources/).
