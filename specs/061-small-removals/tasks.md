# Tasks: Small content model removals (E3, with E1 stage 3)

**Input**: `specs/061-small-removals/spec.md` and `plan.md` (decisions numbered in the plan are cited as "Decision N").

**Prerequisites**: plan.md, spec.md. No research, data model or contracts files.

**Tests**: Constitution Principle I. Each code or behaviour task has its test task first, seen to fail on the current code, with one named layer (cheapest that can observe it, `docs/testing.md` "Where a test goes"). Docs tasks have no test task: `no behaviour: n/a (docs)`.

**Organization**: Four implement phases, each sized for one subagent context and ending green (lint, types, unit and component tests, build). The code in Phases 1 and 2 ignores the old fields while the seed still holds them (FR-006), so the order is code, then baseline, then docs. Heavy runs go under `scripts/run-guarded.sh`; a full local gate waits for Don's go-ahead (CI is the gate). Implement subagents never run a model change on a remote database and never open the EmDash admin.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: different files, no dependency on an unfinished task
- **[layer: ...]**: the test task's one primary layer

## Phase 1: Pages and projects stop reading the old fields (US1, US2)

**Goal**: Page and project head metadata comes from the SEO panel then the fallbacks (FR-001); list picture alt is the picture's own (FR-002); replacement comes only from `replaced_by` (FR-005). The seed and fixtures still hold the old values and must change nothing drawn.

**Independent Test**: unit and component tests below pass; `pnpm run check`-level types, lint and the unit and component projects are green.

### Tests first (must fail on current code)

- [x] T001 [P] [US1] [layer: unit] In `tests/unit/cms/pages.test.ts`, add a test that an entry with `description` and `share_image` set gives a `PageView` with neither; remove the `share_image` to `shareImage` assertions (Decision 1, coverage map)
- [x] T002 [P] [US1] [layer: unit] In `tests/unit/cms/projects.test.ts`, add tests that `description` and `share_image` give a view with neither, that the list alt is `""` when the picture's alt is empty and `list_image_description` is set, and that a retired project with only `replaced_by_name` and `replaced_by_url` names no replacement; remove the share_image (133-142), list_image_description (88) and replaced_by_name/url (171-186) assertions, keeping the `replaced_by` reference cases
- [x] T003 [P] [US1] [layer: unit] In `tests/unit/cms/seo-panel.test.ts`, rewrite the `description` fallback cases: page with an empty panel gets the site default, project with an empty panel gets `problem`, then the site default
- [x] T004 [P] [US1] [layer: component] In `tests/component/PageLayout.test.ts` and `tests/component/project/ProjectLayout.test.ts`, add tests that og:image is the site default when the panel image is missing or unusable, whatever `shareImage` or `share_image` holds; remove the ProjectLayout shareImage cases (49-66, 107-111) and the `Seo.test.ts` page `shareImage` case (225), after confirming `PageLayout.test.ts` and `seo-seeded.spec.ts` cover the panel image
- [x] T005 [P] [US2] [layer: e2e] Rewrite `tests/e2e/pages-seeded.spec.ts` T3 (83-85) to expect the work-with-me fixture page to draw `site.defaultDescription`; rewrite `tests/e2e/projects-seeded.spec.ts` PS4 `retired-named` (161-170) to say the project is retired and name no replacement and draw no link (drop the long-name wrapping check), and drop the "not contain the replacement name" line from PS4 `minimal` (182-186). Reason for e2e: the fixture content is what is checked. Do not run the seeded suite locally unless Don gives the go-ahead; CI runs it

### Implementation

- [x] T006 [US1] Drop `description` and `shareImage` from `PageView` and the reader in `src/lib/cms/pages.ts`; drop `description`, `shareImage`, the `list_image_description` alt fallback and `replaced_by_name`/`replaced_by_url` from `src/lib/cms/projects.ts` (`replacementOf` returns undefined for a missing, unusable, draft or self reference); Decisions 1, 2, 6
- [x] T007 [US1] In `src/lib/cms/seo-panel.ts` drop the `description` input of `resolveHeadMetadata` (pages pass `[]`, projects `[problem]`, posts `[summary]` unchanged); in `src/layouts/PageLayout.astro` and `src/layouts/ProjectLayout.astro` drop the `getImage` path for the entry's own picture and keep only `readPanelImage`, so `Seo.astro` falls to `site.defaultImage`
- [x] T008 [US1] Fix every remaining compile error and lint finding from T006 and T007 in `src/` and `tests/` (type errors only; no field name for these removals may remain in `src/lib/cms/pages.ts`, `projects.ts`, the two layouts or the unit and component tests), then run lint, types and the unit and component projects under `scripts/run-guarded.sh`; all green

