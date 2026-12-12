# Implementation Plan: Series-only topic settings

**Branch**: `064-series-only-topic-config` | **Date**: 2026-12-12 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/064-series-only-topic-config/spec.md` (FR-001 to FR-015). Follow-up to
row E4 (`specs/062-topics-from-cms`, `specs/063-topics-names-out-of-code`). Checked against `origin/main` at
`b6db5d5f`; the branch adds only `spec.md`.

## Summary

`src/config/topics.ts` shrinks to the two series, `drift` (lavender) and `convergence` (sage). Every other Category
term is a plain topic: one mist pill style and one mist banner style, whatever its address. The controlled and
free-form split goes with everything that served only it: `pillRowTopics`, the `Palette` members rust, sand, mauve
and dusk, the dusk, rust, sand and mauve style entries, the unused mist border, marker and outline, `freeForm` on
`TopicRef` and `ShownTopic`, `data-free-form`, `mainTopic` and the colour lookup on plain topics. A text-only card
or lead story takes a coloured border from its series only; otherwise it takes the thin neutral edge it takes today
when it has no topic. The pill row is built by a new pure function, `pillRowIds`, from the Category terms and the
published posts the page already reads: every non-series term with at least one listed post, most posts first,
ties by label A to Z (case-insensitive). Topic pages and the sitemap cover every non-series term, with or without
posts. No redirect, no content-model change, no new read, no new cost. Fixture data is unchanged; test data that
stands for production moves to `healthtech-leadership`; docs and row E4 follow.

## Technical Context

**Language/Version**: TypeScript (strict), Astro (current stable), Node from `.nvmrc`

**Primary Dependencies**: EmDash 1.7.0 (`getEmDashCollection`, `getTaxonomyTermsWithCacheHint`, both already read),
Tailwind CSS

**Storage**: D1 content database, read only; no schema, model or seed change (`seed/seed.json` and
`seed/fixtures.json` untouched)

**Testing**: Vitest (unit; component through the Astro container with its `props` and `locals` options),
Playwright on the seeded fixture server (port 4321)

**Target Platform**: one Cloudflare Worker on Workers Free, pages on request behind the edge cache

**Project Type**: web site (Astro and EmDash in one Worker)

**Performance Goals**: no new query; the count is an in-memory filter over posts already read (tens of posts)

**Constraints**: a page never fails on content (Principle V); works with `healthcare-leadership`,
`healthtech-leadership`, both or neither (FR-011)

**Scale/Scope**: 2 series in code; about 10 components and helpers, 3 routes, the sitemap, about 20 test files, 4 docs

## Principles touched

- **I. Tests and the Release Gate.** Every code change starts with a failing test at one primary layer (table in
  "Tests"). Assertions that pinned the removed split are mapped in "Coverage-preserving moves"; destinations are
  written before sources are removed. No check is weakened: the dusk-only checks go with the dusk style they
  guarded, and the text-only border check moves from the plain colours to the series colours, which it never
  covered before. The fixture's term-reference check in `tests/unit/content-model/fixture-seed.test.ts` stays
  whole with no exemption (the fixture does not change). Docs: `no behaviour: n/a (docs)`.
- **II. Human Review.** Agents do not sign in to the admin or edit terms. Don's checks are `[PREVIEW-CHECK]` items.
- **III. First-Party Before Custom.** Capabilities and their first-party option:
  - *Topic names, addresses and descriptions*: EmDash's built-in Category term, read by
    `getTaxonomyTermsWithCacheHint` (unchanged).
  - *Post count per Category*: EmDash offers `includeCounts` on the same call (the default; we pass `false`). Read
    in `node_modules/emdash/dist/taxonomies-*.mjs`: it runs one extra aggregate statement per uncached request
    (cached in EmDash's object cache by taxonomy and content epoch) counting published, not deleted entries across
    **every collection the taxonomy declares**, which for `category` is posts **and projects**, and it counts
    entries the site never lists (a reserved slug such as `all`, a post with no usable date, which
    `toPostSummary` drops). So it does not count "the way the topic page lists them" (FR-006): on the fixture,
    `fixture-cards` has 5 published posts by EmDash's count but 4 listed (its fifth is the reserved slug `all`),
    which would change the row's order. Rejected; the count is taken from the posts `getPublishedPosts()`
    already returns on both pages that draw the row, with `isInTopic`, the same test the topic page lists by.
    This is not new infrastructure, only a filter.
  - *Passing the posts to the row*: Astro component props (Astro Docs MCP, "Components, Component props", checked
    2026-12-12); the terms stay on `Astro.locals` as today.
  - *Styles*: existing Tailwind palette tokens; no new colour.
- **IV. Architecture.** Pages stay on request and edge-cached; a cached view reads no database. No new route,
  server group or endpoint. Series routes are still injected per `seriesIds` in `astro.config.mjs` and classified
  in `src/config/injected-routes.ts`; `seriesIds` keeps the same two ids, so build test GW4 is unaffected.
- **V. Content in the CMS, Code in Git.** Topic styling and the series stay in code (Principle V lists topic
  styling under Git); which plain topics exist is content only. No content-model change (FR-015). A plain
  Category with no post, an address with no term, or either Healthcare/Healthtech slug never fails a page.
- **VIII. Cost Ceiling.** Expected monthly cost of anything new: **$0**. Queries per uncached request on `/writing/`
  and `/writing/all/…` stay as today: the posts read, the navigation reads and the Category term read (with
  `includeCounts: false`). The count adds no query, so nothing moves toward the Workers Free CPU or D1 row limits.
  Freshness: the row's members and order depend only on published posts and Category terms. Both pages already
  carry the `posts` tag (EmDash purges it on every post publish, edit, unpublish and trash, which covers a change
  to a post's Categories) and `emdash:taxonomy:category` (purged on a term add, rename, re-address or delete). No
  new tag is needed; a missed purge corrects itself within the route's cache lifetime (`src/config/cache.ts`).
  The sitemap and topic pages carry the same two tags already.
- **IX. Accessible, Fast and Private.** Mist pill (light `text-mist-900` on `bg-mist-200` 10.26:1; dark
  `text-mist-100` on `bg-mist-900` 11.57:1) and mist banner (light `mist-950` on `mist-200` 13.96:1; dark `mist-50`
  on `mist-900` 12.40:1) pass 4.5:1, computed from `src/styles/global.css` with the formula the contrast unit test
  uses. Series text-only borders: light `lavender-500` 6.52:1 and `sage-600` 3.60:1 on white; dark `lavender-400`
  4.06:1 and `sage-400` 8.75:1 on `dusk-BASE`, all at least 3:1. Pills keep their transparent 1px border that
  shows in forced colours. The row stays `<nav aria-label="Topics"><ul><li>`, DOM order equals visual order, each
  link named by its visible label, then "All posts".

## Design

### Code shape after the change

- `src/config/topics.ts`: header comment rewritten (the stale post-schema sentences go). `SeriesColour =
  "lavender" | "sage"`; `Topic = { id; colour: SeriesColour; series: true }`; `topics` holds `drift` then
  `convergence` (the order is the series order). `seriesIds`, `seriesRoutePattern`, `topicHref`, `otherSeries`,
  `findTopic` (now finds a series only) and `seriesOf` stay. `Palette` and `pillRowTopics` go.
- `src/components/post/topic-styles.ts`: `seriesStyles: Record<SeriesColour, TopicStyle>` (lavender and sage,
  unchanged classes, all five members used) and `plainTopicStyle: { pill; banner }` (the mist pill and banner
  classes, unchanged). `topicStyle()` and its throw go (the record is total). `cardEdge`, `featuredMark` and
  `draftLabel` stay. The comment about the dusk pill edge (issue #46) goes with the dusk entry.
- `src/lib/cms/topics.ts`: `TopicRef = { id; series: boolean }` (no `colour`, no `freeForm`; nothing reads them).
  `ShownTopic` loses `colour` and `freeForm` (nothing reads them). `topicPageIds(terms, settings = topics)`: every
  term slug that is not a series id, once each, sorted A to Z; no posts argument. New
  `pillRowIds(posts, terms, settings = topics)`: the non-series term slugs whose `isInTopic` count over `posts` is
  at least 1, sorted by count descending, then by `shownTopic(...).name` with
  `localeCompare(other, "en", { sensitivity: "base" })`, then by slug (so equal labels still sort the same way).
  `seriesPageIds`, `hasTopicTerm`, `categoryIds`, `isInTopic` stay.
- `src/lib/content/topic-ids.ts`: `mainTopic` goes; `orderTopics` stays; the header comment loses
  "controlled"/"free-form".
- `TopicPill.astro`: an address with no term draws nothing; a series draws `SeriesMarker`; anything else draws
  `<a href data-topic-pill class={plainTopicStyle.pill}>` with the label. No `data-free-form`.
- `TopicBanner.astro`: always `plainTopicStyle.banner` (a series never reaches it; its route answers not found).
- `PostCard.astro`, `LeadStory.astro`: `const series = findTopic(seriesOf(post.topics) ?? "")`; border is `cardEdge`
  with an image, `border-2 ${seriesStyles[series.colour].border}` for a text-only series post, and
  `border border-dusk-200 dark:border-dusk-700` (today's no-topic edge) otherwise.
- `SeriesIntro.astro`, `SeriesBanner.astro`, `SeriesMarker.astro`: `topicStyle(x.colour)` becomes
  `seriesStyles[x.colour]`; nothing else changes (hand-written lists stay out of scope).
- `TopicPillRow.astro`: takes `posts: readonly { topics; categories? }[]` as a prop and draws
  `pillRowIds(posts, Astro.locals.topicTerms)`; markup otherwise unchanged.
- `src/pages/writing/index.astro`: `<TopicPillRow posts={read.posts} />`.
- `src/lib/cms/post-listing.ts`: `readPostListing` also returns `posts` (all published posts, before `select`);
  `src/pages/writing/all/[...page].astro` passes them to the row. The series and topic routes ignore it.
- `src/pages/writing/topics/[topic]/[...page].astro`: `topicPageIds(terms).includes(id)`.
- `src/lib/cms/sitemap.ts`: `topicPageIds(termRead.terms)`; the `topics` import goes.
- `src/lib/cms/posts.ts`: `topicsFromTerms` output shape only.
- `src/config/redirects.ts`: untouched (FR-010).

### Decisions (with rejected alternatives)

1. **Count from the posts already read, not EmDash's `includeCounts`** (see Principle III above): EmDash counts
   projects and unlisted posts; ours equals the topic page's list and costs no query.
2. **Tie order**: count descending, label A to Z case-insensitive (`localeCompare`, `en`, base sensitivity), then
   slug. Orchestrator decision; recorded in the spec's clarifications.
3. **Plain-topic text-only edge**: a text-only card or lead story with no series takes today's no-topic edge
   (`border border-dusk-200 dark:border-dusk-700`), not `cardEdge` and not no border at all. Orchestrator decision;
   the spec's clarification line on FR-004 now says so (edited in this commit). Rejected: `cardEdge` (would change
   the no-topic card too, out of scope); no border (cards lose their shape on the white or dusk page).
4. **Row data by prop, not by a new `locals` value**: only two pages draw the row and both hold the posts;
   a prop keeps `TopicPillRow` testable with plain data. Rejected: a middleware-computed row (needs the posts read
   in middleware, a second read).
5. **Styles split into `seriesStyles` and `plainTopicStyle`**: FR-003 removes every member that only served the
   removed topics; the mist border, marker and outline were never read for a series and the plain border goes
   with FR-004. Rejected: keeping a `Partial<Record<Palette, TopicStyle>>` with a mist entry (dead members and a
   throw for a missing key).
6. **Fixture unchanged**: `cloud-cost`, `fixture-cards` and `fixture-empty` already stand for "an address no code
   mentions" (with posts, and with none). FR-013's "test data that stands for today's production terms" is
   `tests/helpers/topic-terms.ts`, whose `healthcare-leadership` term becomes `healthtech-leadership` (same label
   and description; agents cannot read production's label). Rejected: adding a `healthtech-leadership` term and
   post to the fixture (moves counts in many content-derived tests for no extra guarantee).
7. **Topic page order in the sitemap**: slugs sorted A to Z; the sitemap test sorts addresses anyway.

### Fixture expectations (computed from `seed/fixtures.json`)

Published posts per Category the site lists: `agentic-ai` 13, `compliant-data` 5, `technology-teams` 5,
`fixture-cards` 4 (its fifth published post has the reserved slug `all`), `cloud-cost` 1, `fixture-empty` 0;
`drift` 2 and `convergence` 1 are series. Expected row on `/writing/` and `/writing/all/…`: `agentic-ai`,
`compliant-data` ("Compliant data & integration"), `technology-teams` ("Technology Teams"), `fixture-cards`,
`cloud-cost`, then "All posts". `/writing/topics/fixture-empty/` now answers 200 with the empty-topic message and
joins the sitemap. The implement phase confirms these against the running fixture server before fixing them in
tests.

## Tests

Write each new or changed test first and see it fail. Layer is the primary layer.

| Requirement | Test | Layer |
|---|---|---|
| FR-001, SC-002 | `tests/unit/content/topics.test.ts`: `topics` is exactly `[["drift","lavender"],["convergence","sage"]]`, every entry is a series; `seriesIds` unchanged; entries hold only id, colour, series (kept); new: no non-series slug from `TODAY_TOPIC_TERMS` nor `healthcare-leadership` appears quoted in any `src/` file | unit |
| FR-001 | `tests/unit/site/astro-config.test.ts`, `tests/unit/content/series-images.test.ts`, build test GW4: unchanged, must stay green | unit, build |
| FR-002, FR-003 | `TopicPill.test.ts`: every non-series today term and an unknown address (`cloud-cost`) draw `plainTopicStyle.pill`, no `data-free-form`; `TopicBanner.test.ts`: same with `plainTopicStyle.banner` | component |
| FR-003 | `topics.test.ts`: `seriesStyles` has exactly lavender and sage; `plainTopicStyle` has exactly pill and banner; `src/` holds no `data-free-form`, `freeForm` or `topicStyles.dusk` | unit |
| FR-002, FR-003 | `tests/unit/cms/topics.test.ts`: `topicsFromTerms` gives `{ id, series: false }` for `agentic-ai` and `cloud-cost` alike; `shownTopic` returns id, name, description, series only | unit |
| FR-004 | `PostCard.test.ts`, `LeadStory.test.ts`: text-only `drift` post has `border-2` and lavender border classes; `convergence` sage; plain-only post (`agentic-ai`, `cloud-cost`) has `border border-dusk-200 dark:border-dusk-700` and no `border-2`; series plus plain takes the series border; image post keeps `cardEdge` | component |
| FR-005 to FR-007, FR-011 | `tests/unit/cms/topics.test.ts` `pillRowIds`: spec US2 scenario 1 (agentic-ai 3, healthtech-leadership 3, cloud-cost 1, plus both series → `agentic-ai`, `healthtech-leadership`, `cloud-cost`); tie by label case-insensitive; a term with no post left out; a category with no term left out; series never listed; `healthcare-leadership` alone, `healthtech-leadership` alone, both, neither; no terms → empty | unit |
| FR-005, FR-012 | `TopicPillRow.test.ts`: one `nav[aria-label=Topics]`, pills in `pillRowIds` order from the `posts` prop, each named by its label, "All posts" last and not a pill; no series marker; no terms → only "All posts" | component |
| FR-005 | `tests/e2e/blog-seeded.spec.ts` "links each pill…": exact hrefs in the fixture order above on `/writing/` and `/writing/all/` | e2e (journey on seeded server; replaces the count-only check) |
| FR-008 | `tests/unit/cms/topics.test.ts` `topicPageIds`: every non-series term, with or without posts, sorted; no series; no term → not listed. `tests/unit/site/sitemap.test.ts`: a plain term with no post is listed; termless addresses (`drift`, `healthtech-leadership`, `cloud-cost`) left out | unit |
| FR-008 | `tests/e2e/chrome-seeded.spec.ts` sitemap list gains `/writing/topics/fixture-empty/`; `blog-seeded.spec.ts`: `/writing/topics/fixture-empty/` answers 200, is not in the row | e2e (needs the route on request) |
| FR-010, FR-011 | `blog-seeded.spec.ts` "healthcare-leadership has no term" tests stay unchanged (404, no pill); `src/config/redirects.ts` unchanged | e2e |
| FR-012 | `topics.test.ts` contrast: series pill, banner, marker; "plain (mist) pill" and "plain (mist) banner" at least 4.5:1 both themes; series text-only borders at least 3:1 (light on white, dark on `dusk-BASE`); `blog-forced-colors.spec.ts` pill edge test unchanged; a11y sitemap scan covers the landing page, all-posts pages and plain topic pages | unit, e2e |
| FR-013 | `tests/helpers/topic-terms.ts`: `healthcare-leadership` → `healthtech-leadership`; all `topicLocalsWithout("healthcare-leadership")` and topic lists in PostCard, LeadStory, PostMeta, AuthorCard, TopicPillRow tests follow | test data |
| FR-014 | docs | `no behaviour: n/a (docs)` |
| FR-015 | `seed/seed.json` and the content-model baseline unchanged (existing baseline test) | unit |

### Coverage-preserving moves

| Removed or changed assertion (file) | Why | Where the guarantee lives now |
|---|---|---|
| "lists the six controlled topics…" (`tests/unit/content/topics.test.ts`) | six-topic list removed (FR-001) | same file, "lists exactly the two series" plus "no plain address in src" (stronger) |
| "leaves series out of the pill row" (`pillRowTopics`) | `pillRowTopics` removed | `pillRowIds` "never lists a series" (unit) and `TopicPillRow.test.ts` "no series marker" |
| "has a style entry for every topic colour", "unique colours", "existing palettes" | over `topics` (now two) | same tests over the two series plus a `plainTopicStyle` shape test |
| contrast cases per controlled topic pill and banner; "free-form (dusk) pill", "plain (dusk) banner" | rust, sand, mauve, dusk styles removed (FR-003) | "plain (mist) pill" and "plain (mist) banner" cases (every plain topic now draws exactly these) |
| dark edges: "<plain id> text-only border", "free-form text-only border" | plain topics give no border (FR-004) | series text-only borders, light and dark, at least 3:1 (new; was never covered); the no-border rule in PostCard/LeadStory component tests |
| "neutral (dusk) pill edge in dark mode (issue #46)" | dusk pill removed (FR-003); its premise (fill equal to the card) is specific to dusk | removed with its style; the forced-colours pill edge e2e stays. Risk noted below |
| `seriesOf` tests using `pillRowTopics[0]` | export removed | same tests with a literal plain slug |
| `mainTopic` tests (`tests/unit/content/topic-ids.test.ts`) | `mainTopic` removed; "first controlled id" behaviour removed by FR-004 | series border and plain no-border tests in PostCard/LeadStory; `seriesOf` unit tests |
| `topicsFromTerms` "controlled topic colour", "free-form topic" (`tests/unit/cms/topics.test.ts`) | split removed | "any non-series term is `{ id, series: false }`" |
| `topicPageIds` "controlled then free-form in use", "category no post uses not listed", "controlled with no term" | FR-008 lists every non-series term | rewritten `topicPageIds` tests (no term → not listed kept) |
| `shownTopic` "takes colour, series and freeForm from settings" | fields removed | "takes series from settings only" |
| `TopicPill` "free-form id… `data-free-form`" | marker removed | "unknown address draws the mist pill, no `data-free-form`" |
| `TopicBanner` free-form tests and `it.each(topics)` no-image | split and list removed | same assertions over today's non-series terms plus `cloud-cost`, with mist banner class |
| `TopicPillRow` "list order, including topics without posts", "pillRowTopics.length" counts, "no free-form pill" | FR-006/FR-007 replace the rule | rewritten `TopicPillRow.test.ts` and `pillRowIds` unit tests |
| `sitemap.test.ts` `freeForm` in post stubs; "controlled topic that has no term" | field removed; slug renamed | stubs without `freeForm`; same test with `healthtech-leadership` |
| `posts-seeded.spec.ts` R1 `[data-free-form]` locators | marker removed | same test: both pills present with mist class, no element has `data-free-form` |
| `blog-cards-seeded.spec.ts` "neutral pill" `[data-free-form]` locator, describe "free-form topic page" | marker and term removed | locator by href `/writing/topics/cloud-cost/`; describe renamed "plain topic page" |
| `blog-seeded.spec.ts` row count 4 | FR-005 to FR-007 | exact ordered hrefs |
| `chrome-seeded.spec.ts`, `a11y.spec.ts` "free-form topic page" names; probe and empty-listings comments "every configured topic" | wording | renamed "plain topic page"; comments say `fixture-empty` is a seeded empty topic |
| `fixture-seed.test.ts` `healthcare-leadership` absent | still true | kept unchanged (FR-011 "neither" case on the fixture) |

## Work order (for tasks)

1. Unit tests first for `pillRowIds`, `topicPageIds`, `topicsFromTerms`, `shownTopic`; then `src/lib/cms/topics.ts`.
2. `topics.test.ts` (config, styles, contrast); then `src/config/topics.ts` and `topic-styles.ts`, and the
   three series components' style lookup.
3. Component tests (TopicPill, TopicBanner, TopicPillRow, PostCard, LeadStory) and helper rename; then the
   components, `topic-ids.ts`, `post-listing.ts`, the two row pages, the topic route and the sitemap.
4. e2e updates (blog-seeded, posts-seeded, blog-cards-seeded, chrome-seeded, a11y names), run on the seeded server.
5. Docs: `docs/writing.md` "Editing a topic's name and description" (plain topics are any Category, all mist,
   shown in the row once they have a published post, most posts first; adding, renaming or re-addressing a plain
   Category needs no code but breaks old links unless a redirect is added in code; a new series needs code: its
   entry, colour and picture); `docs/content-model.md` lines 71 to 80, 276 and 357; `docs/architecture.md`
   lines 30 to 35 (the row is counted from the posts read; topic pages for every non-series term); one dated
   sentence at the end of row E4 in `docs/complexity-review.md`.

## Validation scenarios

1. Fixture server `/writing/` and `/writing/all/`: row is agentic-ai, compliant-data, technology-teams,
   fixture-cards, cloud-cost, "All posts"; every pill has the mist classes; no `data-free-form` anywhere.
2. `/writing/topics/cloud-cost/` and `/writing/topics/fixture-empty/`: mist banner; the second shows the empty
   message, answers 200 and is in `/sitemap.xml`; it has no pill in the row.
3. `/writing/topics/healthcare-leadership/` answers 404 on the fixture; no redirect.
4. A text-only `drift` card has the lavender 2px border; `text-only` (fixture-cards and technology-teams only) has
   the thin neutral edge.
5. `pnpm run verify` (full tier) green.

## [PREVIEW-CHECK] items

- On the preview: the row's members and order match the preview's published posts per Category (with whichever of
  `healthcare-leadership` or `healthtech-leadership` the preview database holds), all pills and topic banners mist.
- On the preview: text-only cards and the lead story take a coloured border only in a series.
- After merge (Don): production shows `healthtech-leadership` in mist and in the row (SC-001).

## Risks

- **Mist pill shape in dark mode**: the mist pill's dark fill `mist-900` is 1.10:1 against the card `dusk-800`, so
  the pill reads as coloured text more than a shape, as `healthcare-leadership` did before. Text contrast passes
  and WCAG 1.4.11 does not require a link's boundary, so this is not a failure; it is the look Don chose ("use
  mist like healthcare-leadership does"). Follow-up if he wants a dark edge like the old dusk pill.
- **Neutral edge on more cards**: today's no-topic edge (`dusk-200` light 1.76:1, `dusk-700` dark 1.64:1) now
  appears on every text-only plain card. It is decorative (the card's content carries everything), as today.
- **Visible change on production**: the four formerly coloured plain topics turn mist and lose their card border;
  this is Don's decision, listed for the PR body.
- **Row order churn**: the row reorders whenever post counts change; intended (FR-006).
- **Projects-only Category**: its topic page answers with no posts and it has no pill (spec edge case); covered by
  the "no post" unit tests.

## Project Structure

```text
specs/064-series-only-topic-config/
├── spec.md
├── plan.md
└── tasks.md        # next phase

