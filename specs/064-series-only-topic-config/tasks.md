---
description: "Task list for series-only topic settings"
---

# Tasks: Series-only topic settings

**Input**: `specs/064-series-only-topic-config/spec.md` and `plan.md` (FR-001 to FR-015; plan "Tests" and "Coverage-preserving moves").

**Tests**: Principle I. Each test task names its layer, is written first, and is RUN to see it fail before the source it covers changes. Docs tasks have no test (`no behaviour: n/a (docs)`).

**Organization**: Phases are ordered so each ends with its targeted tests and `pnpm run verify:quick` green (run under `bash scripts/run-guarded.sh`, CLAUDE.md "Local toolchain"): add the new beside the old (phase 1), move callers over (phases 2 and 3), delete the old last (phase 4). One implement subagent runs per `## Phase`.

**Judgment call**: the plan changes `topicPageIds` to `(terms, settings = topics)`. To keep callers green while both exist, phase 1 adds it as `plainTopicPageIds(terms, settings)` beside the old `topicPageIds(posts, settings, terms)`; phase 4 deletes the old one and renames the new one to `topicPageIds` (the same tests follow the name).

## Format: `[ID] [P?] [Story] Description`

Stories: US1 = every plain topic in mist (FR-001 to FR-004, FR-013), US2 = pill row from the CMS (FR-005 to FR-012), US3 = docs (FR-014). `[layer: …]` is a test task's one primary layer.

## Phase 1: New functions and styles beside the old (US1, US2)

**Goal**: add `pillRowIds`, `plainTopicPageIds`, `seriesStyles` and `plainTopicStyle` without touching any caller. Nothing existing changes, so all current tests stay green.

**Seeded Playwright specs this phase can move**: none (no caller changes). Run no e2e.

- [x] T001 [P] [US2] [layer: unit] Add `pillRowIds` tests to `tests/unit/cms/topics.test.ts`: spec US2 scenario 1 (agentic-ai 3, healthtech-leadership 3, cloud-cost 1, plus both series gives `agentic-ai`, `healthtech-leadership`, `cloud-cost`); tie by label A to Z case-insensitive, then slug; a term with no listed post left out; a category with no term left out; series never listed; `healthcare-leadership` alone, `healthtech-leadership` alone, both, neither; no terms gives `[]`. RUN it and see it fail (the export does not exist).
- [x] T002 [P] [US2] [layer: unit] Add `plainTopicPageIds` tests to `tests/unit/cms/topics.test.ts`: every non-series term, with or without posts, once each, sorted A to Z; no series; an address with no term is not listed; no terms gives `[]`. RUN it and see it fail.
- [x] T003 [P] [US1] [layer: unit] In `tests/unit/content/topics.test.ts` add: `seriesStyles` has exactly the keys lavender and sage; `plainTopicStyle` has exactly `pill` and `banner`; contrast cases "plain (mist) pill" and "plain (mist) banner" at least 4.5:1 in both themes (the formula already in that file); series text-only borders at least 3:1 (light on white, dark on `dusk-BASE`: lavender-500, sage-600, lavender-400, sage-400). Keep every existing test. RUN it and see it fail (exports missing).
- [x] T004 [US2] Add `pillRowIds(posts, terms, settings = topics)` and `plainTopicPageIds(terms, settings = topics)` to `src/lib/cms/topics.ts` per plan "Code shape" (count by `isInTopic` over the posts, `localeCompare(other, "en", { sensitivity: "base" })`, then slug). Leave `topicPageIds`, `TopicRef`, `ShownTopic` and `shownTopic` as they are. Run T001 and T002 green.
- [x] T005 [US1] Add `seriesStyles: Record<"lavender" | "sage", TopicStyle>` (the existing lavender and sage entries, same classes, all five members) and `plainTopicStyle: { pill; banner }` (the existing mist pill and banner classes) to `src/components/post/topic-styles.ts`, beside `topicStyles`. Run T003 green.
- [x] T006 Run the targeted Vitest files `tests/unit/cms/topics.test.ts` and `tests/unit/content/topics.test.ts`, then `pnpm run verify:quick`, under the guard. Commit.

## Phase 2: Move the styles, pill, banner and cards over (US1)

**Goal**: plain topics draw mist everywhere; series use `seriesStyles`; text-only borders come from a series only. Old exports stay, now unused by these files.

