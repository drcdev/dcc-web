---

description: "Tasks for the widget trial (E5 part 3 stage 1)"
---

# Tasks: The widget trial

**Input**: `specs/067-widget-trial/spec.md` and `plan.md` (Decisions 1 to 6, Work items W1 to W7, the table of existing
assertions that change).

**Tests**: Principle I. Every code or behaviour task has its test task first, written and seen to fail, each naming its
layer. Docs have none.

**Organization**: One `## Phase` per implement subagent, ordered so the suite is green at the end of each. Each phase
runs the Vitest files and Playwright spec files it names, under `bash scripts/run-guarded.sh <seconds> <cmd...>`
(CLAUDE.md, Local toolchain; read `RUN_EXIT=`). The whole Playwright suite and the full gate stay with the
orchestrator. No task adds an apply command or script, and no agent signs in to the admin.

**Judgment calls (resolved here)**:

- The plan's W6 puts the seeded spec before W3 to W5 and adds all three fixture areas in W2. That would leave the
  seeded server red between phases (and the fixture widgets change what every page draws once code lands). So each
  place's phase adds its own fixture area, its `FIXTURE_WIDGETS` key, its FR-013 row and its part of
  `tests/e2e/widgets-seeded.spec.ts`, together with every seeded-spec change that area forces. Order: reader, footer
  note, views note, Recent writing intro, docs, Don's steps.
- Phase 2 is the first to touch `seed/fixtures.json`; it also sets `widgetAreas: undefined` in `withoutTerms`
  (Decision 6). `seed/seed.json` is not changed.
- A seeded spec is red-first against the fixture server only when a Playwright run is practical; if sibling
  worktrees hold ports 4321/4322, run the unit and component files and leave the Playwright files to CI, saying so.

## Format: `[ID] [P?] [Story] Description`

`[layer: ...]` on a test task names its one primary layer. `[PREVIEW-CHECK]` marks work no subagent can verify.

## Phase 1: The reader and its renderer (W1)

**Goal**: `readWidgetText`, `widgetTextOf` and `WidgetText.astro` exist and are tested; nothing draws them yet.
**Targeted checks**: `tests/unit/cms/widget-text.test.ts` (Vitest). No Playwright. Also `pnpm run typecheck` and lint
on the new files.

- [x] T001 [US2] [layer: unit] Write `tests/unit/cms/widget-text.test.ts` and see it fail: the filter rule (Decision 2:
  kept `normal` blocks only, headings, quotes, list items, images, tables, code and unknown blocks dropped, `textAlign`
  and other keys dropped, only `span` children, only `strong`/`em` and safe-link marks kept, other marks and unsafe
  links reduced to plain text), the link check (`https:`, `http:`, `mailto:`, a single-slash site path kept;
  `javascript:`, `data:`, `#`, `tel:`, relative, `//host`, `/\host` refused; `blank` and `title` dropped), the empty
  rules (no area, no widgets, menu/component only, no or non-array `content`, all blocks dropped, whitespace only),
  the first-content-widget-with-drawable-text rule, the Title never kept, and `readWidgetText` (calls
  `getWidgetAreaWithCacheHint(name)`, returns the `emdash:widget-area:<name>` tag with or without an area, rethrows a
  failed read).
- [x] T002 [US2] Write `src/lib/cms/widget-text.ts` (Decisions 1 and 2: `widgetAreas`, `WidgetText`, `widgetTextOf`,
  `readWidgetText`) until T001 passes.
- [x] T003 [US2] Write `src/lib/cms/WidgetText.astro` (`{ text: WidgetText }`, `<PortableText value={text} />`, no
  wrapper; Decision 3). It is exercised by the component tests in Phases 2 to 4, so it has no test of its own here.
- [x] T004 Run the targeted checks above and typecheck/lint.

---

## Phase 2: The footer note (W3, W6 part, W2 part)

**Goal**: with no widget the footer is unchanged; with the fixture widget every shell page and the 404 page draw the
note; the 500 page makes no widget read (FR-003, FR-004, FR-007, FR-010, FR-013 part).
**Targeted checks**: Vitest `tests/unit/cms/navigation.test.ts`, `tests/unit/cms/not-found.test.ts`,
`tests/unit/content-model/fixture-seed.test.ts`, `tests/component/SiteFooter.test.ts`,
`tests/component/BaseLayout.test.ts`, `tests/component/ServerError.test.ts`. Playwright: only
`tests/e2e/widgets-seeded.spec.ts`, `tests/e2e/projects-seeded.spec.ts`, `tests/e2e/shell.spec.ts` and
`tests/e2e/chrome-seeded.spec.ts` (the specs the fixture note touches).