**Checkpoint**: pages and projects read only the panel, `problem` and defaults; old data in the seed changes nothing.

---

## Phase 2: Now date and career reflections (US2)

**Goal**: The Now date and order come from the entry's own times (FR-003); career steps draw scope only (FR-004). Fixture Now entries get fixed times through a fixture-only route (Decision 4).

**Independent Test**: unit and component tests pass; the build test lists `now-times` as fixture-only; build is green.

### Tests first (must fail on current code)

- [x] T009 [P] [US2] [layer: unit] In `tests/unit/cms/now.test.ts`, rewrite the `updated` order and day cases (52-107): order by `publishedAt`, then `updatedAt`, then the later slug; the view `date` is the UTC day (`YYYY-MM-DD`) of `updatedAt`; an unreadable time gives no date
- [x] T010 [P] [US2] [layer: component] In `tests/component/sections/Now.test.ts`, rename the `updated` prop to `date`; with a date the "Updated" line draws with `data-now-updated`, without one it does not
- [x] T011 [P] [US2] [layer: unit] In `tests/unit/cms/career.test.ts` and `tests/unit/content/career-view.test.ts`, add tests that the reader and view draw no reflection even when the data holds `decision`, `changed`, `wish` and `next_move`; remove the `next_move` (43-44) and reflection and newest-step (52-74) assertions
- [x] T012 [P] [US2] [layer: component] In `tests/component/sections/CareerTimeline.test.ts`, replace the label cases (42-95) with a test that each step's terms list is `["Scope"]` and none of the four reflection labels draw
- [x] T013 [P] [US2] [layer: build] In `tests/build/production-build.test.ts`, add `now-times` to the fixture-only route list that must be absent from the production build; it fails until T015 exists

### Implementation

- [x] T014 [US2] In `src/lib/cms/now.ts`, order by `publishedAt`, `updatedAt`, slug and take the date from `data.updatedAt` into a view property `date` (renamed from `updated`); update `src/components/sections/Now.astro` to use `now.date`, keeping the `data-now-updated` hook and "Updated" text (Decision 3). In `src/lib/cms/career.ts` read `scope` only, and in `src/lib/content/career-view.ts` drop the four labelled parts and the newest-step rule (Decision 5)
- [x] T015 [US2] Add the fixture-only route `tests/fixtures/server/now-times.ts` (`POST /now-times/`, following `media-record.ts` and `seo-panel.ts`) setting fixed `published_at` and `updated_at` on `ec_now` for `now` (2026-01-15T00:00:00Z), `now-older` (2025-06-01T00:00:00Z) and `now-draft` (2026-03-01T00:00:00Z), idempotent for a reused server; copy it in `scripts/build-fixture-site.ts` and call it from `addFixtureRecords` in `tests/e2e/fixture-seed.setup.ts`; update the comment on `tests/e2e/home-about-seeded.spec.ts` HN1 (assertion unchanged). In `tests/e2e/career-timeline.spec.ts` drop the HC2 next-move half and keep the current-role half
- [x] T016 [US2] Run lint, types, the unit and component projects and `astro build` (including `tests/build/production-build.test.ts`) under `scripts/run-guarded.sh`; all green. The seeded e2e specs are left to CI unless Don gives the go-ahead

**Checkpoint**: code ignores every removed field; the model baseline is untouched.

---

## Phase 3: Baseline, fixtures and types (US4, US3)

**Goal**: `seed/seed.json` and `seed/fixtures.json` drop the 12 fields and the four Now patterns, `emdash-env.d.ts` is regenerated, and the model is 49 fields (FR-008, FR-009).

**Independent Test**: seed, fixture-seed, types and round-trip tests pass; build is green; `rg` for the 12 removed names finds none on their collections in `src/`, `tests/`, `seed/`, `emdash-env.d.ts` (SC-003).

### Tests first (must fail on current code)

