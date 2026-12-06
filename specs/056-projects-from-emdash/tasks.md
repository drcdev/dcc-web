# Tasks: Serve project stories from EmDash

**Input**: `specs/056-projects-from-emdash/` (spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: Mandatory (constitution Principle I). Every test task comes before the code it covers, in an earlier phase or earlier in the same phase, and is seen to fail first. Each test task names its one primary layer (`docs/testing.md`, "Where a test goes"); a second layer carries a written reason. Visitor paths are proven on the seeded fixture server (port 4322) with requests that send no cookies, never by a component test that mocks `locals.emdash` (research R2).

**Local toolchain**: every `pnpm`, `astro`, `playwright` or `wrangler` call follows `CLAUDE.md` ("Local toolchain") and runs under `bash scripts/run-guarded.sh <seconds> <cmd...>`; read `RUN_EXIT=`. Whole-suite and baseline commands belong to the orchestrator. Never print `.env*` contents or secrets.

**Format**: `- [ ] T### [P] [US#] Description with file path`. `[P]` = different files, no dependency on an unfinished task. Story labels: US1 = visitors read every story as before (P1); US2 = Don writes, previews and publishes in the admin (P1); US3 = the file-based machinery is removed (P2).

**Preview checks**: only checks Don makes on this branch's preview carry `[PREVIEW-CHECK]` (`.claude/skills/_shared/preview-check.md`): subagents leave them unticked, the orchestrator lists them in the PR body under their own heading, and they do not hold back auto-merge. Don's own steps (backups, rounds, repairs, publishing, approval, the post-merge production check) are listed in the PR body as his steps, not as preview checks. Steps that change live content databases are Don's, one guarded script per round; scripts record what is needed in their own logs, and Don writes or pastes no record.

**No dependency on slice 9 (#222).** Where a file is shared with it, the merge rule is in plan.md, Constitution Check XI.

**Expected state at the end of each phase** (the checks a phase can run):

| Phase | `verify:quick` (lint, typecheck, unit, component) | Seeded server, build, a11y, visual, budget | Note |
|---|---|---|---|
| 1 | red on purpose: `tests/build/on-demand-routes.test.ts` (3 tests), `prerender.test.ts` (the two project routes drawn on request) and `astro-config.test.ts` ("registers no project-parts plugin and names no project in the config"); the rest green | n/a | the three files stay red until Phase 4 (T024, T025, T029, T032), because the routes and the parts-plugin removal are Phase 4 |
| 2 | the same inherited reds as Phase 1, nothing else; so the `&&` chain of `verify:quick` stops at its unit stage, and its stages are run one at a time | n/a | file-based pages still serve projects; the read path is built but no page uses it yet |
| 3 | the inherited reds, plus the new Phase 3 tests that wait for Phase 4: component tests (`BuildLinks`, `ProjectInvitation`, `ProjectRow`, three in `StoryHeader`), `sitemap-writing.test.ts` (3 PR4 cases). Lint, typecheck, secretlint and the other unit files are green | red on purpose: 28 of 42 cases of `projects-seeded.spec.ts`, the draft and cache cases of `projects-preview-seeded.spec.ts`, the table, 320 px and index cases of `projects-no-js`, `projects-forced-colors` and `projects-reflow`, the `posts-seeded.spec.ts` sitemap list, the four project row visuals (row count 6), and the retired-named and retired-to-draft cases of the a11y matrix. Several others pass already against the old pages because the behaviour is one the switch preserves | tests the old pages already satisfy are listed in the Phase 3 commit message and the phase summary |
| 4 | green | new specs green apart from the moved visual shots (baselines wait for Phase 9); old project specs red until Phase 5 deletes or trims them: `projects-fixtures`, the project parts of `projects.spec`, `pages.spec` and `seo.spec`, and the build tests `project-template`, `local-site`, `indexing` and `navigation` (each reads the built `/projects/` page, which is no longer built); `drafts.test.ts` and `project-validation.test.ts` stay red until Phase 7 deletes them (T047) | the 4321 server no longer opens a project address; `seo-seeded.spec.ts` visits every project address from the sitemap and passes |
| 5 to 8 | green, except `tests/build/drafts.test.ts` and `project-validation.test.ts` until Phase 7 (T047) | green apart from the moved visual shots, whose baselines are refreshed in Phase 9 | Phase 7 deletes the code and the content files |
| 9 | orchestrator: whole suite and baselines, green | green | CI: green apart from the preview crawl until Phase 10 |
| 10 | none (Don's steps; the agent re-runs CI) | | the preview crawl turns green once Don publishes on the preview |
| 11 | the reference commit's CI run green, preview crawl included, before Don approves | | |

No check is skipped, disabled or weakened at any point. The last implementation phase (7) ends green, and Phase 9 proves it with the full gate.

---

## Phase 1: Setup and failing baseline tests

**Purpose**: the proof the routes can run on the Worker, and the seed, config and fixture changes, test first.

- [x] T001 [US1] Build-layer test (first task, research R12): extend `tests/build/on-demand-routes.test.ts` so the `/projects/` and `/projects/[slug]/` routes bundle with no `node:fs` and no Sätteri import, and the fixture-only preview-link route is absent from the production build. Run it and see it fail.
- [x] T002 [P] [US2] Unit (seed) tests, seen to fail: in `tests/unit/content-model/seed.test.ts`, `fixture-seed.test.ts` and `description.test.ts` assert the problem-line label states the rule (one sentence, at most 140 characters, ends with . ? or !) while the stored rule is unchanged, in both `seed/seed.json` and `seed/fixtures.json`; `seed.json` and `fixtures.json` have a `sections` entry `project-story` (four level-2 headings Problem, Options, Build, Lessons and an empty table with a header row); and every row of `data-model.md` section 7 is in `seed/fixtures.json` (6 published projects, 1 draft). Move their imports off `src/content/collections/project-rules.ts` to `src/lib/content-model.ts`.
- [x] T003 [P] [US1] Unit (config) tests, seen to fail: `tests/unit/site/config-files.test.ts` and `astro-config.test.ts` expect `run_worker_first` to hold `/projects` and `/projects/*` and the two negative patterns that keep the `tempo` privacy lines on the asset layer (R4), `CACHE_ROUTES` to hold `/projects` and `/projects/[slug]`, and `astro.config.mjs` to have no `projectPartsPlugin` and no project part in `pruneDraftAssets`; `tests/unit/site/prerender.test.ts` and `no-content-reads.test.ts` list the two project routes as the only added on-request routes and assert no route file is added under `src/pages/_emdash/` (FR-019).
- [x] T004 [P] [US1] Add the small fixture SVG `tests/fixtures/seed/media/projects/every-part/diagram.svg` (own text, no external font, a few hundred bytes).
- [x] T005 [US1] Extend `seed/fixtures.json` per `data-model.md` sections 3, 4 and 7: the problem-line label and the `project-story` section; `every-part` gets an alt-text picture after Problem with no caption and a captioned diagram in Build (width, height); `every-setting` gets `stand_in_url` and one empty-alt body image; `minimal` gets an ignored `replaced_by_name`; add `retired-named` (long `replaced_by_name`, https `replaced_by_url`, no tags) and `retired-to-draft` (`$ref:projects:draft`); add the `fixture-old-project` to `minimal` redirect; add reading path `fixture-path-two` naming `fixture-old-project`. Update the fixture expectations in `tests/unit/content-model/fixture-seed.test.ts` to the new counts.
- [x] T006 [US2] Update `seed/seed.json`: the problem-line field label states the rule, the field's stored validation unchanged, plus the `sections` entry `project-story`. Move `ONE_SENTENCE`, `PROBLEM_MAX` and `DRC_DEV` to `src/lib/content-model.ts` (they move out of `project-rules.ts`). T002 passes.
- [x] T007 [US1] Add the two project routes and the two negative patterns to `run_worker_first` in `wrangler.jsonc`, and `/projects` and `/projects/[slug]` to `CACHE_ROUTES` in `src/config/cache.ts`. T003's `wrangler.jsonc` and `CACHE_ROUTES` assertions pass (the route-list and `astro.config.mjs` assertions pass in Phase 4).

**Checkpoint**: T001, and T003's route-list and `astro.config.mjs` assertions, are red on purpose; seed and the other config tests are green. Run `verify:quick`.

---

## Phase 2: Foundational data layer

**Purpose**: the EmDash read path every page and the Start here items use. Blocks all stories. The old file-based pages are untouched and still serve projects.

- [x] T008 [P] [US1] Unit tests, seen to fail: `tests/unit/cms/projects.test.ts` (new): entry to `ProjectSummary` and `ProjectView`; themes from Tags only, categories ignored (FR-004); lost rules 11, 13 to 16 and 19 (a picture with no alt text is decorative); a replacement pointing at itself dropped; a bad date; a missing list picture; a build link or replacement address that is not an absolute https address left out (FR-005, FR-014); a slug a code route owns left out of every list; one list query for 100 projects (FR-002b); a failed query throws.
- [x] T009 [P] [US1] Unit tests, seen to fail: extend `tests/unit/cms/redirects.test.ts` so the resolver takes an address prefix (`/writing/`, `/projects/`): rename, loop (left out after 3 steps), missing target, and a published entry at the address wins over a redirect from it (the rename-back edge case).
- [x] T010 [US1] Implement `src/lib/cms/projects.ts`: reads through `getEmDashCollection` and `getEmDashEntry` (with `references` for `replaced_by`, published targets only), tags from `entry.data.terms.tag`, maps to the view shapes of `data-model.md` section 2, applies the lost rules. T008 passes.
- [x] T011 [US1] Generalise `src/lib/cms/cache.ts` to `cacheForCollections` (the posts helper calls it) with the `projects` tag, the entry id and the replacement's id; implement the prefix-aware resolver in `src/lib/cms/resolve-posts.ts`. T009 passes.
- [x] T012 [US1] Rename `src/lib/cms/PostBody.astro` to `EntryBody.astro` and update its users and component tests; behaviour unchanged (Component layer, existing tests stay green).
- [x] T013 [P] [US1] Unit (schema) test, seen to fail: `tests/unit/content/collections/reading-path*.test.ts` expect `project` to be a plain slug (no `reference("projects")`), and a missing project is not a build error (FR-026).
- [x] T014 [US1] Change `src/content/collections/reading-path-rules.ts` to a plain project slug and drop the cross-file project existence check in `src/lib/content/reading-path-view.ts`; point `src/lib/reading-paths.ts` at `src/lib/cms/projects.ts` (title, href, minutes from Portable Text); resolve Start here project items beside posts in `src/lib/cms/request-posts.ts` (rename followed, missing or unpublished left out). T013 passes; the rendered behaviour is proven by T017.

**Checkpoint**: `verify:quick` green. File-based pages still serve projects (the old route files and the parts plugin are untouched until Phase 4).

---

## Phase 3: US1 tests first (seeded server, components and template checks)

**Goal**: visitors read every story as before. **Independent test**: the seeded fixture server on 4322, requests without cookies. Every test here fails before Phase 4 because the project pages are not yet drawn from EmDash.

- [x] T015 [US1] Integration (seeded server, `sections` project) test, seen to fail: `tests/e2e/projects-seeded.spec.ts` (new) covering PR1 to PR7 (story, index, 6 rows newest first, filter per the fixture threshold, 301 for `fixture-old-project`, sitemap lists `/projects/` and 6 projects with no draft), PS1 to PS10 (header order, build links under the problem line, demo wins over stand-in on `every-setting`, `retired`, `retired-named`, `retired-to-draft` note with no replacement), PB1 to PB8 (four level-2 headings, table region labelled and keyboard scrollable, bold chosen option, picture with alt and no caption, `/_image` srcset with width and height, diagram figure with caption served from the SVG and never resized, no inline style), PI1 to PI4, PC2 to PC5 (cache headers; `projects` and id tags; a 404 carries `Cloudflare-CDN-Cache-Control: no-store` and no `Cache-Tag`; the draft's id appears in no visitor response's `Cache-Tag`, `retired-to-draft` included; no `Set-Cookie` and no `Vary` on a cookie or request header on any visitor response, home and sitemap included), PH1 to PH3 (header contract, hash-based CSP with zero violations, canonical on `www.doncoleman.ca` with no query string), and the same 404 status, body and headers for a draft and a missing slug (FR-017). Also check the problem-line rule is not duplicated in the page.
- [x] T016 [P] [US2] Integration (seeded) test, seen to fail: `tests/e2e/projects-preview-seeded.spec.ts` (new) PV1 to PV3 and PC4: draft is 404 without a link and absent from index, navigation, sitemap and Start here; a signed link draws the draft with draft notice, `noindex`, `Cache-Control: private, no-store, no-transform`, no `Cache-Tag`, and a canonical to the public address; an altered token gives the same 404 status, body and headers as an unknown slug. Extend `tests/fixtures/server/preview-link.ts` to take a collection.
- [x] T017 [P] [US1] Integration (seeded) test, seen to fail: add PH-S1 and PH-S2 to `tests/e2e/home-about-seeded.spec.ts`: Start here shows `minimal` under its current title through the rename, and leaves out a missing or unpublished project.
- [x] T018 [P] [US1] Component tests rewritten on the new props, seen to fail where the props changed: `tests/component/project/{StoryHeader,BuildLinks,ProjectInvitation,StoryNav,ProjectRow,ProjectList,ProjectFilter,ThemePills,StatusPill,EmptyProjects,ReadingProgress,TitleTransition}.test.ts` (header with build links under the problem line and their accessible names, retired note in its four forms, row, pills, filter island markup; no `locals.project`). Second layer for the filter only: its logic stays unit-tested in `filter-logic.test.ts` because the island runs in the browser.
- [x] T019 [P] [US1] Unit test, seen to fail: `tests/unit/site/sitemap-writing.test.ts` expects `/projects/` and every published project in the address list and a thrown error on a failed read.
- [x] T020 [P] [US1] E2E (real browser; only a browser shows these) tests, seen to fail: `tests/e2e/projects-no-js.spec.ts`, `projects-motion.spec.ts`, `projects-forced-colors.spec.ts` and `projects-reflow.spec.ts` on 4322: reading `/projects/every-part/` with JavaScript off (filter controls hidden, every row listed on `/projects/`); reduced motion; the bold chosen row distinguishable in forced colours (PB3); no sideways scroll at 320 CSS px on `every-part` and on `retired-named`'s long retired note, apart from a table's own region (FR-012).
- [x] T021 [P] [US1] A11y test, seen to fail: point the project template in `tests/e2e/templates.ts` at the seeded `every-part` on 4322 and add, per SC-005, the Projects page, every seeded published story (the retired variants included), a draft preview of `draft` and the not-found page; `a11y.spec.ts` and `theme-tokens.spec.ts` at 390 and 1280 px in both themes with the WCAG 2.0, 2.1 and 2.2 A and AA tags (which include target size for the build links) and zero `securitypolicyviolation` events (page template checks, not per user story).
- [x] T022 [P] [US1] Budget test, seen to fail: `tests/e2e/budget.spec.ts` measures the Projects page and `/projects/every-part/` on 4322 (LCP, CLS, JS, total; SC-006).
- [x] T023 [US1] Visual specs: update `tests/e2e/visual.spec.ts` so `story-template-*`, `retired-story-header-*` and `project-row-*` read the seeded server; `home-now-start-here-*` stays as it is and is refreshed only if it fails after the change (FR-028); no other baseline changes. (Baselines are refreshed in Phase 9.)

**Checkpoint**: T015 to T023 red on purpose, for the reasons stated, not from setup mistakes.

---

## Phase 4: US1 implementation (pages, templates, sitemap)

**Goal**: T001, T003, T015 to T022 pass. Old file-based project specs go red here (see table).

- [x] T024 [US1] Create `src/pages/projects/index.astro`: on request, `prerender = false`, reads `src/lib/cms/projects.ts`, cache via `cacheForCollections` with tag `projects`, the filter only above `PROJECT_FILTER_THRESHOLD`, menus from `getNavigation()` (slice 8 path), landing intro from `src/content/pages/projects.mdx` kept; a failed read answers through the shared failure path in `src/lib/cms/failure.ts` (error page, 500, `no-store`; covered by `tests/component/ServerError.test.ts`).
- [x] T025 [US1] Create `src/pages/projects/[slug].astro`: on request, one fixed number of queries (FR-002b), not-found identical for draft and missing, `_preview` handling as `/writing/[slug]` (`no-store`, `no-transform`, `noindex`, draft notice), tags `projects`, entry id and replacement id, no cache on 404 or 5xx (the shared failure path in `src/lib/cms/failure.ts`). Remove the old file-based route files.
- [x] T026 [US1] Update `src/layouts/ProjectLayout.astro` and `src/components/project/` (StoryHeader with build links under the problem line from the form's demo, stand-in and source URLs, `BuildLinks` on props, `ProjectRow`, `ProjectList`, `ProjectFilter`, `StoryNav`, `ThemePills`, `StatusPill`, `ProjectInvitation`) to the new shapes; the body is `EntryBody` with the site's `BlockTable` for tables and picture sizes from the media record; no component inside a body.
- [x] T027 [US1] Handle SVG: the diagram is drawn from its own file unchanged through EmDash's image path with no `/_image` resize (R7); keep the caption visible for a diagram and none for a photo.
- [x] T028 [US1] Add bold in table cells (FR-011) and any story column rules to `src/styles/built-in-blocks.css`, bold distinguishable without colour and in forced colours (PB3). T015's PB3 case and T020's forced-colours case pass.
- [x] T029 [US1] Remove `locals.project` from `src/env.d.ts`, and the parts plugin hook and the project part of `pruneDraftAssets` from `astro.config.mjs`, now that the old routes are gone. T003's `astro.config.mjs` assertions pass.
- [x] T030 [US1] Add `projects` to the tags of `src/pages/index.astro` (Start here items) and add `/projects/` and the published projects to `src/pages/sitemap-writing.xml.ts` with tags `posts` and `projects`; keep an error on a failed read. T019 passes.
- [x] T031 [US1] Test first: update `tests/unit/ci/changed-paths.test.ts` (no `src/content/projects`) and `tests/unit/site/fixture-site-content.test.ts` (no project files copied, threshold rewrite kept) and see them fail; then update `scripts/ci/changed-paths.ts` and `scripts/build-fixture-site.ts` to match; make the 4321 server open no project address (a 4321 test that follows links skips `/projects/` addresses, FR-028).
- [x] T032 [US1] Update any remaining consumer of `src/content/collections/reading-path-rules.ts` and any import of `src/lib/project-files.ts` still left in pages; confirm nothing in the on-request routes imports `render()` or `node:fs` (T001 passes).
- [x] T033 [US1] Run the Phase 3 specs: `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/projects-seeded.spec.ts tests/e2e/projects-preview-seeded.spec.ts tests/e2e/home-about-seeded.spec.ts`, the T020 specs and the T022 budget spec against 4322, and the build test (`bash scripts/run-guarded.sh 900 pnpm run test:build -- tests/build/on-demand-routes.test.ts`). Fix until green. (Only these named specs; whole suites are the orchestrator's.)
- [x] T034 [US1] Measure the query count (FR-002b, research R1): run the seeded server with `EMDASH_QUERY_LOG=1` (as a host variable or `--var`, whichever the local server passes to the Worker), make one uncached, cookie-less request each to `/projects/` and `/projects/every-part/`, and read the final `dbCount` from the `[emdash-stream-end]` line. Record both counts in research R1 (replacing the placeholder) and for the PR body. Above 10: reduce the site's own reads first; if EmDash's own reads keep it above 10, record the measured count as the figure in R1 and flag it in the PR body for Don. 50 or more is a failure to fix before Phase 5.

**Checkpoint**: new project tests green apart from the moved visual shots; `verify:quick` green; query counts recorded.

---

## Phase 5: Old project specs replaced

**Purpose**: the specs the seeded ones replace are deleted or trimmed, so the browser and build layers are green again.

- [x] T035 [US1] Delete the old specs the new ones replace: `tests/e2e/projects-fixtures.spec.ts` and `tests/build/project-template.test.ts` (with its `test:build:content` entry; it covered the file-based template removed in T025 and T026), and trim the project parts of `tests/e2e/{projects,pages,seo,home}.spec.ts` (keep every non-project assertion). `docs/testing.md` is updated in Phase 8.
- [x] T036 [US1] Trim the project parts, keeping the rest, from `tests/build/{local-site,indexing,fixture-site,home-sections,navigation,page-validation}.test.ts` and `tests/build/fixture-site.ts`.
- [x] T037 [US1] Run, under the guard against 4322, the project pages of the T021 a11y spec and the trimmed specs of T035 and T036, and fix. Whole-suite a11y and visual runs are the orchestrator's (Phase 9).

**Checkpoint**: all new project tests green on 4322 apart from the moved visual shots; `verify:quick` green.

---

## Phase 6: US2 model step, migration and Don's round script

**Goal**: Don can apply the label and section, and migrate the six stories as drafts, preview first. **Independent test**: unit tests with stubs, and the local dry runs in `quickstart.md` steps 5 and 6.

- [x] T038 [P] [US2] Unit test, seen to fail: `tests/unit/scripts/project-model.test.ts` (injected fetch): label sent with the stored validation, read back, refuses when the rule changed, section created only when absent, a second run changes nothing, nothing printed of the token (R8, R9).
- [x] T039 [P] [US2] Unit test, seen to fail: `tests/unit/migrate-content/entries.test.ts` and `write.test.ts`: each photo placed after its part's heading with width, height and alt and no caption, several photos in `visuals` order; SVG diagrams and part-less visuals reported with their part and description; a picture lacking alt, width or height is a report line; `_template` and drafts skipped; themes as Tags, a Tag with the same slug reused; `tempo` linked to `cadence` whatever the read order; input from a temporary copy, not `tests/fixtures/projects/`.
- [x] T040 [P] [US2] Unit test, seen to fail: `tests/unit/scripts/migrate-projects-round.test.ts` (stub CLI and stub model step): guards (preview alias only, version address refused, production `https://www.doncoleman.ca` only), the `main` commit printed, pause between rounds, model step then CLI per round, summary lines printed and written to a log under `.cache/operations/` with no token, header value or preview link, refuses when the branch has been merged without a commit; `migrate-posts-round.test.ts` stays unchanged and green.
- [x] T041 [US2] Implement `scripts/operations/project-model.ts` (label through EmDash's field API with the stored validation and read-back; creates `project-story` only when absent). T038 passes.
- [x] T042 [US2] Change `scripts/migrate-content/entries.ts` (and `write.ts` if needed) to place each visual after its heading, skip `_template` and drafts, and report diagrams to upload. T039 passes.
- [x] T043 [US2] Extract the shared guards, archive, round and redaction into `scripts/operations/lib/migrate-round.sh`; make `scripts/operations/migrate-posts.sh` source it with behaviour unchanged; create `scripts/operations/migrate-projects.sh` (two rounds, pause before production; each round prints the commit read, the label read back, the section result and the migration summary lines, and writes them to its log under `.cache/operations/`, so Don records nothing). T040 passes and `migrate-posts-round.test.ts` stays green.
- [x] T044 [US2] Local dry runs against `astro dev` with an empty local database (quickstart steps 5 and 6): migration CLI twice (6 drafts, 6 list pictures, 6 photos placed, report of 6 diagrams and Focus Pocus's `packing-list.png`; second run creates nothing and uploads no duplicate) and `project-model.ts --dev-bypass` twice (second changes nothing). Not against any deployed site; no token.
- [x] T045 [US2] Update `docs/operations.md`: "Writing and publishing a project story" (form, section, diagram upload through `diagram`, publish, publish on the preview too, and the writing conventions carried from `docs/projects.md`: four parts at level 2 in order, the comparison table in words Yes, Partly, No with the chosen option bold, alt text on every picture, a caption on every diagram, a new diagram carries its own fonts or is a PNG; conventions, not checks), "After a publish" names the `projects` tag, the model change recorded as applied by `migrate-projects.sh`, and the rollback for each stage (FR-024b).

**Checkpoint**: `verify:quick` green; the round script is ready for Don.

---

## Phase 7: US3 deletion of the file-based code, its tests and the content files

**Goal**: FR-027 and FR-026. Nothing on the branch needs the project content files after Phase 6: the migration and Don's rounds read them from `main` with `git archive`, the migration tests use a temporary copy, and the reference is captured from production. So they are deleted here, last, once the code that read them is gone, and the Phase 9 gate runs without them.

- [ ] T046 [US3] Delete `src/lib/project-files.ts`, `src/lib/markdown/project-parts.ts`, `src/lib/content/parts.ts`, `src/lib/content/project-replacement.ts`, `src/lib/markdown/markdown-reading-time.ts`, `src/content/collections/project-rules.ts`, the projects collection in `src/content.config.ts`, and the components `ProjectPart.astro`, `PartPicture.astro`, `OptionsTable.astro` and the `visuals` setting. Remove the project parts from `src/lib/content/{addresses,images,file-format,errors,twins,reading-path-view,draft-pages}.ts`. Check `src/lib/build-mode.ts` and `src/lib/prune-unreferenced-assets.ts` and delete each only if no page still needs it (record the result in the commit message).
- [ ] T047 [US3] Delete the tests that only covered deleted code: `tests/build/project-validation.test.ts`, the project parts of `tests/build/drafts.test.ts`, `tests/component/project/{OptionsTable,PartPicture,ProjectPart}.test.ts`, `makeProject` file form in `tests/component/project/helpers.ts`, `tests/unit/content/collections/{project-schema,project-story,project-replaced-by}.test.ts`, `tests/unit/content/{project-replacement,project-template,projects-content,projects-guide}.test.ts`, `tests/unit/markdown/project-parts.test.ts`, `tests/unit/markdown/markdown-reading-time.test.ts`. Delete `tests/unit/site/portfolio-css.test.ts` only if its sole subject is the parts layout, else trim it.
- [ ] T048 [US3] Trim project parts, keeping the rest, from `tests/unit/content/{addresses,images,content-helper,no-real-content-in-tests,launch-paths,file-format,errors,reading-path-view}.test.ts`, `tests/unit/ci/content-tier.test.ts` and `tests/unit/site/{font-coverage,prune-unreferenced-assets}.test.ts`. `tests/helpers/content.ts` loses `projects` and `pickedStory`; `no-real-content-in-tests.test.ts` loses project needles.
- [ ] T049 [US3] Delete `tests/fixtures/projects/**` (with `broken/`), `docs/projects.md`, the `fonts:diagrams` script entry in `package.json`, `scripts/fonts/embed-diagram-fonts.ts`, `scripts/fonts/diagram-fonts.ts`, `tests/unit/site/diagram-fonts.test.ts` and `tests/e2e/diagram-fonts.spec.ts` (keep `subset-inter.ts`, used by the sharing images). Remove the `fonts:diagrams` mentions from `docs/` and `CLAUDE.md`.
- [ ] T050 [US3] Fix every remaining reference (source, tests, `astro.config.mjs`, `wrangler.jsonc`, `tsconfig`, workflows, `package.json`, doc links). For each file FR-027's catch-all touches, record the search (who imports or names it) and the keep or delete result in the commit message.
- [ ] T051 [US3] Delete `src/content/projects/**` (the seven files, their image folders, the `_template` file and its diagram), last, once no code reads them (FR-026, FR-027).
- [ ] T052 [US3] Run `bash scripts/run-guarded.sh 600 pnpm run verify:quick`, `bash scripts/run-guarded.sh 900 pnpm run test:build -- tests/build/on-demand-routes.test.ts` and `tests/unit/content/no-real-content-in-tests.test.ts`; run the SC-008 search over every tracked file outside `specs/`, `.specify/`, the roadmap's history, `docs/content-model.md`'s lost-rules record and `scripts/migrate-content/` (with the round scripts and their tests) and confirm no hit for any SC-008 term; fix to green.

**Checkpoint**: `verify:quick` green; no project content or code that read it is left on the branch.

---

## Phase 8: Documentation

- [ ] T053 [P] [US3] `docs/content-model.md`: projects filled; each lost rule (11 to 20, 32, 33) with how it is covered; the problem rule written in the label; the `project-story` section (FR-029).
- [ ] T054 [P] [US3] `docs/testing.md`: drop "Project files" from the tier mapping, the `fonts:diagrams` note and the project fixture rows; add the new seeded specs to "Where a test goes".
- [ ] T055 [P] [US3] `CLAUDE.md` and `.claude/skills/content/SKILL.md`: only the wording this slice makes false (project stories are no longer files). The constitution is not touched.
- [ ] T056 [US3] `docs/emdash-roadmap.md`: add "What slice 10 found" (it ran before slice 9; the measured query counts from T034; findings from the plan and research). The comparison result is added after the merge in a docs-only follow-up PR (T075, FR-030).

**Checkpoint**: docs lint (if any) green; `verify:quick` green.

---

## Phase 9: Orchestrator: whole-suite runs, visual baselines and the PR

**The orchestrator runs these; a subagent must not.** Ask Don before the full `pnpm run verify` locally (changed-paths tier is `full`). Read `.claude/skills/_shared/visual-baselines.md` first.

- [ ] T057 [US1] Orchestrator: update the macOS baselines for the moved shots only (`story-template-*` with the new header and one body, `retired-story-header-*`, `project-row-*`, and `home-now-start-here-*` only if its visual test fails after the change, FR-028): `bash scripts/run-guarded.sh 1800 pnpm run test:visual:update`; check the diffs against `-previous.png` and that no unrelated baseline changed.
- [ ] T058 [US1] Orchestrator: update the Linux baselines for the same shots with `bash scripts/run-guarded.sh 1800 pnpm run test:visual:update:linux` (in `container`, Docker as the fallback); copy only `*-linux.png`; strip nothing else.
- [ ] T059 Orchestrator: run the whole suite: `bash scripts/run-guarded.sh 2400 pnpm run verify` (after asking Don), read `VERIFY_EXIT=` and `RUN_EXIT=`; confirm the a11y, visual and budget projects pass on 4322. The only expected CI failure is the preview crawl, until Phase 10.
- [ ] T060 Orchestrator: open the PR from `drc-agents` (`gh auth switch --user drc-agents`, then back to `drcdev`). The body states USD 0 a month added; the measured query counts (T034); the `[PREVIEW-CHECK]` items of Phase 10 under their own heading; Don's steps (Phases 10 and 11, and the post-merge check) under a separate heading; and the accepted differences for each story (the photo after its part's heading with no caption, build links in the header, no part pictures, no ticked comparison or its label and caption), written by the agent before Don's read (SC-002). Do **not** arm auto-merge here: the reference commit in Phase 11 is the final push (T072).

**Checkpoint**: the branch is complete and green apart from the preview crawl.

---

## Phase 10: Don's steps on the preview, then production (no agent runs a content step)

**Goal** (US2): the stories exist as drafts, are repaired and are published first on the preview, then on production. Each script logs what is needed; Don writes or pastes nothing. Agents hold no content token.

- [ ] T061 [US2] Don's step: backup A, `bash scripts/operations/backup-content.sh`, before any run (FR-023).
- [ ] T062 [US2] Don's step: preview round of `bash scripts/operations/migrate-projects.sh` in a real terminal with the preview and production environment variables from `docs/operations.md` ("Getting the script through Cloudflare Access"): label, section, migration against this branch's preview alias; the script pauses before production.
- [ ] T063 [US2] Don's step: in the preview admin, upload the six diagrams through each story's `diagram` field and place each in its Build part with its description as caption, correct theme labels, and publish the six stories.
- [ ] T064 Agent: once Don says the preview stories are published, re-run the PR's failed `verify` job (`gh run rerun <run id> --failed`) until the preview crawl passes.
- [ ] T065 [US1] Each migrated story on this branch's preview reads well in both themes against its file version: four headings, the comparison table with the chosen option in bold, the photo in Problem, the diagram in Build with its caption and its own text, build links under the problem line, and `tempo`'s retired note linking to `cadence` (SC-002). `[PREVIEW-CHECK]`
- [ ] T066 [US1] On the preview signed out, a story's photo is a `/_image` WebP `srcset` with `width` and `height`, and a diagram draws with its text visible from its SVG (the SVG is served unchanged; the image fallback proven). `[PREVIEW-CHECK]`
- [ ] T067 [US2] In the preview admin, inserting the `project-story` section into a new project's body gives the four headings and the empty table; the Problem field's label states the rule (SC-003). `[PREVIEW-CHECK]`
- [ ] T068 [US2] A signed preview link for a draft project shows the draft notice; publishing and unpublishing it shows and hides it on the story, the Projects page and its neighbours (on the preview, edge caching cannot run). `[PREVIEW-CHECK]`
- [ ] T069 [US2] Don's step: production round (round 2 of the same run, same `main` commit): label, section and migration on `https://www.doncoleman.ca`. Project edits are frozen from here until T075's comparison passes (FR-024a).
- [ ] T070 [US2] Don's step: in the production admin, the same diagram uploads and label fixes; read each draft side by side with the live file version through its signed preview link against the accepted differences in the PR body, including its shape (FR-022); confirm `tempo`'s retired note links to `cadence`; publish the six stories.

**Checkpoint**: six stories published on the preview and production; nothing public has changed yet because production's pages still serve the files until the merge.

---

## Phase 11: Reference, auto-merge, comparison and close

- [ ] T071 [US1] Agent: capture the reference with public GETs only: `scripts/site-check` `capture` into `specs/056-projects-from-emdash/reference/` (`sitemap-index.xml`, each child sitemap, `answers-before.tsv` for every project address and `/projects/`, every `public/_redirects` line, `robots.txt` and `/`), committed with the `main` commit it was taken against (FR-025), and pushed. This is the PR's final push.
- [ ] T072 Agent: after T071's push, and once its CI run is green (preview crawl included), arm auto-merge with `gh pr merge --auto --merge` (if the classifier blocks it, hand Don the `! gh pr merge --auto --merge <PR>` command). Before Don approves, compare the reference's `main` commit with `main`'s head; if `main` moved, recapture (T071), push before Don approves, and confirm auto-merge is still armed.
- [ ] T073 Don's step: backup B (`bash scripts/operations/backup-content.sh`) once the six are published and the reference is committed.
- [ ] T074 Don's step: approve the PR once the stories are published on production, the reference is committed and current, both backups are taken and the `[PREVIEW-CHECK]` items are ticked; auto-merge lands it.
- [ ] T075 [US1] Agent, after the deploy: `scripts/site-check` `compare` against production; post the result as a comment on the merged PR (SC-001). Add the result to "What slice 10 found" in `docs/emdash-roadmap.md` in a docs-only follow-up PR from `drc-agents` with auto-merge armed after its push (FR-030). A mismatch is fixed forward the same day or the merge is reverted (FR-025); the freeze ends when it passes. Clean up the local branch after merge (`CLAUDE.md`, "Merging").
- [ ] T076 [US2] Don's step, after the merge: a signed preview link for a scratch draft project, a publish that shows on the story, the Projects page, a neighbour, the home page and the sitemap within a minute, a second visitor request that is a cache hit, then unpublishing it (SC-004, FR-002); any failure as a comment or an issue. Edge caching and purging cannot run locally or on a preview.

---

## Dependencies and order

- Phase 1 then 2 (blocking) then 3 (tests) then 4 (code) then 5 then 6; Phase 6 is independent of Phases 3 to 5 apart from the seed and can run beside Phase 5 only if no sibling holds ports 4321 and 4322 (it needs none).
- Phase 7 needs Phase 4 and 5 (nothing reads the files; old specs gone) and Phase 6 (the migration reads `main`, not the branch); Phase 8 after Phase 7.
- Phase 9 after Phase 8. Phase 10 after the PR is open and its preview deployed; Phase 11 after Phase 10.
- Tests come first: T001 to T003 before T006 and T007; T008, T009 and T013 before T010, T011 and T014; T015 to T023 (Phase 3) before Phase 4; T031's test edits before its code; T038 to T040 before T041 to T043. Each is seen to fail before the task that makes it pass.
- Parallel: T002, T003, T004; T008, T009, T013; T016 to T022; T038 to T040; T053 to T055.

## Implementation strategy

MVP is Phases 1 to 5: the seeded server serves the stories and the build routes are proven. US2's tooling is Phase 6; US3 is Phases 7 and 8. Phase 10 is the only route to production content and is Don's alone. Slice 9 may run beside this one and rebases on it (Constitution Check XI).

## Counts

76 tasks in 11 phases: most under US1, US2 and US3, orchestrator and close-out tasks unlabelled; 4 tasks carry `[PREVIEW-CHECK]`; Don's own steps are T061 to T063, T069, T070, T073, T074 and T076.