- [X] T005 [US1] [layer: unit] In `tests/unit/cms/navigation.test.ts`, add `getWidgetAreaWithCacheHint` to the
  `emdash` mock (`{ data: null, cacheHint: { tags: ["emdash:widget-area:footer-note"] } }`); add `"emdash:widget-area:footer-note"`
  to the exact sorted tag lists at lines about 100 and 152 (same assertions otherwise); add rows: returns `footerNote`,
  adds its tag, makes no widget read with `{ footerNote: false }`, rejects when the widget read fails. See the new rows
  fail.
- [X] T006 [P] [US1] [layer: unit] In `tests/unit/cms/not-found.test.ts`, add the export to its `emdash` mock;
  assertions unchanged.
- [X] T007 [P] [US2] [layer: component] Add rows to `tests/component/SiteFooter.test.ts` (with `note`:
  `data-footer-note` after the copyright line, inside `<footer>`, no heading; without: no element),
  `tests/component/BaseLayout.test.ts` (passes `navigation.footerNote` to the footer) and
  `tests/component/ServerError.test.ts` (calls `getSiteNavigation({ footerNote: false })`, draws no footer note). See
  them fail.
- [X] T008 [US2] [layer: unit] Add the footer-note FR-013 row to `tests/unit/content-model/fixture-seed.test.ts`
  (area `footer-note` with one content widget whose text differs from code, covering italic) and see it fail.
- [X] T009 [US2] [layer: e2e, seeded; second layer because only the running site shows a seeded read and its response
  tags] Create `tests/e2e/widgets-seeded.spec.ts` with the footer-note part against `FIXTURE_WIDGETS.footerNote`:
  the note shows on a page and on the 404 page, and `emdash:widget-area:footer-note` is on a shell page. Add
  `FIXTURE_WIDGETS` (footer-note key, a literal, never computed from the seed) to `tests/helpers/fixture-settings.ts`.
- [X] T010 [US1] Make the changes: `src/lib/cms/navigation.ts` (`footerNote?: boolean` option default `true`, the
  `readWidgetText("footer-note")` in its `Promise.all`, `navigation.footerNote`, the tag), `src/layouts/BaseLayout.astro`
  (pass the note), `src/components/SiteFooter.astro` (`note` prop and the `data-footer-note` wrapper per Decision 3),
  `src/pages/500.astro` (`getSiteNavigation({ footerNote: false })`).
- [X] T011 [US2] Add the `footer-note` area to `seed/fixtures.json` (Decision 5: one paragraph, `Fixture footer note, drawn on `
  + italic `every page` + `.`, no link; canonical shape, tabs) and set `widgetAreas: undefined` in `withoutTerms` in
  `tests/unit/content-model/fixture-seed.test.ts` (Decision 6). Leave `seed/seed.json` unchanged.
- [X] T012 [US1] [layer: e2e] In `tests/e2e/projects-seeded.spec.ts` `idTagsOf`, add
  `!tag.startsWith("emdash:widget-area:")` to the filter.
- [X] T013 Run the targeted checks above; confirm all pass (the fixture footer note has no link, so tab-stop walks in
  `shell.spec.ts` are unchanged; `toContainText` for the copyright line).

---

## Phase 3: The views note (W4, W6 part, W2 part)

**Goal**: with no widget the author card is unchanged; with the fixture widget a post draws the widget text in
`div[data-views-note]` and drops the left-out heading; a failed read answers 500 uncached (FR-005, FR-007, FR-011).
**Targeted checks**: Vitest `tests/component/post/ViewsNote.test.ts`, `tests/component/post/PostLayout.test.ts`,
`tests/component/cms/post-route-failure.test.ts`, `tests/unit/content-model/fixture-seed.test.ts`. Playwright: only
`tests/e2e/widgets-seeded.spec.ts`, `tests/e2e/blog-seeded.spec.ts`, `tests/e2e/fonts.spec.ts`,
`tests/e2e/posts-seeded.spec.ts` and `tests/e2e/blog-forced-colors.spec.ts`.

- [ ] T014 [P] [US2] [layer: component] Add rows to `tests/component/post/ViewsNote.test.ts` (with text:
  `div[data-views-note]` with the caption classes, paragraphs and link drawn, no heading; without: today's `p` and its
  italic classes) and `tests/component/post/PostLayout.test.ts` (`viewsNote` reaches the author card through
  PostFooter and AuthorCard). See them fail.