- [x] T017 [P] [US4] [layer: unit] In `tests/unit/content-model/seed.test.ts`, rewrite the page field list (209), the `replaced_by_url` pattern case (228), the reflection list (244) and the Now `updated` case (294): career steps 10 fields, Now 6, pages 8, posts 7, projects 14, reading paths 4 (49 in all); the four Now one-line fields carry no `pattern` but keep `maxLength` 200 and `required`; the taxonomies keep `posts` and `projects`
- [x] T018 [P] [US4] [layer: unit] In `tests/unit/content-model/fixture-seed.test.ts`, remove the share_image empties (56-57, 130), `replaced_by_name` (380-387), Now `updated` (435-439) and `next_move` (499-505) assertions and assert the fixtures set none of the removed fields; keep the retired-with-and-without-`replaced_by`, list picture alt, three Now entries and B4 empty-entry coverage (FR-009)

### Implementation

- [x] T019 [US4] Edit `seed/seed.json` by hand in EmDash's export shape (tab indent, field order kept): remove projects `description`, `share_image`, `list_image_description`, `replaced_by_name`, `replaced_by_url`; pages `description`, `share_image`; career steps `decision`, `changed`, `wish`, `next_move`; Now `updated`; remove `validation.pattern` from Now `working_on`, `reading`, `mba_research`, `ai_experiments`. Taxonomies keep `["posts", "projects"]`. If the round-trip test in `tests/scripts/model-change.test.ts` fails, fix the edit, never the test (Decision 7)
- [x] T020 [US4] Edit `seed/fixtures.json` to hold the same model and drop every value of a removed field; keep every entry (no project added or removed), keep `retired-named` without its name and address, and keep `fixture-no-alt-page`, `fixture-project-03` and the B4 empty entries (Decision 8)
- [x] T021 [US4] Regenerate `emdash-env.d.ts` with `node scripts/operations/model-change.ts types` (local, reads the committed seed only; no remote call) under the `CLAUDE.md` toolchain rule, then run the seed, fixture-seed, types, `tests/scripts/model-change.test.ts` round-trip, lint, types, unit, component and `astro build` under `scripts/run-guarded.sh`; all green
- [x] T022 [US4] Run a search of `src/`, `tests/`, `seed/` and `emdash-env.d.ts` for the 12 removed field names on the collections they leave (`updated` stays on posts, `description` stays on reading paths) and fix any hit

**Checkpoint**: the committed baseline is the new model; fixture site works without the old fields (FR-006 second half).

---

## Phase 4: Docs (US4, US3)

**Goal**: Docs match the tree and give Don's steps in one place (FR-012 to FR-015). No test tasks: `no behaviour: n/a (docs)`; the docs-field test `tests/unit/content-model/description.test.ts` checks the tables against the seed and runs here.

**Independent Test**: `tests/unit/content-model/description.test.ts` and the docs-tier checks pass.

