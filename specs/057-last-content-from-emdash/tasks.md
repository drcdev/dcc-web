# Tasks: Serve career steps, reading paths and Now from EmDash, and remove file content

**Input**: `specs/057-last-content-from-emdash/` (spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: Mandatory (constitution Principle I). Every test task comes before the code it covers, in an earlier phase or earlier in the same phase, and is seen to fail first (record the guarded run's `RUN_EXIT=` line and the failing test names in the task note, FR-021). Each test task names its one primary layer (`docs/testing.md`, "Where a test goes"); a second layer carries a written reason. Visitor paths are proven on the seeded fixture server with requests that send no cookies, never by a component test that mocks `locals.emdash`. Writing and publishing the ten entries is content and has no test of its own.

**Local toolchain**: every `pnpm`, `astro`, `playwright` or `wrangler` call follows `CLAUDE.md` ("Local toolchain") and runs as `bash scripts/run-guarded.sh <seconds> <cmd...>`; read `RUN_EXIT=`. Implementation tasks run only the test files they name; whole-suite commands (`pnpm test`, `test:build`, a whole Playwright project, `verify`, `verify:quick`) belong to the orchestrator's gate (Phase 14). Never print `.env*` contents or secrets.

**Format**: `- [ ] T### [P] [US#] Description with file path`. `[P]` = different files, no dependency on an unfinished task. Story labels: US1 = a visitor sees Now, Start here and the career timeline as before (P1); US2 = Don edits and moves the entries (P1); US3 = the self-assessment works from a data module (P2); US4 = the repository holds no content files (P2). Orchestrator and Don tasks carry no label.

**Preview checks**: only checks Don makes on this branch's preview carry `[PREVIEW-CHECK]` (`.claude/skills/_shared/preview-check.md`): subagents leave them unticked, the orchestrator lists them in the PR body under their own heading, and they do not hold back auto-merge. Don's own steps (backups, rounds, repairs, publishing, the freeze, approval, the post-merge production check) are marked **Don's step**, listed in the PR body under a separate heading, and are never done by an agent. No task asks Don to hand-write a record: scripts write what is needed to their logs under `.cache/operations/`.

**Port note**: until Phase 9 the specs written in Phases 2 to 3 use the seeded server's address as the repository has it today (port 4322, through the existing `baseURL` helpers); Phase 9 moves every one in a single mechanical commit.

**Expected state at the end of each phase**:

| Phase | `verify:quick` stages (lint, typecheck, unit, component) | Seeded server, build, a11y, visual, budget | Note |
|---|---|---|---|
| 1 | red on purpose: the new unit files of the readers, assessment, seed, config and CI tests | n/a | lint and typecheck of the new files pass |
| 2 | as Phase 1, plus the new component tests | red on purpose: the new seeded specs and section specs | |
| 3 | as Phase 2, plus the icons, round-script, site-check, CLI and absence tests | red on purpose: the production-build test (PB2 names six icon files) | RM rows stay red until Phase 12 |
| 4 | reader, seed, redirect-resolver and view-rule tests green | n/a | pages unchanged, still reading files |
| 5 | green except the absence test, the icons, the round-script and the site-check tests | seeded home-about, career-timeline and section specs green; old file-based specs may be red until Phase 10 | query count recorded |
| 6 | assessment tests green | `self-assessment` spec green | |
| 7 | icons test green | `production-build.test.ts` green | no visual baseline moved |
| 8 | round-script, CLI and site-check tests green | n/a | |
| 9 | green | green, the one server on 4321 | nothing else in the commit |
| 10 | green | green | file-coupled tests rewritten against the seed |
| 11 | green | green | only the content files remain |
| 12 | green, RM rows green | green | content files gone |
| 13 | green | green | constitution 5.0.1 |
| 14 | orchestrator: whole suite green | green | CI green apart from the preview crawl |
| 15 | none (Don's steps; an agent re-runs CI) | | preview crawl turns green once Don publishes on the preview |
| 16 | the reference commit's CI run green, preview crawl included, before Don approves | | |

No check is skipped, disabled or weakened at any point.

---

## Phase 1: Failing tests, part 1 (unit: readers, assessment, seed, config, CI tier)

**Purpose**: the unit-layer behaviour of the readers and the definition, written first and seen to fail. Layer for every task: Unit unless it says otherwise.

- [ ] T001 [P] [US1] Unit tests, seen to fail: `tests/unit/cms/now.test.ts` (new): pick rule (several published, newest `updated`, tie by `publishedAt`, none gives null), `updated` as a UTC day, unreadable date left out of the view, `open_to` and label present only together, one list query, a failed query throws (HN3 to HN6, SC6; `data-model.md` section 3).
- [ ] T002 [P] [US1] Unit tests, seen to fail: `tests/unit/cms/reading-paths.test.ts` (new) and rewrite `tests/unit/content/reading-path-view.test.ts` on entry inputs: order by position, shared position by title, cut at four after dropping empty paths, unknown kind, missing, draft and looping item left out, repeat dropped by resolved address, a renamed post or project followed through the slice 8 resolver, one list query, a failed query throws (HS1 to HS5, SC6).
- [ ] T003 [P] [US1] Unit tests, seen to fail: `tests/unit/cms/career.test.ts` and `tests/unit/cms/career-links.test.ts` (new): newest first by start month with ties by entry, the newest step shown as the current role with its `next_move` left out when not `present`, a non-https award link shown without a link, related posts by translation group in picked order with a draft or repeated post left out, categories derived, one list query and one link-table query for 50 steps (HC1 to HC6, SC6, R2). Keep `career-view.test.ts` and `career-filter.test.ts`, moving their inputs to entries.
- [ ] T004 [P] [US3] Unit tests, seen to fail: `tests/unit/assessment/definition.test.ts` (new): `checkAssessment(wayfinder)` returns no problem, each broken copy returns a message naming its rule (non-empty text, lower-case shift ids, the post reference, the counts the YAML schema enforced), and `statementSetVersion(wayfinder.shifts)` is `ec56a808` (SA1, SA2). Point `tests/helpers/assessment.ts` at the new type.
- [ ] T005 [P] [US1] Seed tests, seen to fail: extend `tests/unit/content-model/{seed,fixture-seed,description}.test.ts` for the fixture additions of `data-model.md` section 6 (Now entries incl. a newer draft, five paths with a renamed, missing, draft and repeated item and a path whose every item is left out, four published and one draft career step with the related-post cases, a category or series with no published post for the empty listings, R11) and import the model constants from `src/lib/content-model.ts` instead of the `*-rules.ts` modules.
- [ ] T006 [P] [US4] Unit (config) tests, seen to fail: `tests/unit/site/astro-config.test.ts` expects no `mdx()`, no `markdown` block and no `pruneDraftAssets` while `react()` and `emdash()` stay (RM4); `tests/unit/site/config-files.test.ts` expects one `webServer` entry on 4321 ready on `http://localhost:4321/writing/`, `baseURL` `http://localhost:4321`, no project with another `baseURL` (PW1).
- [ ] T007 [P] [US4] Unit tests, seen to fail: `tests/unit/ci/changed-paths.test.ts` and `content-tier.test.ts` expect no path to be `content-only` and a path under `src/content/` to be `full` (RM6, FR-028).
- [ ] T008 [US4] Unit test (new, the RM rows; the last to go green): `tests/unit/site/file-content-removed.test.ts` over `git ls-files` for RM1 (paths gone), RM2 (no listed term in tracked text outside `specs/`, `.specify/`, the roadmap's dated history, binaries and this test), RM3 (no four packages), RM5 (no `4322`), RM7 (no "Transition to the CMS" heading, none of the four sentences of FR-030). Seen to fail; it stays red until Phase 13.

**Checkpoint**: T001 to T008 red on purpose for the reasons stated; lint and typecheck of the new files pass.

---

## Phase 2: Failing tests, part 2 (seeded server, components, a11y, budget)

**Purpose**: the visitor-facing behaviour, first seen to fail. Seeded specs read the one seeded server (4322 until Phase 9).

- [ ] T009 [US1] Integration (seeded server, `sections` project; the layer the constitution names for CMS content) tests, seen to fail: extend `tests/e2e/home-about-seeded.spec.ts` for SC1, SC2 (tags and the 300 s lifetime with 60 s stale, no `Set-Cookie`), SC4 (no draft Now, path, item, step or related post in the HTML), HN1, HN2, HS1 to HS4. Requests send no cookies. Write the fixed expectations from `data-model.md` section 6, never derived from content.
- [ ] T010 [P] [US1] Integration (seeded) tests, seen to fail: rewrite `tests/e2e/career-timeline.spec.ts` for HC1 to HC5 with fixed values (newest-first count, current role without its next move, related posts in order, `http://` award shown without a link, categories filter with JavaScript on and the full timeline with it off). Second layer: a real browser, because only it runs the filter island and the no-JavaScript case.
- [ ] T011 [P] [US1] Component tests, seen to fail: `tests/component/sections/{Now,StartHere,CareerTimeline}.test.ts` on the new props (no section when Now is null, the open-to line as sentence, space, `/contact/` link and full stop, no line when either field is empty, no "Updated" line when the date is unreadable); delete nothing yet.
- [ ] T012 [P] [US1] Component test, seen to fail: `tests/component/cms/home-page-failure.test.ts` extended and a new About case: with the three new readers stubbed with `vi.mock` (no `locals.emdash`), a throwing reader gives the shared failure answer (500, the error page, `Cloudflare-CDN-Cache-Control: no-store`, no `Cache-Tag`) before anything is drawn (SC3). Second layer to `tests/unit/cms/request-posts.test.ts`: a request reads each collection once and rejects when the read fails, because the sharing contract is pure.
- [ ] T013 [P] [US3] Component and integration tests, seen to fail: `tests/component/assessment/{SelfAssessment,WayfinderPage}.test.ts` import the module (no lookup mock); `tests/e2e/self-assessment.spec.ts` (E2E, a real browser) reads the definition from the module and asserts SA3 (title, introduction, scale, five shifts, fifteen statements, link to `wayfinder.post`) and SA4 (an old result link with version `ec56a808`, answering all fifteen gives today's result and printable sheet).
- [ ] T014 [P] [US1] A11y and budget tests, seen to fail where the page changes: `tests/e2e/a11y.spec.ts`, `career-timeline.a11y.spec.ts` and `self-assessment.a11y.spec.ts` cover `/`, `/about/`, `/interactive/wayfinder/` at 390 and 1280 px in both themes with the WCAG 2.0, 2.1 and 2.2 A and AA tags and zero `securitypolicyviolation` events (HA1); `tests/e2e/budget.spec.ts` keeps the home and About budgets (HA3). Page-template checks, not per user story.
- [ ] T015 [US1] Visual specs: keep `home-now-start-here-*` and `career-timeline-*` as they are and note that a shot moves only if its visual test fails after the change and the failing area is the Now, Start here or timeline section; `self-assessment-page-*` and every other shot must not move (HA2, SA5, FR-026). No baseline file is touched in this task.

**Checkpoint**: T009 to T014 red on purpose; T015 changes no file.

---

## Phase 3: Failing tests, part 3 (build, icons, tooling)

**Purpose**: tests for the production build, the icon components, Don's round script, the migration CLI and the reference tooling.

- [ ] T016 [P] [US4] Icons parity, first (before any code, R9): capture today's rendered `<svg>` of each of the six icons (GitHub, LinkedIn, mail, menu, moon, sun) in every place used from the current build and save them as the expected markup in `tests/component/icons.test.ts` (new, Component layer): each icon component renders the captured `<svg>` with attributes and children identical after collapsing whitespace between tags, `aria-hidden="true"` kept, no `role`, `title`, `focusable` or label added (PB6, FR-024b). Seen to fail (the components do not exist yet).
- [ ] T017 [P] [US4] Build-layer test, seen to fail: `tests/build/production-build.test.ts` (new, replaces `drafts.test.ts`): a production-mode build (`WORKERS_CI=1`, branch `main`) and a preview build both build (PB1); every file under `dist/client/_astro/` is named by a client file or by server code, an inlined-SVG declaration not counting (PB2); every `"/_astro/<name>"` the server code names exists, the eight font faces and the EmDash admin entry scripts and styles as named cases (PB3); the on-request routes reach no `node:fs` and no Sätteri import (PB5, kept in `on-demand-routes.test.ts`). Needs the helper of T040; until then it builds through the existing harness.
- [ ] T018 [P] [US2] Unit test (stub CLI), seen to fail: `tests/unit/scripts/migrate-home-about-round.test.ts` (new) for MR1 to MR6: refuses with no preview address, a version address or a production URL other than `https://www.doncoleman.ca`; prints the `main` commit read; preview round with typed `yes` and the three `--collection` flags with `--content-root`; pause; production round after its own `yes`; `--production-only` without a preview record for the same commit refused; refuses when `main` holds no `src/content/career` and no commit is named, naming `<merge>^1`; the log under `.cache/operations/migrate-home-about-<UTC>.log` has tokens, Access header values and the preview address removed; a missing path item gives a `path-item` line and a missing career post a `relation` line. The three existing round tests stay green.
- [ ] T019 [P] [US2] Unit tests, seen to fail: `tests/unit/migrate-content/{entries,write}.test.ts` for the new report kinds `path-item` (a path item whose target is missing) and `award-link` (a non-https award link), the Now body split into the open-to sentence and the link label (FR-018a), the second run creating nothing and uploading no duplicate (FR-019a); inputs from `tests/fixtures/migrate-content/content/{career,reading-paths,now}` (copies, not `src/content`).
- [ ] T020 [P] [US2] Unit tests, seen to fail: `tests/unit/site-check/{capture,cli}.test.ts` for `capture --sitemap /sitemap.xml --redirects-config` (every sitemap address, `/sitemap.xml`, `robots.txt`, every source in `src/config/redirects.ts`, the old sitemap addresses; public GETs only; no token or cookie header kept; RS1) and `compare` against such a set (RS2).

**Checkpoint**: T016 to T020 red on purpose.

---

## Phase 4: US1 implementation, data path (readers, seed)

**Goal**: T001 to T003, T005 and T012's request-sharing case pass. The pages are not touched yet.

- [ ] T021 [US1] Add `group` (the translation group) to `CmsPostSummary` in `src/lib/cms/posts.ts` and the shapes of `data-model.md` section 2; move the constants the seed tests need from the `*-rules.ts` modules to `src/lib/content-model.ts` (T005's imports).
- [ ] T022 [US1] Implement `src/lib/cms/now.ts` (`getNow(request)`): one `getEmDashCollection("now", { status: "published" })`, the pick rule, the UTC day, the open-to pair. T001 passes.
- [ ] T023 [US1] Implement `src/lib/cms/reading-paths.ts` (`getReadingPaths(request)`) with the slice 8 resolver (`src/lib/cms/resolve-posts.ts`) for renamed posts and projects, and rewrite `src/lib/content/reading-path-view.ts` to take entries and not files. T002 passes.
- [ ] T024 [US1] Implement `src/lib/cms/career-links.ts` (one select of `_emdash_content_references` through `getDb()`, the live selection only, R2) and `src/lib/cms/career.ts` (`getCareerTimeline(request)`); change `src/lib/content/career-view.ts` to entry inputs. T003 passes.
- [ ] T025 [US1] Memoise the three reads per draw beside posts and projects in `src/lib/cms/request-posts.ts` with the early `.catch` guard (`nowForRequest`, `readingPathsForRequest`, `careerForRequest`); T012's unit case passes.
- [ ] T026 [US1] Extend `seed/fixtures.json` with the `data-model.md` section 6 entries and update the expectations in `tests/unit/content-model/fixture-seed.test.ts` to the new counts; the model itself (`seed/seed.json`) is unchanged. T005 passes.
- [ ] T027 [US1] Run the Phase 1 unit files named in T001 to T003 and T005 under the guard (`bash scripts/run-guarded.sh 600 pnpm exec vitest run --project unit tests/unit/cms tests/unit/content-model tests/unit/content/reading-path-view.test.ts`) and fix until green.

**Checkpoint**: readers and seed green; no page changed.

---

## Phase 5: US1 implementation, pages, sections, tags and query count

**Goal**: T009 to T012 and T014 pass on the seeded server.

- [ ] T028 [US1] In `src/pages/[...slug].astro` read Now and reading paths on the home page and career steps on About before anything is drawn, inside the `try` that answers `answerReadFailure`, and add the tags `now`, `reading_paths` and `career_steps` beside the existing ones through `cacheForCollections` (SC1 to SC3); pass the data through `src/layouts/templates/{HomePage,AboutPage}.astro`.
- [ ] T029 [US1] Change `src/components/sections/{Now,StartHere,CareerTimeline}.astro` to read props from the readers: Now draws the open-to line (sentence, space, `/contact/` link with the label, full stop) only when both fields exist and leaves the section out when null; keep the markup, wrappers and classes otherwise unchanged (HN1, HN2, HN5, HN6). T011 passes.
- [ ] T030 [US1] Update the remaining consumers of the file readers: `src/lib/reading-paths.ts` and `src/lib/career` users, `src/pages/` pages that import `src/lib/{now,reading-paths,career}.ts` and the layout of the home intro; confirm no on-request route imports `render()`, `getCollection(` or `node:fs`.
- [ ] T031 [US1] Run the seeded specs named in T009, T010 and T014 (`bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/home-about-seeded.spec.ts tests/e2e/career-timeline.spec.ts`), the single `a11y` files for `/` and `/about/`, and the component tests of T011 and T012; fix until green. Whole projects are the orchestrator's.
- [ ] T032 [US1] Measure the query counts (SC5, FR-002a, research R5): serve the seeded build under `wrangler dev` with `EMDASH_QUERY_LOG=1`, make one uncached cookie-less request to `/` and one to `/about/`, read the final `dbCount` from the `[emdash-stream-end]` line, and record both in research R5 (replacing the expected 14 and 13). Over 15: reduce the site's own reads first; if EmDash's own reads keep it above 15, record the measured figure and flag it for Don in the PR body; 50 or more is a failure to fix.

**Checkpoint**: visitor behaviour green on the seeded server; query counts recorded.

---

## Phase 6: US3 the self-assessment as a data module

**Goal**: T004 and T013 pass.

- [ ] T033 [US3] Create `src/lib/assessment/types.ts` (the `Assessment` type with tuple and literal types and `checkAssessment()`), `src/lib/assessment/ids.ts` (`headingId`, `assessmentContentId`, moved from `lookup.ts`) and `src/data/assessments/wayfinder.ts` (the definition word for word from `src/content/assessments/wayfinder.yaml`, which is still on the branch until Phase 12). T004 passes with version `ec56a808`.
- [ ] T034 [US3] Point `src/pages/interactive/wayfinder.astro` and `src/components/assessment/SelfAssessment.astro` (and any other importer of `src/lib/assessment/lookup.ts`) at the module; scoring, the printable sheet and the result link are unchanged. T013's component tests pass.
- [ ] T035 [US3] Run `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/self-assessment.spec.ts`, and `tests/unit/assessment` and `tests/component/assessment` under Vitest, until green; leave `lookup.ts` and its tests for Phase 11.

**Checkpoint**: assessment green from the module; `self-assessment-page-*` unmoved.

---

## Phase 7: US4 icons and the production build

**Goal**: T016 and T017 pass; the draft-asset pruning step can go.

- [ ] T036 [US4] Create the six icon components in `src/icons/*.astro` drawing the captured markup, and replace the `.svg` imports in `src/components/{SiteFooter,SiteHeader,ThemeToggle}.astro`, `src/components/page/HomeIntro.astro` and `src/components/sections/ContactForm.astro`; T016 passes. Do not delete the `.svg` files yet.
- [ ] T037 [US4] Remove `pruneDraftAssets`, the `mdx()` integration and the `markdown` block (and their comments) from `astro.config.mjs`; T006's `astro-config.test.ts` assertions pass. Keep `react()` and `emdash()`.
- [ ] T038 [US4] Delete `src/icons/*.svg` once nothing imports them (search recorded in the commit message) and run `bash scripts/run-guarded.sh 900 pnpm exec vitest run --project build tests/build/production-build.test.ts tests/build/on-demand-routes.test.ts`, `tests/component/icons.test.ts` and the visual specs of the shell for the six icons only if needed: no visual baseline may move because of the icons (a moved shot is a defect). T017 passes.

**Checkpoint**: PB1 to PB3, PB5, PB6 green; no baseline moved.

---

## Phase 8: US2 migration tooling and the reference capture

**Goal**: T018 to T020 pass; Don's round script is ready.

- [ ] T039 [US2] Change `scripts/migrate-content/{entries,write}.ts` to report `path-item` and `award-link`, split the Now body into the open-to sentence and the link label, and keep a second run creating nothing. T019 passes.
- [ ] T040 [US2] Extend `scripts/operations/lib/migrate-round.sh` to several collections per round and create `scripts/operations/migrate-home-about.sh` (preview round, pause, production round; the three `--collection` flags; the `main` commit printed; reads from `git archive`; log under `.cache/operations/` with secrets removed; makes the log Don's only record). Add `tests/build/site-build.ts` (a copy-and-build helper with no content options, R10) for the build tests that remain. T018 passes, and `migrate-posts-round.test.ts` and its two siblings stay green.
- [ ] T041 [US2] Teach `scripts/site-check/{cli,reference}.ts` the `--sitemap` and `--redirects-config` options (public GETs only). T020 passes.
- [ ] T042 [US2] Local dry runs against `astro dev` with an empty local database (quickstart step 7), not against any deployed site and with no token: the migration CLI twice, first run 7 + 2 + 1 drafts with `relation` and `path-item` lines, second run nothing created. Record the results in the task note.
- [ ] T043 [US2] Write the editing section "Editing Now, a reading path or a career step" and the rollback by stage (FR-021b, FR-029) in `docs/operations.md`: fields, the open-to line's two fields, publishing on preview too, the conventions that are no longer checks (Don's job title on About only, one current role, at most four paths, one Now entry, `updated` not in the future), "After a publish" naming the three tags, `migrate-home-about.sh` as the slice's script.

**Checkpoint**: tooling green; Don's round script ready.

---

## Phase 9: Port move (one mechanical commit, R11)

**Goal**: Playwright keeps one web server, the seeded build on 4321 (FR-027, SC-011). Nothing else is in this commit, and nothing else is moved by hand; a half-moved suite is never left.

- [ ] T044 [US4] Rewrite the three specs that used the empty server first, each test first: `tests/e2e/admin.spec.ts` (refusal checks on the seeded server; drop the first-time-setup case with a comment giving the reason, PW3), `tests/e2e/header-contract.spec.ts` (a static file the asset layer answers and the probe page, both on one server, PW2) and `tests/e2e/blog-fixture.a11y.spec.ts` (listings that are empty on the seeded server; add a term with no post to the seed only if none exists, R11).
- [ ] T045 [US4] In `playwright.config.ts` remove the empty 4321 web server and set `baseURL` to `http://localhost:4321` for the one remaining server (`pnpm run build:fixtures`, `wrangler dev … --port 4321`, ready on `/writing/`), then replace `4322` with `4321` and `127.0.0.1:4321` with `localhost:4321` in the files plan.md lists ("Files naming 4322 today", about 51, the binary `contact-form-phone-dark-visual-darwin.png` not edited), in a single scripted pass; delete `scripts/e2e-wrangler-config.ts` and `scripts/lib/e2e-wrangler-config.ts` with their users. T006's `config-files.test.ts` assertions pass.
- [ ] T046 [US4] Update the wording that names the servers in `docs/testing.md`, `docs/emdash-roadmap.md` (outside its "Slice 0 results" and "Slice N status" history), `.claude/skills/_shared/visual-baselines.md` ("the fixture site", two servers) and any `.claude/skills/` mention; `git grep -n 4322` prints only the exclusions.
- [ ] T047 [US4] Run the seeded specs once under the guard on the one server (`bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/home-about-seeded.spec.ts tests/e2e/admin.spec.ts tests/e2e/header-contract.spec.ts tests/e2e/shell.spec.ts`), plus `tests/unit/site/config-files.test.ts`; fix only a port or address defect. If a sibling worktree holds 4321 the local run fails with refused connections: the Playwright step then runs in CI and no port is changed.

**Checkpoint**: one server on 4321; the suite is whole.

---

## Phase 10: US4 content-coupled tests onto the seed

**Goal**: FR-026. No test reads a content file or a real entry.

- [ ] T048 [US4] Rewrite the content-coupled seeded and browser specs with fixed values from the seed, each new expectation seen to fail first against the unchanged page where the behaviour changed: `tests/e2e/home.spec.ts` (trimmed to what it alone shows), `tests/e2e/no-content-reads.spec.ts`, `tests/e2e/templates.ts` and the other specs in the "Trimmed" list of plan.md. Counts that move with the seed additions are rewritten once with fixed values here.
- [ ] T049 [P] [US4] Trim, keeping what remains of each file: `tests/unit/content/{errors,addresses,build-mode}.test.ts` and `tests/unit/site/{fixture-site-content,docs-content-structure,no-content-reads,font-coverage,sitemap}.test.ts` (content parts removed), and `tests/build/local-site.test.ts` (kept cases built through `tests/build/site-build.ts`: the eight font faces, "ships the career filter script on no built page").
- [ ] T050 [P] [US4] Delete the tests the plan's "Deleted tests" table lists, each only after its row's replacement coverage exists: `tests/build/{assessment-validation,career-timeline,home-sections,fixture-site}.test.ts`, `tests/build/fixture-site.ts`, `tests/build/drafts.test.ts`, `tests/unit/content/collections/{assessment-schema,boundaries,career-schema,career,now-body,now-schema,reading-path-schema,reading-paths}.test.ts`, `tests/unit/content/{career-launch,launch-paths,job-title-only-on-about,no-real-content-in-tests,content-helper,file-format,dates}.test.ts`, `tests/unit/assessment/lookup.test.ts`, `tests/component/assessment/lookup.test.ts`, `tests/unit/site/{config-mdx,prune-unreferenced-assets,fixture-images}.test.ts`, `tests/component/sections/NowOpenTo.astro`; each file's check (a `git grep` for its path and imports outside the deleted set) is listed in the commit message (FR-024).
- [ ] T051 [US4] Move `scripts/build-fixture-site.ts` and `scripts/ci/changed-paths.ts` to the new shape: no reading-path, career or Now copy steps, no content pattern; make T007 pass; update `package.json`'s `test:build:content` to name the kept build tests.
- [ ] T052 [US4] Run the changed files under the guard (`bash scripts/run-guarded.sh 900 pnpm exec vitest run --project unit tests/unit/ci tests/unit/site`; `bash scripts/run-guarded.sh 900 pnpm exec vitest run --project build tests/build/local-site.test.ts tests/build/on-demand-routes.test.ts`) and the trimmed e2e files on the one server; fix to green.

**Checkpoint**: nothing but the content files and their last readers remains.

---

## Phase 11: US4 code removal

**Goal**: the file machinery is gone, content files last (FR-023, FR-024).

- [ ] T053 [US4] Delete `src/lib/{now,reading-paths,career}.ts`, `src/lib/assessment/lookup.ts`, `src/lib/content/{file-format,dates,schema-fields}.ts`, `src/lib/prune-unreferenced-assets.ts`, `scripts/fixture-images.ts`, `tests/helpers/content.ts` and the four `src/content/collections/*-rules.ts`; keep `src/lib/content/errors.ts` and `src/lib/build-mode.ts` if still imported. For each file, record the `git grep` search (importers and path mentions, outside `specs/` and `.specify/`) and its result in the commit message; a hit means keep.
- [ ] T054 [US4] Delete `tests/fixtures/{career,reading-paths,now,assessments}/` and the fixture-site copy steps still naming them; `tests/fixtures/migrate-content/content/` (T019's inputs) stays.
- [ ] T055 [US4] Remove `@astrojs/mdx`, `@astrojs/markdown-satteri`, `satteri` and `@astrojs/sitemap` from `package.json` and `pnpm-lock.yaml` (after `pnpm why` for each; a kept package that still depends on one keeps it and the PR says why, R7) and every configuration entry naming them (`pnpm-workspace.yaml`, TypeScript, ESLint and editor settings). Run `bash scripts/run-guarded.sh 600 pnpm install --lockfile-only` first only if the lockfile needs rewriting.
- [ ] T056 [US4] Remove `src/content.config.ts`, point `src/live.config.ts` unchanged, and fix every remaining reference (source, tests, `tsconfig`, workflows, `docs/design-source.md` rows for `src/content.config.ts` and `src/content/collections/`). Run `bash scripts/run-guarded.sh 600 pnpm run lint` and `pnpm run typecheck` under the guard.
- [ ] T057 [US4] Delete `src/content/**` last: the seven career files, two reading-path files, `now.mdx`, `wayfinder.yaml` and every remaining file and folder, once T033's module and the migration inputs (read from `main` with `git archive`) need none. Then run `bash scripts/run-guarded.sh 600 pnpm run verify:quick` stage by stage, `bash scripts/run-guarded.sh 900 pnpm exec vitest run --project build tests/build/production-build.test.ts tests/build/on-demand-routes.test.ts` and `tests/unit/site/file-content-removed.test.ts` (RM1, RM2, RM3, RM5, RM6 green; RM7 waits for Phase 13); fix to green.

**Checkpoint**: no file content on the branch; `verify:quick` stages green.

---

## Phase 12: US4 convergence slot

**Purpose**: the one place for anything the implement agent or the converge pass finds missing after Phases 4 to 11; empty at generation.

- [ ] T058 [US4] Re-run T008's `file-content-removed.test.ts` and the SC-007 search (`git grep` over every tracked file outside `specs/`, `.specify/`, the roadmap's dated history and binaries for each removed term and for `4322`); fix any leftover reference and list each fix in the task note.

---

## Phase 13: Constitution amendment and documentation

- [ ] T059 Amend the constitution with the `speckit-constitution` skill only (never a hand edit), to version 5.0.1 (PATCH, input per FR-030): remove the "Transition to the CMS" section; the content-in-files wording in Principle I ("the schemas of content still in files", "schema tests for content still in files") and Principle IV ("for content still in files, content collections with schemas and the official MDX and sitemap integrations"); the Principle III sentence "Content still in files changes by pull request, as above"; the Sync Impact Report's follow-up TODO that asked for the amendment; and write a new Sync Impact Report saying it was made with the skill. Change no other wording; list anything else found as slice 13 follow-up. If the skill's own analysis gives another category, stop and put the question in the PR. Must follow T057 (the commit has no `src/content/`). T008's RM7 passes.
- [ ] T060 [P] `docs/content-model.md`: the intro and the three collection sections say the collections are filled; rules 21 to 31 marked settled in slice 11 with what covers each (FR-013a); the reading-path note on renames corrected (renamed entries are followed); "What stays in code" names `src/data/assessments/wayfinder.ts`.
- [ ] T061 [P] `docs/testing.md`: one Playwright server on 4321, the removed helpers, harness and fixtures, the seed rows for the three collections, the new seeded specs in "Where a test goes".
- [ ] T062 [P] `CLAUDE.md` and `.claude/skills/content/SKILL.md`: the `/content` skill has nothing left to edit and says so (retirement is slice 13); only the wording this slice makes false changes.
- [ ] T063 `docs/emdash-roadmap.md`: add "Slice 11 status" with the measured query counts from T032, the findings and the follow-ups; the comparison result is added after the merge in a docs-only follow-up PR (T078, FR-031). Run the docs lint if any.

**Checkpoint**: constitution 5.0.1; documentation true.

---

## Phase 14: Orchestrator: baselines check, whole-suite runs and the PR

**The orchestrator runs these; a subagent must not.** Ask Don before the full `pnpm run verify` locally (the changed-paths tier is `full`). Read `.claude/skills/_shared/visual-baselines.md` first.

- [ ] T064 Orchestrator: run the visual project once (`bash scripts/run-guarded.sh 1800 pnpm exec playwright test --project=visual`) and read which shots fail. FR-026 allows a refresh only for `home-now-start-here-*` and `career-timeline-*` where the failing area is the Now, Start here or timeline section; any other failing shot (icons, port move, assessment page) is a defect to fix, not a refresh. If none moved, the task is the confirmation that no baseline moved.
- [ ] T065 Orchestrator, only if T064 found an allowed shot: `bash scripts/run-guarded.sh 1800 pnpm run test:visual:update`, check the diffs against `-previous.png`, then `bash scripts/run-guarded.sh 1800 pnpm run test:visual:update:linux` (in `container`, Docker as fallback), copy only `*-linux.png`, and confirm no unrelated baseline changed. When it is unclear which applies, name the shot in the PR body for Don.
- [ ] T066 Orchestrator: run the whole suite `bash scripts/run-guarded.sh 2400 pnpm run verify` (after asking Don; or let CI run it), read `VERIFY_EXIT=` and `RUN_EXIT=`; the a11y, visual and budget projects pass on the one server; the gate time against the baseline of `main`'s last three green runs, within 10% (SC-010).
- [ ] T067 Orchestrator: open the PR from `drc-agents` (`gh auth switch --user drc-agents`, then back to `drcdev`). The body states USD 0 a month added; the measured query counts (T032); `Closes #243` with the one-line reason that the Transition section is removed (FR-030); the accepted differences (the Now line's full stop and apostrophe, R4); the `[PREVIEW-CHECK]` items of Phase 15 under their own heading; and Don's steps (Phases 15 and 16, and the post-merge check) under a separate heading. Do not arm auto-merge here: the reference commit in Phase 16 is the final push.

**Checkpoint**: the branch is complete and green apart from the preview crawl.

---

## Phase 15: Don's steps on the preview, then production (no agent runs a content step)

**Goal** (US2): the ten entries exist as drafts, are repaired and are published first on the preview, then on production. Each script logs what is needed; Don writes or pastes nothing. Agents hold no content token.

- [ ] T068 [US2] **Don's step**: backup A, `bash scripts/operations/backup-content.sh`, before any run (FR-020).
- [ ] T069 [US2] **Don's step**: preview round of `bash scripts/operations/migrate-home-about.sh` in a real terminal with the preview and production environment variables from `docs/operations.md` ("Getting the script through Cloudflare Access"); the script pauses before production.
- [ ] T070 [US2] **Don's step**: in the preview admin repair, read and publish the 7 steps, 2 paths and the Now entry.
- [ ] T071 [US2] Agent: once Don says the preview entries are published, re-run the PR's failed CI job (`gh run rerun <run id> --failed`) so the preview crawl passes, and fix whatever it finds.
- [ ] T072 [US1] On this branch's preview the home page's Now and Start here and the About timeline read as on production today, in both themes, with the accepted differences listed (SC-002). `[PREVIEW-CHECK]`
- [ ] T073 [US2] On the preview, publishing a change to a Now topic, a reading path and a career step shows within a minute, and unpublishing a path and a step removes them (edge caching cannot run on a preview; the purge is checked on production, T081). `[PREVIEW-CHECK]`
- [ ] T074 [US3] On the preview the self-assessment page opens, and a result link made on production today opens the same result (SC-006). `[PREVIEW-CHECK]`
- [ ] T075 [US2] **Don's step**: production round (round 2 of the same run, same `main` commit). Edits to career steps, reading paths and Now are frozen from here until T078's comparison passes (FR-021a).
- [ ] T076 [US2] **Don's step**: in the production admin, repair, read each draft against the live pages and the accepted differences in the PR body, and publish the 7 steps, 2 paths and the Now entry.

**Checkpoint**: ten entries published on the preview and production; nothing public has changed until the merge.

---

## Phase 16: Reference, auto-merge, comparison and close

- [ ] T077 [US1] Agent: capture the reference with public GETs only: `node scripts/site-check/cli.ts capture --base https://www.doncoleman.ca --sitemap /sitemap.xml --redirects-config --out specs/057-last-content-from-emdash/reference`, committed with the `main` commit it was taken against (FR-022) and pushed. This is the PR's final push; if `main` moves before Don approves, recapture and push first.
- [ ] T078 Agent: after T077's push and a green CI run (preview crawl included), arm auto-merge with `gh pr merge --auto --merge` (if the classifier blocks it, hand Don the `! gh pr merge --auto --merge <PR>` command).
- [ ] T079 **Don's step**: backup B (`bash scripts/operations/backup-content.sh`) once the ten are published and the reference is committed, then approve the PR once the `[PREVIEW-CHECK]` items are ticked; auto-merge lands it.
- [ ] T080 [US1] Agent, after the deploy: `node scripts/site-check/cli.ts compare --base https://www.doncoleman.ca --reference specs/057-last-content-from-emdash/reference`; post the result as a comment on the merged PR (SC-001) and add it to "Slice 11 status" in `docs/emdash-roadmap.md` in a docs-only follow-up PR from `drc-agents` with auto-merge armed after its push (FR-031). A mismatch is fixed forward the same day or the merge is reverted (FR-021b); the freeze ends when it passes. Clean up the local branch after the merge (`CLAUDE.md`, "Merging").
- [ ] T081 [US2] **Don's step**, after the merge: change one Now topic in the production admin, publish, see it on `/` within a minute (6 at most), and a second request is a cache hit (SC-003, SC-004); any failure as a comment or an issue. Edge caching and purging cannot run locally or on a preview.

---

## Dependencies and order

- Phase 1, 2 and 3 (tests, seen to fail) before Phases 4 to 8; Phase 4 before 5; Phase 6 and 7 are independent of Phase 5 once Phase 3 is done; Phase 8 depends only on Phase 3.
- Phase 9 (port move) after Phases 5 to 8 so every new spec exists to be moved, and before Phase 10. Phase 10 before Phase 11; Phase 11's T057 (content files) last; Phase 13's T059 after T057; Phase 14 after Phase 13; Phase 15 after the PR is open and its preview deployed; Phase 16 after Phase 15.
- Tests first: T001 to T008 before T021 to T026; T009 to T014 before T028 to T034; T016 and T017 before T036 to T038; T018 to T020 before T039 to T041; T044 before T045.
- Parallel: T001 to T007; T010 to T014; T016 to T020; T049 and T050; T060 to T062.

## Implementation strategy

MVP is Phases 1 to 5 (visitors see the three sections from EmDash on the seeded server). Phase 6 (assessment) and 7 (icons, production build) are P2 and independent; Phase 8 is Don's tooling; Phases 9 to 13 remove the file machinery and amend the constitution; Phase 15 is the only route to production content and is Don's alone.

## Counts

81 tasks in 16 phases (Phase 12 holds a single convergence-slot task). Story labels: US1 25, US2 16, US3 6, US4 23, unlabelled 11 (orchestrator, constitution and docs tasks). `[PREVIEW-CHECK]`: T072, T073, T074. Don's own steps: T068, T069, T070, T075, T076, T079 and T081.