- [ ] T015 [P] [US2] [layer: component; second layer is not needed, the seeded server cannot make its database fail]
  Create `tests/component/cms/post-route-failure.test.ts` mirroring `tests/component/cms/home-page-failure.test.ts`: a
  failed views-note read answers 500 and is not cached; a good read tags `emdash:widget-area:views-note`. See it fail.
- [ ] T016 [US2] [layer: unit] Extend the fixture-seed FR-013 row in `tests/unit/content-model/fixture-seed.test.ts` for
  `views-note` (an `h2` block then one normal paragraph, no link) and see it fail.
- [ ] T017 [US2] [layer: e2e, seeded] Extend `tests/e2e/widgets-seeded.spec.ts` for the views note (a post draws
  `FIXTURE_WIDGETS.viewsNote` and not the left-out heading; the tag `emdash:widget-area:views-note` is on the post) and
  add the `viewsNote` key to `FIXTURE_WIDGETS`.
- [ ] T018 [US2] Make the changes: `src/pages/writing/[slug].astro` (read in the existing `Promise.all`, same
  `answerReadFailure`, tag into `cacheWithShell` only when not a preview), the `viewsNote` prop through
  `src/layouts/PostLayout.astro`, `src/components/post/PostFooter.astro`, `src/components/post/AuthorCard.astro`, and
  `src/components/post/ViewsNote.astro` (Decision 3 wrapper).
