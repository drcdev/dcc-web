---
description: "Task list for Topics from the CMS (item E4)"
---

# Tasks: Topics from the CMS (item E4)

**Input**: `specs/062-topics-from-cms/spec.md` and `plan.md` (stage 1 only; stages 2 and 3 are not tasks)

**Tests**: Constitution Principle I. Code and behaviour-changing configuration get test tasks written first and seen to fail, each with its one primary layer. Docs get none (`no behaviour: n/a (docs)`). Heavy runs go through `bash scripts/run-guarded.sh <seconds> <cmd...>`; each phase ends with its targeted tests and `pnpm run verify:quick` under the guard, and commits through `speckit-git-commit`.

**Format**: `[ID] [P?] [Story] [layer: ...] Description with file path`

**Phase order**: one implement subagent runs per `## Phase` heading, in order. Every phase leaves the tree green for its own targeted tests and `verify:quick`; no red is expected between phases. Components read `Astro.locals.topicTerms` and show today's code values when it is absent, so Phase 2 changes nothing visible until Phase 3 sets the locals.

**Rules for agents**: never sign in to the EmDash admin, edit a term or run `scripts/operations/model-change.ts`. `seed/seed.json` and `emdash-env.d.ts` stay untouched (FR-016).

---

## Phase 1: Resolution rule and term reading (US1, US2 core)

**Goal**: The pure rule that turns a Category term into a shown name and description, the one function that reads the terms, and the locals type. No page changes yet.

**Independent Test**: Unit tests for the rule and the reader pass; nothing visible changes.

### Tests (written first, seen to fail)

