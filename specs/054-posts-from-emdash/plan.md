# Implementation Plan: Serve posts from EmDash

**Branch**: `054-posts-from-emdash` | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/054-posts-from-emdash/spec.md` (issue #221, slice 8 of
`docs/emdash-roadmap.md`).

## Summary

Posts move from MDX files to EmDash. Every post address, listing, series and topic page, the feed,
the sitemap's post list, the home page and the About page read published posts from EmDash at request
time, through EmDash's own query API, and are served from Cloudflare's Workers Cache through Astro's
route cache (`cacheCloudflare()`), with a 5-minute lifetime. EmDash already purges the `posts` tag and
the entry's id on every publish, edit and unpublish; every page that shows a post carries the `posts`
tag, so no purge code is written. A body is drawn by EmDash's `<PortableText>`, with the site's
existing `BlockTable` for tables, and styled by site CSS in both themes. Images are resized on request
through the `IMAGES` binding. Drafts are seen only through EmDash's signed preview links. A renamed
post's old address forwards through EmDash's redirect middleware, and the home page's reading paths
and the About career step follow the same redirect record. The self-assessment moves to a prerendered
page at `/interactive/wayfinder/`. The questions API reads a server route through an `ASSETS` stand-in.
Don migrates the four real posts as drafts with the slice 6 CLI, which reads the post files as they stand
on `main` in git (the branch deletes them, so it cannot be the source), repairs and publishes them before
the merge, and the switch-over pull request deletes the post files, schema, validators, file fixtures,
body components, `docs/posts.md` and the tests that only covered them. Research: `research.md`.

## Technical Context

**Language/Version**: TypeScript (strict), Astro 7.4.12, Node 24 (`.nvmrc`)

**Primary Dependencies**: `emdash` 1.7.0 and `@emdash-cms/cloudflare` 1.7.0 (query API,
`<PortableText>`, `<Image>`, preview tokens, redirect middleware, route-cache purge),
`@astrojs/cloudflare` 14.4.9 (`cacheCloudflare()`, image service `{ build: "compile", runtime: "cloudflare-binding" }`),
`@astrojs/rss` 4.0.19, `@astrojs/sitemap` 3.7.5 (`customSitemaps`), Tailwind CSS. No new package.

**Storage**: D1 `dcc-web-content` (posts, terms, redirects; read only by public pages), R2
`dcc-web-media` (pictures), D1 `dcc-web` (question cache, unchanged), Workers Cache (rendered pages).
Previews: the shared preview copies.

**Testing**: Vitest (unit, component, `build` project), `vitest-pool-workers` (API), Playwright on the
seeded 4322 server (`sections` project for request-level and journey tests, plus `a11y`, `visual`,
`budget`), a post-deploy address comparison with `scripts/site-check`.

**Target Platform**: one Cloudflare Worker on Workers Free (`dcc-web`), custom domain
`www.doncoleman.ca`; Worker Previews behind Access.

**Project Type**: web site (Astro with the Cloudflare adapter, EmDash inside it).

**Performance Goals**: post pages served from the cache meet the budget on mobile (LCP ≤ 2.5 s,
CLS < 0.1, JS ≤ 10 KB, total ≤ 150 KB). A cache hit runs no Worker code. A published change shows
within one minute when the purge succeeds, within 6 minutes (`maxAge` + `swr`) when it does not.

**Constraints**: strict hash-based CSP with no `'unsafe-inline'`; WCAG 2.2 AA; readable with
JavaScript off; Workers Free (10 ms CPU and 50 D1 queries per request, 100,000 requests a day, which
with the cache on includes static files); 5,000 image transformations a month; Workers Cache purges at
Free-tier rate limits; no plugins and no custom blocks.

**Scale/Scope**: 4 real posts (9 pictures: 4 feature pictures, 5 in bodies), 6 categories in use, 2 reading paths, 1 career step
that links posts. Fixture seed: 17 published posts plus the additions in `data-model.md` section 5.
About 30 test files deleted or rewritten (see "Test plan").

## Constitution Check

*GATE: checked before Phase 0 and re-checked after Phase 1. Result: PASS, with one interpretation for
Don to confirm (Principle V and the Transition section) and three custom pieces justified under
Principle IV (Complexity Tracking).*

### I. Test-First (NON-NEGOTIABLE) — PASS

Every change to code and configuration starts with a failing test at its layer ("Test plan"). Post
behaviour is tested against the seeded server (the integration layer the principle names), never
against real posts. Writing and publishing the four posts is content, not code, and has no test of its
own; the templates that draw them are tested on seeded content. Schema tests remain only for content
still in files (career, reading paths, assessment).

### II. Automated Release Gate — PASS

The code and configuration in this PR pass the full gate in CI before merge. The four posts reach
production by Don's publish, without CI, as the principle allows. The branch preview is behind Access
and shows the shared preview content. No check is skipped or weakened; tests that only covered
deleted code are deleted with it, and the rest are rewritten.

### III. Human Review of Every Change — PASS

The PR needs Don's approval. Only Don publishes: he runs the migration (drafts only; the CLI has no
publish call), repairs and publishes each post. No agent holds a content token (decision 14). Agents
write the guarded script Don runs; they do not run it.

### IV. First-Party Before Custom — PASS with three justified pieces

Astro Docs MCP was available and used; the pages are named in `research.md`.

| Capability | First-party option used | Custom code, and why the first-party option falls short |
|---|---|---|
| Read posts, drafts, terms | EmDash `getEmDashCollection`, `getEmDashEntry`, `entry.data.terms`, `getTaxonomyTerms` | A mapping to the existing `PostSummary` view shape only |
| Render bodies | EmDash `<PortableText>` and its built-in blocks | `BlockTable` (exists since slice 6) for the table, the constitution's CSP exception |
| Images | EmDash `<Image>` and image block; Astro image endpoint with the Cloudflare `IMAGES` binding | Display widths passed as props (EmDash derives `sizes` from the image otherwise) |
| Cache and purge | Astro route cache, `cacheCloudflare()`, Workers Cache; EmDash's own purge on publish | None |
| Draft previews | EmDash signed preview links (admin button, `_preview`, `keepDraftsUncached`) | `noindex` meta and leaving out the questions panel on a preview (EmDash has no noindex helper); a fixture-only page that signs a link for tests |
| Renamed-post 301 | EmDash redirect middleware | None (routing only) |
| Following a rename in lists | none: EmDash has no public read API for redirects (plugins only, and the constitution forbids plugins) | A read-only query of `_emdash_redirects` through EmDash's `getDb()` (research R4) |
| Feed | `@astrojs/rss` (EmDash has no RSS) | None |
| Sitemap | `@astrojs/sitemap` plus `customSitemaps`; EmDash's sitemap considered | One server route for the on-demand addresses: EmDash's `/sitemap-posts.xml` lists posts only, not home, About, listings or topics (research R6); slice 9 moves to EmDash's |
| Questions source | EmDash `extractPlainText` | An `ASSETS` stand-in in the Worker entry, proven in spike question 12 (research R8) |
| Topics | EmDash Categories; colours in `src/config/topics.ts` (decision 12) | A pure term-to-topic mapping |
| Redirects in `_redirects` | Cloudflare asset `_redirects` | Negative `run_worker_first` patterns keep four rules on the asset layer (research R3) |

No new package, plugin, custom block or site renderer.

### V. Cached by Default — PASS (one interpretation for Don)

Every page that shows posts is rendered on request and served from the edge cache with tags and a
5-minute lifetime; a hit runs no Worker code and reads no database (spike question 13). Publishing
purges the `posts` tag (EmDash). Pages that show no CMS content stay prerendered, including
`/interactive/wayfinder/`. The server routes added (post pages, listings, the home and About pages, feed, the
sitemap's on-demand part, the question source, resized images, and the error page those routes answer with)
are all in Principle V's public-route list. No client
JavaScript is added; posts stay readable with JavaScript off. **Interpretation:** the home page and
About show posts from the CMS, so Principle V draws them on request now, while the Transition bullet
"A page stays prerendered until the slice that moves its content" is read as "until the slice that
moves the CMS content it shows" (research R16). If Don reads it otherwise, a PATCH clarification
through `speckit-constitution` is needed before merge. This plan does not amend the constitution.

### VI. Content in the CMS, Code in Git — PASS

Posts and their pictures live in EmDash (D1 and R2). Topic styling, the assessment definition and all
code stay in Git. The content model is unchanged, so the committed baseline is unchanged. Bodies are
built-in blocks only; templates place components beside the body, never inside. Visitors never see a
draft. Templates leave out what they cannot use (FR-013 settles lost rule 6). The restore drill
(slice 7) is done, so public pages may read the CMS. Nothing is mirrored to Git.

### VII. Private Data — PASS

No visitor data is added. Cached public pages carry no `Set-Cookie` (contract C4). The preview link
carries a signed entry id, no personal data.

### VIII. Cloudflare Best Practices — PASS

One Worker; the Worker runs for `/api/*`, `/_emdash/*`, `/_image` and the on-demand public routes;
static pages and files are served as assets. Configuration changes (`run_worker_first`, the `IMAGES`
binding, the generated `cache.enabled`) are committed and applied by CI. The migration writes content,
which is Don's (decision 14); no content-model change. Previews bind only preview resources (the
`IMAGES` binding has no data). The site stays on Workers Free; Principle VIII's existing fallback
(Workers Paid, USD 5) covers both the CPU risk and the new request-count risk (Principle IX). D1 reads
for an uncached page are EmDash's own indexed queries; the redirect lookup reads one small table only
when a named slug is missing.

### IX. Cost Ceiling — PASS, USD 0 a month added

| New thing | Free allowance | Expected use | Monthly cost |
|---|---|---|---|
| Workers Cache | no separate price; every request, static files included, counts as a Worker request (100,000 a day on Free) | a page view is about 5 to 9 requests; roughly 11,000 page views a day fit (spec Assumptions) | USD 0 |
| On-request page renders | 10 ms CPU, 50 queries a request | first hit after a purge or expiry only; spike: 17 to 34 ms cold, 6 to 8 ms warm | USD 0 (risk accepted, decision 6) |
| Purges | Workers Cache uses Free-tier purge limits | one purge per publish | USD 0 |
| `IMAGES` transforms | 5,000 unique a month; past it new transforms fail, no charge | under 100 for the four posts, a few per new picture | USD 0 |
| D1 reads | 5 million rows a day | a few hundred rows per uncached render | USD 0 |

The PR body states USD 0. If the daily request count nears 100,000, the fallback is Workers Paid at
USD 5 (inside the USD 13 ceiling), recorded in its own PR.

### X. Accessible, Fast and Private — PASS

Every moved template and the assessment page are under the axe, visual and budget checks on the
seeded server. Built-in block CSS meets contrast in both themes (the dark caption colour from slice 6).
A picture without alt text is decorative. No new script or third party.

### XI. Spec Kit Workflow — PASS

One feature on `054-posts-from-emdash`. Sibling worktrees: slices 9 and 10 follow this one and edit the
same templates; they start after this merges (roadmap order), so no parallel conflict is planned.

### Security Baseline — PASS

On-demand pages get the `_headers` contract from `header-middleware.ts` (existing test pair); the CSP
stays hash-based. The admin and previews stay behind Access. Preview pages are `no-store` and `noindex`.

### Development Workflow — PASS

Each test task names its layer (below); second layers carry a written reason. Out-of-scope items are
listed under "Follow-up work".

## Project Structure

### Documentation (this feature)

```text
specs/054-posts-from-emdash/
├── plan.md                     # this file
├── research.md                 # Phase 0
├── data-model.md               # Phase 1
├── quickstart.md               # Phase 1: validation and Don's order of work
├── contracts/
│   ├── public-routes.md        # routes, Worker routing, caching, visibility, headers
│   └── post-rendering.md       # post page, block CSS, lists, assessment page, questions source
├── reference/                  # saved from production in FR-024a step 6, before the merge (FR-025):
│                               #   sitemap-index.xml, each child sitemap, answers-before.tsv
└── tasks.md                    # Phase 2 (speckit-tasks)
```

### Source code (what changes)

```text
astro.config.mjs                # cache provider, routeRules, imageService, customSitemaps; drop Shiki config,
                                # markdown syntaxHighlight: false (FR-027)
wrangler.jsonc                  # run_worker_first, IMAGES (top level and previews)
src/config/cache.ts             # NEW: one lifetime (maxAge 300, swr 60) and the route list
src/lib/cms/
├── posts.ts                    # NEW: EmDash queries → PostSummary / PostView; defensive
├── topics.ts                   # NEW: topicsFromTerms (pure)
├── redirects.ts                # NEW: read-only redirect map
├── resolve-posts.ts            # NEW: resolveNamedPosts (published, else redirect, at most 3 hops)
└── pagination.ts               # NEW: page slicing for on-demand lists (pure)
src/lib/reading-time.ts         # minutesForWords moved here (satteri-free)
src/lib/questions/source.ts     # Portable Text input
src/lib/worker-entry.ts         # ASSETS stand-in for question-source.json; API no-store
src/lib/career.ts, reading-paths.ts   # resolve post slugs through src/lib/cms
src/lib/content/addresses.ts    # split: pure href helpers vs node:fs checks
src/pages/index.astro           # NEW: home, on request
src/pages/500.astro             # NEW: the site's error page for on-request routes (FR-024e), never cached
src/pages/about.astro           # NEW: About, on request
src/pages/[...slug].astro       # leaves out home and About
src/pages/writing/**            # every route on request, reading src/lib/cms
src/pages/sitemap-writing.xml.ts      # NEW
src/pages/interactive/wayfinder.astro # NEW, prerendered
src/layouts/PostLayout.astro    # PortableText body, preview handling, no title-card link
src/components/post/*           # cards and hero take the EmDash image value
src/components/assessment/*     # result link, one post link, sheet address
src/lib/assessment/*            # result-link base, client sheet, question text
src/styles/built-in-blocks.css  # NEW: block CSS for both themes
src/content/collections/{career,reading-path,assessment}-rules.ts  # plain slugs; `post`, no anchors
src/content/{career,reading-paths,assessments}/*.yaml  # follow the rules
scripts/migrate-content/entries.ts    # skip draft posts
scripts/operations/migrate-posts.sh   # NEW: Don's guarded migration round (preview, pause, production). Reads the post files from
                                      # `origin/main` (one printed commit, `git archive` into a temporary folder, passed as
                                      # `--content-root`); an optional commit argument for a later re-run; refuses after the
                                      # merge unless a commit that holds the files is named (the merge's first parent)
scripts/site-check/             # capture and compare modes for the address reference (FR-025)
scripts/build-fixture-site.ts   # copies the fixture-only preview-link page; preview secret var; IMAGES binding
seed/fixtures.json              # additions in data-model section 5a
tests/fixtures/{reading-paths,career/valid}/  # additions in data-model section 5b (after the rules take slugs)
tests/fixtures/server/preview-link.ts # NEW, fixture build only
```

**Deleted in the same PR (FR-027):** `src/content/posts/**` (five posts and their image folders; deleted
last, in Phase 16, because the migration reads them from `main` in git, not from this branch), the
posts collection in `src/content.config.ts`, `src/content/collections/post-rules.ts`, `src/lib/posts.ts`,
the post part of `src/lib/content/images.ts` and `prune-unreferenced-assets.ts` (if nothing else needs
them), `src/lib/markdown/reading-time.ts`, `src/lib/markdown/shiki-theme.ts` and `shiki-classes.ts`
with `markdown.shikiConfig` and the Shiki colours in `src/styles/global.css` (no page or project file
has a code fence; checked with `grep` on 2026-12-03), `CodeBlock`,
`ScrollTable`, `PostImage`, `Figure` (no page uses it), `PracticalApplication`, `AssessmentLink`, the
in-post `SelfAssessment` placement, the assessment heading checks, `src/lib/assessment/question-text.ts`'s
post expansion, `tests/fixtures/posts/**`, `docs/posts.md`, and the tests listed below. Components that
pages or projects still use stay (`WideImage`, `FullImage`, `SideImage`, `Lead`, `CallToAction` until
slice 9).

**Structure decision:** the existing single Astro project. New CMS reads live in `src/lib/cms/` so
slices 9 to 11 add beside them.

## Test plan (layer for each kind of behaviour)

Placement follows the constitution's Development Workflow and `docs/testing.md` "Where a test goes".

| Behaviour | Layer | Files (new or rewritten) |
|---|---|---|
| Term-to-topic mapping, edge cases (none, repeats, two series, free-form) | Unit | `tests/unit/cms/topics.test.ts` |
| Pagination slicing, 404 past last page | Unit | `tests/unit/cms/pagination.test.ts` |
| Named-slug resolution (published, renamed, missing, draft, repeat) given rows | Unit | `tests/unit/cms/redirects.test.ts` |
| Entry → `PostSummary` mapping, missing alt, missing image, bad `updated`; one list query for up to 200 posts; a failing query throws (error page, never a short list) | Unit | `tests/unit/cms/posts.test.ts` |
| Feed items from published posts; the on-demand sitemap's address list, error on a failed read | Unit | `tests/unit/site/feed.test.ts`, `tests/unit/site/sitemap-writing.test.ts` |
| Reading time from Portable Text | Unit | `tests/unit/reading-time.test.ts` (replaces `markdown/reading-time.test.ts`) |
| Question source from Portable Text, hash input | Unit | `tests/unit/questions/source.test.ts` (rewritten) |
| `ASSETS` stand-in, API `no-store` | Unit | `tests/unit/site/worker-entry.test.ts` |
| `run_worker_first`, `IMAGES` in both blocks | Unit (config) | `tests/unit/site/config-files.test.ts` |
| Cache provider, route rules from `src/config/cache.ts`, image service, `customSitemaps` | Unit (config) | `tests/unit/site/astro-config.test.ts` |
| Which routes are on demand (allow list) | Unit | `tests/unit/site/prerender.test.ts`, `no-content-reads.test.ts` |
| Career and reading-path rules take plain slugs; assessment `post`, no anchors | Unit (schema) | the rule tests under `tests/unit/content/collections/` |
| Result link base, one post link, sheet address | Unit / component | `tests/unit/assessment/*`, `tests/component/assessment/SelfAssessment.test.ts` |
| Post layout parts, preview variant | Component | `tests/component/post/PostLayout.test.ts` and card tests (image prop) |
| On-demand home and About bundle; prune keeps server-named images; the fixture-only preview-link page is absent from the production build (FR-015) | Build | `tests/build/on-demand-routes.test.ts` (research R10; first task) |
| Table regions named "Table 1", "Table 2" in body order (FR-010a) | Component | `tests/component/post/PostLayout.test.ts` |
| The error page (`500.astro`) and the shared failure path: status 500, `no-store`, no canonical, one level-1 heading (FR-024e, FR-002a) | Component | `tests/component/ServerError.test.ts` (the seeded server cannot make its database fail) |
| Built-in block CSS: long code lines wrap with no sideways scroll at 320 px, file name in the mono font, figure and caption (FR-011) | E2E | `tests/e2e/built-in-blocks.spec.ts` (seeded server; layout and computed fonts need a browser) |
| Post page, listings, series, topics, feed, sitemap, drafts hidden, preview link (headers per FR-015), 301, home and About lists (rename within 3 hops, loop left out), question source, cache headers, not-found responses `no-store` (FR-002a), identical 404s (FR-014), reserved-slug post left out of lists, no `style`/inline script/`on*` attribute in any drawn body (FR-010b), no `Set-Cookie` or `Vary` on cookie | Integration on the seeded server | three files in the `sections` project, request-level: `tests/e2e/posts-seeded.spec.ts` (posts, lists, feed, sitemap, redirect, bodies), `tests/e2e/posts-preview-seeded.spec.ts` (drafts, previews, cache headers, question source) and `tests/e2e/home-about-seeded.spec.ts` (home and About); together they replace `blog-fixtures.spec.ts`, `blog-pagination.spec.ts` and the post parts of `home.spec.ts`, `career-timeline.spec.ts` |
| Reading a post, JS off, the questions panel journey | E2E | `questions.spec.ts`, `no-js.spec.ts` (post parts to 4322) |
| Assessment page journey | E2E | `self-assessment.spec.ts` (to `/interactive/wayfinder/` on 4322, slimmed) |
| Templates: post, listing, topic, assessment page, built-in blocks in both themes | A11y | `a11y.spec.ts`, `blog-fixture.a11y.spec.ts`, `self-assessment.a11y.spec.ts`, `blog-forced-colors.spec.ts` (post addresses to seeded ones) |
| Post template, cards, series banner, built-in blocks | Visual | `visual.spec.ts` post shots from the seed; only moved shots refreshed |
| Post and listing pages | Budget | `budget.spec.ts` on 4322 seeded posts |
| Don's migration round script: pauses, preview then production, summary lines, no token printed, drafts only | Unit | `tests/unit/scripts/migrate-posts-round.test.ts` (stubbed CLI) |
| Every old address answers as before | Post-deploy check | a compare mode added to `scripts/site-check` (unit-tested with an injected fetcher, like `crawl.ts`): `capture` writes `reference/` from production in FR-024a step 6; `compare` checks it after the deploy (FR-025, FR-025a) |

Second layers, with reasons: the built-in blocks are under a11y and visual as well as the integration
spec because only a browser shows contrast and pixels; the header contract keeps its existing two
layers. Caching itself cannot be exercised locally ("Local Vitest tests do not exercise Workers
Caching") or on a branch preview (Worker Previews are never cached), so the seeded server checks the headers
that drive it, and Don's step 9 (quickstart) checks a hit, a purge, and that a preview or signed-in request
does not reach a visitor's copy, on production.

**Order of the post-page and list work (tasks Phases 6 and 7).** The post page and the listings share
`PostCard`, `LeadStory`, `SeriesBanner` and the `PostSummary` type, so the tests for both are written first
and the components, the type and every post and list route switch together; no checkpoint sits between them.

**Deleted tests (covered only deleted code):** `tests/unit/content/collections/post-schema.test.ts`,
`tests/unit/content/sample-posts.test.ts`, `tests/unit/site/fixture-posts.test.ts`,
`tests/unit/site/docs-posts.test.ts`, `tests/unit/markdown/reading-time.test.ts`,
`tests/unit/markdown/shiki-classes.test.ts`, `tests/component/post/{CodeBlock,ScrollTable,PostImage}.test.ts`,
`tests/component/assessment/PracticalApplication.test.ts`, `tests/build/{post-validation,question-source,blog-listing,drafts}.test.ts`
(their surviving behaviours are rows above), `tests/build/assessment-scripts.test.ts` if its check moves
to the page, and the post parts of `tests/build/{indexing,local-site,home-sections,career-timeline,navigation}.test.ts`.
`blog.spec.ts`, `blog.a11y.spec.ts` and `seo.spec.ts` lose every post case on 4321 (the local content
database behind 4321 is empty); what they proved moves to the seeded rows above.

**Guards and helpers:** `tests/helpers/content.ts` loses its post exports; `no-real-content-in-tests.test.ts`
loses post needles; `tests/unit/ci/content-tier.test.ts` and `scripts/ci/changed-paths.ts` drop
`src/content/posts`; `docs/testing.md` drops "Post files" from the contract-row mapping and updates
"Real content in tests" and "Servers and the build layout".

## Documentation

- `docs/content-model.md`: posts are filled; lost rule 6 settled by FR-013; career and reading-path
  post links are plain slugs (FR-030).
- `docs/testing.md`: as above.
- `docs/emdash-roadmap.md`: "What slice 8 found" (results, cost finding on cached requests, the
  address comparison).
- `docs/operations.md`: one short "After a publish" note (what purges, the 5-minute lifetime, media
  edits purge nothing).
- `docs/posts.md`: deleted. `docs/writing.md` is slice 13.

## Risks and open points

| Risk | Plan |
|---|---|
| The on-demand home and About routes pull in a Worker-unsafe module | First task is the build test; fallback named in research R10 |
| Static files now count toward 100,000 Worker requests a day | Estimated headroom; Don watches the count; Workers Paid fallback (Principle VIII) |
| EmDash renames `_emdash_redirects` columns in an upgrade | The seeded redirect test fails at upgrade |
| A draft preview's related posts can include drafts | Signed link only, `no-store`; accepted |
| The fixture's `/fixture-media/` pictures are local PNGs, not media-library files | Budget measured on seeded posts; if over, the fixture pictures are made smaller, not the budget loosened |
| A purge is refused or rate-limited | 5-minute lifetime plus 60 s stale window corrects it within 6 minutes (Principle V, FR-002) |
| Cloudflare's automatic Web Analytics injection ignores `no-transform` on a preview response | Don's production check (quickstart step 9) looks for the beacon on a signed preview page; if present, the fallback is turning automatic injection off and adding the beacon in the layout, leaving it out on previews (a PR of its own) |
| A post is changed in the admin after the switch and the merge must be reverted | Copy each changed post back to files in the revert PR (spec FR-024d); backups A and B (FR-024c) |
| Interpretation of the Transition bullet (research R16) | Don confirms; else a PATCH amendment through `speckit-constitution` before merge |

**Steps only Don can run:** backups A and B (spec FR-024c, `scripts/operations/backup-content.sh`),
the migration against the preview and production databases (one guarded script, round 1), the hand
repairs, side-by-side reads and publishing in the admin (in the preview admin too, so the preview crawl
that gates the merge finds the posts the project stories and the assessment page link to; they stay
published there for every later pull request's preview), the edit freeze (FR-024b), approving the PR,
the production preview-link and publish check, and watching the daily request count. The binding
order, with what starts and ends each step, is spec FR-024a; going back is FR-024d. No Cloudflare
dashboard change is needed: the `IMAGES` binding and the Workers Cache setting are applied by the
deploy. If the first deploy shows the `IMAGES` binding refused on the account, enabling Images is a
dashboard step for Don.

## Follow-up work (out of scope)

- Slice 9: pages, menus, the sitemap moving to EmDash's `/sitemap.xml`, the old-site redirects into
  Astro's `redirects` config, request-time `noindex` on previews.
- Slice 10: projects (and with them the last use of Sätteri).
- Slice 11: career steps, reading paths, Now and the assessment definition into data; the 4321 server.
- Slice 12: regenerate every visual baseline; re-measure the gate.
- Slice 13: `docs/writing.md`, the `/content` skill, `CLAUDE.md`.
- Moving other interactive components under `/interactive/`.
- Syntax highlighting, copy button, heading anchors (decision 15 revisit).
- A scheduled crawl of production content (roadmap row 30).

## Complexity Tracking

| Custom piece | Why needed | Simpler alternative rejected because |
|---|---|---|
| Read-only query of `_emdash_redirects` via `getDb()` | FR-003b: lists must follow a renamed post | EmDash exposes redirects only to plugins and to signed-in admin API calls; plugins are forbidden; a sub-request per link renders a whole page |
| `ASSETS` stand-in in `src/lib/worker-entry.ts` | The questions handler reads its source through `ASSETS`; the source is now a server route | Rewriting the handler to query EmDash would duplicate the draft rule and change its tested contract |
| `/sitemap-writing.xml` server route | FR-026: on-demand pages and posts must stay in the sitemap at the current index address | EmDash's sitemap lists entries only and lives at another address; slice 9 adopts it |
| Fixture-only `preview-link` page | A test needs a signed link for a seeded draft whose id is made at seed time | An admin token or Access session in tests is not available, by design |
