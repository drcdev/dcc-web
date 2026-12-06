# Implementation Plan: Serve pages, menus and site chrome from EmDash

**Branch**: `055-pages-from-emdash` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/055-pages-from-emdash/spec.md` (issue #222, slice 9 of
`docs/emdash-roadmap.md`), reconciled with slice 10 as merged.

## Summary

Pages move from MDX files to EmDash's `pages` collection, and the header and footer move to EmDash's
`header` and `footer` menus. One on-request catch-all route (`src/pages/[...slug].astro`) finds the published
page whose `path` is the address and draws it with the template its `template` field names (default, home,
About, contact); it replaces today's built catch-all and the separate home and About routes. Every page
that shows the shell reads the menus through EmDash's `getMenuWithCacheHint`, so it carries the menu tags
EmDash purges on every menu write (research R1: the earlier risk is settled, a menu change shows within a
minute when the purge works) and the `pages` tag. Menu links to pages are EmDash reference items, mapped to
each page's `path` because the `pages` collection has no URL pattern (R2). The assessment page and the
not-found page move to on-request drawing; `not_found_handling` is removed so every address with no static
file reaches the Worker (R6, R7). The sitemap is the site's own `/sitemap.xml` (EmDash's lists no code route
and gives pages the wrong address, R3), the three old sitemap addresses forward to it, `robots.txt` names
it, the old-site redirects move into Astro's `redirects` config (R9), and `noindex` on previews is decided
per request from `SITE_ENVIRONMENT` (R11). The migration writes About, Work with me, the home body and the
contact note in their new shapes and writes the two menus; Don runs one guarded round script, preview then
production, which also applies the `path` rule change (R8, R10). The same PR deletes the page files, the
landing files, their schemas, validators, fixtures, tests and docs, `public/_redirects`, the old sitemap
routes and the five page-only section components.

## Technical Context

**Language/Version**: TypeScript (strict), Astro 7.4, Node 24 (`.nvmrc`), Bash for Don's round script

**Primary Dependencies**: `emdash` 1.7.0 (query API with `where`, `getMenuWithCacheHint`, menu item API,
preview tokens, route-cache purge, field API), `@astrojs/cloudflare` 14.4.9 (`cacheCloudflare()`, `IMAGES`,
redirects into `_redirects`), Astro `redirects` and route caching, Tailwind CSS. No new package;
`@astrojs/sitemap` leaves the Astro config (the package goes in slice 11).

**Storage**: D1 `dcc-web-content` (pages, menus, model), R2 `dcc-web-media` (5 pictures), Workers Cache.
Previews: the shared preview copies.

**Testing**: Vitest (unit, component, `build`), Playwright on the seeded 4322 server (`sections` project
plus `a11y`, `visual`, `budget`), a unit-tested stub for the round script, `scripts/site-check` capture and
compare after the deploy.

**Target Platform**: one Cloudflare Worker on Workers Free (`dcc-web`), `www.doncoleman.ca`; Worker Previews
behind Access.

**Project Type**: web site (Astro with the Cloudflare adapter, EmDash inside it).

**Performance Goals**: home, About, contact and default pages meet the mobile budget (SC-005) on the seeded
server; a cache hit runs no Worker code; a page or menu change shows within 1 minute when the purge works and
6 minutes in every case; an uncached page makes a fixed number of D1 queries, at most 15 (FR-006), measured
once (quickstart step 4), hard limit 50; the not-found render reads only the menus and the page list
(FR-006a).

**Constraints**: hash-based CSP; WCAG 2.2 AA; readable with JavaScript off; Workers Free (10 ms CPU, 50
queries, 100,000 requests a day); no plugin, custom block or new site renderer; no `locals.emdash` reads
(slice 10 R2); no built page rewritten as served.

**Scale/Scope**: 8 pages (7 published, 1 draft), 8 menu links, 5 pictures; sized for 100 pages. About 70
test files deleted, rewritten or trimmed ("Test plan").

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1. Result: PASS on every principle and on the
Transition section, with four custom pieces justified under Principle IV (Complexity Tracking).*

### I. Test-First — PASS

Every code and configuration change starts with a failing test at its layer ("Test plan"): the catch-all,
templates, menus, sitemap, robots, redirects, not-found and `noindex` against the seeded server with
cookie-less requests (the integration layer the principle names for CMS content); the mapping, redirects
module and middleware as unit tests; the bundling as a build test; the round script and model step against
stubs. The committed baseline change (the `path` rule, fixture pages and menus) is under the seed tests.
Writing and publishing the eight pages is content and has no test of its own.

### II. Automated Release Gate — PASS

The code passes the full gate in CI before merge. Pages and menus reach production by Don's publish, without
CI, as the principle allows. The preview is behind Access and reads the shared preview content. No check is
skipped or loosened: tests that covered only deleted code go with it, every browser check of behaviour that
still ships is ported to the seeded server (the port table below names each), and the address comparison
gets a named list of accepted differences rather than a looser match (GA3).

### III. Human Review of Every Change — PASS

The PR is opened from `drc-agents`, needs Don's approval, and auto-merge is armed only after the reference
commit (quickstart step 6). Only Don publishes: the migration writes drafts and menu items, the model step
changes one rule, and Don runs both. No agent holds a content token.

### IV. First-Party Before Custom — PASS with four justified pieces

Astro Docs MCP was available and used; pages are named in `research.md`.

| Capability | First-party option used | Custom code, and why the first-party option falls short |
|---|---|---|
| Read pages | `getEmDashCollection("pages", { where: { path } })`, `getEmDashEntry` | a mapping to `PageView` only |
| Menus | EmDash menus, `getMenuWithCacheHint`, admin menu editor, published-only filter | mapping `/pages/<slug>` to the page's `path` (R2): `pages` has no URL pattern and a pattern cannot hold a nested address |
| Purge on menu or page change | EmDash's `invalidateRouteCache` with `emdash:menu:<name>` and `pages` | none |
| Route cache | Astro route rules, `cacheCloudflare()` | none |
| Draft previews | EmDash signed links (`/pages/<id>` by the admin's fallback) | accepting that address in the catch-all (R5) |
| Bodies | EmDash `<PortableText>` and built-in blocks via `EntryBody.astro` | none new (`BlockTable` since slice 6) |
| Images | EmDash `<Image>`, Astro `/_image` with `IMAGES` | none |
| Sitemap | EmDash `/sitemap.xml` considered (R3) | the site's own `/sitemap.xml`: EmDash's is an index of per-collection children, lists no code route, gives pages `/pages/<slug>`, caches an hour with no tag; plus a `sitemap-[collection].xml` file that forwards the old names and stops EmDash's children |
| `robots.txt` | EmDash's considered (R12) | the site's own: EmDash's always adds `Disallow: /_emdash/`, which FR-017 forbids |
| Redirects | Astro `redirects` config (the adapter also writes them to `_redirects`) | none |
| Not-found | Astro on-request `404.astro`, `Astro.rewrite` | none |
| Which requests run the Worker | Cloudflare static assets with no `not_found_handling` | none |
| `noindex` on previews | Workers `env` binding (`SITE_ENVIRONMENT`) | the header line in the existing middleware and the `Seo.astro` default |
| `path` rule on two live databases | EmDash field API (the CLI cannot change a field) | `scripts/operations/page-model.ts`, as slice 10's `project-model.ts` |
| Migration | slice 6 CLI, EmDash menu item API | new page shapes in `mapPages` and a menu writer (FR-012) |

No new package, plugin, custom block or site renderer.

### V. Cached by Default — PASS

Every page that shows CMS content (pages, and now every page with the shell, since the menus are CMS
content) is drawn on request and served from the edge cache with the 5-minute lifetime; a hit runs no
Worker code. Publishing purges `pages`, a menu write purges the menu tags (R1). The not-found and error
answers are never cached (FR-005). No public page is left prerendered, so the "shows no CMS content →
prerendered" rule has no page to apply to; the constitution's wording on this is issue #243, not amended
here. Added server routes are public read routes in Principle V's list (pages, the sitemap, the robots
file) and the not-found answer they give. No client JavaScript is added.

### VI. Content in the CMS, Code in Git — PASS

Pages, menus and their pictures live in EmDash; templates, the redirects, the reserved addresses and the
site's sitemap code stay in Git. The model change (the `path` rule) is applied by Don preview first, and
this PR updates the committed baseline. Bodies are built-in blocks only; the home widgets, the career
timeline and the contact form are placed beside a body, never inside one. Visitors never see a draft.
Templates leave out what they cannot use (lost rules 7, 8, 9, 32). The restore was done in slice 7. Nothing
is mirrored to Git; the files are deleted in this PR.

### VII. Private Data — PASS

No visitor data is added. The contact form is unchanged. Cached pages carry no `Set-Cookie` (GC4); cache
keys and tags hold no visitor data (GC6). Preview links carry a signed entry id only.

### VIII. Cloudflare Best Practices — PASS

One Worker. The `wrangler.jsonc` change (`not_found_handling` removed, `run_worker_first` shortened) is
committed and applied by CI. The model change is Don's, by committed script, preview first, baseline in the
PR. Previews bind only preview resources. No account change, binding, Access application or resource is
needed. The site stays on Workers Free; the uncached 404 render is the one new CPU exposure (R6), bounded
as FR-006a sets (never cached, no page lookup for an address the `path` rule could never hold, only the
menu and page-list reads, its query count measured with the others) and otherwise covered by the accepted
risk and the Workers Paid fallback. D1 reads are EmDash's indexed queries in a fixed count
(`path` is a unique field).

### IX. Cost Ceiling — PASS, USD 0 a month added

Research R16 itemises it. The PR body states USD 0.

### X. Accessible, Fast and Private — PASS

Every template, the not-found page and the menus are under the axe, visual and budget checks on the seeded
server at 390 and 1280 px in both themes. No new script or third party.

### XI. Spec Kit Workflow — PASS

One feature on `055-pages-from-emdash`. Slice 10 merged first (spec Q1); this branch already holds it
(merge `07b78c60`). No sibling slice is running that edits the same files; if one starts, the shared files
are the ones slice 10 listed (roadmap "Files slice 9 is likely to conflict on"), and this branch replaces
both of the append-only lists it named, so a conflict there keeps this branch's version and re-adds any new
entry the other side made.

### Transition to the CMS — PASS

- **Content in files**: career steps, reading paths, Now and the assessment definition stay files with their
  schemas until slice 11; their validators are kept.
- **One home for each collection**: this PR deletes the pages and landing collections, their files, schemas,
  validators and fixtures (FR-026). No page is served from both places: the catch-all reads only EmDash.
- **Prerendering**: pages, the assessment page and the not-found page move in this slice, the slice that
  moves the menus they show.
- **Backups first**: the restore was done in slice 7; Don takes backups A and B in this slice's rounds.
- **Previews**: served from the production Worker behind Access (slice 2); unchanged.
- **Stack**: nothing new.

### Security Baseline — PASS

On-request pages get the header contract from `header-middleware.ts` (the equality test holds); the CSP stays
hash-based; the admin and previews stay behind Access; preview responses are `no-store`, `no-transform` and
`noindex`.

### Development Workflow — PASS

Each test task names its layer; second layers carry a reason. Astro choices cite the docs. Out-of-scope work
is in the spec's follow-up list and below.

## Project Structure

### Documentation (this feature)

```text
specs/055-pages-from-emdash/
├── plan.md                  # this file
├── research.md              # Phase 0
├── data-model.md            # Phase 1
├── quickstart.md            # Phase 1: validation and Don's order of work
├── contracts/
│   ├── public-routes.md     # routes, Worker routing, caching, menus, indexing, comparison
│   └── page-rendering.md    # templates and the shell
├── reference/               # captured from production before the merge (FR-021)
└── tasks.md                 # Phase 2 (speckit-tasks)
```

### Source code (what changes)

```text
wrangler.jsonc                       # no not_found_handling; run_worker_first = /api/*, /_emdash/*, /_image
astro.config.mjs                     # redirects from src/config/redirects.ts; sitemap integration and
                                     #   drawnOnRequest/draftPages/customSitemaps removed
