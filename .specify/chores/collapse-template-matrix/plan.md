# Chore plan: collapse-template-matrix (issue #261)

Branch: `chore/collapse-template-matrix`, at `origin/main` e64770da (after #268, B1).
Issue: https://github.com/drcdev/dcc-web/issues/261. The PR body says `Closes #261`.
Guidance: `docs/complexity-review.md` finding 3, decision 1, phase B item B2, and "What stays as it is".

## Goal

[#261](https://github.com/drcdev/dcc-web/issues/261): the browser suite stops repeating the same checks on every
template. axe scans each address once per width and theme, and takes its address list from the fixture site's
`/sitemap.xml`, so a new page is covered without editing a list. The shared shell (skip link, menu, theme switch,
behaviour without JavaScript, header and footer) is tested on three representative templates. Every template keeps
one test that it can be read with JavaScript off, and still gets its own structure, zoom and text-spacing checks.
`blog.a11y.spec.ts` and `blog-fixture.a11y.spec.ts` fold into `a11y.spec.ts`. The four small project files fold into
`projects-seeded.spec.ts`. `budget.spec.ts` keeps its 19 measurements, drops the 51 checks other files already make,
and runs in the same Playwright invocation as the other projects, so CI builds and starts the fixture site once, not
twice. No page, component, style, script, Worker or content model changes: only tests, Playwright config, package
scripts, the CI workflow step, comments and `docs/testing.md`. No user-visible behaviour changes.

## Acceptance

"Before" is `pnpm exec playwright test --list` on e64770da (run under the guard during planning, 1877 tests in 43
files) and CI run 48191135407 (PR #268's head, 15e75335, the first run after B1).

1. **Test counts** (`bash scripts/run-guarded.sh 300 pnpm exec playwright test --list`, the `Total:` line and per
   project):

   | Project | Before | After (target) |
   |---|---|---|
   | `a11y` | 793 (a11y.spec 554, blog.a11y 137, blog-fixture.a11y 61, self-assessment.a11y 25, career-timeline.a11y 16) | 324 (a11y.spec 283, self-assessment.a11y 25, career-timeline.a11y 16) |
   | `e2e` | 1013 | 831 (no-js 191 to 51, shell 65 to 23, projects-seeded 55 to 82, the four project files gone) |
   | `budget` | 70 | 19 |
   | `fixture-seed` | 1 | 1 |
   | Total | 1877 in 43 files | 1175 in 37 files |

   The a11y.spec 283 is: sitemap scan 33, outside-sitemap addresses 32, per-template checks 68, shell on three
   templates 15, contact form states 12, portfolio non-axe checks 5, folded blog checks 78, folded blog-fixture
   checks 40. A difference of a few tests from a count above is acceptable only when the work item's mapping
   explains it; the review phase checks every removed title against the mappings below.
2. **Files gone:** `tests/e2e/blog.a11y.spec.ts`, `tests/e2e/blog-fixture.a11y.spec.ts`,
   `tests/e2e/projects-no-js.spec.ts`, `tests/e2e/projects-reflow.spec.ts`, `tests/e2e/projects-forced-colors.spec.ts`,
   `tests/e2e/projects-motion.spec.ts`. `grep -rn` for each of those six names over `src tests docs .claude scripts
   .github` returns only `.specify/` and `specs/` records (none in live files).
3. **Sitemap-driven scan.** `a11y.spec.ts` holds no hand-written list of sitemap addresses for axe. Its scan reads
   `/sitemap.xml` at run time. Its guard test fails when a `TEMPLATES` row other than `/nope/` is missing from the
   sitemap, when an address in the outside-sitemap list is in the sitemap (a double scan), or when a slice would
   hold more than 12 addresses.
4. **One scan per address, width and theme.** Checked two ways:
   - Mechanically: the scan helper adds a `axe-scan` annotation `"<address> <width> <theme>"` for each page-load
     scan. In `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=a11y --reporter=json` (implement
     phase, W3), the `axe-scan` annotations hold no duplicate, and `/` appears exactly four times (before: `/` is
     loaded for a full-page axe scan 15 times per run, 7 in the template loop, 4 in "home with Now", 4 in "moved post
     templates").
   - By reading: every full-page `new AxeBuilder(...).withTags(TAGS).analyze()` call left in `tests/e2e/` is in the
     scan helper or in one of these state tests: the per-template JavaScript-off test, the menu-open test on the
     three shell templates, the contact form states, the questions panel states and open disclosure, and the
     empty-listing probe. Each of those scans a state a page load does not show.
5. **Every template is still axe-scanned** at both widths and both themes: the 16 sitemap templates through the scan
   (the guard test asserts it at run time) and the not-found template through the outside-sitemap list (`/nope/`).
   Each of the 17 also gets the JavaScript-off scan.
6. **Budget.** `budget.spec.ts` holds exactly 19 tests: 17 "meets LCP, CLS, long-task, JavaScript and total-transfer
   budgets on simulated mobile" and the 2 self-assessment measurements, with `BUDGET` unchanged. The `budget`
   project has `workers: 1` and depends on `fixture-seed`, `e2e` and `a11y`. `ci.yml`'s `e2e` job runs one
   Playwright step, `pnpm run test:e2e`, and no longer `test:e2e:parallel` or `test:budget` (both scripts removed
   from `package.json`). The guards in `config-files.test.ts` and `workflows.test.ts` say so.
7. **CI time** (read from the PR's first full-tier CI run, `gh run view <id> --json jobs`) `[PREVIEW-CHECK]`:
   baseline run 48191135407 had `e2e` job 505 s, Playwright step 378 s, budget step 58 s (436 s of Playwright in
   all), whole run 525 s. The other post-#258 full-tier runs had Playwright steps of 346 to 407 s and budget steps of
   55 to 64 s; run 48200429209 (the merge of #268) had a 437 s Playwright step and was still running at planning time.
   Target: the one Playwright step about 345 s or less (about 90 s saved, the issue's "about a minute and a half"),
   the `e2e` job about 415 s. CI time is noisy: a miss is reported in the PR and `docs/testing.md`, never fixed by
   loosening a check.
8. `pnpm run test:unit` passes (the config guards), `pnpm run lint` and `pnpm run typecheck` pass, and the Playwright
   suite passes in CI.

## Scope

In:

- `tests/e2e/a11y.spec.ts` (rewritten in parts), `tests/e2e/templates.ts` (one new export), `tests/e2e/shell.spec.ts`,
  `tests/e2e/no-js.spec.ts`, `tests/e2e/budget.spec.ts`, `tests/e2e/projects-seeded.spec.ts`; the six files above,
  deleted after their fold.
- `playwright.config.ts` (the `budget` project), `package.json` (two scripts removed), `.github/workflows/ci.yml` (two
  steps become one), `tests/unit/site/config-files.test.ts`, `tests/unit/ci/workflows.test.ts`.
- Comments that name a folded file or a moved test: `src/styles/global.css:335`,
  `tests/component/cms/empty-listings.test.ts:8`, `tests/fixtures/server/empty-listing-probe.astro:2`,
  `tests/e2e/blog-cards-seeded.spec.ts:101`, `tests/e2e/geometry.spec.ts:9-10,39`,
  `tests/e2e/built-in-blocks.spec.ts:8`.
- `docs/testing.md`: counts, the CI job table, the template coverage table, the accessibility notes, measured gate
  time.

Out (each named in the PR body as a follow-up):

- B3: caching the Playwright browser, splitting `e2e` across two runners, path-gated shell-script and setup-check
  tests, a secretlint-only docs tier.
- B4: HTML validation, validation of the served feed, axe best-practice rules, deleting the hand-written heading and
  landmark tests they replace, the "everything optional is empty" fixture entries. The scan here records Content
  Security Policy violations on every address it loads, because it absorbs the "moved post templates" CSP matrix
  (W3); B4's "policy-violation listener on every sitemap address" is therefore already met for the fixture
  sitemap, and B4 can drop that half.
- `geometry.spec.ts` (17 templates x 3 widths) and `fonts.spec.ts` (one test that loops the templates) are left as
  they are: geometry checks each template's own layout at 320, 390 and 1280 px, not the shell, and fonts is one
  test. `theme.spec.ts`, `menu.spec.ts` and the single-page tests of `shell.spec.ts` already run on one page.
- `self-assessment.a11y.spec.ts` and `career-timeline.a11y.spec.ts` stay as files: the issue folds only the two blog
  files, and both scan interaction states with scoped `include` scans that no page-load scan replaces.
- Scanning the live sitemap (F2, the weekly check). This scan reads only the fixture site's sitemap on 4321.

## Principles touched

- **I. Tests and the Release Gate.** No check is weakened to get a change through, and no test layer is removed: the
  `a11y`, `budget` and `e2e` projects all stay in the gate. Repeated checks are reduced to one run each, and every
  removed test is mapped below to the test that keeps its guarantee. Several checks get stronger: axe now covers 56
  sitemap addresses (before: about 40 hand-listed addresses), every sitemap address is checked for status 200, CSP
  violations and load-time transitions (before: 33 rows and 17 templates), and the per-template JavaScript-off test
  gains the no-dead-button and no-sideways-scroll assertions. Test-first applies to the configuration change (W1):
  the guards in `config-files.test.ts` and `workflows.test.ts` are changed first and seen to fail. The new scan
  (W3) is seen to fail on purpose once, with each failing address named in the output. Moving a test is not
  test-first work (no behaviour changes); each move keeps the test's assertions and is checked by running it.
  Each test keeps its layer: a11y checks stay in the `a11y` project and browser journeys in `e2e`; no second layer
  is added.
- **III. First-Party Before Custom.** The budget reuse uses Playwright's own project `dependencies` and project-level
  `workers` (both documented on `TestProject`, Playwright 1.65.1 installed). The sitemap scan uses `test.step`,
  `expect.soft` and annotations. Playwright documents parameterising only from data available when a test file
  loads (a loop over a list, project options, environment variables, a CSV read with `readFileSync`;
  https://playwright.dev/docs/test-parameterize); it has no first-party way to create tests from data fetched at
  run time, and `--list` collects tests with no server running. So the test titles are fixed (a slice number,
  width and theme), and each test fetches the sitemap and loops its share with one `test.step` per address. The
  option considered and rejected: computing the address list at load time from `seed/fixtures.json`, which would
  copy the sitemap's own rules into the test and breaks "Real content in tests" (expected values are never computed
  from the seed). No new dependency.
- **IX. Accessible, Fast and Private.** WCAG 2.2 AA stays enforced through the `a11y` project on every template, both
  widths and both themes, now on every sitemap address. The performance budget stays in the gate with the same 19
  measurements and the same limits, still at one worker and now with no other test running beside it in either CI
  or local `verify` (before, local `verify` ran budget alongside the other projects).
- **"Real content in tests"** (`docs/testing.md`). The scan reads the address list from the running site under test,
  not from the seed, and computes no expected value: every address must have zero violations. The exact sitemap is
  pinned separately by `chrome-seeded.spec.ts` G9 (fixed literals), so a sitemap that silently loses an address
  still fails. The outside-sitemap list and the two per-address exceptions are fixed literals.
- **"Accessibility tests cover templates, not stories."** The scan runs on the fixture site only, whose posts and
  stories are test-owned fixtures that exercise the templates; it never scans real content.

## Design decisions

- **The three representative shell templates** (`SHELL_TEMPLATES` in `tests/e2e/templates.ts`, a filter of
  `TEMPLATES` by name, so the rows stay defined once): `home` (`/`), `writing-post` (`/writing/every-part/`) and
  `project-story` (`/projects/every-part/`). Between them they exercise the three page shells the site draws:
  the EmDash `pages` home layout with the most focus stops and `aria-current` on Home; the post layout with the
  sticky questions sidebar, code copy buttons and extra modules; and the project story with the fixed reading
  progress bar, cross-document view transitions and `aria-current` on Projects. Each puts something different
  next to the header, the skip link and the menu (no extra content, a sticky aside, a fixed bar), which is where a
  shell regression would show. The not-found and error pages are covered for the header and footer menus by
  `chrome-seeded.spec.ts` "GM1 the not-found page draws the seeded header and footer menus in order and label" and
  "GM1 the error page …", which already cover eight kinds of page.
- **Sitemap scan shape.** `test.describe("axe scan of every sitemap address")` holds, for each of the 4 width and
  theme pairs, 8 tests titled `slice <k> of 8 at <width> width in the <theme> theme`, plus one guard test (33 in
  all). Each slice test fetches `/sitemap.xml`, maps every `<loc>` to its path on `FIXTURE_SITE`, sorts the paths,
  takes those whose index modulo 8 is `k`, and for each runs `test.step(address, …)` through one shared
  `scanAddress(page, address, width, theme, expected)` helper. The helper records CSP violations, sets the viewport
  and theme, installs the `transitionrun` recorder, loads the address, and then checks with `expect.soft` and a
  message naming the address: the status (200 for sitemap addresses), the theme class, the `main h1` count (1
  unless the literal `EXPECTED` table says otherwise), no transition in the first 500 ms, zero axe violations
  (`withTags(TAGS)`), and zero CSP violations. Soft assertions let one slice report every failing address, and the
  step title and the message both carry the address. Slice tests set `test.setTimeout(180_000)`. Eight slices keep
  each test near 7 addresses (56 today) and spread across 4 CI workers.
- **The literal `EXPECTED` table** (two rows, carried from today's tests): `/fixture-h1-body/` has 2 `main h1`
  (its body starts with a level-1 heading, rule 32); `/writing/built-in-blocks/` has exactly one `[data-post-body]`.
- **The outside-sitemap list** (`OUTSIDE_SITEMAP`, fixed literals, each scanned by the same helper at the 4 pairs, as
  ordinary parameterised tests titled `<name>: <checks> at <width> width in the <theme> theme`): `not-found`
  `/nope/` (404), `project not-found` `/projects/no-such-project/` (404), `error page` `/500/`, `page draft preview`
  (from `/preview-link/?collection=pages&slug=fixture-draft-page`, 200, notice "This page is a placeholder and will
  change."), `draft preview` (posts, `fixture-draft`, notice "This post is a draft and is not on the live site."),
  `project draft preview` (projects, `draft`, 200, notice "This project is not published yet and will change."),
  `the filtered index` `/projects/?theme=tooling` (200, waits for `project-filter[data-ready]`), `the empty index
  (unknown theme)` `/projects/?theme=nonsense` (200, same wait). 8 x 4 = 32 tests. `/no-such-address/` is dropped: it
  is the same catch-all route and template as `/nope/`.
- **Budget in the same invocation.** The `budget` project gets `workers: 1` and `dependencies: ["fixture-seed",
  "e2e", "a11y"]`, so it starts only after every e2e and a11y test has finished, on the server they used, with no
  other test running. `pnpm run test:e2e` (no `--project` flag) becomes the one CI Playwright step.
  `test:e2e:parallel` and `test:budget` are removed: a budget-only command would now run its dependencies anyway,
  and CI and `verify` both use `test:e2e`. `test:a11y` stays (a guard keeps it). Consequence: when an e2e or a11y
  test fails, the budget tests are reported as not run; the gate is red either way, as it is today when the first
  CI step fails and the budget step is skipped.

## Work items

Order keeps the suite green after each item. Every Playwright run in the implement phase goes through
`bash scripts/run-guarded.sh <seconds> …` and only for the files the item touches (sibling worktrees share 4321;
mass `ECONNREFUSED` means a sibling holds the port, see `CLAUDE.md` memory notes; go to CI if so). The full suite is
the orchestrator's gate, not an item's.

### W1 — Budget: 19 measurements, one Playwright invocation [x]

Files: `tests/unit/site/config-files.test.ts`, `tests/unit/ci/workflows.test.ts`, `playwright.config.ts`,
`package.json`, `.github/workflows/ci.yml`, `tests/e2e/budget.spec.ts`, `tests/e2e/no-js.spec.ts`.

Test: unit over config, test-first. First change the guards and run them to see them fail:

- `config-files.test.ts`: replace "covers every Playwright project exactly once across test:e2e:parallel and
  test:budget" with "runs the budget project alone, at one worker, after e2e and a11y": the `budget` project has
  `workers: 1` and `dependencies` equal to `["fixture-seed", "e2e", "a11y"]` (sorted compare), no other project
  depends on `budget`, and `package.json` has no `test:e2e:parallel` and no `test:budget`. Keep "runs test:e2e with
  no --project filter", "keeps test:a11y", "declares exactly the four Playwright projects" and "seeds the fixture
  server first" unchanged.
- `workflows.test.ts` "runs every verify member exactly once, in the job that owns it": owners `e2e:
  ["pnpm run test:e2e"]`; add that `pnpm run test:e2e:parallel` and `pnpm run test:budget` appear 0 times in
  `ci.yml`. "e2e does not build" stays.

Then: `playwright.config.ts` budget project (`workers: 1`, the three dependencies; rewrite the comment at lines
12-15 about `--workers=1`); `package.json` remove the two scripts; `ci.yml` replace the two steps with one, named
"Run the end-to-end, accessibility and budget projects", `run: pnpm run test:e2e`. `verify` is unchanged (it already
runs `test:e2e`).

`budget.spec.ts`: remove three tests per template and update the header comment (lines 6-7, "Carried forward …").
Layer: budget (unchanged) for the 19 measurements. Coverage mapping:

| Removed (budget.spec.ts, describe `<template> template — page budget`, x17) | Now held by |
|---|---|
| `is readable with JavaScript disabled` | `a11y.spec.ts` `<template> template` › `is readable with JavaScript disabled` until W4, then `is readable with JavaScript off, and has zero axe violations without scripts, at phone width` (same assertion: `main` inner text non-empty with JavaScript off) |
| `asks not to be indexed only when it is the not-found page` | `no-js.spec.ts` per template: the served-HTML test, renamed `<template>: the served HTML has only the inline theme-init script and same-origin bundled module scripts, and a robots meta tag only on the not-found page`, which gains the assertion on the HTML it already fetches (not-found: a robots meta with `noindex`; every other template: no robots meta). Layer: e2e request test, the cheapest that reads the served HTML. Also held for eight addresses by `chrome-seeded.spec.ts` "GI2 with SITE_ENVIRONMENT unset, published pages, … carry no no-index signal" and "GI2 the 404, the 500 and a draft preview carry the meta tag". |
| `has lang="en" on <html>` | `a11y.spec.ts` `<template> template` › `has lang="en" on the root element` until W4, then the combined structure test |

Kept: the 17 `meets LCP, CLS, long-task, JavaScript and total-transfer budgets on simulated mobile` and "the
self-assessment page — page budget" › `meets the budgets at load` and `meets the budgets after scrolling to the
block, answering and showing the results`.

Check: `bash scripts/run-guarded.sh 300 pnpm exec vitest run tests/unit/site/config-files.test.ts
tests/unit/ci/workflows.test.ts` green after the change; `playwright test --list` shows budget 19 and the `budget`
project listed after its dependencies; run `no-js.spec.ts` under the guard.

### W2 — Fold the four small project files into projects-seeded.spec.ts [x]

Files: `tests/e2e/projects-seeded.spec.ts`; delete `tests/e2e/projects-no-js.spec.ts`,
`tests/e2e/projects-reflow.spec.ts`, `tests/e2e/projects-forced-colors.spec.ts`, `tests/e2e/projects-motion.spec.ts`.

Test: moved tests, no behaviour change; layer e2e (unchanged, all four were in `e2e`). Each file becomes one
top-level `test.describe` at the end of `projects-seeded.spec.ts`, holding that file's own file-level `test.use`
(`projects-reflow`: viewport 320 x 800; `projects-forced-colors`: `forcedColors: "active"`, `reducedMotion:
"no-preference"`, viewport 1280 x 800), its constants and helpers (rename where they clash with the parent's, for
example the parent's `THEMES` and `PUBLISHED`; the no-JS file's `PUBLISHED = 6` is the length of the parent's
`PUBLISHED` list, so use `PUBLISHED.length`), and its header comment as the describe's comment. Import
`expectThemeClass`, `setTheme`, `cspViolations`, `recordCspViolations` once (the parent already imports them).
All 27 test titles move unchanged:

| Old file | New describe in projects-seeded.spec.ts | Tests (titles unchanged) |
|---|---|---|
| `projects-no-js.spec.ts` (5) | `projects without JavaScript (PS8, PB)` | "without JavaScript" › `the story reads fully: four parts, alt text, both comparisons, all links and the invitation`, `the story has no script beyond the shell's`, `the index lists every project and shows no controls, status or empty message`, `a project row opens its story`; "with the island script blocked" › `the controls stay hidden and every project stays listed` |
| `projects-reflow.spec.ts` (4) | `projects reflow at 320 px (FR-012, WCAG 1.4.10)` | `every-part does not scroll sideways, and each table scrolls inside its own region with the keyboard`, `every-part's pictures and diagram fit the column`, `retired-named's long retired note wraps inside the viewport`, `the Projects page does not scroll sideways` |
| `projects-forced-colors.spec.ts` (7) | `projects in forced colours (FR-024, PB3)` | `the comparison table keeps visible borders`, `every answer is in words, so no answer depends on its tint`, `PB3 the chosen option stays bold, heavier than its neighbours, without any colour`, `the status pill keeps a border`, `the progress bar is drawn in a system colour as the page scrolls`, `keyboard focus is outlined`, `the index keeps row borders` |
| `projects-motion.spec.ts` (11) | `projects motion (FR-010, PS8)` | "with motion allowed" › 3, "progress bar contrast (FR-083, WCAG 1.4.11)" › 2, "with reduced motion" › 4, "switching modes on an open story" › 2, titles as today |

Nothing is removed. Check: `playwright test --list tests/e2e/projects-seeded.spec.ts` shows 82 (55 + 27); run
`projects-seeded.spec.ts` under the guard; `config-files.test.ts` (every spec in one project) green.

### W3 — One axe scan per address, driven from the sitemap [x]

Files: `tests/e2e/a11y.spec.ts`.

Test: new-first for the scan, then removals. Layer: a11y (axe needs a browser and the running site; the scan
replaces existing a11y tests and adds none in another layer).

1. Add the scan, the outside-sitemap tests, the guard test and the `EXPECTED` table as described under "Design
   decisions", with the `scanAddress` helper (the old `expectNoAxeViolations` and the "runs no CSS transitions"
   recorder move into it). The guard test, `the sitemap lists every template but the not-found page, and no
   outside-sitemap address`, fetches `/sitemap.xml` and asserts: at least one address; every `TEMPLATES` path but
   `/nope/` is in it; no string address of `OUTSIDE_SITEMAP` is in it; `Math.ceil(count / 8) <= 12`.
2. See it fail once: run the slice tests with a temporary `page.addInitScript` in the helper that appends an `<img>`
   with no `alt` to `main`. The output must name each failing address (step title and soft-assertion message).
   Remove the temporary script; run again green. Run the a11y project with `--reporter=json` once and check the
   `axe-scan` annotations (Acceptance 4).
3. Remove what the scan now holds. Coverage mapping (all in `a11y.spec.ts`):

| Removed | Now held by |
|---|---|
| `<template> template` › `has zero axe violations at <phone/desktop> width in the <dark/light> theme` (17 x 4 = 68) | Sitemap scan, the slice holding the template's path (16 templates; the guard test proves each is in the sitemap). `not-found`: `not-found: …` in the outside-sitemap tests. The `expectThemeClass` check is in the helper. |
| `<template> template` › `runs no CSS transitions while loading at <width> width in the <theme> theme` (17 x 4 = 68) | The same scan step for that address, width and theme: the recorder and the 500 ms wait are in `scanAddress`, asserted with `expect.soft` naming the address. Now on every sitemap and outside-sitemap address. |
| "built-in-blocks fixture page" › `has zero axe violations at <width> width in the <theme> theme` (4) | Sitemap scan, `/built-in-blocks/` (in the G9 list). |
| "seeded post page" › `has zero axe violations and no CSP violations at <width> width in the <theme> theme` (4) | Sitemap scan, `/writing/built-in-blocks/`: status 200, axe, CSP, theme class, and `[data-post-body]` count 1 from `EXPECTED`. |
| "moved post templates on the seeded server" › `<name>: no CSP violations[ and zero axe violations] at <width> width in the <theme> theme` (33 x 4 = 132) | Rows `post page`, `post page without a feature image`, `writing landing`, `all posts`, `topic page`, `series page`, `built-in blocks post`, `home`, `home with body text`, `About`, `About with an empty second part`, `default page`, `nested page`, `contact page`, `second contact page`, `contact page without a note`, `rich page (every body block)`, `page with a picture without alt text`, `page whose body starts with a level-1 heading` (h1 2 via `EXPECTED`), `Projects page`, the six `project story <slug>` rows and `self-assessment page`: the sitemap scan of that address (CSP, axe, status 200, `main h1` count, theme). Rows `page draft preview`, `draft preview`, `project draft preview` (with their notices), `project not-found` (404) and `error page`: the outside-sitemap tests of the same name. Row `not-found` (`/no-such-address/`): outside-sitemap `not-found` (`/nope/`, same route and template). |
| "home with Now and four reading paths on the seeded server" › `has zero axe violations and no CSP violation at <width> width in the <theme> theme` (4) | Axe and CSP: sitemap scan of `/`. The four reading paths: `home-about-seeded.spec.ts` "HS1 Start here shows four paths ordered by position then title, and cuts the fifth". The open-to link to `/contact/`: "HN2 the open-to line is the sentence, a space, a link to /contact/ with the label and a full stop". |
| "portfolio states" › `has zero axe violations on <state> at <width> width in the <theme> theme` for the six stories and `the full fixture index` (7 x 4 = 28) | Sitemap scan of `/projects/<slug>/` and `/projects/` (status 200 kept). |
| "portfolio states" › the same title for `the filtered index` and `the empty index (unknown theme)` (2 x 4 = 8) | Outside-sitemap tests `the filtered index` and `the empty index (unknown theme)` (status 200, `project-filter[data-ready]` wait, axe). |

Kept unchanged in this item: the rest of the template loop (W4 changes it), "contact form states" (12), "portfolio
states" › `every-part story survives 400% zoom (320 px) with text spacing: …`, `the retired fixture story reflows at
320 CSS px and at 200% zoom (FR-013)`, `Tab reaches the comparison region on the every-part story`, `focus is never
hidden under sticky or fixed content on /projects/every-part/` and `… on /projects/`.

Count after W3: a11y.spec 554 - 68 - 68 - 4 - 4 - 132 - 4 - 36 + 33 + 32 = 303.

### W4 — Per-template checks merged, shell checks on three templates (a11y.spec.ts) [x]

Files: `tests/e2e/templates.ts` (add `SHELL_TEMPLATES`, with a comment giving the reason for the three),
`tests/e2e/a11y.spec.ts`.

Test: moved and merged tests; layer a11y (unchanged). The `<template> template` describe keeps four tests per
template, and a new describe `shell on three representative templates` loops `SHELL_TEMPLATES`. Merging puts the
assertions of several tests into one with `expect.soft` and messages; no assertion is dropped. Coverage mapping:

| Removed (`<template> template` › …, x17) | Now held by |
|---|---|
| `has exactly one main landmark`, `has exactly one h1 and no skipped heading levels`, `has a non-empty title`, `has lang="en" on the root element` | One test per template: `has one main landmark, one h1 with no skipped heading levels, a non-empty title and lang="en"` (all four assertions, soft). |
| `has zero axe violations with JavaScript disabled at phone width`, `is readable with JavaScript disabled` | One test per template: `is readable with JavaScript off, and has zero axe violations without scripts, at phone width`. Its JavaScript-off context asserts: menu button hidden, `#primary-nav-list` visible, `main` inner text non-empty, `main h1` visible, banner visible, one `contentinfo`, `html` has `dark` and not `js`, no `button:visible:enabled`, and no sideways scroll (these four last carried from `no-js.spec.ts`, see W5). Then the script-stripped render is checked identical and scanned by axe, as today. |
| `has zero axe violations with the mobile menu open at phone width in the <theme> theme` (x2) | `shell on three representative templates` › `<template>: has zero axe violations with the mobile menu open at phone width in the <theme> theme` (3 x 2). The other templates draw the same header component with the same menu: `chrome-seeded.spec.ts` GM1 checks the menus on eight kinds of page. |
| `makes the skip link the first Tab stop, with an accessible name and a visible focus style` | `shell on three …` › `<template>: makes the skip link …` (3), and `shell.spec.ts` "skip link" › `is the first Tab stop, visible on focus and hidden again on blur` and `moves focus to <main> so the next Tab goes past the header`. |
| `keeps focus outlines and controls visible in forced-colours mode` | `shell on three …` › `<template>: keeps focus outlines …` (3). Template content in forced colours: the folded blog test `keeps a visible border or outline on pills, marks, notices and code and card edges in forced colours` (writing templates) and the projects forced-colours describe (W2). |
| `turns off transitions, animations and smooth scrolling with reduced motion` | `shell on three …` › `<template>: turns off transitions …` (3). Template content: the folded blog test `runs no transition or animation with reduced motion` (every element, writing templates), `projects motion` › "with reduced motion" (project pages), and the load-time transition check in every scan (W3). |

Kept per template, unchanged: `reflows without horizontal scroll at 200% zoom` and `survives WCAG 1.4.12 text
spacing at 320 px without horizontal scroll or clipped navigation`. Per template after: 4 x 17 = 68; shell: 5 x 3 = 15.
Count after W4: after W3 the loop holds 13 tests per template (main, h1, title, lang, zoom, JavaScript-off readable,
skip link, forced colours, reduced motion, text spacing, JavaScript-off axe, menu-open x2), 13 x 17 = 221; after W4,
68 + 15 = 83. a11y.spec 303 - 221 + 83 = 165.

### W5 — Shell specs on three templates (no-js.spec.ts, shell.spec.ts) [x]

Files: `tests/e2e/no-js.spec.ts`, `tests/e2e/shell.spec.ts`.

Test: removals and narrowed loops; layer e2e (unchanged). Depends on W4 (the per-template JavaScript-off test must
hold the carried assertions first). Coverage mapping:

| Removed | Now held by |
|---|---|
| `no-js.spec.ts` `<template> at <width> width without JavaScript` › `shows the navigation as a plain wrapping list inside the Main landmark` (x17 x2) | Same test on `SHELL_TEMPLATES` at both widths (6). Per template: nav list visible and no sideways scroll at phone width in the a11y JavaScript-off test (W4). |
| … › `shows no menu button and no theme switch` (x17 x2) | Same test on `SHELL_TEMPLATES` (6). Per template: menu button hidden and no `button:visible:enabled` in the a11y JavaScript-off test (W4); the theme switch is part of the shared footer, checked on the three. |
| … › `reaches every navigation link with Tab in order` (x17 x2) | Same test on `SHELL_TEMPLATES` (6). |
| … › `activates a navigation link with Enter` (x17 x2) | Same test on `SHELL_TEMPLATES` (6). |
| … › `is dark, with the header, main content and footer readable` (x17 x2) | Same test on `SHELL_TEMPLATES` at both widths (6), and per template at phone width in the a11y JavaScript-off test (W4: dark, not `js`, banner, `main h1`, one `contentinfo`). |
| `shell.spec.ts` "header on every template" › `<template>: shows the site name and the six links in order` (x17) | Same test on `SHELL_TEMPLATES` (3), and `chrome-seeded.spec.ts` "menus on every page (GM1 to GM3)" › `GM1 <kind> draws the seeded header and footer menus in order and label` for eight kinds (a page, home, a post, a listing, a project story, the assessment page, the not-found page, the error page). The `reference` cross-template equality stays within the three. |
| `shell.spec.ts` "footer on every template" › `<template>: shows the footer links, social links and copyright with the build year` (x17) | Same test on `SHELL_TEMPLATES` (3), and GM1 (footer menu labels and order on eight kinds). |
| `shell.spec.ts` "footer on every template" › `<template>: Tab goes from main content through the footer in visual order, Shift+Tab walks back, with no trap` (x17) | Same test on `SHELL_TEMPLATES` (3), and `Tab from the skip link reaches the end of the page without getting stuck` (on `/`, unchanged). |

Kept: the per-template served-HTML test (17, with W1's robots assertion), "a seeded post without JavaScript" (4),
and every single-page test in `shell.spec.ts`. Rename the describes "header on every template" and "footer on every
template" to "header on the representative templates" and "footer on the representative templates", and update
the file header comments of both specs. Drop the now-unused `NOT_FOUND_PENDING` `test.fixme` calls only where the
loop over `SHELL_TEMPLATES` makes them dead (all three rows are `built: true`); keep the export if any other file
still uses it. Counts: no-js 30 + 17 + 4 = 51; shell 3 + 1 + 2 + 4 + 2 + 2 + 6 + 1 + 2 = 23.

### W6 — Fold blog.a11y.spec.ts into a11y.spec.ts [x]

Files: `tests/e2e/a11y.spec.ts`; delete `tests/e2e/blog.a11y.spec.ts`.

Test: moved tests; layer a11y (unchanged). Move the file's content into a describe `blog templates (FR-019,
FR-047 to FR-054)` with its helpers (`noSidewaysScroll`, `copyButtonsReady`, `SUFFIX`, `blogTemplates`). The eight
per-template tests no longer repeat per theme: their assertions read heading levels, the title, landmarks, focus
order and outline presence, target sizes, durations, border and outline presence, clipping and alt text, none of
which the theme changes (the theme only swaps colours; `grep -rn "dark:border-0\|dark:border-none\|dark:outline-none\|dark:ring-0\|dark:border-transparent" src` is empty, so no theme removes a border or outline). Colour and
contrast per theme stay with axe in the sitemap scan and with F9. Coverage mapping:

| Removed | Now held by |
|---|---|
| `<template> template (blog checks)` › `dark theme` and `light theme` › each of `has one h1, no skipped heading levels, and the document title of FR-048`, `has the skip link, one banner, one main and one footer landmark`, `tabs through every control in DOM and visual order, each with the site's focus indicator`, `gives pills, share and copy buttons, pagination and the feed link a 24 by 24 px target`, `runs no transition or animation with reduced motion`, `keeps a visible border or outline on pills, marks, notices and code and card edges in forced colours`, `reflows at 320 px with WCAG 1.4.12 text spacing, without clipping or truncating the title card`, `exposes alt text and keeps the layout intact when every image request fails` (7 templates x 2 themes x 8 = 112) | The same eight titles once per writing template, without the theme describe, in `a11y.spec.ts` `blog templates` › `<template> template (blog checks)` (7 x 8 = 56). The forced-colours and reduced-motion tests run in the default (dark, no stored choice) theme. |
| `<path> shows a series marker with readable text in the <theme> theme` (3 paths x 2 themes) | `<path> shows a series marker with readable text` once per path (3); marker contrast per theme is axe's, in the sitemap scan of `/writing/`, `/writing/all/` and `/writing/every-part/`. |

Moved unchanged (titles kept): `the blog templates are listed in tests/e2e/templates.ts`, `F9: author and share links
keep readable contrast on hover in the <theme> theme` (2, per theme because it is a contrast check),
`loads only the site's own scripts, plus the copy module on a post page (FR-054)` (7), `<path> reflows with no
horizontal scroll at 320px` and `… at 200% zoom` (8), `the writing landing lead keeps heading levels in order and has
no axe violations` (1). Count: 56 + 1 + 2 + 7 + 3 + 8 + 1 = 78; a11y.spec 165 + 78 = 243.

### W7 — Fold blog-fixture.a11y.spec.ts into a11y.spec.ts [x]

Files: `tests/e2e/a11y.spec.ts`; delete `tests/e2e/blog-fixture.a11y.spec.ts`.

Test: moved tests and removed duplicates; layer a11y (unchanged). Move into a describe `blog states the default
views do not show` with the file's header comment, `TARGETS`, `QUESTION_STATES`, `EMPTY_TARGETS`, `PROBE`,
`expectEmptyListing` and the `stubQuestionsApi` import. Coverage mapping:

| Removed (per target: `all posts page 2 (fixture site)`, `page 2 of a topic (fixture site)`, `free-form topic page (fixture site)`) | Now held by |
|---|---|
| `has zero axe violations at <width> width in the <theme> theme` (3 x 4) | Sitemap scan of `/writing/all/2/`, `/writing/topics/agentic-ai/2/` and `/writing/topics/cloud-cost/` (all three in the G9 list). |
| `has zero axe violations with the mobile menu open in the <theme> theme` (3 x 2) | `shell on three representative templates` › menu-open (W4); the listing pages draw the same header. |
| `has zero axe violations without scripts at phone width` (3) | The per-template JavaScript-off test (W4) on `writing-all` and `writing-topic`, the same templates on page 1. |

Moved unchanged (titles kept): per target `has one h1, no skipped heading levels, the landmarks and the title of
FR-048` and `does not scroll sideways at 320 px` (6); "questions panel states" (12); "questions disclosure, open" (2
axe tests and `grows the bar with text spacing applied without clipping the button`, 3); every empty-listing probe
describe (`<target> (probe page)`: 12 axe, 4 menu-open, 3 without scripts, 19), kept whole because the probe's states
are not in the sitemap and the empty-menu variant has no menu to open. Count: 6 + 12 + 3 + 19 = 40; a11y.spec
243 + 40 = 283.

### W8 — Comments that name folded files or moved tests [x]

Files: `src/styles/global.css:335` (the test is now the load-time transition check of the axe scan in
`tests/e2e/a11y.spec.ts`), `tests/component/cms/empty-listings.test.ts:8` and
`tests/fixtures/server/empty-listing-probe.astro:2` (now `tests/e2e/a11y.spec.ts`, "blog states the default views do
not show"), `tests/e2e/blog-cards-seeded.spec.ts:101` (same), `tests/e2e/geometry.spec.ts:9-10` (no-JS sideways
scroll is now in the a11y JavaScript-off test per template and `no-js.spec.ts` on the three shell templates) and
`:39` (`projects-motion.spec.ts` is now the projects motion describe in `projects-seeded.spec.ts`),
`tests/e2e/built-in-blocks.spec.ts:8` (the axe scan of the sitemap in `a11y.spec.ts`), and the header comments of
`a11y.spec.ts` (lines 1-11: what the file now holds) and `templates.ts` (lines 4-11). Run `grep -rn
'blog\.a11y\|blog-fixture\.a11y\|projects-no-js\|projects-reflow\|projects-forced-colors\|projects-motion\|test:e2e:parallel\|test:budget'
src tests docs .claude scripts .github playwright.config.ts package.json CLAUDE.md` and fix every hit outside
`.specify/` and `specs/`. `.claude/skills/tweak/SKILL.md:47` names `templates.ts`, which stays, so it is unchanged.

Test: no behaviour: n/a (comments only). `pnpm run lint` and `pnpm run typecheck` pass. A `.astro` and a `.css`
comment change takes the full tier, which the PR takes anyway.

### W9 — docs/testing.md [x]

Files: `docs/testing.md`. Keep every heading (docs-structure tests read them).

- Layers table (lines 19-21): e2e 831, accessibility 324 with "WCAG 2.2 AA on every sitemap address and every
  template, both widths, both themes", budget 19 and its command `pnpm run test:e2e` (the `budget` project).
- Lines 24-28: 1175 tests in 37 files; `test:e2e` runs all four projects, `budget` last at one worker after `e2e` and
  `a11y` (project dependencies); `test:e2e:parallel` and `test:budget` are gone; `test:a11y` runs the a11y project.
- CI jobs table (line 128) and the note at lines 135-136: `e2e` runs `pnpm run test:e2e` and the preview crawl;
  Playwright runs 4 workers and the budget project one, after the others, in the same run, on the same server.
- Accessibility notes (lines 235-239): the questions states are scanned in `a11y.spec.ts` ("blog states the default
  views do not show"). Add a short paragraph under "Where a test goes": the axe scan reads the fixture sitemap, so a
  new page is scanned without a list edit; an address outside the sitemap (a not-found, an error page, a preview, a
  query-string state) goes in `OUTSIDE_SITEMAP`; shell behaviour goes on `SHELL_TEMPLATES`, not on every template.
- "Where each template is covered" (lines 248 and 253): header, footer and menu: `shell.spec.ts`, `menu.spec.ts`,
  `theme.spec.ts`, `no-js.spec.ts` on the three shell templates, `chrome-seeded.spec.ts` GM1 on eight kinds, geometry,
  and axe; projects: `projects-seeded.spec.ts` and `projects-preview-seeded.spec.ts`.
- "Measured gate time": replace the table (per its own method). Before: run 48191135407 (`e2e` 505 s, Playwright
  378 s, budget 58 s, whole run 525 s; 1877 Playwright tests). After: the PR's first full-tier CI run, `e2e` job,
  the one Playwright step, whole run, and 1175 tests `[PREVIEW-CHECK]` (readable only once that run finishes; the
  orchestrator fills the figures and leaves the item unticked until then). A local `verify` figure goes in only if
  Don approves a full local gate run; otherwise the local rows say "not re-measured in #261".

Test: no behaviour: n/a (docs). `bash scripts/run-guarded.sh 600 pnpm exec vitest run tests/unit/site` covers the
docs-structure tests.

## Risks

- **New addresses may fail axe, CSP or the transition check.** About 20 sitemap addresses were never scanned before
  (the 13 generated posts, `fixture-no-alt`, `fixture-both-series`, `long-title`, `/fixture-missing-picture/`, four
  topic pages, page 2 listings at both themes). A failure there is a real defect in a template, not a test problem:
  the implementer stops, reports the address and violation, and the orchestrator raises it as a bug for `/squash`.
  No address is excluded and no rule turned off to get through (Principle I). The `main h1` count may differ on a
  page whose body has its own `h1`; that is recorded as a literal row in `EXPECTED` only when the page's seed entry
  is built that way on purpose (like `/fixture-h1-body/`), never to hide a template fault.
- **Long tests.** A slice test does about 7 page loads and axe runs (about 15-25 s in CI). The 180 s timeout and the
  guard's 12-address limit keep it bounded; growth in the fixture sitemap past 96 addresses fails the guard with a
  message to raise the slice count.
- **Budget timing on a warmed server.** The budget now measures after six minutes of other tests on the same
  `wrangler dev` process, where before it ran on a fresh one. That can only make network and render faster or the
  same; LCP is measured under CPU throttling with the browser cache off, so the limits mean the same. If a
  measurement gets worse, it is investigated, not loosened.
- **Budget reported as not run** when an e2e or a11y test fails (project dependency). The gate is red in that case
  anyway, as today when the first CI step fails.
- **Local `verify` gets slower by about the budget's run time** (budget no longer runs beside the other projects).
  It gets faster overall from the removed tests.
- **Parallel worktrees.** Implement-phase runs share ports 4321 and 4322 with sibling worktrees; mass
  `ECONNREFUSED` is that, and the item then relies on CI.
- **Merge order with other phase B and C work.** `docs/testing.md`, `config-files.test.ts` and `workflows.test.ts` are
  edited by B3 and C3 as well. This PR touches only the lines named here; a later PR rebases on it.