- [ ] T019 [US2] Add the `views-note` area to `seed/fixtures.json` (Decision 5).
- [ ] T020 [US2] [layer: e2e] Remap the assertions the fixture widget forces, each keeping its element and comparison
  except as stated: `tests/e2e/blog-seeded.spec.ts` line about 332 (F11) to
  `[data-author-card] p:not([data-views-note], [data-views-note] p)` still 2; `tests/e2e/fonts.spec.ts` line about 63
  queries `[data-views-note] p` (the fallback's italic class stays held by `ViewsNote.test.ts`);
  `tests/e2e/posts-seeded.spec.ts` line about 66 expects `FIXTURE_WIDGETS.viewsNote` (the code text stays held by
  `ViewsNote.test.ts`).
- [ ] T021 Run the targeted checks above; confirm all pass (`blog-forced-colors.spec.ts` still expects 3 card links).

---

## Phase 4: The Recent writing intro (W5, W6 part, W2 part)

**Goal**: with no widget the intro is today's term-built sentence; with the fixture widget the home page draws the
widget text whatever the terms, `/about/` is untouched; a failed read answers 500 (FR-006, FR-007, FR-008, FR-009).
**Targeted checks**: Vitest `tests/component/sections/RecentWriting.test.ts`, `tests/component/templates/HomePage.test.ts`,
`tests/component/cms/home-page-failure.test.ts`, `tests/unit/content-model/fixture-seed.test.ts`. Playwright: only
`tests/e2e/widgets-seeded.spec.ts`, `tests/e2e/home.spec.ts` and `tests/e2e/blog-seeded.spec.ts`.

- [ ] T022 [P] [US2] [layer: component] Add rows to `tests/component/sections/RecentWriting.test.ts` (with `intro`:
  widget text replaces the sentence, with or without terms; still nothing with no posts; the existing term rules at
  lines about 38, 62, 78, 87, 93 stay as they are) and `tests/component/templates/HomePage.test.ts` (`recentIntro`
  reaches RecentWriting). See them fail.
- [ ] T023 [US4] [layer: component] In `tests/component/cms/home-page-failure.test.ts`, mock
  `src/lib/cms/widget-text.ts` (no text, its tag) for the existing rows, and add a row where the intro read throws and
  the route answers 500 (FR-007). See it fail for the right reason.
- [ ] T024 [US2] [layer: unit] Extend the fixture-seed FR-013 row for `recent-writing-intro` (one paragraph with a bold
  span, a `/writing/drift/` link, a `javascript:` link, then a list item) and see it fail.
- [ ] T025 [US2] [layer: e2e, seeded] Extend `tests/e2e/widgets-seeded.spec.ts` for the intro: bold text and the
  `/writing/drift/` link drawn, "this unsafe link" as text with no `a`, the list item left out, the
  `emdash:widget-area:recent-writing-intro` tag on the home page and not on `/about/`. Add the `recentWritingIntro` key
  to `FIXTURE_WIDGETS`.
- [ ] T026 [US2] Make the changes: `src/pages/[...slug].astro` (home branch only: read, push the hint into `hints`, set
  `sections.recentIntro`), `src/layouts/templates/HomePage.astro` (`recentIntro`),
  `src/components/sections/RecentWriting.astro` (`intro` prop and the `data-recent-writing-intro` wrapper).
- [ ] T027 [US2] Add the `recent-writing-intro` area to `seed/fixtures.json` (Decision 5).
- [ ] T028 [US2] [layer: e2e] Rewrite `tests/e2e/home.spec.ts` line about 243 (US5) to assert the widget's `/writing/drift/`
  link and bold text from `FIXTURE_WIDGETS`. Remove `tests/e2e/blog-seeded.spec.ts` line about 509 (the home intro
  names Convergence with the term's label); its coverage stays in `RecentWriting.test.ts` line about 62 (term naming)
  and in the "home page's Recent writing shows markers" test at line about 439 (wiring of terms); check the removed
  title is the only test gone.
- [ ] T029 Run the targeted checks above; confirm all pass.

---

## Phase 5: Documents (W7)

**Goal**: FR-016. `no behaviour: n/a (docs)`, so no test tasks. **Targeted checks**: none beyond the repository's docs
lint if one exists (`pnpm run lint` on the changed files).

- [ ] T030 [P] [US2] `docs/content-model.md`: a "Widget areas" section with the three areas, what each draws, the filter
  rule and the fallbacks.
- [ ] T031 [P] [US2] `docs/writing.md`: a section "Editing the footer note, the views note or the Recent writing intro"
  (admin steps, what the site leaves out, a renamed series needs the intro widget edited too) and a line in "Editing a
  topic's name and description".
- [ ] T032 [P] `docs/architecture.md`: the three reads and the `emdash:widget-area:*` tags beside `emdash:settings`.
- [ ] T033 [P] `docs/testing.md`: the fixture areas and `FIXTURE_WIDGETS`.
- [ ] T034 [P] `docs/operations.md`: one line, that the first `baseline` after Don creates the areas adds them to
  `seed/seed.json`.
- [ ] T035 `docs/complexity-review.md`: the E5 row says part 3 stage 1 is done in this PR; still open are the
  fallback-removal stages of part 2 and part 3 (the views note's and the intro's code text), the 500 page's code
  values (which stay for good) and decision 2's "revisit when EmDash lets a site register its own component widget".

---

## Phase 6: Don's steps (Don-run; these stay unticked)

**Not for a subagent.** Agents never sign in to the admin, and there is no command or script. Do not tick these. The
orchestrator lists them in the PR body under the preview-checks heading. The exact admin steps and values are in
`plan.md`, "Don's steps".

- [ ] T036 [US2] [PREVIEW-CHECK] Don, on the preview admin (`https://<alias>-dcc-web.drc-dev.workers.dev/_emdash/`):
  create the three widget areas (`views-note`, `recent-writing-intro`, `footer-note`) and the two widgets (views note
  text; Recent writing intro with the bold text and the two series links), leaving `footer-note` empty (plan steps 1
  to 4).
- [ ] T037 [US2] [PREVIEW-CHECK] Don, on the preview: a post's author card ends with the italic views caption; the home
  Recent writing line reads as production does today (bold "Drift & Convergence", underlined series links); the footer
  shows no note; change one word in the Views note widget, press Save, see it on the next post visit, then change it
  back and Save.
- [ ] T038 [US2] [PREVIEW-CHECK] Don, after the merge and deploy, on the production admin (`https://www.doncoleman.ca/_emdash/`):
  repeat plan steps 1 to 4, then open a post and the home page and check they read as before.

---

## Dependencies and order

Phase 1 before 2 to 4 (they import the reader). Phases 2, 3 and 4 each end green and touch `seed/fixtures.json`, the
shared helper and `widgets-seeded.spec.ts`, so run them in order. Phase 5 after 4. Phase 6 after the PR deploys.

Requirement coverage: FR-001/002/008/009 Phase 1; FR-003/004/010 Phase 2; FR-005/011 Phase 3; FR-006 Phase 4; FR-007
Phases 2 to 4; FR-012 existing axe/CSP/validity scans; FR-013 Phases 2 to 4; FR-014 superseded by plan Decision 6;
FR-015 Phase 6 (no command); FR-016 Phase 5.