src/config/cache.ts                  # CACHE_ROUTES: + /[...slug], /interactive/wayfinder, /sitemap.xml, /robots.txt;
                                     #   - /, /about, /sitemap-writing.xml
src/config/redirects.ts              # NEW: the 24 _redirects lines as Astro redirects (R9)
src/config/navigation.ts             # loses landingPages; keeps socialNavigation
src/lib/content-model.ts             # PAGE_RESERVED_SEGMENTS + 500, pages; PAGE_PATH
src/lib/site-environment.ts          # NEW: isPreviewEnvironment() from cloudflare:workers env (R11)
src/lib/header-middleware.ts         # X-Robots-Tag: noindex on previews
src/lib/cms/pages.ts                 # NEW: getPageByPath, getPagePreview, getPublishedPages → PageView
src/lib/cms/navigation.ts            # NEW: getSiteNavigation() → menus + cache hint (R1, R2)
src/lib/cms/failure.ts               # answerNotFound rewrites to the on-request /404
src/lib/cms/cache.ts                 # a helper adding the shell tags
src/lib/cms/sitemap.ts               # NEW (moved from sitemap-writing.xml.ts): the address list
src/pages/[...slug].astro            # on request: lookup, preview, template choice (R4, R5)
src/pages/404.astro, 500.astro       # on request, getSiteNavigation
src/pages/interactive/wayfinder.astro# on request
src/pages/sitemap.xml.ts             # NEW
src/pages/sitemap-[collection].xml.ts# NEW: 301 for index, 0, writing; 404 otherwise
src/pages/robots.txt.ts              # on request, origin-relative sitemap line
src/pages/writing/**, projects/**    # getNavigation → getSiteNavigation (every caller in the inventory)
src/components/post/SeriesPage.astro # same
src/layouts/templates/               # NEW: DefaultPage, HomePage, AboutPage, ContactPage (from today's
                                     #   PageEntry, index.astro, about.astro and the contact body)
src/layouts/PageLayout.astro         # isPreview in place of draft; takes PageView
src/components/SiteHeader.astro, SiteFooter.astro  # MenuLink[] props
src/components/Seo.astro             # noindex default from site-environment; sitemap link → /sitemap.xml
seed/seed.json, seed/fixtures.json   # path rule; fixture pages and menus (data-model section 5)
tests/fixtures/server/preview-link.ts# collection=pages → /pages/<id>/?_preview=
scripts/migrate-content/entries.ts   # mapPages new shapes (FR-012); per-page counts of paragraphs, headings,
                                     #   list items, links and pictures, file vs entry, in the report (FR-012, SC-002)
scripts/migrate-content/menus.ts     # NEW: menu items from nav and landing settings
scripts/migrate-content/write.ts, cli.ts  # menus after pages for --collection pages
scripts/operations/page-model.ts     # NEW: the path rule via the field API
scripts/operations/migrate-pages.sh  # NEW: Don's round script on lib/migrate-round.sh
scripts/site-check/reference.ts, cli.ts   # --accept sitemap-move; capture requires --redirects <file> (the
                                     #   default public/_redirects is deleted; the capture passes origin/main's copy)
tests/fixtures/redirect-lines.ts     # NEW: today's 24 _redirects lines as test data (module test, seeded rows)
scripts/build-fixture-site.ts        # no page files copied; no FIXTURE_PAGES
scripts/ci/changed-paths.ts          # drop src/content/pages and docs/pages.md
```

**Deleted in the same PR (FR-026).** `src/content/pages/**` (eight page files, two landing files, the About
images folder; the home photo `src/assets/don-coleman.jpg` stays only if a template or the sharing image
still names it, checked in tasks), the `pages` and `landing` collections in `src/content.config.ts`,
`src/content/collections/page-rules.ts`, `landing-rules.ts`, `src/lib/pages.ts`,
`src/lib/content/navigation.ts` (`buildMenus`), `src/lib/content/draft-pages.ts`, `src/lib/on-demand-pages.ts`,
`src/lib/content/body.ts` (`validatePageBody`), `assertPageAddressesFree` and the page-only parts of
`src/lib/content/addresses.ts`, `twins.ts`, `images.ts` and `schema-fields.ts` (`navField`),
`src/components/page/PageEntry.astro`, `src/components/sections/{SideImage,Lead,CallToAction,WideImage,FullImage}.astro`,
`src/components/sections/schemas.ts` and `validate.ts` (and the five from `index.ts`; the registry goes if
nothing else reads it), `src/pages/index.astro`, `src/pages/about.astro`, `src/pages/sitemap-writing.xml.ts`,
`public/_redirects`, `tests/fixtures/pages/**` (with `broken/`), `docs/pages.md`, and `src/lib/build-mode.ts`
and `src/lib/prune-unreferenced-assets.ts` if nothing left imports them. Kept: `Now`, `StartHere`,
`RecentWriting`, `CareerTimeline`, `ContactForm`, `src/lib/nav.ts`, `scripts/migrate-content/` and the round
scripts (until slice 12). Each deletion is done last in the code removal, once nothing on the branch reads
it; the migration reads the files from `main` with `git archive`, so the branch never needs them.

**Structure decision:** the existing single Astro project; page and menu reads sit beside slices 8 and 10 in
`src/lib/cms/`.

## Test plan (layer for each kind of behaviour)

Placement follows the constitution's Development Workflow and `docs/testing.md` "Where a test goes".

| Behaviour | Layer | Files (new or rewritten) |
|---|---|---|
| Entry → `PageView`: intro links only as complete pairs, contact note paragraphs, empty `content` detection, unknown template → default, missing alt → decorative | Unit | `tests/unit/cms/pages.test.ts` (new) |
| Menu mapping: `/pages/<slug>` → path, unmatched page link left out, custom and outside links as written, order kept, child items, a failed page-list read throws | Unit | `tests/unit/cms/navigation.test.ts` (new) |
| Sitemap address list: pages (minus reserved first segments and redirect sources, slash and no-slash), posts, listings with page numbers (base, then `<base><n>/` from 2 to the last), projects, assessment; failed read throws | Unit | `tests/unit/site/sitemap.test.ts` (rewritten from `sitemap-writing.test.ts` and `sitemap.test.ts`) |
| Redirects module equals every line of `tests/fixtures/redirect-lines.ts` (copied from today's `public/_redirects` before it is deleted); 301 only; no loops; slash pairs collapsed | Unit (config) | `tests/unit/site/redirects.test.ts` (rewritten) |
| `wrangler.jsonc` GW1, GW2; `CACHE_ROUTES` GC1 | Unit (config) | `tests/unit/site/config-files.test.ts`, `astro-config.test.ts` |
| Middleware: `X-Robots-Tag: noindex` for `preview` and for any other non-empty value (fail safe, FR-019), none for unset or empty, `/_emdash/` untouched; `Seo.astro` default; `wrangler.jsonc` sets `preview` for every preview | Unit | `tests/unit/site/middleware.test.ts`, `tests/unit/site/site-environment.test.ts` (new; replaces `build-env.test.ts`) |
| On-request route list (no public page prerendered); EmDash importer allow-list | Unit | `tests/unit/site/prerender.test.ts`, `no-content-reads.test.ts` |
| Model baseline: path rule, reserved list covers every route segment, fixture pages and menus | Unit (seed) | `tests/unit/content-model/{seed,fixture-seed,description}.test.ts` |
| Migration: home body empty, About split with image-then-text entries, Work with me plain, contact note, menus from nav and landing settings, every `draft`/`visible` combination, each picture's alt text kept (FR-013), per-page counts in the report, skip existing (pages by slug, menu items by label and target), no token printed | Unit | `tests/unit/migrate-content/{entries,menus,write}.test.ts` |
| Model step: whole `validation` sent, read back, refuses an unknown stored rule, safe to re-run | Unit | `tests/unit/scripts/page-model.test.ts` (injected fetch) |
| Round script: guards, archive of pages and the home photo, model then CLI per round, pause, production only after a clean preview round and `yes` in the same run, a commit without page files refused, no token, Access value or preview address in output or log | Unit | `tests/unit/scripts/migrate-pages-round.test.ts` (stubs); posts and projects round tests unchanged |
| Compare with `--accept sitemap-move`; capture needs an explicit `--redirects` file | Unit | `tests/unit/site-check/compare.test.ts`, `capture.test.ts` (extended) |
| Header and footer with `MenuLink[]`, empty menu, current marking, `target`/title/class of a menu item ignored; contact note drawn as escaped `<p>` per paragraph; 500 with empty menus when the menu read fails; templates' markup (home intro pairs, contact note, About parts); 404 and 500 with the new navigation | Component | `SiteHeader`, `SiteFooter`, `HomeIntro`, `NotFound`, `ServerError`, `assessment/WayfinderPage`, `PageLayout` tests rewritten on the new props (no `getNavigation` mock); new `templates/*.test.ts` |
| Not-found bound (FR-006a): an address the `path` pattern could never hold skips the page lookup; `answerNotFound` rewrites to the on-request `/404`, uncached; the navigation read makes only the menu and page-list reads (the 404 page calling nothing else is in its component test) | Unit | `tests/unit/cms/pages.test.ts`, `tests/unit/cms/not-found.test.ts` (new) |
| Home page read failure answers the error page before anything is drawn (slice 10's rows, moved off `index.astro`) | Component | `tests/component/cms/home-page-failure.test.ts` (rewritten on the catch-all and home template; readers mocked, not `locals.emdash`) |
| Catch-all, 404, 500, assessment, sitemap and robots chunks: no Sätteri, one allowed `fs`; no `.html` in `dist/client`; fixture-only routes absent | Build | `tests/build/on-demand-routes.test.ts` (extended; first task) |
| G1–G13, GC2–GC6, GM1–GM5, GI2, T1–T15 with cookie-less requests | Integration on the seeded server | `tests/e2e/pages-seeded.spec.ts` (new), `pages-preview-seeded.spec.ts` (new), `chrome-seeded.spec.ts` (new: menus, sitemap, robots, redirects, not-found, indexing) |
| Journeys and browser-only behaviour: mobile menu, contact form submit, no-JS reading, reflow at 320 px | E2E on 4322 | `menu.spec.ts`, `contact.spec.ts`, `no-js.spec.ts`, `shell.spec.ts` (moved to 4322) |
| Every template, the 404 and the assessment page, both themes, 390 and 1280 px, on the SC-004 page list (draft preview and the seeded edge-case pages included) | A11y | `a11y.spec.ts` with `templates.ts` pointing every page row at 4322 |
| Shell and template pixels | Visual | `visual.spec.ts`: shell shots move to 4322, all byte-identical; `sections-*` deleted (R14) |
| Home, About, contact, default page | Budget | `budget.spec.ts` on 4322 |
| Uncached query count | Measurement, once | quickstart step 4 |
| Every old address answers as before | Post-deploy | `scripts/site-check` capture and compare |

Second layers, with reasons: the menu mapping is unit-tested and also crossed in the seeded spec because only
a real EmDash shows the `/pages/<slug>` address shape it depends on (an EmDash upgrade could change it); the
templates are under a11y and visual because only a browser shows contrast and pixels.

**Port table: browser checks of behaviour that still ships (slice 10's lesson).** Each 4321 check moves or
has its named replacement; none is dropped.

| Today (4321 or build) | After |
|---|---|
| `pages.spec.ts`: each page 200, one `h1`, landmarks, canonical, no-JS, reflow, current marking, home intro | `pages-seeded.spec.ts` (T1–T13 on fixture pages), `no-js.spec.ts` and `shell.spec.ts` on 4322 |
| `pages.spec.ts`: Ghost and tempo 301s | `chrome-seeded.spec.ts` G12 |
| `pages.spec.ts`: draft notice | `pages-preview-seeded.spec.ts` (G4, T7) |
| `not-found.spec.ts` | `chrome-seeded.spec.ts` G5, G6, G13 |
| `writing-redirects.spec.ts` (topic 301s) | `chrome-seeded.spec.ts` G12 (rows kept by id) |
| `seo.spec.ts` (built pages' metadata, sitemap, robots) | `pages-seeded.spec.ts` T2, T3; `chrome-seeded.spec.ts` G9–G11 |
| `seo-seeded.spec.ts` (`sitemap-writing.xml` addresses) | `chrome-seeded.spec.ts` G9 (every address it checked) |
| `site-links.spec.ts` (crawler on 4321) | runs on 4322 against `/sitemap.xml` |
| `headers.spec.ts`, `header-contract.spec.ts` | on 4322; the static-versus-server equality kept for the static files that remain |
| `shell.spec.ts`, `menu.spec.ts`, `contact.spec.ts`, `geometry.spec.ts`, `content-card.spec.ts`, `theme.spec.ts`, `fonts.spec.ts`, `analytics.spec.ts` | the same specs pointed at 4322 fixture pages |
| `no-content-reads.spec.ts` (no Server-Timing, sitemap and OAuth 404s) | kept; the sitemap row now expects `/sitemap.xml` 200 and EmDash's per-collection sitemap 404 |
| `tests/build/navigation.test.ts` (built menus equal the page files) | `chrome-seeded.spec.ts` GM1 (every page kind's menus equal the seeded menus) |
| `tests/build/indexing.test.ts` (main vs branch build) | `middleware.test.ts` GI1 and `chrome-seeded.spec.ts` GI2 (request-time rule) |
| `tests/build/drafts.test.ts` page parts | `pages-preview-seeded.spec.ts` and G9 (no draft in the sitemap) |
| `posts-seeded.spec.ts` R10, R11, `posts-preview-seeded.spec.ts` R10, `projects-seeded.spec.ts` PR4, `projects-preview-seeded.spec.ts` (the `/sitemap-writing.xml` and `/sitemap-index.xml` rows) | the same rows re-pointed at `/sitemap.xml`, no address dropped, each with a comment naming FR-016 |
| `projects-seeded.spec.ts` PR7 (reads `public/_redirects`) | the same rows reading `tests/fixtures/redirect-lines.ts`, moved before the file is deleted |
| `tests/component/cms/home-page-failure.test.ts` (mocks `src/lib/pages` and `PageEntry` on `index.astro`) | the same three rows on the catch-all with the home template |
| `home.spec.ts`, `career-timeline.spec.ts`, `career-timeline.a11y.spec.ts`, `built-in-blocks.spec.ts`, `self-assessment.spec.ts`, `self-assessment.a11y.spec.ts`, `blog.a11y.spec.ts` (4322, pages from copied files) | unchanged specs; the pages now come from the seed at the same addresses |
| `shell.spec.ts`, `theme-tokens.spec.ts` (`homeCtaHref` from the home file); `no-content-reads.spec.ts` (`sitemapPaths`) | the fixture home's button address from the seed; the addresses from the served `/sitemap.xml` |

No existing green check is loosened to make a new one pass; where an expectation changes (the sitemap
address, robots' line, `not_found_handling`), the spec row that changes it is named in the test comment.

**Deleted tests (covered only deleted code):** `tests/build/{page-validation,home-sections,local-site page parts}.test.ts`,
`tests/build/fixture-site.ts` page harness parts, `tests/unit/content/{navigation,draft-pages,body,section-schemas,site-pages,job-title-only-on-about page part,file-format page part}.test.ts`,
`tests/unit/content/collections/{page-flags,page-schema}.test.ts`, `tests/unit/site/{build-env,build-mode,privacy-policy,docs-content-structure page part}.test.ts`,
`tests/unit/content/build-mode.test.ts`, `tests/component/sections/{SideImage,Lead,CallToAction,Images,MdxImages}.test.ts`
and `image-in-mdx.mdx`, `tests/component/PageLayoutIndexing.test.ts`, `tests/e2e/sections.spec.ts`. The job
title rule (spec, "Standing guidance": only on About) loses its file test; it is a content convention after this slice, noted
in `docs/content-model.md`.

**Trimmed:** `tests/unit/content/{addresses,images,content-helper,no-real-content-in-tests}.test.ts`,
`tests/unit/content/collections/boundaries.test.ts`, `tests/unit/ci/{changed-paths,content-tier}.test.ts`,
`tests/unit/site/{fixture-site-content,prune-unreferenced-assets,navigation,header-contract}.test.ts` (`landingPages`; the `/sitemap-writing.xml` address), `tests/build/fixture-site.test.ts` (page-file rows), `tests/unit/content/blog-config.test.ts` (the job-title row, which reads `about.mdx`) and `career-launch.test.ts` (the About placement row, now the migration's split and the About template rows); `tests/helpers/content.ts` loses
`pages`, `landingPages`, `inBuild`, `sitemapPaths`, `menusOf` and the home CTA helpers. After this slice the
4321 server serves no page (FR-024); a 4321-only spec that still needs it is moved, not kept.

## Documentation

- `docs/content-model.md`: pages and menus filled; lost rules 7, 8, 9, 32 for pages; the reserved page
  addresses; the addresses Don keeps (`/`, `/contact/`, `/privacy-policy/`); the redirect sources to avoid;
  the block types a page body uses (FR-007b) and the heading advice (FR-007a); the job-title convention
  (FR-025).
- `docs/operations.md`: "Writing and publishing a page" (template choice, fields each template reads, the
  admin's preview link at `/pages/<id>`, adding a page to a menu), "After a publish" names the `pages` and
  menu tags, the model change done by `migrate-pages.sh`, rollback per stage.
- `docs/setup.md`: the Search Console step names `/sitemap.xml` (FR-016a).
- `docs/testing.md`: the fixture pages and menus; the 4321 server no longer serves pages.
- `docs/emdash-roadmap.md`: "What slice 9 found", the measured query counts, the correction to "Slice 10
  status" (FR-025a: Don's cache check passed on 2026-12-06), and, in a docs-only follow-up PR after the
  merge, the comparison result.
- `docs/design-source.md` "Content structure": drop the page-file paths its guard test listed.
- `CLAUDE.md`, `.claude/skills/content/SKILL.md` and `.claude/skills/_shared/visual-baselines.md`: only the
  wording this slice makes false (pages, landing files, the section components, `docs/pages.md`, the
  shell-baseline note about `nav` changes, and visual-baselines' "a menu change moves the shell and not-found
  shots taken on the real site").
- `docs/pages.md`: deleted.

## Risks and open points

| Risk | Plan |
|---|---|
| EmDash changes the address it resolves for a page menu link | the seeded spec checks a page link lands on the page's `path`, so an upgrade that changes it fails a test |
| A static redirect loses to the catch-all or a topic route by priority | each redirect source is a seeded request row (G12); Astro's priority rules (R9) predict the redirect wins |
| 404s now run Worker code (bots probing addresses) | FR-006a: uncached (a cache would not absorb probes of many addresses and would hold a later page as missing); an address the `path` rule could never hold skips the page lookup; the render reads only the menus and the page list, measured in quickstart step 4; CPU risk accepted (decision 6), Workers Paid fallback; no rate limit or firewall rule (an account change); Cloudflare's edge protections in front |
| Every page publish purges every cached page | one purge call; a few dozen uncached renders after a publish; accepted for menus that are right within a minute (R1) |
| The admin's preview link for a page is `/pages/<id>` | handled by G4; `[PREVIEW-CHECK]` 2 walks it from the admin |
| The live databases hold a third, unexpected `path` rule | the model step stops and names it; Don reports it, nothing is written |
| The preview crawl passes before the pages are published | page count compared before and after (R15) |
| The home photo is outside the pages folder | the round script archives it too (R10) |
| `@astrojs/sitemap` removed from the config but still installed | removed in slice 11 with the file content system (spec follow-up) |
| A page changed in the admin after the switch must be reverted | copied back by hand in the revert (FR-023); backups A and B |

**Steps only Don can run:** backups A and B (`scripts/operations/backup-content.sh`); the preview and
production rounds of `scripts/operations/migrate-pages.sh`; reading and publishing the seven pages on the
preview and production; the edit freeze; the three `[PREVIEW-CHECK]` items; approving; the Search Console
submission; the post-merge live check. No Cloudflare dashboard change. The scripts record what is needed in
`.cache/operations/`; the reference and comparison come from `site-check`, committed or posted by the agent.
Don writes or pastes no record.

## Follow-up work (out of scope)

- Slice 11: career steps, reading paths, Now and the assessment definition; removing `@astrojs/sitemap` and
  the rest of the file content system; the 4321 server.
- Slice 12: test consolidation and the full visual baseline regeneration; deleting `scripts/migrate-content/`
  and the round scripts.
- Slice 13: the writing guide, the `/content` skill, publishing Work with me (#122).
- Issue #243: the constitution wording about when a page stops being prerendered.
- A field rule refusing redirect sources as page addresses; the picture beside each Recognition entry;
  honouring EmDash's SEO panel fields on pages (the site reads its own title and description fields).
- A friendlier answer for EmDash's "View published" link for a page (`/pages/<slug>`, a 404 today).

## Complexity Tracking

| Custom piece | Why needed | Simpler alternative rejected because |
|---|---|---|
| Menu link mapping `/pages/<slug>` → `path` (`src/lib/cms/navigation.ts`) | FR-009, FR-010, FR-014: nested addresses and published-only links | A URL pattern cannot hold a nested address; custom-URL items lose EmDash's published-only filter |
| The site's own `/sitemap.xml` and `sitemap-[collection].xml` | FR-016 lists code routes and pages at their `path` | EmDash's sitemap lists neither, gives the wrong page addresses, and caches an hour untagged |
| The site's own `robots.txt` | FR-017: no `Disallow` | EmDash's always adds one |
| `scripts/operations/page-model.ts` | FR-015 must reach two existing databases | the seed runs only on an empty database; the CLI cannot change a field; the admin form's handling of the stored rule is unverified |
