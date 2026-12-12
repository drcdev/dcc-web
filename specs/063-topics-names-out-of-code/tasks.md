---

description: "Task list for topic names out of code (item E4, stage 3)"
---

# Tasks: Topic names out of code (item E4, stage 3)

**Input**: `specs/063-topics-names-out-of-code/plan.md`, `spec.md` (FR-001 to FR-014, SC-001 to SC-005)

**Tests**: Constitution Principle I. Every code task has its test task first, written and seen to fail, each naming its one primary layer. Docs tasks state `no behaviour: n/a (docs)`. Run heavy commands as `bash scripts/run-guarded.sh <seconds> <cmd...>` and read `RUN_EXIT=`.

**Coverage-preserving moves** (plan table): the destination test is added and run before the source assertion is removed or changed; each move is named in the task that makes it.

**Phase order**: every phase below leaves the tree green for its own targeted tests and `pnpm run verify:quick`. The new rule is added beside the old (Phases 1 to 3), callers move over, then the old fields go last (Phase 5). No phase has an expected red. Seeded e2e specs (`tests/e2e/*-seeded.spec.ts`) are not in `verify:quick`; between Phase 2 and Phase 3 the seeded pill-row assertions for `healthcare-leadership` are the one place a seeded run would differ, so the seeded specs are run in full at the end of Phase 3 and again in Phase 5.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallel (different files, no dependency)
- **[layer: ...]**: the one primary test layer of a test task
- **[PREVIEW-CHECK]**: cannot be verified by a subagent (needs the preview deployment or Don's eyes)

User stories: US1 the term is the only place wording lives (P1), US2 production looks the same on merge (P1), US3 an address with no term is not a topic (P2), US4 docs and row E4 (P3).

---

## Phase 1: Foundation, shared test data, fixture terms and additive helpers

**Green throughout: nothing is removed or changed in behaviour; new helpers sit beside the old code.**

**Purpose**: the test data every later phase reads, the fixture terms, and the new pure helpers.

- [X] T001 [US2] [layer: unit] Create `tests/helpers/topic-terms.ts` exporting `TODAY_TOPIC_TERMS` (the six controlled terms with today's wording, from the spec Assumptions table; `drift` and `convergence` series included) and `topicLocals` (a `locals` value with `topicTerms` for the Astro container's `locals` option). Test data outside `src/`.
- [X] T002 [US1] [layer: unit] Test first in `tests/unit/content-model/fixture-seed.test.ts`: `agentic-ai` and `drift` terms equal `TODAY_TOPIC_TERMS`; `technology-teams` and `fixture-cards` have a blank description; `healthcare-leadership` has no term and no post references it; both series terms present; the existing term-reference check stays whole, with no exemption. See it fail.
- [X] T003 [US2] Update `seed/fixtures.json`: `agentic-ai` label "Agentic AI in legacy environments" with today's description; `drift` description today's (label "Drift" unchanged). Other terms unchanged. Leave `seed/seed.json` untouched (`tests/unit/content-model/seed.test.ts` stays green, FR-014).
- [X] T004 [P] [US3] [layer: unit] Tests first in `tests/unit/cms/topics.test.ts` for `hasTopicTerm(id, terms)`, and `seriesPageIds(terms, settings)` (settings order, termless series left out, `terms` undefined gives none). See them fail.
- [X] T005 [US3] Add `hasTopicTerm` and `seriesPageIds` to `src/lib/cms/topics.ts`. Do not change `shownTopic`, `topicPageIds` or `topicsFromTerms` yet.
- [X] T006 [P] [US3] [layer: unit] Test first in `tests/unit/cms/post-listing.test.ts`: `readPostListing` passes the terms it already read to `select` as a second argument; order, tags and failure handling unchanged.
- [X] T007 [US3] Change `readPostListing` in `src/lib/cms/post-listing.ts` so `select(posts, terms)` receives the terms (existing one-argument selects keep working).
- [X] T008 Run `bash scripts/run-guarded.sh 900 pnpm run verify:quick`; read `RUN_EXIT=`. Commit through the phase's `after_implement` hook.

**Checkpoint**: shared test data and the new helpers exist; behaviour unchanged.

---

## Phase 2: User Story 3 - routes and sitemap treat a termless address as not a topic (Priority: P2)

**Green throughout: `topicPageIds` gains `terms` here together with both of its callers.**

**Goal**: a topic or series address with no Category term answers not-found and is out of the sitemap (FR-004, FR-006).

**Independent Test**: unit tests for `topicPageIds` and `getSitemap`; seeded e2e shows `/writing/topics/healthcare-leadership/` as 404 and out of the sitemap.

### Tests (written first)

- [X] T009 [P] [US3] [layer: unit] In `tests/unit/cms/topics.test.ts`: `topicPageIds(posts, settings, terms)` leaves out a termless controlled topic and a termless free-form category, and returns the unchanged expected lists when every address has a term. Coverage move: the old `topicPageIds` expected lists (no terms) become these same lists with all terms present, plus the termless cases; add before editing the old cases, then remove them.
- [X] T010 [P] [US3] [layer: unit] In `tests/unit/site/sitemap.test.ts`: `getSitemap` leaves out a termless series and controlled topic, lists them when they have terms, carries `emdash:taxonomy:category` in the hint, and throws when the term read rejects.
- [X] T011 [P] [US3] [layer: component] Update `tests/fixtures/server/empty-listing-probe.astro` to draw `TopicPage` for `technology-teams` and `tests/component/cms/empty-listings.test.ts` to follow it (same probe and comparison, blank-description banner now in the empty-state scan). Coverage move: replaces the `healthcare-leadership` probe; add the new probe before removing the old.
- [X] T012 [P] [US3] [layer: e2e seeded] In `tests/e2e/blog-seeded.spec.ts`: invert "healthcare-leadership has no term: its page exists and shows the code wording" to expect 404 for `/writing/topics/healthcare-leadership/`. In `tests/e2e/chrome-seeded.spec.ts` and `tests/e2e/posts-seeded.spec.ts` drop `/writing/topics/healthcare-leadership/` from the exact sitemap lists and add the `emdash:taxonomy:category` tag assertion (GC3). The pill and post-pill absence assertion is added in Phase 3.

### Implementation

- [X] T013 [US3] `src/lib/cms/topics.ts`: `topicPageIds(posts, settings, terms)` returns the non-series settings ids that have a term, then each other used category that has a term, sorted. Update the existing callers in the same task.
- [X] T014 [US3] `src/pages/writing/topics/[topic]/[...page].astro`: `readPostListing` select uses `topicPageIds(posts, topics, terms).includes(id)`; not-found otherwise.
- [X] T015 [US3] `src/routes/writing-series.astro`: `seriesPageIds(terms).includes(series)`; not-found otherwise.
- [X] T016 [US3] `src/lib/cms/sitemap.ts`: add `readTopicTerms()` to the existing `Promise.all`, take series addresses from `seriesPageIds(terms)` and topic addresses from `topicPageIds(posts, topics, terms)`, merge the term read's tags into the hint. `src/pages/sitemap.xml.ts` passes the hint through unchanged.
- [X] T017 Run T009 to T012 targeted files, then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`; read `RUN_EXIT=`. Commit.

**Checkpoint**: `healthcare-leadership` answers 404 and is out of the sitemap; nothing else changed.

---

## Phase 3: User Story 3 - lists and links leave out a termless topic (Priority: P2)

**Green throughout: components filter on `hasTopicTerm` (Phase 1) while `shownTopic` still returns a value, so no caller breaks.**

**Goal**: no pill, marker, series card, Recent writing link or "Read <other>" link for an address with no term (FR-004, FR-010).

**Independent Test**: each component test has a no-term case that draws nothing (no empty `<li>`), and the seeded e2e shows no `healthcare-leadership` pill.

### Tests (written first)

- [X] T018 [US3] Pass `topicLocals` in every component test that asserts a topic name or description, so the assertions stay as they are: `tests/component/post/{TopicPill,TopicPillRow,PostCard,LeadStory,PostMeta,SeriesMarker,AuthorCard,SeriesIntro,SeriesBanner,TopicBanner,TopicSeriesPage}.test.ts`, `tests/component/sections/RecentWriting.test.ts`, and the RelatedPosts, PostLayout and empty-listings tests. Coverage move: "component tests asserting code names with no locals" gain locals here; these pass before any source change.
- [X] T019 [P] [US3] [layer: component] Add a no-term case to each of `TopicPill` (draws nothing), `TopicPillRow`, `PostCard`, `LeadStory`, `PostMeta` (topic filtered before the `<li>`, no empty item), `SeriesMarker` (draws nothing), `AuthorCard` (series link falls back to "More of my writing"), `SeriesIntro` (card left out; whole section left out when neither series has a term), `RecentWriting` (link and fixed clause left out, "and" only between two, paragraph left out when neither) and `SeriesBanner` ("Read <other>" link left out). Each uses the container with `locals` lacking the term. See them fail.
- [X] T020 [P] [US3] [layer: e2e seeded] In `tests/e2e/blog-seeded.spec.ts`: `healthcare-leadership` is in no pill row and no post pill.

### Implementation

- [X] T021 [P] [US3] `src/components/post/{TopicPill,SeriesMarker}.astro`: draw nothing when `hasTopicTerm` is false.
- [X] T022 [P] [US3] `src/components/post/{PostCard,LeadStory,PostMeta}.astro`: filter `orderTopics(post.topics)` by `hasTopicTerm` before the `<li>`.
- [X] T023 [P] [US3] `src/components/post/TopicPillRow.astro`: filter `pillRowTopics` by `hasTopicTerm`.
- [X] T024 [P] [US3] `src/components/post/AuthorCard.astro`: series link falls back to "More of my writing" when the series has no term.
- [X] T025 [P] [US3] `src/components/post/SeriesIntro.astro`, `src/components/sections/RecentWriting.astro` and the "Read <other>" link in `src/components/post/SeriesBanner.astro`: leave out a termless series as in the plan table; fixed wording stays.
- [X] T026 Run the changed component tests and `bash scripts/run-guarded.sh 1500 pnpm run test:e2e` limited to the seeded specs (blog, chrome, posts) if a seeded server can run; otherwise name that as left to CI. Then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`; read `RUN_EXIT=`. Commit.

**Checkpoint**: termless addresses are drawn nowhere; wording still comes from code with terms overriding as before.

---

## Phase 4: User Story 1 - the term is the only wording; labels and descriptions as stored (Priority: P1)

**Green throughout: `shownTopic` flips and every caller moves in this one phase; the config fields are still present but unread.**

**Goal**: name = term label as stored (whitespace-only shows the address), description = term description as stored (blank left out), `undefined` with no term (FR-001 to FR-003, FR-009, FR-010).

**Independent Test**: unit tests for `shownTopic`; component tests for blank and escaped wording; seeded pages for `agentic-ai`, `technology-teams`, `fixture-cards`.

### Tests (written first)

- [X] T027 [US1] [layer: unit] In `tests/unit/cms/topics.test.ts` add the new `shownTopic` cases: label as stored ("Agentic Ai", "Agentic AI", "Fixture Cards"), whitespace-only label shows the slug as stored, no term or `terms` undefined gives `undefined`, description as stored untrimmed, whitespace description `undefined`, first matching term wins, colour/series/freeForm from settings only. See them fail. Then remove the superseded cases ("keeps the code name for the title-cased default label", "falls back to the code name for blank...", "uses an edited description... else the code description", "free-form... else the sentence-case label") and the `defaultTermLabel` test. Coverage move: destination is these new cases ("Agentic Ai" as stored replaces the `defaultTermLabel` test).
- [X] T028 [US1] [layer: unit] In `tests/unit/cms/topics.test.ts`: `topicsFromTerms` returns no `label`; colour, series and free-form unchanged. Coverage move: "maps a controlled topic to its settings name and colour" and "free-form... with the term's label" keep their colour/series/freeForm assertions; the shown name is T027.
- [X] T029 [P] [US1] [layer: component] Component tests for blank and escaped wording: `TopicBanner` and `TopicPage` (no paragraph when description blank; page description "Posts on <name lower-cased>."; `&` escaped; throws with no term), `SeriesBanner` and `SeriesPage` (description paragraph left out instead of an empty `<p>`; page description `""` plus the suffix; throws with no term), `SeriesIntro` (description paragraph left out when blank). Files: `tests/component/post/{TopicBanner,SeriesBanner,TopicSeriesPage,SeriesIntro}.test.ts`. See them fail.
- [X] T030 [P] [US1] [layer: e2e seeded] In `tests/e2e/blog-seeded.spec.ts` replace "keeps its default label and shows the code wording": `agentic-ai` shows today's name and description, `technology-teams` shows "Technology Teams" with no banner paragraph and meta "Posts on technology teams.", `fixture-cards` shows "Fixture Cards". Coverage move: destination added before the old test is removed.

### Implementation

- [X] T031 [US1] `src/lib/cms/topics.ts`: `shownTopic(id, terms, settings = topics): ShownTopic | undefined` per the plan rule; remove `defaultTermLabel`; drop `label` from `TopicRef` and `topicsFromTerms`. Move every caller (`grep shownTopic src`) to handle `undefined`.
- [X] T032 [P] [US1] `src/components/post/{TopicBanner,TopicPage,SeriesBanner,SeriesPage}.astro`: throw for no term (unreachable behind the route's not-found), leave out the description paragraph when blank; page description rules as in the plan table.
- [X] T033 [P] [US1] Remaining `shownTopic` callers (`TopicPill`, `PostCard`, `LeadStory`, `PostMeta`, `TopicPillRow`, `SeriesMarker`, `AuthorCard`, `SeriesIntro`, `RecentWriting`, any other from the grep): handle `undefined` and drop any fallback to code wording.
- [X] T034 Run targeted unit, component and seeded e2e specs, then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`; read `RUN_EXIT=`. Commit.

**Checkpoint**: nothing reads `name` or `description` from `src/config/topics.ts`.

---

## Phase 5: User Story 1 - remove the old fields and dead code (Priority: P1)

**Green throughout: only unread code is deleted.**

**Goal**: `src/` holds no topic or series name or description (FR-001, SC-001).

### Tests (written first)

- [X] T035 [US1] [layer: unit] In `tests/unit/content/topics.test.ts` add: a topic entry holds only `id`, `colour`, `series`; no string in `src/` equals one of the six names (other than "Drift" and "Convergence") or the descriptions in `TODAY_TOPIC_TERMS`. See it fail. Then remove "pins the series descriptions" and "gives every topic a name and a description". Coverage move: the wording is pinned by the `drift` fixture test (T002) and the seeded series page, and the new entry-shape test.
- [X] T036 [P] [US1] [layer: unit] In `tests/unit/content/topic-ids.test.ts` remove the `topicLabel` test. Coverage move: "Fixture Cards" as stored is asserted in T027 and the seeded `fixture-cards` page (T030), both already in place.

### Implementation

- [X] T037 [US1] `src/config/topics.ts`: remove `name`, `description` and the six values from `Topic`; header comment says the wording lives on the Category term. Keep `id`, `colour`, `series?` and the helper signatures.
- [X] T038 [US1] Remove `topicLabel` from `src/lib/content/topic-ids.ts` and any import of it.
- [X] T039 [US1] `rg "healthcare-leadership" tests src` and fix any missed seeded list; confirm `src/config/series-images.ts`, `cache.ts`, `injected-routes.ts` and `seed/seed.json` are untouched.
- [X] T040 Run `bash scripts/run-guarded.sh 1500 pnpm run verify:quick` and the seeded specs (blog, chrome, posts, a11y, no-js); read `RUN_EXIT=`. Commit.

**Checkpoint**: SC-001 holds and every seeded page matches `origin/main` for addresses with terms (SC-002).

---

## Phase 6: User Story 4 - docs and row E4 (Priority: P3)

**Green throughout: docs only, `no behaviour: n/a (docs)`, no test tasks.**

- [X] T041 [P] [US4] `docs/writing.md`, "Editing a topic's name and description": the term is the only source; label and description show as stored; whitespace-only label shows the address; blank description is left out and a topic page says "Posts on <name>."; an address with no term is not a topic (page not-found, no pill, not in sitemap or series lists), so deleting a term removes the topic; never change a term's address; what still needs code. Drop the automatic-label rule, known limit, stage 2 steps and the table; keep a short "how to edit a term now" (Categories screen, Label, Description, save; shows at once, no deploy).
- [X] T042 [P] [US4] `docs/content-model.md`: the post-topics bullet (about lines 71 to 79), the `category` row (about line 277) and "What stays in code" (about lines 358 to 359) state the same rule without fallback names or descriptions.
- [X] T043 [P] [US4] `docs/architecture.md`: the Writing bullet says the sitemap reads the Category terms and carries `emdash:taxonomy:category`.
- [X] T044 [P] [US4] `docs/complexity-review.md` row E4: record stage 2 (Don, 11 December 2026) and stage 3 (this change), mark done; keep the "Not done" list (hand-written series lists, two-series assumption) as outside E4.
- [x] T045 Run the docs checks in `verify:quick` (`bash scripts/run-guarded.sh 900 pnpm run verify:quick`; read `RUN_EXIT=`). Commit.

---

## Preview checks (Don's, listed in the PR body under their own heading; they do not hold back auto-merge)

- [ ] T046 [PREVIEW-CHECK] Before approval, on this branch's preview (preview database), open each address written out in full in the PR body: `https://<alias>-dcc-web.drc-dev.workers.dev/writing/`, `/writing/drift/`, `/writing/convergence/`, `/writing/topics/compliant-data/`, `/writing/topics/technology-teams/`, `/writing/topics/agentic-ai/`, `/writing/topics/healthcare-leadership/` (expect "Healthcare technology leadership" and its description; only the test fixture lacks that term, while the preview and production databases have it) and `/`, and check the names and descriptions are the ones set in stage 2.
- [ ] T047 [PREVIEW-CHECK] After merge, open the same pages on production (`https://www.doncoleman.ca/writing/`, `/writing/drift/`, `/writing/convergence/`, `/writing/topics/compliant-data/`, `/writing/topics/technology-teams/`, `/writing/topics/agentic-ai/`, `/writing/topics/healthcare-leadership/` and `/`). A wrong name is corrected in the admin, not in code. No command and no by-eye comparison before merge (FR-011).

---

## Dependencies

Phase 1 then 2 then 3 then 4 then 5 then 6, strictly in order (each builds on the previous helpers and callers). Inside a phase, `[P]` tasks touch different files. Test tasks precede the implementation they cover and must be seen to fail.

## Implementation strategy

MVP is Phases 1 to 5 (the code change); Phase 6 is the docs. Each phase commits when its targeted tests and `verify:quick` are green.
