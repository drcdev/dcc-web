# Tasks: Serve project stories from EmDash

**Input**: `specs/056-projects-from-emdash/` (spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: Mandatory (constitution Principle I). Within each phase every test task comes before the code it covers and is seen to fail first. Each test task names its one primary layer. Visitor paths are proven on the seeded fixture server (port 4322) with requests that send no cookies, never by a component test that mocks `locals.emdash` (research R2).

**Local toolchain**: every `pnpm`, `astro`, `playwright` or `wrangler` call follows `CLAUDE.md` ("Local toolchain") and runs under `bash scripts/run-guarded.sh <seconds> <cmd...>`; read `RUN_EXIT=`. Whole-suite and baseline commands belong to the orchestrator. Never print `.env*` contents or secrets.

**Format**: `- [ ] T### [P] [US#] Description with file path`. `[P]` = different files, no dependency on an unfinished task. Story labels: US1 = visitors read every story as before (P1); US2 = Don writes, previews and publishes in the admin (P1); US3 = the file-based machinery is removed (P2).

**Preview checks**: tasks marked `[PREVIEW-CHECK]` cannot be verified locally; leave them unticked and list them for the PR body (`.claude/skills/_shared/preview-check.md`). Steps that change live content databases are Don's, one guarded script per round; scripts record what the PR needs and Don writes no record by hand.

**No dependency on slice 9 (#222).** Where a file is shared with it, the merge rule is in plan.md, Constitution Check XI.

**Expected state at the end of each phase** (the checks a phase can run):

| Phase | `verify:quick` (lint, typecheck, unit, component) | Seeded server, build, a11y, visual | Note |
|---|---|---|---|
| 1 | green except the new failing tests named in it | n/a | tests fail first on purpose |
| 2 | green | n/a | file-based pages still serve projects |
| 3 | new tests red on purpose | red on purpose | |
| 4 | green | new specs green; old project specs (`projects-fixtures`, project parts of `projects.spec`, `pages.spec`, `seo.spec`, `home.spec`) and `tests/build/project-*.test.ts` are red until Phase 5 / Phase 7 delete or rewrite them | the 4321 server no longer opens a project address |
| 5 | green | green on 4322; visual baselines for the moved shots stale until Phase 9 (orchestrator) | |
| 6 | green | green | |
| 7, 8 | green | green | deletions |
| 9 | orchestrator: whole suite and baselines | green | |
| 10, 11 | none (Don's steps, then agent captures) | | the preview crawl in CI is red until Don publishes on the preview (Phase 10) |

No check is skipped, disabled or weakened at any point.

---

## Phase 1: Setup and failing baseline tests

**Purpose**: the proof the routes can run on the Worker, and the seed, config and fixture changes, test first.

- [ ] T001 [US1] Build-layer test (first task, research R12): extend `tests/build/on-demand-routes.test.ts` so the `/projects/` and `/projects/[slug]/` routes bundle with no `node:fs` and no Sätteri import, and the fixture-only preview-link route is absent from the production build. Run it and see it fail.
- [ ] T002 [P] [US2] Unit (seed) tests, seen to fail: in `tests/unit/content-model/seed.test.ts`, `fixture-seed.test.ts` and `description.test.ts` assert the problem-line label states the rule (one sentence, at most 140 characters, ends with . ? or !) while the stored rule is unchanged, `seed.json` has a `sections` entry `project-story` (four level-2 headings Problem, Options, Build, Lessons and an empty table with a header row), and every row of `data-model.md` section 7 is in `seed/fixtures.json` (6 published projects, 1 draft). Move their imports off `src/content/collections/project-rules.ts` to `src/lib/content-model.ts`.
- [ ] T003 [P] [US1] Unit (config) tests, seen to fail: `tests/unit/site/config-files.test.ts` and `astro-config.test.ts` expect `run_worker_first` to hold `/projects`, `/projects/`, `/projects/*` and the two negative patterns that keep the `tempo` privacy lines on the asset layer (R4), and `CACHE_ROUTES` to hold `/projects` and `/projects/[slug]`; `tests/unit/site/prerender.test.ts` and `no-content-reads.test.ts` list the two project routes as on-request and allowed.
- [ ] T004 [P] [US1] Add the small fixture SVG `tests/fixtures/seed/media/projects/every-part/diagram.svg` (own text, no external font, a few hundred bytes).
- [ ] T005 [US1] Extend `seed/fixtures.json` per `data-model.md` section 7: `every-part` gets an alt-text picture after Problem with no caption and a captioned diagram in Build (width, height); `every-setting` gets `stand_in_url` and one empty-alt body image; `minimal` gets an ignored `replaced_by_name`; add `retired-named` (https `replaced_by_url`, no tags) and `retired-to-draft` (`$ref:projects:draft`); add the `fixture-old-project` to `minimal` redirect; add reading path `fixture-path-two` naming `fixture-old-project`. Update the fixture expectations in `tests/unit/content-model/fixture-seed.test.ts` to the new counts.
- [ ] T006 [US2] Update `seed/seed.json`: the problem-line field label states the rule, the field's stored validation unchanged, plus the `sections` entry `project-story`. Move `ONE_SENTENCE`, `PROBLEM_MAX` and `DRC_DEV` to `src/lib/content-model.ts` (they move out of `project-rules.ts`). T002 passes.
- [ ] T007 [US1] Add the two project routes and the two negative patterns to `run_worker_first` in `wrangler.jsonc`, and `/projects` and `/projects/[slug]` to `CACHE_ROUTES` in `src/config/cache.ts`. T003 config assertions pass (the route-list assertions pass in Phase 4).

**Checkpoint**: T001 and the route-list assertions of T003 are red on purpose; seed and config tests are green. Run `verify:quick`.

---

## Phase 2: Foundational data layer

**Purpose**: the EmDash read path every page and the Start here items use. Blocks all stories.

- [ ] T008 [P] [US1] Unit tests, seen to fail: `tests/unit/cms/projects.test.ts` (new): entry to `ProjectSummary` and `ProjectView`; lost rules 11, 13 to 16 and 19 (a picture with no alt text is decorative); a replacement pointing at itself dropped; a bad date; a missing list picture; a build link or replacement address that is not https left out (FR-005, FR-014); a slug a code route owns left out of every list; one list query for 100 projects (FR-002b); a failed query throws.
- [ ] T009 [P] [US1] Unit tests, seen to fail: extend `tests/unit/cms/redirects.test.ts` so the resolver takes an address prefix (`/writing/`, `/projects/`): rename, loop, missing target.
- [ ] T010 [US1] Implement `src/lib/cms/projects.ts`: reads through `getEmDashCollection` and `getEmDashEntry` (with `references` for `replaced_by`, published targets only), tags from `entry.data.terms.tag`, maps to the view shapes of `data-model.md` section 2, applies the lost rules. T008 passes.
- [ ] T011 [US1] Generalise `src/lib/cms/cache.ts` to `cacheForCollections` (the posts helper calls it) with the `projects` tag, the entry id and the replacement's id; implement the prefix-aware resolver in `src/lib/cms/resolve-posts.ts`. T009 passes.
- [ ] T012 [US1] Rename `src/lib/cms/PostBody.astro` to `EntryBody.astro` and update its users and component tests; behaviour unchanged (Component layer, existing tests stay green).
- [ ] T013 [P] [US1] Unit (schema) test, seen to fail: `tests/unit/content/collections/reading-path*.test.ts` expect `project` to be a plain slug (no `reference("projects")`), and a missing project is left out at render, not a build error (FR-026).
- [ ] T014 [US1] Change `src/content/collections/reading-path-rules.ts` to a plain project slug and drop the cross-file project existence check in `src/lib/content/reading-path-view.ts`; point `src/lib/reading-paths.ts` at `src/lib/cms/projects.ts` (title, href, minutes from Portable Text); resolve Start here project items beside posts in `src/lib/cms/request-posts.ts` (rename followed, missing or unpublished left out). T013 passes.
- [ ] T015 [P] [US1] Add bold in table cells (FR-011) and any story column rules to `src/styles/built-in-blocks.css`, bold distinguishable without colour and in forced colours (PB3). Proven later by T018 and T031.
- [ ] T016 [US1] Remove `locals.project` from `src/env.d.ts` and the parts plugin hook and the project part of `pruneDraftAssets` from `astro.config.mjs`; adjust `tests/unit/site/astro-config.test.ts` accordingly.

**Checkpoint**: `verify:quick` green. File-based pages still serve projects (the old route files are untouched until Phase 4).

---

## Phase 3: US1 tests first (seeded server and components)

**Goal**: visitors read every story as before. **Independent test**: the seeded fixture server on 4322, requests without cookies.

- [ ] T017 [US1] Integration (seeded server, `sections` project) test, seen to fail: `tests/e2e/projects-seeded.spec.ts` (new) covering PR1 to PR7 (story, index, 6 rows newest first, filter per the fixture threshold, 301 for `fixture-old-project`, sitemap lists `/projects/` and 6 projects with no draft), PS1 to PS10 (header order, build links under the problem line, demo wins over stand-in on `every-setting`, `retired`, `retired-named`, `retired-to-draft` note with no replacement), PB1 to PB8 (four level-2 headings, table region labelled and keyboard scrollable, bold chosen option, picture with alt and no caption, `/_image` srcset with width and height, diagram figure with caption served from the SVG and never resized, no inline style), PI1 to PI4, PC2 and PC3 (cache headers, `projects` and id tags, no `Set-Cookie`), identical 404 body for draft and missing slug. Also check the problem-line rule is not duplicated in the page.
- [ ] T018 [P] [US2] Integration (seeded) test, seen to fail: `tests/e2e/projects-preview-seeded.spec.ts` (new) PV1 to PV3 and PC4: draft is 404 without a link and absent from index, navigation, sitemap and Start here; a signed link draws the draft with draft notice, `noindex`, `no-store`; an altered token gives 404. Extend `tests/fixtures/server/preview-link.ts` to take a collection.
- [ ] T019 [P] [US1] Integration (seeded) test, seen to fail: add PH-S1 and PH-S2 to `tests/e2e/home-about-seeded.spec.ts`: Start here shows `minimal` under its current title through the rename, and leaves out a missing or unpublished project.
- [ ] T020 [P] [US1] Component tests rewritten on the new props, seen to fail where the props changed: `tests/component/project/{StoryHeader,BuildLinks,ProjectInvitation,StoryNav,ProjectRow,ProjectList,ProjectFilter,ThemePills,StatusPill,EmptyProjects,ReadingProgress,TitleTransition}.test.ts` (header with build links under the problem line, retired note with and without a link, row, pills, filter island markup; no `locals.project`). Second layer for the filter only: its logic stays unit-tested in `filter-logic.test.ts` because the island runs in the browser.
- [ ] T021 [P] [US1] Unit test, seen to fail: `tests/unit/site/sitemap-writing.test.ts` expects `/projects/` and every published project in the address list and a thrown error on a failed read.

**Checkpoint**: T017 to T021 red on purpose, for the reasons stated, not from setup mistakes.

---

## Phase 4: US1 implementation (pages, templates, sitemap)

**Goal**: T001, T003, T017 to T021 pass. Old file-based project specs go red here (see table).

- [ ] T022 [US1] Create `src/pages/projects/index.astro`: on request, `prerender = false`, reads `src/lib/cms/projects.ts`, cache via `cacheForCollections` with tag `projects`, the filter only above `PROJECT_FILTER_THRESHOLD`, menus from `getNavigation()` (slice 8 path), landing intro from `src/content/pages/projects.mdx` kept.
- [ ] T023 [US1] Create `src/pages/projects/[slug].astro`: on request, one fixed number of queries (FR-002b), not-found identical for draft and missing, `_preview` handling as `/writing/[slug]` (`no-store`, `no-transform`, `noindex`, draft notice), tags `projects`, entry id and replacement id, no cache on 404 or 5xx. Remove the old file-based route files.
- [ ] T024 [US1] Update `src/layouts/ProjectLayout.astro` and `src/components/project/` (StoryHeader with build links under the problem line from the form's demo, stand-in and source URLs, `BuildLinks` on props, `ProjectRow`, `ProjectList`, `ProjectFilter`, `StoryNav`, `ThemePills`, `StatusPill`, `ProjectInvitation`) to the new shapes; the body is `EntryBody` with the site's `BlockTable` for tables and picture sizes from the media record; no component inside a body.
- [ ] T025 [US1] Handle SVG: the diagram is drawn from its own file unchanged through EmDash's image path with no `/_image` resize (R7); keep the caption visible for a diagram and none for a photo.
- [ ] T026 [US1] Add `projects` to the tags of `src/pages/index.astro` (Start here items) and add `/projects/` and the published projects to `src/pages/sitemap-writing.xml.ts` with tags `posts` and `projects`; keep an error on a failed read.
- [ ] T027 [US1] Update `scripts/build-fixture-site.ts` to copy no project files while keeping the filter-threshold rewrite, and `scripts/ci/changed-paths.ts` (and its test) to drop `src/content/projects`; make the 4321 server open no project address (FR-028).
- [ ] T028 [US1] Update `src/content/collections/reading-path-rules.ts` consumers and any import of `src/lib/projects.ts` still left in pages; confirm nothing in the on-request routes imports `render()` or `node:fs` (T001 passes).
- [ ] T029 [US1] Run the Phase 3 tests: `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/projects-seeded.spec.ts tests/e2e/projects-preview-seeded.spec.ts tests/e2e/home-about-seeded.spec.ts` and the build test (`pnpm run test:build -- tests/build/on-demand-routes.test.ts`). Fix until green. (Only these named specs; whole suites are the orchestrator's.)

**Checkpoint**: new project tests green; `verify:quick` green.

---

## Phase 5: US1 browser layers and old project specs

**Purpose**: accessibility, motion, no-JS, budget and visual cover the moved templates; old specs replaced.

- [ ] T030 [P] [US1] E2E (real browser; only a browser shows it) test, seen to fail then pass: `tests/e2e/projects-no-js.spec.ts`, `projects-motion.spec.ts`, `projects-forced-colors.spec.ts` against `/projects/every-part/` on 4322 (reading with JavaScript off, reduced motion, bold row in forced colours).
- [ ] T031 [P] [US1] A11y test: point the project template in `tests/e2e/templates.ts` at the seeded `every-part` on 4322 and keep `a11y.spec.ts` and `theme-tokens.spec.ts` at 390 and 1280 px in both themes; add the Projects page and the not-found page (page template checks, not per user story).
- [ ] T032 [P] [US1] Budget test: `tests/e2e/budget.spec.ts` measures the Projects page and the story page on 4322 (LCP, CLS, JS, total).
- [ ] T033 [US1] Visual specs: update `tests/e2e/visual.spec.ts` so `story-template-*`, `retired-story-header-*`, `project-row-*` and `home-now-start-here-*` read the seeded server; no other baseline changes. (Baselines themselves are refreshed in Phase 9.)
- [ ] T034 [US1] Delete the old specs the new ones replace: `tests/e2e/projects-fixtures.spec.ts`, and trim the project parts of `tests/e2e/{projects,pages,seo,home}.spec.ts` (keep every non-project assertion). `docs/testing.md` is updated in Phase 8.
- [ ] T035 [US1] Trim the project parts, keeping the rest, from `tests/build/{local-site,indexing,fixture-site,home-sections,navigation,page-validation}.test.ts` and `tests/build/fixture-site.ts`.
- [ ] T036 [US1] Run the specs named in T030 to T032 under the guard against 4322 and fix. Whole-suite a11y and visual runs are the orchestrator's (Phase 9).

**Checkpoint**: all new project tests green on 4322; `verify:quick` green.

---

## Phase 6: US2 model step, migration and Don's round script

**Goal**: Don can apply the label and section, and migrate the six stories as drafts, preview first. **Independent test**: unit tests with stubs, and the local dry runs in `quickstart.md` steps 5 and 6.

- [ ] T037 [P] [US2] Unit test, seen to fail: `tests/unit/scripts/project-model.test.ts` (injected fetch): label sent with the stored validation, read back, refuses when the rule changed, section created only when absent, a second run changes nothing, nothing printed of the token (R8, R9).
- [ ] T038 [P] [US2] Unit test, seen to fail: `tests/unit/migrate-content/entries.test.ts` and `write.test.ts`: each photo placed after its part's heading with width, height and alt and no caption; SVG diagrams and part-less visuals reported with their part and description; `_template` and drafts skipped; themes as Tags; `tempo` linked to `cadence`; input from a temporary copy, not `tests/fixtures/projects/`.
- [ ] T039 [P] [US2] Unit test, seen to fail: `tests/unit/scripts/migrate-projects-round.test.ts` (stub CLI and stub model step): guards, the `main` commit printed, pause between rounds, model step then CLI per round, summary lines, refuses when the branch has been merged without a commit; `migrate-posts-round.test.ts` stays unchanged and green.
- [ ] T040 [US2] Implement `scripts/operations/project-model.ts` (label through EmDash's field API with the stored validation and read-back; creates `project-story` only when absent). T037 passes.
- [ ] T041 [US2] Change `scripts/migrate-content/entries.ts` (and `write.ts` if needed) to place each visual after its heading, skip `_template` and drafts, and report diagrams to upload. T038 passes.
- [ ] T042 [US2] Extract the shared guards, archive, round and redaction into `scripts/operations/lib/migrate-round.sh`; make `scripts/operations/migrate-posts.sh` source it with behaviour unchanged; create `scripts/operations/migrate-projects.sh` (two rounds, pause before production; each round prints the commit read, the label read back, the section result and the migration summary lines, so Don writes no record). T039 passes and `migrate-posts-round.test.ts` stays green.
- [ ] T043 [US2] Local dry runs against `astro dev` with an empty local database (quickstart steps 5 and 6): migration CLI twice (6 drafts, 6 list pictures, 6 photos placed, report of 6 diagrams and Focus Pocus's `packing-list.png`; second run creates nothing) and `project-model.ts --dev-bypass` twice (second changes nothing). Not against any deployed site; no token.
- [ ] T044 [US2] Update `docs/operations.md`: "Writing and publishing a project story" (form, section, diagram upload through `diagram`, publish, publish on the preview too), "After a publish" names the `projects` tag, and the model change recorded as applied by `migrate-projects.sh`.

**Checkpoint**: `verify:quick` green; the round script is ready for Don.

---

## Phase 7: US3 deletion of the file-based code and its tests

**Goal**: FR-027 and FR-026. Deleted last, in Phase 11: the project content files (the migration reads them from `main`).

- [ ] T045 [US3] Delete `src/lib/projects.ts`, `src/lib/markdown/project-parts.ts`, `src/lib/content/parts.ts`, `src/lib/content/project-replacement.ts`, `src/lib/markdown/markdown-reading-time.ts`, `src/content/collections/project-rules.ts`, the projects collection in `src/content.config.ts`, and the components `ProjectPart.astro`, `PartPicture.astro`, `OptionsTable.astro` and the `visuals` setting. Remove the project parts from `src/lib/content/{addresses,images,file-format,errors,twins,reading-path-view,draft-pages}.ts`. Check `src/lib/build-mode.ts` and `src/lib/prune-unreferenced-assets.ts` and delete each only if no page still needs it (record the result in the commit message).
- [ ] T046 [US3] Delete the tests that only covered deleted code: `tests/build/project-validation.test.ts`, `tests/build/project-template.test.ts` (and its `test:build:content` entry), the project parts of `tests/build/drafts.test.ts`, `tests/component/project/{OptionsTable,PartPicture,ProjectPart}.test.ts`, `makeProject` file form in `tests/component/project/helpers.ts`, `tests/unit/content/collections/{project-schema,project-story,project-replaced-by}.test.ts`, `tests/unit/content/{project-replacement,project-template,projects-content,projects-guide}.test.ts`, `tests/unit/markdown/project-parts.test.ts`, `tests/unit/markdown/markdown-reading-time.test.ts`. Delete `tests/unit/site/portfolio-css.test.ts` only if its sole subject is the parts layout, else trim it.
- [ ] T047 [US3] Trim project parts, keeping the rest, from `tests/unit/content/{addresses,images,content-helper,no-real-content-in-tests,launch-paths,file-format,errors,reading-path-view}.test.ts`, `tests/unit/ci/{changed-paths,content-tier}.test.ts` and `tests/unit/site/{font-coverage,fixture-site-content,prune-unreferenced-assets}.test.ts`. `tests/helpers/content.ts` loses `projects` and `pickedStory`; `no-real-content-in-tests.test.ts` loses project needles.
- [ ] T048 [US3] Delete `tests/fixtures/projects/**` (with `broken/`), `docs/projects.md`, the `fonts:diagrams` script entry in `package.json`, `scripts/fonts/embed-diagram-fonts.ts`, `scripts/fonts/diagram-fonts.ts`, `tests/unit/site/diagram-fonts.test.ts` and `tests/e2e/diagram-fonts.spec.ts` (keep `subset-inter.ts`, used by the sharing images). Remove the `fonts:diagrams` mentions from `docs/` and `CLAUDE.md`.
- [ ] T049 [US3] Fix every remaining reference (source, tests, `astro.config.mjs`, `wrangler.jsonc`, `tsconfig`, workflows, `package.json`, doc links). Search for each deleted path, `projectSchema`, `validateProjectStory`, `project-parts`, `locals.project` and `getCollection("projects")`; none remain apart from `src/content/projects/**`, which Phase 11 deletes (SC-008).
- [ ] T050 [US3] Run `bash scripts/run-guarded.sh 600 pnpm run verify:quick` plus `pnpm run test:build -- tests/build/on-demand-routes.test.ts`; fix to green.

**Checkpoint**: `verify:quick` green; no code reads `src/content/projects/`.

---

## Phase 8: Documentation

- [ ] T051 [P] [US3] `docs/content-model.md`: projects filled; each lost rule (11 to 20, 32, 33) with how it is covered; the problem rule written in the label; the `project-story` section (FR-029).
- [ ] T052 [P] [US3] `docs/testing.md`: drop "Project files" from the tier mapping, the `fonts:diagrams` note and the project fixture rows; add the new seeded specs to "Where a test goes".
- [ ] T053 [P] [US3] `CLAUDE.md` and `.claude/skills/content/SKILL.md`: only the wording this slice makes false (project stories are no longer files). The constitution is not touched.
- [ ] T054 [US3] `docs/emdash-roadmap.md`: add the "What slice 10 found" shell (it ran before slice 9; findings so far from the plan and research); the comparison result is added in Phase 11 (FR-030).

**Checkpoint**: docs lint (if any) green; `verify:quick` green.

---

## Phase 9: Orchestrator: whole-suite runs and visual baselines

**The orchestrator runs these; a subagent must not.** Ask Don before the full `pnpm run verify` locally (changed-paths tier is `full`). Read `.claude/skills/_shared/visual-baselines.md` first.

- [ ] T055 [US1] Orchestrator: update the macOS baselines for the moved shots only (story page with its new header and one body, retired header, project rows, Projects page, home Start here): `bash scripts/run-guarded.sh 1800 pnpm run test:visual:update`; check the diffs against `-previous.png` and that no unrelated baseline changed.
- [ ] T056 [US1] Orchestrator: update the Linux baselines with `bash scripts/run-guarded.sh 1800 pnpm run test:visual:update:linux` (in `container`, Docker as the fallback); copy only `*-linux.png`; strip nothing else.
- [ ] T057 Orchestrator: run the whole suite: `bash scripts/run-guarded.sh 2400 pnpm run verify` (after asking Don), read `VERIFY_EXIT=` and `RUN_EXIT=`; confirm the a11y, visual and budget projects pass on 4322. The only expected CI failure is the preview crawl, until Phase 10.
- [ ] T058 Orchestrator: open the PR from `drc-agents` (`gh auth switch --user drc-agents`, then back to `drcdev`), body stating USD 0 a month added, listing the `[PREVIEW-CHECK]` items below and the accepted differences for each story (the problem rule in the label, the photo after its heading with no caption, build links in the header, no part pictures and no ticked comparison), then `gh pr merge --auto --merge` after the final push (arm after Phase 11's last commit, or carry later commits in a follow-up PR).

**Checkpoint**: the branch is complete and green apart from the preview crawl.

---

## Phase 10: Don's steps on the preview, then production (no agent runs these)

**Goal** (US2): the stories exist as drafts, are repaired and are published first on the preview, then on production. Each script prints what the PR needs; Don writes nothing by hand. Agents hold no content token.

- [ ] T059 [US2] Don: backup A, `bash scripts/operations/backup-content.sh`, before any run (FR-023). `[PREVIEW-CHECK]`
- [ ] T060 [US2] Don: preview round of `bash scripts/operations/migrate-projects.sh` in a real terminal with the preview and production environment variables from `docs/operations.md` ("Getting the script through Cloudflare Access"): label, section, migration against this branch's preview alias; the script pauses before production. `[PREVIEW-CHECK]`
- [ ] T061 [US2] Don: in the preview admin, upload the six diagrams through each story's `diagram` field and place each in its Build part with its description as caption, correct theme labels, and publish the six stories; then re-run the PR's failed `verify` job (`gh run rerun <run id> --failed`) until the preview crawl passes. `[PREVIEW-CHECK]`
- [ ] T062 [US1] Don, on this branch's preview: each migrated story reads well in both themes against its file version: four headings, the comparison table with the chosen option in bold, the photo in Problem, the diagram in Build with its caption and its own text, build links under the problem line (SC-002). `[PREVIEW-CHECK]`
- [ ] T063 [US1] Don, on the preview signed out: a story's photo is a `/_image` WebP `srcset` with `width` and `height`, and a diagram draws with its text visible from its SVG (the SVG is served unchanged; the image fallback proven). `[PREVIEW-CHECK]`
- [ ] T064 [US2] Don, preview admin: inserting the `project-story` section into a new project's body gives the four headings and the empty table; the Problem field's label states the rule (SC-003). `[PREVIEW-CHECK]`
- [ ] T065 [US2] Don: a signed preview link for a draft project shows the draft notice; publishing and unpublishing it shows and hides it on the story, the Projects page and its neighbours (on the preview, edge caching cannot run). `[PREVIEW-CHECK]`
- [ ] T066 [US2] Don: production round (round 2 of the same run, same `main` commit): label, section and migration on `https://www.doncoleman.ca`. Project edits are frozen from here until Phase 11's comparison passes (FR-024a). `[PREVIEW-CHECK]`
- [ ] T067 [US2] Don: in the production admin, the same diagram uploads and label fixes; read each draft side by side with the live file version through its signed preview link against the accepted differences in the PR body; confirm `tempo`'s retired note links to `cadence`; publish the six stories. `[PREVIEW-CHECK]`

**Checkpoint**: six stories published on the preview and production; nothing public has changed yet because production's pages still serve the files until the merge.

---

## Phase 11: Reference, deletion of the content files, comparison and close

- [ ] T068 [US3] Agent: delete `src/content/projects/**` (the seven files, their image folders, the `_template` file and its diagram); fix any last reference; run `verify:quick` and `tests/unit/content/no-real-content-in-tests.test.ts` (FR-026, FR-027, SC-008).
- [ ] T069 [US1] Agent: capture the reference with public GETs only: `scripts/site-check` `capture` into `specs/056-projects-from-emdash/reference/` (`sitemap-index.xml`, each child sitemap, `answers-before.tsv` for every project address and `/projects/`, every `public/_redirects` line, `robots.txt` and `/`), committed with the `main` commit it was taken against (FR-025). Before Don approves, compare that commit with `main`'s head and recapture if `main` moved.
- [ ] T070 Don: backup B (`bash scripts/operations/backup-content.sh`) once the six are published and the reference is committed. `[PREVIEW-CHECK]`
- [ ] T071 Don: approves the PR once the stories are published on production, the reference is committed, both backups are taken and the `[PREVIEW-CHECK]` items above are ticked; auto-merge lands it.
- [ ] T072 [US1] Agent, after the deploy: `scripts/site-check` `compare` against production; add the result to the PR; add the comparison result to "What slice 10 found" in `docs/emdash-roadmap.md` (FR-030, SC-001). A mismatch is fixed forward the same day or the merge is reverted; the freeze ends when it passes. Clean up the local branch after merge (`CLAUDE.md`, "Merging").
- [ ] T073 [US2] Don, production check: a signed preview link for a scratch draft project, a publish that shows on the story, the Projects page, a neighbour, the home page and the sitemap within a minute, a second visitor request that is a cache hit, then unpublishing it; any failure as a PR comment or an issue. Edge caching and purging cannot run locally or on a preview. `[PREVIEW-CHECK]`

---

## Dependencies and order

- Phase 1 then 2 (blocking) then 3 (tests) then 4 (code) then 5 then 6; Phase 6 is independent of Phases 3 to 5 apart from the seed and can run beside Phase 5 only if no sibling holds ports 4321 and 4322 (it needs none).
- Phase 7 needs Phase 4 (nothing reads the files) and Phase 6's migration changes landed; Phase 8 after Phase 7.
- Phase 9 after Phase 8. Phase 10 after the PR is open and its preview deployed; Phase 11 after Phase 10.
- Within a phase, tests (T001 to T003, T008 and T009, T013, T017 to T021, T030 to T032, T037 to T039) are written first and seen to fail before the tasks that make them pass.
- Parallel: T002, T003, T004; T008, T009, T013, T015; T017 to T021; T030 to T032; T037 to T039; T051 to T053.

## Implementation strategy

MVP is Phases 1 to 5: the seeded server serves the stories and the build routes are proven. US2's tooling is Phase 6; US3 is Phases 7 and 8. Phase 10 is the only route to production content and is Don's alone. Slice 9 may run beside this one and rebases on it (Constitution Check XI).

## Counts

73 tasks in 11 phases: most under US1, US2 and US3, orchestrator and close-out tasks unlabelled; 11 tasks carry `[PREVIEW-CHECK]`.