- [ ] T023 [P] [US4] Update `docs/content-model.md`: field tables for pages (8), projects (14), career steps (10) and Now (6); the Now date from `updatedAt` (a saved draft moves it); the description and share picture order of FR-001; the four Now one-line fields accept a line break the site joins into one line; the "`image` is `share_image`" mapping line; one sentence that until Don's runs the old fields may still show in the admin but are not read, naming the steps paragraph in `docs/writing.md`
- [ ] T024 [P] [US3] Update `docs/writing.md`: the SEO panel section (no `description` or `share_image` fallback), project story steps (no list picture description; alt text set on the picture itself; no replacement name or address), Now (no `updated`; the date is when the entry last changed), career step (no reflections), conventions list (drop "`updated` is not in the future"), and add the paragraph "Removing the E3 fields (Don only)" after "Editing Now, a reading path or a career step" in the shape E2 used (#288), with every command in code blocks and real names from plan.md "Don's steps (exact)": the preview alias URL, backup, the four `remove-field` runs per database (one collection per run), the four Now pattern labels (**Edit Working on field**, **Edit Reading field**, **Edit MBA research field**, **Edit AI experiments field**, **Pattern (Regex)**, **Update Field**), and the check of the draft `/work-with-me/` panel description
- [ ] T025 [P] [US4] Update rows E1 and E3 of `docs/complexity-review.md` per Decision 10 and FR-014: what was done, that the taxonomy detach was not done (Don, 10 December 2026: Tags and Categories stay on both posts and projects), counts (career steps 14 to 10, Now 7 to 6, pages 10 to 8, projects 19 to 14, -12 in all, 61 to 49), the five stale places, the Now date's new source, E1's -4 realised with the fallback order of FR-001, and what is left (Don's preview and production runs, pattern clearing, the second live reading)
- [ ] T026 [US4] Run `tests/unit/content-model/description.test.ts` and the docs-tier lint and link checks under `scripts/run-guarded.sh`; then search `docs/`, `.claude/` and `CLAUDE.md` for the removed field names outside rows E1 and E3 and Don's step commands, and fix any hit

**Checkpoint**: all code, baseline and docs are in the pull request.

---

## Steps for Don and the orchestrator (no implement subagent runs these; not a phase)

The orchestrator writes each of Don's steps out in full in chat before he runs it (plan.md "Don's steps (exact)"). Order: preview checks, preview runs, approval and merge, second reading, production runs, docs follow-up.

- [ ] T027 [PREVIEW-CHECK] Don, on `https://br-061-small-removals-dcc-web.drc-dev.workers.dev` after CI is green: look at `/`, `/about/`, `/projects/`, a project story and `/contact/`. The Now block shows "Updated" with the entry's last-change date; the timeline shows scope and lists with no "Key decision", "What changed in how I worked", "What I wish I'd known" or "The skill that led to the next move"; pages and projects draw as before
- [ ] T028 [PREVIEW-CHECK] Don, preview model changes: note the undo point with `pnpm exec wrangler d1 time-travel info dcc-web-content-preview --env-file /dev/null`, get the Access headers, then run `node scripts/operations/model-change.ts remove-field --to preview --preview-url <alias URL>` four times, one collection per run (projects: `description share_image list_image_description replaced_by_name replaced_by_url`; pages: `description share_image`; `career_steps`: `decision changed wish next_move`; `now`: `updated`)
- [ ] T029 [PREVIEW-CHECK] Don, in the preview admin: **Content Types** > **Now** > clear **Pattern (Regex)** for Working on, Reading, MBA research and AI experiments (leave **Maximum characters** 200 and **Required**), **Update Field** each; then look at the preview pages again (nothing changes), open a project, a page, a career step and the Now entry (the removed fields are gone), and confirm a line break in "Working on" saves. If the old pattern survives, stop and report; no code workaround
- [ ] T030 [PREVIEW-CHECK] Don, in the production admin: open Pages > "Work with me" (draft `/work-with-me/`) and check its SEO panel Description holds the text the old Description field held
- [ ] T031 Don approves; the pull request merges on a green `verify`; production deploys
- [ ] T032 Orchestrator, after the deploy and before any production removal: take the second live reading, uncached, of every sitemap address (address, meta description, og:description, og:image), each response provably fresh (cache status not `HIT`, or a cache-busting request), and the alt of every list picture on `/projects/`; compare with `live-before.tsv` and `projects-alts-before.tsv` (FR-016, FR-017). All 14 page and project addresses must match; any non-empty alt unchanged; posts and listings compared and differences reported. A mismatch stops the rollout; Don fixes the panel in the admin and the reading is retaken
- [ ] T033 Don, only after T032 passes: `bash scripts/operations/backup-content.sh`, the Access headers for production, the four `remove-field --to production` runs (type `dcc-web-content` when asked), clearing the four Now patterns in the production admin with the T029 labels, then look at `/`, `/about/`, `/projects/` and a project story
- [ ] T034 Orchestrator, after T033: open the docs follow-up PR (`chore/` branch, as `chore/e2-row-done` was for E2) that records the runs, the second reading's result and the alt comparison in rows E1 and E3, marks them done, and replaces the `docs/writing.md` steps paragraph with a one-line "where the fields went" note

---

## Dependencies and execution order

- Phase 1 then Phase 2 then Phase 3 then Phase 4, one subagent each. Phase 2 does not depend on Phase 1's files but both end green on their own; Phase 3 needs both (the code must ignore the old fields before the seed drops them); Phase 4 needs Phase 3 (the docs-field test compares the tables with the seed).
- Within a phase, test tasks marked [P] run first and are seen to fail; implementation follows.
- Steps T027 to T034 follow the merged pull request in the order listed (T027 to T030 before approval).

## Implementation strategy

MVP is Phase 1 (the one change search engines and share previews could notice, US1). Each phase is committed green, so a stopped run resumes at the next phase. CI is the gate for the seeded Playwright specs; a full local gate waits for Don's go-ahead.