src/config/topics.ts
src/components/post/{topic-styles.ts,TopicPill.astro,TopicBanner.astro,TopicPillRow.astro,PostCard.astro,LeadStory.astro,SeriesIntro.astro,SeriesBanner.astro,SeriesMarker.astro}
src/lib/cms/{topics.ts,post-listing.ts,posts.ts,sitemap.ts}
src/lib/content/topic-ids.ts
src/pages/writing/{index.astro,all/[...page].astro,topics/[topic]/[...page].astro}
tests/helpers/topic-terms.ts
tests/unit/{content/topics.test.ts,content/topic-ids.test.ts,cms/topics.test.ts,site/sitemap.test.ts}
tests/component/post/{TopicPill,TopicBanner,TopicPillRow,PostCard,LeadStory,PostMeta,AuthorCard,TopicSeriesPage}.test.ts
tests/e2e/{blog-seeded,posts-seeded,blog-cards-seeded,chrome-seeded,a11y}.spec.ts
tests/component/cms/empty-listings.test.ts, tests/fixtures/server/empty-listing-probe.astro (comments only)
docs/{writing.md,content-model.md,architecture.md,complexity-review.md}
```

**Structure Decision**: the existing single Astro project; no new source or test file (`pillRowIds` lives in
`src/lib/cms/topics.ts`, its tests in `tests/unit/cms/topics.test.ts`).

## Complexity Tracking

None. The change removes code and adds one pure function.
