# Implementation Plan: Topics from the CMS (item E4)

**Branch**: `062-topics-from-cms` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/062-topics-from-cms/spec.md`. Stage 1 only (this pull request).
Stage 2 is Don's admin edits; stage 3 (names and descriptions leave `src/config/topics.ts`) is a later pull request.

## Summary

Every topic and series name and description the site shows is resolved per request from the Category term
EmDash holds (matched by address), with today's code values as the fallback under the FR-003 rule (a label equal
to the migration's title-cased default counts as not edited). The route reads the Category terms once, with
EmDash's `getTaxonomyTermsWithCacheHint("category", { includeCounts: false })`, puts them in `Astro.locals`, adds
the `emdash:taxonomy:category` tag to the page's cache tags, and every component that draws a topic name or
description resolves it through one pure function. The two series route files become one entrypoint, injected by
a few lines of Astro's integration API once per series in the code's series list, so post addresses keep their
route. Fixture terms gain edited labels and descriptions to test against; docs and rows E0 and E4 are updated. No
content-model change, no new cost, nothing visible changes on deploy.

Checked against `origin/main` at `0eff6d2e` (the branch adds only `spec.md`).

## Technical Context

**Language/Version**: TypeScript (strict), Astro 7.4.12, Node from `.nvmrc`

**Primary Dependencies**: EmDash 1.7.0 (taxonomy API), `@astrojs/cloudflare` (edge route cache), Tailwind

**Storage**: D1 content database (`dcc-web-content`, preview copy for previews); read only, no schema change

**Testing**: Vitest (unit, component via Astro container), Playwright on the seeded 4321 fixture server

**Target Platform**: one Cloudflare Worker, `output: "server"`, pages on request behind the edge cache

**Project Type**: web site (Astro + EmDash in one Worker)

**Performance Goals**: unchanged budget; one extra cached query per uncached page draw (EmDash's request and object
caches dedupe it), none on a cached view

**Constraints**: works before, during and after stage 2 on either database (FR-017); never fails on a missing term
(Principle V); a failed term read fails the page like a failed post read (FR-009)

**Scale/Scope**: 6 controlled topics, 2 series, a handful of free-form Categories; about 12 components and 6 routes

## Principles touched

- **I. Tests and the Release Gate.** Each code change starts with a failing test at its one primary layer (table
  under "Tests"). The fixture seed change (FR-010) is test data. Docs are `no behaviour: n/a (docs)`. Expected
  strings in seeded specs change only where the fixture's edited wording is now what the page must show; no check
  is skipped or loosened.
- **II. Human Review.** Agents never sign in to the admin, never edit a term and never run
  `scripts/operations/model-change.ts`. Stage 2 is Don's, preview then production, written out in full in the PR
  body and in `docs/writing.md`.
- **III. First-Party Before Custom.** Each capability uses a first-party option (see "First-party choices"); the
  Astro choices were checked with the Astro Docs MCP (routing priority, route rules, `injectRoute`, `routePattern`).
  No new package.
- **IV. Architecture.** Pages stay on request and cached at the edge; a cached view reads no database. The term
  read's cache tag rides on the page, and EmDash's term save purges it (verified in
  `node_modules/emdash/dist/astro/routes/api/taxonomies/_name_/terms/_slug_.mjs`, PUT and DELETE call
  `invalidateRouteCache(cache, [taxonomyTag(name)])`). No new server group or `/api/` endpoint. The series route
  stays a public route; it is registered from `astro.config.mjs` instead of `src/pages`, and
  `docs/architecture.md` says so.
- **V. Content in the CMS, Code in Git.** A topic's wording becomes content (term label and description, EmDash
  built-ins); colour, series flag, series picture and series order stay in code (FR-004), as Principle V lists
  topic styling under Git. The model is unchanged (`seed/seed.json` and `emdash-env.d.ts` untouched, FR-016). A
  missing term, blank label or blank description falls back; the page never fails on content.
- **VIII. Cost Ceiling.** Nothing new is billed. One more D1 read per uncached draw of a topic-bearing page, served
  from EmDash's object cache when warm; well inside the free daily rows. Expected monthly cost: $0.
- **IX. Accessible, Fast and Private.** Markup, colours and outlines are unchanged; only text may change. Long
  names wrap (`break-words` is already on both banner `h1`s); link names stay the visible text. The existing axe,
  reflow, HTML-validity and CSP checks cover the changed pages with no new exception (FR-012, SC-006).

## First-party choices

| Capability | First-party option used | Rejected alternatives |
|---|---|---|
| Term label and description | EmDash's built-in term `label` and `description` (Category screen in the admin) | A custom field: terms have none, and it would be a model change |
| Reading the terms with a purge tag | `getTaxonomyTermsWithCacheHint("category", { includeCounts: false })` from `emdash`; tag `emdash:taxonomy:category`; per-request dedupe by EmDash's `requestCached` | `getTerm()` per topic (one query each); `entry.data.terms` (carries no description, and the pill row and series cards need terms no post carries) |
| Purge on term save | EmDash's admin term save invalidates the taxonomy tag | Own purge hook: not needed |
| Passing terms from route to components | `Astro.locals`, typed in `src/env.d.ts` | Prop threading through PostCard, LeadStory, PostMeta, CardGrid, FeaturedGrid, RelatedPosts, PostLayout and more (about 12 signatures for one value); each component calling EmDash itself (component tests would need the CMS runtime) |
| One series route | Astro integration API `injectRoute()` in an inline integration in `astro.config.mjs`, one pattern `/writing/<id>/[...page]` per id in `seriesIds`, one entrypoint | `src/pages/writing/[series]/[...page].astro` takes `/writing/<slug>/` from the post route (more segments win; D3 found it, Astro routing docs confirm); folding series page 1 into `[slug].astro` plus a `[slug]/[page].astro` leaves two files and mixes posts with series; middleware rewrites are custom routing |
| Escaping | Astro's default expression escaping | None needed |

`injectRoute` accepts the same entrypoint at several patterns: Astro 7 keys page data by route plus component
(`makePageDataKey(route, componentPath)` in `node_modules/astro/dist/core/build/plugins/util.js`), and
`createInjectedRoutes` has no duplicate-entrypoint check. With `output: "server"` the injected route is on demand;
`prerender: false` is passed anyway.

## Design

### Resolution rule (pure, `src/lib/cms/topics.ts`)

New exports beside `topicsFromTerms` (the module is already pure and imports only types):

- `TopicTerm`: `{ slug: string; label: string; description?: string }`.
- `defaultTermLabel(slug)`: each hyphen-separated word with its first letter upper-cased and the rest unchanged,
  joined by single spaces ("agentic-ai" gives "Agentic Ai"). This is the migration's rule (spec 054, line 897;
  the fixture's nine terms all follow it).
- `shownTopic(id, terms, settings = topics)` returns
  `{ id, name, description: string | undefined, colour: Palette | undefined, series: boolean, freeForm: boolean }`:
  - `term` = the term whose `slug === id` (first match), or none. `terms` undefined is treated as empty.
  - `label` = `term.label.trim()`. Name is `label` when it is non-empty and not equal to `defaultTermLabel(id)`;
    otherwise the setting's `name` (controlled) or `topicLabel(id)` (free-form, today's sentence-case label).
    Note the default comparison is exact after trimming, so "Agentic AI" (edited) switches, "Agentic Ai" does not.
  - Description is `term.description.trim()` when non-empty; else the setting's `description` (controlled); else
    `undefined` (free-form).
  - `colour`, `series` and `freeForm` come from the setting only (FR-004): a term never changes them.
- Free-form page description stays `Posts on ${name.toLowerCase()}.` when the description is undefined; with an
  edited label that is the label lowercased (spec FR-002 "today's generic page description").

`topicsFromTerms` (post data) and `topicPageIds`, `isInTopic`, `categoryIds` are unchanged, so page sets, the
sitemap and post-to-topic matching do not move (FR-006). `TopicRef.label` stays unused for display, as today.

### Reading the terms (`src/lib/cms/topic-terms.ts`, new)

- `readTopicTerms(): Promise<{ terms: TopicTerm[]; cacheHint: { tags: string[] } }>`: calls
  `getTaxonomyTermsWithCacheHint("category", { includeCounts: false })`, flattens the tree (Category is
  hierarchical, so terms come with `children`), keeps `slug`, `label`, `description`. A rejection propagates.
- `useTopicTerms(locals, read)`: stores `read.terms` on `locals.topicTerms`. Components call
  `shownTopic(id, Astro.locals.topicTerms)`. With no `topicTerms` in locals the code values show, which is today's
  output; component tests that pass no locals keep passing unchanged.
- `src/env.d.ts`: `App.Locals.topicTerms?: readonly TopicTerm[]`.

### Routes that read the terms

Each reads the terms in the same `try` as its post and menu reads (FR-009: a failure answers `answerReadFailure`),
sets locals, and adds the term hint's tag to what it already passes to `cacheWithShell` (FR-005). Previews set
locals but stay untagged, as today.

| Route | Topic wording it draws |
|---|---|
| `src/lib/cms/post-listing.ts` `readPostListing` (all posts, topic, series) | pills, pill row, banners, page title and description |
| `src/pages/writing/index.astro` | series intro cards, lead story and card pills, pill row |
| `src/pages/writing/[slug].astro` | post pills and series marker, "More in", related cards |
| `src/pages/[...slug].astro`, home template only | Recent writing lead links and card pills |
| `tests/fixtures/server/empty-listing-probe.astro` (fixture only) | same as the real series and topic routes |

`ListingContext` gains `locals`. About, projects, contact and default pages draw no topic wording and do not read
terms (projects read Tags only, decision E3).

### Components

`shownTopic` replaces `findTopic(...).name/.description` and `topicLabel(id)` for display in: `TopicPill`,
`SeriesMarker`, `SeriesBanner` (heading, description, "Read <other>"), `SeriesIntro` (heading, description, "Read
<name>"), `SeriesPage` (title, description), `TopicBanner`, `TopicPage` (title, description), `AuthorCard`
("More in"), and `RecentWriting` (the two series links; the sentence "This is Drift & Convergence, in two series:
… for leading through complexity and … for following curiosity" keeps its fixed words, FR-001). `findTopic`
stays for colour and the series check. `PostCard` and `LeadStory` only take colour and are unchanged.

### One series route (FR-007, FR-008)

- New entrypoint `src/routes/writing-series.astro` (outside `src/pages`, so it is not also a file route): reads the
  series id from the second path segment of `Astro.url.pathname`, answers not-found if it is not in `seriesIds`,
  then does what the two files do today (`readPostListing` with `isInTopic(post, id)`, then `SeriesPage`).
- `astro.config.mjs`: an inline integration `series-pages` whose `astro:config:setup` hook calls
  `injectRoute({ pattern: seriesRoutePattern(id), entrypoint: "./src/routes/writing-series.astro", prerender: false })`
  for each id in `seriesIds`.
- `src/config/topics.ts`: `seriesRoutePattern(id)` returns `/writing/${id}/[...page]`.
- `src/config/cache.ts`: the two series entries become one source line, `...seriesIds.map(seriesRoutePattern)`;
  the header comment no longer says "no imports" (it imports only `topics.ts`, itself import-free, so the config
  and the tests still read one list). The resulting rule set is identical, and SC-004 counts one series entry in
  the source.
- Delete `src/pages/writing/drift/[...page].astro` and `src/pages/writing/convergence/[...page].astro`.
- The pattern's first segment is static, so priority is as today: `/writing/drift/` beats `/writing/[slug]`, and
  `/writing/<post>/` and `/writing/<post>/question-source.json` stay with the post routes. `/writing/drift/1/`,
  past the last page and `/writing/drift/x/` answer not-found through `readPostListing`'s page check, as today;
  `/writing/<word>/2/` matches no writing route and reaches the catch-all's not-found, as today.
- The legacy forwards under `src/pages/writing/topics/{drift,convergence}/` and `RESERVED_SLUGS` are unchanged.
- Adding a series then needs its `topics.ts` entry, picture and `series-images.ts` entry, and the hand edits in
  `SeriesIntro`, `RecentWriting` and `SeriesBanner`'s two-series link (follow-up), but no route file and no cache
  entry.

### Fixture seed (`seed/fixtures.json`, FR-010)

| Case | Term change | Why this one |
|---|---|---|
| Default label, no description | `agentic-ai` "Agentic Ai", `technology-teams` "Technology Teams" unchanged | Shows code name and description (US2) |
| Edited controlled topic | `compliant-data`: label "Compliant data & integration", a description | Exercises `&` escaping too (FR-011) |
| Edited series | `convergence`: label "Convergence notes", a description | Fewer hard-coded seeded assertions than `drift` (14 vs 18) |
| Edited free-form | `cloud-cost`: label "Cloud costs", a description | US1 scenario 3 |
| Default free-form | `fixture-cards`, `fixture-empty` unchanged | US2 scenario 3 |
| Controlled topic with no term | remove the `healthcare-leadership` term | It is already the probe's "empty topic". The `healthcare-leadership` assignments were removed from the fixture posts (review HIGH, to keep the fixture's term-reference check whole), so no post is in that topic and its page is empty but present (FR-006) |

Exact wording is the implementer's; it must differ from both the code value and the default label. Seeded specs
and component counts that depended on the changed labels or on `healthcare-leadership` posts are updated to the
new fixture (`docs/testing.md`: changing the fixture means updating the specs that count it), and
`tests/unit/content-model/fixture-seed.test.ts` if it pins terms. `seed/seed.json` is not touched.

### Docs

- `docs/writing.md` (FR-013): where to edit a topic's name and description (Categories screen: label and
  description), the fallback rule including the known limit (a label set identical to the automatic title-cased
  one keeps the code name until stage 3), what still needs code (colour, series flag, series picture, series
  order, a new series), never change a term's address, and the stage 2 steps, preview then production, with
  today's names and descriptions to copy.
- `docs/content-model.md` (FR-013): lines 70 to 77, 273 and 354 rewritten; the "label saved in the admin" claim
  corrected.
- `docs/architecture.md`: the Writing bullet names the injected series route and `astro.config.mjs`.
- `docs/complexity-review.md` (FR-014, FR-015): row E4 records what was done, where it was stale (the four
  stale claims in the spec), Don's stage 2 and stage 3 left open; row E0's `remove-field` sentence replaced, the
  W6 note word for word.

## Tests

| What | Layer | File | FR |
|---|---|---|---|
| `defaultTermLabel` and `shownTopic`: edited label, default label, blank and space-only label, missing term, `terms` undefined, description edited, blank, missing, free-form both ways, colour and series never from the term, first matching term wins | unit | `tests/unit/cms/topics.test.ts` | 001-004 |
| `readTopicTerms`: flattens children, keeps label and description, returns `emdash:taxonomy:category`, asks with `includeCounts: false`, rejects on a failed read (EmDash mocked as in `navigation.test.ts`) | unit | `tests/unit/cms/topic-terms.test.ts` (new) | 005, 009 |
| `readPostListing` sets `locals.topicTerms`, adds the taxonomy tag, answers the read-failure page when the term read rejects | unit | `tests/unit/cms/post-listing.test.ts` | 005, 009 |
| `seriesRoutePattern`, the cache route list (expected list unchanged in content), the config's injected series routes | unit | `tests/unit/site/astro-config.test.ts`, `tests/unit/content/topics.test.ts` | 007, 008 |
| Each changed component draws the term wording from locals, escapes `<` and `&`, and draws today's text with no locals | component | `tests/component/post/{TopicPill,SeriesMarker,SeriesBanner,SeriesIntro,TopicBanner,AuthorCard}.test.ts`, `tests/component/sections/RecentWriting.test.ts`, a SeriesPage/TopicPage head case | 001, 002, 011 |
| Empty series page drawn from the new entrypoint (replaces the `DriftPage` import) | component | `tests/component/cms/empty-listings.test.ts` | 007 |
| Pages show term wording: convergence series page, a convergence post (marker, "More in"), writing landing (intro card, "Read" links, the other banner's link), home Recent writing link, compliant-data topic page and a post pill, cloud-cost topic page; default-label topics and the termless `healthcare-leadership` page show code wording | e2e seeded | `tests/e2e/blog-seeded.spec.ts` (and the specs whose literals follow the fixture) | 001-003, 006, 010 |
| Every topic-bearing page kind carries `emdash:taxonomy:category` beside its existing tags | e2e seeded | `tests/e2e/chrome-seeded.spec.ts` (beside the GC2 menu-tag test) | 005 |
| Series addresses, numbered page, `/writing/drift/1/`, past last, `/writing/drift/x/`, `/writing/<word>/2/`, a post and its `question-source.json` answer as before | e2e seeded | existing series cases in `blog-seeded.spec.ts`, adding any missing not-found case | 007 |
| Accessibility, reflow, HTML validity, CSP on the changed templates | existing | `a11y.spec.ts`, `no-js.spec.ts`, HTML-validity | 012 |

Seeded is the primary layer for "the route wires the terms into the page" because it is the one layer that runs the
real route against EmDash; the rule itself is proven once, at unit. No build test is added: the fixture server
runs the real adapter build, so the injected route is exercised there.

## Validation scenarios

1. Fixture as seeded: `convergence` shows "Convergence notes" and its term description on `/writing/convergence/`
   (h1, title, banner), on the landing intro card and "Read" link, on `/writing/drift/`'s "Read" link, on the home
   page's series link, and as "Series: Convergence notes" and "More in Convergence notes" on a Convergence post.
2. `agentic-ai` ("Agentic Ai", no description) and `technology-teams` show the code name and description;
   `fixture-cards` shows "Fixture cards" and "Posts on fixture cards."; `healthcare-leadership` (no term) still
   has its page with the code name and description.
3. `compliant-data` and `cloud-cost` show their term label and description on pill, banner, title and meta
   description; `&` is escaped.
4. Every series, topic, landing, post and home response carries `emdash:taxonomy:category` plus its old tags.
5. `src/pages/writing/` has no `drift` or `convergence` page directory; series addresses and not-found cases
   answer as on `origin/main`.
6. `[PREVIEW-CHECK]` On the preview, with the preview database's terms as they are, the series, topic and post
   pages show today's names (nothing changed on deploy). Then Don's stage 2 on the preview: edit one Category's
   label and description in the admin, reload a cached topic page, and the new wording shows at once.

## Contract notes (for the PR body)

- A topic's shown name is the term label unless the term is missing, blank or still the automatic title-cased
  label; then the code name (controlled) or the address-made label (free-form). A label set identical to the
  automatic one keeps the code name until stage 3.
- Description: term description if non-blank, else code description, else (free-form) none.
- Colour, series flag, series picture and series order stay in code; a term's address must not change.
- Pages that show topic wording carry `emdash:taxonomy:category`; a term save purges them.
- Series pages are one entrypoint, `src/routes/writing-series.astro`, injected per id in `seriesIds` from
  `astro.config.mjs`; route rules are generated from the same list.
- No model change; `seed/seed.json` unchanged; Don's stage 2 is admin edits only (preview, then production).

## Project Structure

### Documentation (this feature)

```text
specs/062-topics-from-cms/
├── spec.md
├── plan.md      # this file
└── tasks.md     # speckit-tasks
```

### Source Code (repository root)

```text
astro.config.mjs                        # inline series-pages integration (injectRoute)
src/env.d.ts                            # App.Locals.topicTerms
src/config/topics.ts                    # seriesRoutePattern
src/config/cache.ts                     # series entries generated from seriesIds
src/lib/cms/topics.ts                   # TopicTerm, defaultTermLabel, shownTopic
src/lib/cms/topic-terms.ts              # new: readTopicTerms, useTopicTerms
src/lib/cms/post-listing.ts             # reads terms, sets locals, adds tag
src/routes/writing-series.astro         # new: the one series entrypoint
src/pages/writing/{drift,convergence}/  # deleted
src/pages/writing/index.astro, src/pages/writing/[slug].astro, src/pages/[...slug].astro
src/components/post/{TopicPill,SeriesMarker,SeriesBanner,SeriesIntro,SeriesPage,TopicBanner,TopicPage,AuthorCard}.astro
src/components/sections/RecentWriting.astro
seed/fixtures.json
tests/fixtures/server/empty-listing-probe.astro
docs/{writing,content-model,architecture,complexity-review}.md
```

**Structure Decision**: single Astro project; new code sits beside the modules it extends in `src/lib/cms/`, and the
one entrypoint that is not a file route goes in a new `src/routes/`.

## Decisions made in planning

1. Terms reach components through `Astro.locals`, not props or per-component reads (table above).
2. The series route is folded with `injectRoute` per series id; one entrypoint outside `src/pages`.
3. The edited series in the fixture is `convergence`, not `drift` as in the spec's example scenario, to touch fewer
   seeded assertions; the behaviour proven is the same.
4. The "controlled topic with no term" fixture case removes the `healthcare-leadership` term.
5. Labels and descriptions are trimmed; the default-label comparison is exact after trimming.
6. Only routes that draw topic wording read the terms and carry the taxonomy tag; About, projects, contact and
   default pages do not.
7. `TopicRef.label` in post data is left as is (unused for display); not part of E4.

## Risks

- A route that draws topic wording but forgets to set locals shows code names silently. Mitigation: the seeded
  test covers each page kind with edited fixture wording, and the cache-tag test lists each kind.
- Fixture term changes ripple into seeded specs that hard-code "Convergence" or count `healthcare-leadership`
  posts. Mitigation: update those literals to the fixture in the same task as the fixture change; run the seeded
  specs before the gate.
- `injectRoute` with one entrypoint at two patterns is supported by Astro 7's build keys but not shown in the docs.
  Mitigation: the seeded series tests run the real adapter build; if the build refuses it, stop and report.
- Production terms may hold labels Don already corrected (not default): those show at once on deploy. That is the
  intended behaviour (his wording), and the PR body says so.

## Follow-ups (not in this PR)

- Stage 3: drop names and descriptions from `src/config/topics.ts` once Don reports stage 2 done on production.
- Generalise `SeriesIntro`, `RecentWriting` and `SeriesBanner`'s "Read <other>" for a third series.