**Seeded Playwright specs this phase can move**: `tests/e2e/posts-seeded.spec.ts` (R1 pills), `tests/e2e/blog-cards-seeded.spec.ts` (neutral pill, text-only borders, "free-form topic page" describe), `tests/e2e/blog-forced-colors.spec.ts` (pill edge; expect unchanged). Run exactly these three on the seeded fixture server after verify:quick.

Coverage destinations are written before sources go (plan "Coverage-preserving moves"): T007 and T008 add the mist and series-border assertions; the old per-colour and free-form assertions are rewritten in the same files.

- [x] T007 [P] [US1] Rename `healthcare-leadership` to `healthtech-leadership` (same label and description) in `tests/helpers/topic-terms.ts` and in every `topicLocalsWithout("healthcare-leadership")` call and topic list in `tests/component/post/{PostCard,LeadStory,PostMeta,AuthorCard,TopicPillRow}.test.ts`. Keep the e2e "healthcare-leadership has no term" tests and `fixture-seed.test.ts` unchanged (FR-010, FR-011). Run these component tests and note which now fail for the old colours; T008 to T010 settle them.
- [x] T008 [P] [US1] [layer: component] Rewrite `tests/component/post/TopicPill.test.ts` and `TopicBanner.test.ts`: every non-series today term (`compliant-data`, `technology-teams`, `agentic-ai`, `healthtech-leadership`) and an unknown address (`cloud-cost`) draw `plainTopicStyle.pill` and `.banner`; no `data-free-form`; a series draws `SeriesMarker`; an address with no term draws nothing. Replace the free-form tests and the `it.each(topics)` no-image test with the same assertions over those ids (coverage move). RUN and see them fail.
- [x] T009 [P] [US1] [layer: component] Rewrite border tests in `tests/component/post/PostCard.test.ts` and `LeadStory.test.ts`: text-only `drift` has `border-2` and the lavender border classes, `convergence` the sage ones; a plain-only post (`agentic-ai`, `cloud-cost`) has `border border-dusk-200 dark:border-dusk-700` and no `border-2`; series plus plain takes the series border; an image post keeps `cardEdge`. RUN and see the plain-only cases fail.
- [x] T010 [P] [US1] [layer: component] In the Series components' tests (`tests/component/post/TopicSeriesPage.test.ts` and any `SeriesIntro`, `SeriesBanner`, `SeriesMarker` test) confirm lavender and sage classes are asserted unchanged; add the assertion if missing. These pass before and after the lookup swap (a guard, not a new failure).
- [x] T011 [US1] Change `TopicPill.astro` (series: `SeriesMarker`; no term: nothing; else `<a href data-topic-pill class={plainTopicStyle.pill}>`, no `data-free-form`), `TopicBanner.astro` (always `plainTopicStyle.banner`), `SeriesIntro.astro`, `SeriesBanner.astro`, `SeriesMarker.astro` (`seriesStyles[x.colour]`), and `PostCard.astro` and `LeadStory.astro` (`findTopic(seriesOf(post.topics) ?? "")`; `cardEdge` with an image, `border-2 ${seriesStyles[series.colour].border}` text-only series, else `border border-dusk-200 dark:border-dusk-700`; stop importing `mainTopic`). Run T007 to T010 green.
- [x] T012 [US1] [layer: e2e] Update `tests/e2e/posts-seeded.spec.ts` R1 (both pills present with the mist class, no element has `data-free-form`) and `tests/e2e/blog-cards-seeded.spec.ts` (neutral-pill locator by href `/writing/topics/cloud-cost/`; describe renamed "plain topic page"; text-only border expectations from T009). RUN them first against the unchanged-source expectation only if cheap; the pass criterion is green after T011.
- [x] T013 Run the Phase 2 component tests, the three seeded e2e specs named above, then `pnpm run verify:quick`, under the guard. Commit.

## Phase 3: Move the pill row, listing, topic route and sitemap over (US2)

**Goal**: the row is built from `pillRowIds` over the posts the page reads; topic pages and the sitemap cover every non-series term. Old `topicPageIds`, `pillRowTopics` stay but are unused by callers.

**Seeded Playwright specs this phase can move**: `tests/e2e/blog-seeded.spec.ts`, `tests/e2e/chrome-seeded.spec.ts` (sitemap list), `tests/e2e/a11y.spec.ts` (names; sitemap scan gains `/writing/topics/fixture-empty/`), `tests/e2e/blog-forced-colors.spec.ts`. Run exactly these four after verify:quick, and confirm the plan's "Fixture expectations" against the running fixture server before fixing them in tests.

