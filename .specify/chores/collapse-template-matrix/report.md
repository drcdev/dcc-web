# Review: collapse-template-matrix (issue #261)

Written by the review subagent and committed by the orchestrator, because the subagent could not
write files.

## Method

- Reviewed `git diff origin/main...HEAD` (47624872..5c72bdbe) against `plan.md`, reading every
  deleted file with `git show origin/main:` and comparing it with its destination.
- Test totals come from `bash scripts/run-guarded.sh 120 pnpm exec playwright test --list`
  (`RUN_EXIT=0`).
- The old test set was rebuilt from the old files. Old `a11y.spec.ts` 554 = 17×21 per-template +
  12 contact + 4 built-in-blocks page + 4 seeded post + 132 moved-template + 4 home-with-Now +
  41 portfolio, which matches the plan's count.
- Moved code was diffed against the originals, ignoring indentation:
  - **Blog per-template bodies:** two `setTheme` calls dropped with the theme describe; nothing
    else changed.
  - **Questions, disclosure and probe describes:** identical.
  - **Four project files:** identical except `PUBLISHED` (6) became `PUBLISHED.length` (the
    parent's six-slug list), plus the wrapper describes.
- `config-files.test.ts` and `workflows.test.ts` pass under the guard (79 tests, `RUN_EXIT=0`).
  ESLint is clean on every changed test and config file.
- Not run: the Playwright suite, the build and `verify`. Acceptance 4's mechanical `axe-scan`
  annotation check was the implement phase's and was not re-verified.

## Measurement

| Project | Before | After | Target |
|---|---|---|---|
| a11y | 793 | 324 (a11y.spec 283, self-assessment 25, career-timeline 16) | 324 |
| e2e | 1013 | 831 | 831 |
| budget | 70 | 19 | 19 |
| fixture-seed | 1 | 1 | 1 |
| Total | 1877 / 43 files | 1175 / 37 files | 1175 / 37 |

The `a11y.spec.ts` 283 breaks down as: sitemap 33, outside-sitemap 32, per-template 68, shell 15,
contact 12, portfolio 5, blog 78, blog states 40.

CI time after-figure: `[PREVIEW-CHECK]` on the pull request's first full-tier CI run, against run
48191135407 (e2e job 505 s, Playwright step 378 s plus budget step 58 s, whole run 525 s).

## Coverage mapping: verified

- **`scanAddress` (a11y.spec.ts:83-122).** For each address, width and theme it checks CSP
  violations (recorded before load), the theme class, status (200 for sitemap addresses, a literal
  for outside ones), the `main h1` count (1, or the `EXPECTED` value), a `[data-post-body]` count
  of 1 for `/writing/built-in-blocks/`, notices on previews and the `project-filter[data-ready]`
  wait on the filtered index, no transition within 500 ms, and axe with unchanged `TAGS`. That
  covers everything the removed scans checked. Every old hand-listed address is either in G9's
  pinned 56 or in `OUTSIDE_SITEMAP`. `/no-such-address/` and `/nope/` are the same catch-all
  route. Home's four reading paths and open-to link are asserted in `home-about-seeded.spec.ts`
  HS1 and HN2.
- **Zero-address slices.** A failed sitemap fetch fails hard. The guard requires at least one
  address and the 16 non-not-found `TEMPLATES` paths in the sitemap, so none of the 8 slices can
  be empty while the guard passes. G9 pins the exact sitemap. `index % 8` over a sorted,
  de-duplicated list puts each address in exactly one slice. Reusing one page per slice stacks
  init scripts, so a CSP violation can be counted more than once, but never fewer times.
- **Interaction and stub states are kept unchanged:** contact states (12), questions states (12),
  the open disclosure, and the empty-listing probe (12 axe, 4 menu-open, 3 without scripts).
  Previews and the filtered or empty index moved to `OUTSIDE_SITEMAP` with the same waits.
- **Reductions the plan owns, with a reason:**
  - Menu-open axe: 17 templates plus 3 page-2 listings, each in 2 themes, down to the 3
    `SHELL_TEMPLATES` in 2 themes. There is one header in `BaseLayout`, and GM1 covers menus on
    eight kinds of page.
  - Page-2 listing JavaScript-off axe: now the per-template JavaScript-off scan on `writing-all`
    and `writing-topic`.
  - Forced-colours and reduced-motion checks: on 3 templates. Every element they target is shell;
    `<main>` is the single element at `BaseLayout.astro:46`.
- **Blog theme drop.** In `src`, every `dark:` border or outline rule changes only colour. The
  sitemap scan holds contrast in both themes for all writing addresses and for the series-marker
  pages. The old marker test never checked contrast. F9 still runs per theme.
- **Merged tests.** The structure test (a11y.spec.ts:222-236) keeps all four old assertions. The
  JavaScript-off test (238-276) keeps the old readable and no-JS axe checks and adds the no-js
  assertions.
- **Each of the 17 templates keeps one JavaScript-off read.**
- **Budget.** 19 tests; `BUDGET` and the measurement assertions are unchanged. The three removed
  checks are held for all 17 templates: `main` text with JavaScript off (the a11y JavaScript-off
  test), robots meta (the served-HTML test in no-js.spec.ts) and `lang="en"` (the a11y structure
  test).
- **Not-found page.** Scanned four ways and keeps every per-template test. The fixture-only pages
  are sitemap addresses, and the probe is kept whole.
- **No loosening.** `TAGS` is identical in all three a11y files. There is no `disableRules`,
  `exclude`, `skip` or new `fixme`. The `fixme` calls were removed only on `SHELL_TEMPLATES`
  loops, whose rows are all built. The 180 s timeout applies only to the new slice tests.
- **Config and CI.** `budget` has `workers: 1` and depends on `fixture-seed`, `e2e` and `a11y`;
  nothing depends on `budget`. CI runs one step, `pnpm run test:e2e`, and `verify` was already
  `test:e2e`. If e2e or a11y fails, budget does not run and the run is red. A green run always
  includes budget. The guards pin the new shape and that the retired scripts are gone.
  `scripts/ci/*`, `setup/github-ruleset.json`, `src/` and `.claude/` are untouched.

## Findings: CRITICAL 0, HIGH 1, LOW 6

**H1. W8 not done as planned.** Four comment sites the plan names were not updated. These are
comments only; no test or behaviour changes.

- `src/styles/global.css:335-336` still cites a removed test title,
  `tests/e2e/a11y.spec.ts "runs no CSS transitions while loading"`. That check is now the
  load-time transition check in `scanAddress`.
- `tests/e2e/geometry.spec.ts:9-10` says "no-js.spec.ts keeps the check with JavaScript off". It
  is now on 3 templates only; per template it lives in the a11y JavaScript-off test.
- `tests/e2e/built-in-blocks.spec.ts:8` is unchanged. W8 asked it to name "the axe scan of the
  sitemap in a11y.spec.ts".
- `tests/e2e/a11y.spec.ts:1-6` (the header) still says axe runs against each page template with
  the menu open, with JavaScript off, and with forced colours and reduced motion. Line 12 only
  partly corrects it.

**LOW**

- L1. `docs/testing.md:267` says "projects-seeded.spec.ts (83 tests)"; the list shows 82.
- L2. `docs/testing.md:27-28` says a single-project `--project` listing "reads one high". That is
  wrong for `--project=budget`, which now pulls in all of e2e and a11y.
- L3. `docs/testing.md:262` says `menu.spec.ts` and `theme.spec.ts` run "on the three shell
  templates". Each runs on one page.
- L4. `a11y.spec.ts:943-944` says "axe … runs in a11y.spec.ts" inside a11y.spec.ts itself.
  `a11y.spec.ts:993` names "the former blog-fixture.a11y.spec.ts", so the Acceptance 2 grep is not
  strictly empty outside `.specify/` and `specs/`. Both are harmless history.
- L5. `no-js.spec.ts:107` matches robots meta with a double-quoted `name="robots"` regex only. A
  tag written with other quoting would pass the "no robots meta" check on 16 templates without
  being seen. A quote-agnostic pattern would fix it.
- L6. The merged JavaScript-off readability check now runs at phone width only; the old ones ran
  at the default desktop viewport. Desktop JavaScript-off reading remains in no-js.spec.ts on the
  3 shell templates. The plan names phone width.

## Follow-ups for the PR body

- `[PREVIEW-CHECK]`: after-figures from the first full-tier CI run (e2e job, the one Playwright
  step, whole run) go into `docs/testing.md` "Measured gate time". The target is a Playwright step
  of about 345 s or less.
- Out of scope, as planned: B3 (browser cache, splitting e2e, path-gated tests, secretlint-only
  docs tier); B4 (HTML and feed validation, axe best-practice rules; its CSP listener on every
  sitemap address is now met for the fixture sitemap); `geometry.spec.ts` and `fonts.spec.ts` stay
  as they are; the live-sitemap scan (F2).
- Watch the budget measurements on the warmed server in the first CI runs. If one gets worse,
  investigate it; never loosen it.

## Round 2 (after fix commit dc82ae60)

A second fresh review read the fix commit in full. H1 and L1 to L5 are closed: each of the four
comments now points at code that does what it says, `docs/testing.md` gives 82 tests for
`projects-seeded.spec.ts`, the `--project=budget` listing note and the menu and theme row are
true, and the robots pattern in `no-js.spec.ts` matches the double-quoted form the site emits as
well as single-quoted and unquoted forms. The fix commit changed comments, docs and that one
pattern; no test was added, removed, renamed or moved. The whole-suite list is still 1175 tests
in 37 files.

Open after round 2: CRITICAL 0, HIGH 0, LOW 1 (L6, the JavaScript-off readability check at phone
width only, as the plan names).

## Local gate

`pnpm run verify` under the guard, 8 December 2026: `RUN_EXIT=0`. Unit and component 2852 passed
in 187 files, worker 247 passed in 17 files, Playwright 1175 passed in 3.1 min, peak memory
5840 MB.