- [x] T001 [P] [US1] [layer: unit] Tests for `defaultTermLabel` and `shownTopic` in `tests/unit/cms/topics.test.ts`: edited label wins; label equal to the title-cased default ("Agentic Ai") keeps the code name; "Agentic AI" switches; blank and space-only label fall back; missing term; `terms` undefined; description edited, blank, missing; free-form with and without term (label lowercased in "Posts on ..." is the component's job, `description` is `undefined`); colour, series and freeForm never come from the term; first matching term wins; label and description trimmed.
- [x] T002 [P] [US1] [layer: unit] Tests for `readTopicTerms` and `useTopicTerms` in new `tests/unit/cms/topic-terms.test.ts` (mock EmDash as `tests/unit/cms/navigation.test.ts` does): asks `getTaxonomyTermsWithCacheHint("category", { includeCounts: false })`, flattens `children`, keeps `slug`, `label`, `description`, returns the hint's tags (`emdash:taxonomy:category`), rejects when the read rejects; `useTopicTerms` sets `locals.topicTerms`.

### Implementation

- [x] T003 [US1] Add `TopicTerm`, `defaultTermLabel(slug)` and `shownTopic(id, terms, settings = topics)` beside `topicsFromTerms` in `src/lib/cms/topics.ts` per plan "Resolution rule" (T001 passes).
- [x] T004 [US1] Create `src/lib/cms/topic-terms.ts` with `readTopicTerms()` and `useTopicTerms(locals, read)` (T002 passes).
- [x] T005 [P] [US1] Add `topicTerms?: readonly TopicTerm[]` to `App.Locals` in `src/env.d.ts`.
- [x] T006 Run the targeted unit files and `pnpm run verify:quick` under the guard; commit with event `after_implement`.

**Checkpoint**: rule and reader proven at unit; site unchanged.

---

## Phase 2: Components draw term wording (US1, US2)

**Goal**: Every component that draws a topic or series name or description resolves it through `shownTopic(id, Astro.locals.topicTerms)`, escaped, with today's text when no locals are set.

**Independent Test**: Component tests with locals show the term wording and escape `<` and `&`; the same tests with no locals show today's text, and every existing component test still passes unchanged.

### Tests (written first, seen to fail)

- [x] T007 [P] [US1] [layer: component] Add cases (term wording from locals, `<` and `&` escaped, today's text with no locals) to `tests/component/post/TopicPill.test.ts`, `tests/component/post/SeriesMarker.test.ts`, `tests/component/post/TopicBanner.test.ts` and `tests/component/post/AuthorCard.test.ts` ("More in").
- [x] T008 [P] [US1] [layer: component] Add the same cases to `tests/component/post/SeriesBanner.test.ts` (heading, description, "Read <other>"), `tests/component/post/SeriesIntro.test.ts` (heading, description, "Read <name>") and `tests/component/sections/RecentWriting.test.ts` (the two series links; fixed words stay). Add a SeriesPage and TopicPage head case (title and meta description, free-form "Posts on <label lowercased>." when the description is undefined) in the existing component test file for those pages, or a new one beside them if none exists.

### Implementation

- [x] T009 [P] [US1] Use `shownTopic` for display in `src/components/post/TopicPill.astro`, `SeriesMarker.astro`, `TopicBanner.astro` and `AuthorCard.astro` (T007 passes). `findTopic` stays for colour and the series check.
- [x] T010 [P] [US1] Use `shownTopic` in `src/components/post/SeriesBanner.astro`, `SeriesIntro.astro`, `SeriesPage.astro`, `TopicPage.astro` and `src/components/sections/RecentWriting.astro` (T008 passes). `PostCard` and `LeadStory` stay unchanged.
- [x] T011 Run the targeted component files and `pnpm run verify:quick` under the guard; commit with event `after_implement`.

**Checkpoint**: components ready; with no locals set the site draws exactly what it drew before.

---

## Phase 3: Routes read the terms, fixture terms, seeded tests (US1, US2)

**Goal**: Each topic-bearing route reads the Category terms in the same `try` as its post and menu reads, sets locals, and adds the `emdash:taxonomy:category` tag. The fixture gains edited terms and the seeded specs prove the pages.

**Independent Test**: The seeded server shows term wording for the edited fixture terms, code wording for default, missing and free-form-default terms, and every topic-bearing page kind carries the new tag beside its old tags.

### Tests (written first, seen to fail)

- [ ] T012 [P] [US1] [layer: unit] Extend `tests/unit/cms/post-listing.test.ts`: `readPostListing` sets `locals.topicTerms`, adds `emdash:taxonomy:category` to the tags it returns, and answers the read-failure page when the term read rejects (FR-009). `ListingContext` gains `locals`.
- [ ] T013 [P] [US1] [layer: e2e seeded] Add cases to `tests/e2e/blog-seeded.spec.ts` for the fixture design in T016: convergence series page (h1, title, meta description), a Convergence post (marker, "More in"), writing landing (intro card, "Read" links, the other banner's link), home Recent writing link, `compliant-data` topic page and a post pill (with `&` escaped), `cloud-cost` topic page; default-label `agentic-ai`, `technology-teams`, `fixture-cards` show code wording; termless `healthcare-leadership` page exists and shows code wording (US2). Expected wording is the fixture's, never a literal from `specs/` paths.
- [ ] T014 [P] [US1] [layer: e2e seeded] Add a test beside the GC2 menu-tag test in `tests/e2e/chrome-seeded.spec.ts`: series, topic (controlled and free-form), landing, post and home responses carry `emdash:taxonomy:category` plus their existing tags (FR-005). A page kind that draws no topic wording (about, projects, contact) is not asserted to carry it.

### Implementation

- [ ] T015 [US1] Read terms, set locals and add the tag in `src/lib/cms/post-listing.ts`, `src/pages/writing/index.astro`, `src/pages/writing/[slug].astro`, the home template branch of `src/pages/[...slug].astro`, and `tests/fixtures/server/empty-listing-probe.astro` (fixture only). Previews set locals but stay untagged as today. A failed term read answers `answerReadFailure` (T012 passes).
- [ ] T016 [US1] Edit `seed/fixtures.json` (not `seed/seed.json`) per plan "Fixture seed": `compliant-data` label "Compliant data & integration" plus description; `convergence` label "Convergence notes" plus description; `cloud-cost` label "Cloud costs" plus description; remove the `healthcare-leadership` term; leave `agentic-ai`, `technology-teams`, `fixture-cards`, `fixture-empty` as they are. Each new wording differs from the code value and from the default label.
- [ ] T017 [US1] Update seeded specs, component counts and `tests/unit/content-model/fixture-seed.test.ts` (if it pins terms) whose literals depended on the changed labels or on `healthcare-leadership` posts, in this same task as T016 (`docs/testing.md`, changing the fixture). Check the removed assertions' titles after; none is deleted, only re-expected.
- [ ] T018 Run the targeted unit files, then the seeded Playwright project files touched (`blog-seeded`, `chrome-seeded` and any spec updated in T017) under the guard, then `pnpm run verify:quick`; commit with event `after_implement`. Whole-suite `pnpm run verify` stays with the orchestrator.

**Checkpoint**: US1 and US2 work end to end on the fixture.

---

## Phase 4: One series route (US3)

**Goal**: `src/pages/writing/drift/[...page].astro` and `src/pages/writing/convergence/[...page].astro` become one entrypoint injected once per series id, with the cache rules generated from the same list.

**Independent Test**: Every series address, numbered page, not-found case and post address answers as on `origin/main`; one route file serves series pages.

### Tests (written first, seen to fail)

- [ ] T019 [P] [US3] [layer: unit] Tests for `seriesRoutePattern(id)` (returns `/writing/<id>/[...page]`) in `tests/unit/content/topics.test.ts`; the cache route list keeps the same rule content with one source line for series, and the config injects one route per id in `seriesIds` with entrypoint `./src/routes/writing-series.astro` and `prerender: false`, in `tests/unit/site/astro-config.test.ts` (and the existing cache config test if it pins the two entries).
- [ ] T020 [P] [US3] [layer: component] Switch the empty-series case in `tests/component/cms/empty-listings.test.ts` from the `DriftPage` import to the new entrypoint's rendering (the same assertions).
- [ ] T021 [P] [US3] [layer: e2e seeded] In `tests/e2e/blog-seeded.spec.ts` confirm the existing series cases cover `/writing/drift/`, `/writing/convergence/`, a numbered page, `/writing/drift/1/`, past the last page, `/writing/drift/x/`, `/writing/<word>/2/`, a post and its `question-source.json`; add any missing not-found case.

### Implementation

- [ ] T022 [US3] Add `seriesRoutePattern(id)` to `src/config/topics.ts`; replace the two series entries in `src/config/cache.ts` with `...seriesIds.map(seriesRoutePattern)` and fix its header comment about imports (T019 passes for the cache part).
- [ ] T023 [US3] Create `src/routes/writing-series.astro`: reads the series id from the second path segment of `Astro.url.pathname`, answers not-found when it is not in `seriesIds`, then does what the two files do today (`readPostListing` with `isInTopic(post, id)`, then `SeriesPage`), carrying Phase 3's term reading.
- [ ] T024 [US3] Add the inline `series-pages` integration to `astro.config.mjs`: `astro:config:setup` calls `injectRoute({ pattern: seriesRoutePattern(id), entrypoint: "./src/routes/writing-series.astro", prerender: false })` for each id in `seriesIds` (T019 passes). Use the Astro Docs MCP if the API shape is in doubt.
- [ ] T025 [US3] Delete `src/pages/writing/drift/[...page].astro` and `src/pages/writing/convergence/[...page].astro`; leave the legacy forwards under `src/pages/writing/topics/` and `RESERVED_SLUGS` unchanged. If the adapter build refuses one entrypoint at two patterns, stop and report; do not work around it.
- [ ] T026 Run the targeted unit, component and seeded series specs under the guard, then `pnpm run verify:quick` (it runs the real `astro build`); commit with event `after_implement`.

**Checkpoint**: US3 done; series addresses unchanged.

---

## Phase 5: Docs, rows E0 and E4, preview checks (US4)

**Goal**: The docs describe how topics work now, and rows E0 and E4 are correct. Docs have no test tasks (`no behaviour: n/a (docs)`).

**Independent Test**: Read the docs and rows against the merged code.

- [ ] T027 [P] [US4] Update `docs/writing.md` (FR-013): where to edit a topic's name and description (Categories screen), the fallback rule with the known limit (a label identical to the automatic title-cased one keeps the code name until stage 3), what still needs code (colour, series flag, series picture, series order, a new series), never change a term's address, and Don's stage 2 steps written out in full, preview then production, with today's names and descriptions from `src/config/topics.ts` to copy.
- [ ] T028 [P] [US4] Update `docs/content-model.md` lines near 70 to 77, 273 and 354 (find them by content): correct the "label saved in the admin" claim and say the Category label and description are what the site shows.
- [ ] T029 [P] [US4] Update the Writing bullet in `docs/architecture.md` to name the injected series route (`src/routes/writing-series.astro`, registered in `astro.config.mjs`) and the new `emdash:taxonomy:category` tag.
- [ ] T030 [US4] Update `docs/complexity-review.md` (FR-014, FR-015): row E4 records what was done, the four stale claims from the spec, Don's stage 2 and stage 3 left open; row E0 replaces the `remove-field` sentence as the spec words it (first tested only against a stub; first real runs E2 stage 3 on 10 December 2026, preview then production; E3 ran it again on both databases on 11 December 2026) and leaves the W6 note word for word.
- [ ] T031 Run `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'` (docs tier) and `pnpm run verify:quick` under the guard; commit with event `after_implement`.
- [ ] T032 [PREVIEW-CHECK] On the preview, with the preview database's terms as they are, series, topic and post pages show today's names (nothing changed on deploy); `/writing/drift/`, a numbered page and a post address still answer.
- [ ] T033 [PREVIEW-CHECK] Don's stage 2 on the preview: edit one Category's label and description in the admin, reload a cached topic page, and the new wording shows at once (SC-003). Then production, in the steps written in `docs/writing.md`. Listed for Don; not a subagent task.

---

## Dependencies & Execution Order

- Phase 1 blocks all. Phase 2 needs Phase 1 (`shownTopic`, locals type). Phase 3 needs Phases 1 and 2. Phase 4 needs Phase 3 (the new entrypoint carries the term reading). Phase 5 needs all.
- Within a phase, tests come first and are seen to fail; tasks marked [P] touch different files.
- T016 and T017 land together so the seeded specs are never red at a phase's end.

## Parallel Examples

- Phase 1: T001, T002 and T005 together.
- Phase 2: T007 and T008 together; then T009 and T010 together.
- Phase 5: T027, T028, T029 together.

## Implementation Strategy

MVP is Phases 1 to 3 (US1 and US2: a rename in the admin works and nothing changes on deploy). Phase 4 removes the route duplication; Phase 5 documents it. Stop and report if a phase's context grows large; a fresh subagent takes the rest.