- [x] T014 [P] [US2] [layer: component] Rewrite `tests/component/post/TopicPillRow.test.ts`: one `nav[aria-label=Topics]`, pills in `pillRowIds` order from a `posts` prop, each named by its label, "All posts" last and not a pill, no series marker, no terms gives only "All posts". Replace "list order, including topics without posts", "pillRowTopics.length" counts and "no free-form pill" (coverage move to T001 and here). RUN and see it fail.
- [x] T015 [P] [US2] [layer: unit] In `tests/unit/site/sitemap.test.ts` use `plainTopicPageIds` expectations: a plain term with no post is listed; termless addresses (`drift`, `healthtech-leadership`, `cloud-cost`) are left out; drop `freeForm` from post stubs; rename the "controlled topic that has no term" case to `healthtech-leadership`. RUN and see it fail.
- [x] T016 [P] [US2] [layer: component] Check `tests/component/cms/empty-listings.test.ts` and `tests/fixtures/server/empty-listing-probe.astro` comments ("every configured topic" becomes "fixture-empty is a seeded empty topic"); no assertion change. Add a test in the existing post-listing test file (find it with `grep -rl readPostListing tests`) that `readPostListing` also returns all published `posts` before `select`. RUN and see it fail.
- [x] T017 [US2] Change `TopicPillRow.astro` (prop `posts`, draws `pillRowIds(posts, Astro.locals.topicTerms)`), `src/lib/cms/post-listing.ts` (return `posts`), `src/pages/writing/index.astro` (`<TopicPillRow posts={read.posts} />`), `src/pages/writing/all/[...page].astro` (pass the posts), `src/pages/writing/topics/[topic]/[...page].astro` (`plainTopicPageIds(terms).includes(id)`) and `src/lib/cms/sitemap.ts` (`plainTopicPageIds(termRead.terms)`; drop the `topics` import). Run T014 to T016 green.
- [x] T018 [US2] [layer: e2e] Update `tests/e2e/blog-seeded.spec.ts` "links each pill…" to the exact ordered hrefs (`agentic-ai`, `compliant-data`, `technology-teams`, `fixture-cards`, `cloud-cost`) on `/writing/` and `/writing/all/`, replacing the count-only check; add `/writing/topics/fixture-empty/` answers 200, shows the empty message and is not in the row; keep the `healthcare-leadership` 404 and no-pill tests unchanged. In `tests/e2e/chrome-seeded.spec.ts` add `/writing/topics/fixture-empty/` to the sitemap list and rename "free-form topic page" to "plain topic page"; do the same rename in `tests/e2e/a11y.spec.ts`. Confirm the counts against the running fixture server first.
- [x] T019 Run T014 to T016's files, the four seeded e2e specs named above, then `pnpm run verify:quick`, under the guard. Commit.

## Phase 4: Delete the old, series-only settings (US1)

**Goal**: `src/config/topics.ts` holds only the two series; every split and style that served only the removed topics is gone. Expect the `pnpm run verify:quick` type check to be the proof nothing still reads a removed export.

**Seeded Playwright specs this phase can move**: none expected (callers already moved). Run `tests/e2e/posts-seeded.spec.ts` and `tests/e2e/blog-seeded.spec.ts` once as a guard, and the build test GW4 and `tests/unit/site/astro-config.test.ts`, `tests/unit/content/series-images.test.ts` unchanged and green.

- [X] T020 [P] [US1] [layer: unit] In `tests/unit/content/topics.test.ts` rewrite to the final shape: `topics` is exactly `[["drift","lavender"],["convergence","sage"]]`, every entry a series, only id, colour, series; `seriesIds` unchanged; new "no plain address in src": no non-series slug from `TODAY_TOPIC_TERMS` nor `healthcare-leadership` appears quoted in any `src/` file; `src/` holds no `data-free-form`, `freeForm` or `topicStyles.dusk`; replace the old "six controlled", "style entry for every topic colour", "unique colours", "existing palettes", per-controlled-topic contrast cases and "free-form (dusk) pill", "plain (dusk) banner", dark edge and "neutral (dusk) pill edge (issue #46)" tests (destinations: T003, this task); `seriesOf` tests use a literal plain slug. RUN and see it fail.
- [X] T021 [P] [US1] [layer: unit] In `tests/unit/cms/topics.test.ts`: `topicsFromTerms` gives `{ id, series: false }` for `agentic-ai` and `cloud-cost` alike; `shownTopic` returns id, name, description, series only ("takes series from settings only"); rename the `plainTopicPageIds` tests from T002 to `topicPageIds` and drop the old `topicPageIds` cases ("controlled then free-form in use", "category no post uses not listed", "controlled with no term"). In `tests/unit/content/topic-ids.test.ts` delete the `mainTopic` tests (destinations: PostCard/LeadStory tests, `seriesOf` tests). In `tests/unit/site/sitemap.test.ts` follow the rename. RUN and see them fail.
- [X] T022 [US1] Edit `src/config/topics.ts`: rewrite the header comment (drop stale post-schema and controlled/free-form sentences); `SeriesColour = "lavender" | "sage"`; `Topic = { id; colour: SeriesColour; series: true }`; `topics` holds `drift` then `convergence`; remove `Palette` and `pillRowTopics`; keep `seriesIds`, `seriesRoutePattern`, `topicHref`, `otherSeries`, `findTopic`, `seriesOf`.
- [X] T023 [US1] Edit `src/components/post/topic-styles.ts`: remove `topicStyles`, `topicStyle()` and the rust, sand, mauve, dusk and unused mist border, marker and outline entries and the issue #46 comment; keep `seriesStyles`, `plainTopicStyle`, `cardEdge`, `featuredMark`, `draftLabel`.
- [X] T024 [US1] Edit `src/lib/cms/topics.ts`: `TopicRef = { id; series: boolean }`; `ShownTopic` without `colour` and `freeForm`; `topicsFromTerms` and `shownTopic` output shape; delete the old `topicPageIds`, rename `plainTopicPageIds` to `topicPageIds`; follow the rename in `src/pages/writing/topics/[topic]/[...page].astro` and `src/lib/cms/sitemap.ts`. Edit `src/lib/cms/posts.ts` for the `topicsFromTerms` shape. Edit `src/lib/content/topic-ids.ts`: delete `mainTopic`, drop "controlled"/"free-form" from the header comment. Run T020 and T021 green.
- [X] T025 Fix any remaining type errors and stale `Palette`, `freeForm` or `mainTopic` references the type check names (`grep -rn "freeForm\|data-free-form\|pillRowTopics\|mainTopic\|Palette" src tests`); leave `seed/seed.json`, `seed/fixtures.json` and `src/config/redirects.ts` untouched (FR-010, FR-015); the content-model baseline test stays green.
- [X] T026 Run the Phase 4 unit files, the guard specs named above, then `pnpm run verify:quick`, under the guard. Commit.

## Phase 5: Docs (US3)

**Goal**: docs say what code still holds. `no behaviour: n/a (docs)`; no test tasks.

- [x] T027 [P] [US3] Update `docs/writing.md` "Editing a topic's name and description": plain topics are any Category, all mist, shown in the row once they have a published post, most posts first; adding, renaming or re-addressing a plain Category needs no code but breaks old links unless a redirect is added in code; a new series needs code (its entry, colour and picture).
- [x] T028 [P] [US3] Update `docs/content-model.md` lines near 71 to 80, 276 and 357 (find them by the controlled/free-form wording) to the series-only rule.
- [x] T029 [P] [US3] Update `docs/architecture.md` near lines 30 to 35: the row is counted from the posts read; topic pages exist for every non-series term.
- [x] T030 [US3] Add one dated sentence at the end of row E4 in `docs/complexity-review.md`. Then `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'` (docs tier). Commit.

## Preview checks (not a phase; left unticked by implement subagents)

- [ ] T031 [PREVIEW-CHECK] On the preview, the row's members and order match the preview's published posts per Category (with whichever of `healthcare-leadership` or `healthtech-leadership` the preview database holds), and every pill and topic banner is mist.
- [ ] T032 [PREVIEW-CHECK] On the preview, text-only cards and the lead story take a coloured border only in a series.
- [ ] T032a [PREVIEW-CHECK] In dark mode on the preview, mist pills on cards and in the pill row show a visible edge.
- [ ] T033 [PREVIEW-CHECK] After merge (Don): production shows `healthtech-leadership` in mist and in the row (SC-001).

## Dependencies

Phase 1 then 2 then 3 then 4 then 5, in order. Within a phase, tests (red) come before source; `[P]` tasks touch different files. The e2e task in each phase follows its source task. Full tier gate (`pnpm run verify`) is the orchestrator's, after Don's go.
