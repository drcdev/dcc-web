# Chore plan: test-suite-consolidation (issue #225)

Branch `chore/test-suite-consolidation`. Slice 12 of `docs/emdash-roadmap.md` ("Slice 12: test suite
consolidation", "Test simplification"). The PR says `Closes #225`.

## Goal

Finish the test deletions the content slices started, now that no content is held in files
([issue #225](https://github.com/drcdev/dcc-web/issues/225)). Delete the migration CLI and round scripts with
their tests and fixtures, the absence guards the content slices left behind, and the migration-only address
helpers. Take the CI gate from four tiers to three (skip-safe, docs, full) by removing the empty content-only
tier. Fold the `sections` and `e2e` Playwright projects into one. Thin the `build` Vitest project to what only a
real build shows (see the decision below). Regenerate every visual baseline once on both platforms, re-measure
the gate and rewrite `docs/testing.md` around the layer table, the placement rule and one current measurement.
No user-visible behaviour changes, and no check that still guards something real is weakened.

## Acceptance

Mechanical:

1. These paths no longer exist: `scripts/migrate-content/`, `scripts/operations/migrate-{posts,pages,projects,home-about}.sh`,
   `scripts/operations/lib/migrate-round.sh`, `scripts/operations/{page-model,project-model}.ts`,
   `tests/unit/migrate-content/`, `tests/fixtures/migrate-content/`,
   `tests/unit/scripts/{migrate-posts-round,migrate-pages-round,migrate-projects-round,migrate-home-about-round,page-model,project-model}.test.ts`,
   `tests/unit/site/{file-content-removed,file-based-pages-removed,file-based-projects-removed,no-post-files}.test.ts`,
   `tests/unit/ci/content-tier.test.ts`, `src/lib/content/errors.ts`, `tests/unit/content/errors.test.ts`.
   Check: `git ls-files` lists none of them.
2. `git grep -n "content-only" -- . ':!specs' ':!.specify' ':!docs/emdash-roadmap.md'` finds nothing outside the
   dated history of the roadmap (the roadmap's own slice-11 status may keep its past-tense sentence).
   `package.json` has no `test:build:content`.
3. `git grep -nE "migrate-content|migrate-(posts|pages|projects|home-about)\.sh|migrate-round|(page|project)-model\.ts" -- . ':!specs' ':!.specify' ':!docs/emdash-roadmap.md'`
   finds nothing.
4. `playwright.config.ts` declares exactly five projects: `fixture-seed`, `a11y`, `budget`, `visual`, `e2e`
   (no `sections`, no `FIXTURE_SITE_SPECS`). `pnpm exec playwright test --list` reports the same total test count
   before W8 and after it (record both numbers in the item; `--list` collects tests without running them or
   starting the web server).
5. The `build` Vitest project (option A of the decision) holds one test file and runs one Astro build. Count
   check: `grep -c "buildSite(" tests/build/*.test.ts` totals 1.
6. `tests/e2e/visual.spec.ts-snapshots/` holds 82 `*-darwin.png` and 82 `*-linux.png` files after W10, every one
   rewritten in W10 (see W10 for the drift rule).
7. Every Vitest file this plan touches passes under the guard, and the orchestrator's full tiered gate is green.

Gate time (the target is a full-tier gate shorter than today's, in CI and locally):

- **CI before.** Source: `gh api repos/drcdev/dcc-web/actions/runs/<id>/jobs`, wall time = the `changes` job's
  `started_at` to the `verify` job's `completed_at`, read on 2026-12-07:
  - 47988143044 (push of #251, slice 11, the only full-tier `main` run on the current suite): **7:59**
    (`changes` 0:08, `static` 2:18, `build-tests` 1:21, `e2e` 7:36, of which the Playwright step 5:25, budget 0:54
    and the gate's `pnpm run build` 0:10).
  - 47748248991 (push of #249): 11:10. 47697584176 (push of #247): 10:06.
  - Median of the last three green full-tier pushes to `main` (the method of spec 057 research R15): **10:06**.
  - The roadmap's "CI 6:15, local 5:39" is from 2026-10-02 (run 37090465334), before the EmDash suite and the
    seeded server; it is reported for comparison and is not the target.
- **CI after.** The PR's last green full-tier run, with the duration of the step "Check the preview's sitemap
  and links" subtracted (pushes to `main` do not run it, so this makes the PR run comparable), measured the same
  way. Pass: shorter than the 10:06 median. Also reported against 7:59. The first full-tier push to `main` after the
  merge is the confirming figure ([PREVIEW-CHECK] below).
- **Local before and after.** Taken by the orchestrator only (whole-suite runs are the orchestrator's, with
  Don's go-ahead), on this worktree, with nothing listening on port 4321 (`lsof -nP -iTCP:4321 -sTCP:LISTEN`
  prints nothing) and no other heavy run on the machine:
  `/usr/bin/time -p bash scripts/run-guarded.sh 1800 pnpm run verify`. The figure is the `real` line; the run counts
  only with `RUN_EXIT=0` and no `RUN_KILLED=`. Before = W0 on the base commit `4736f3b0`; after = W12 on the final
  commit. A second, less noisy pair is taken the same way with `pnpm run test` (Vitest and the Worker tests, where
  most of this change lands). Pass: the after `verify` figure is shorter than the before figure. If load makes the
  pair untrustworthy (one run is more than 20% off a repeat), repeat both once and use the second pair.
- **Where the time comes from.** CI wall time is bound by the `e2e` job. This plan shortens that path only by
  moving the gate's `pnpm run build` (about 10 s) out of `e2e` into the build job (W7); fewer unit files shorten
  `static`, which is off the critical path. A CI result shorter than the median but not shorter than 7:59 is
  reported as found, with Playwright sharding named as the follow-up; it does not hold the PR.

## Decision

**Decided 2026-12-07 by Don: option A.** Keep the `build` Vitest project, cut to one production-mode build in one
file. Don also approved the full local `verify` for W0 and has started Apple `container` (W10 still checks
`container system status` first and stops and reports if it fails). The options as put to him follow.

**The `build` Vitest project.** The roadmap says "no `build` Vitest project", on the ground that
its builds "exist to prove that file rules are wired into the loader". That is no longer what is left in it.
The three remaining files (`tests/build/local-site.test.ts`, `on-demand-routes.test.ts`,
`production-build.test.ts`; five Astro builds, 48 s of the CI `build-tests` job in run 47988143044) hold
invariants that only the output of a real `astro build` shows and that no unit, Worker or seeded test can see:
the Worker chunks each on-request route reaches pull in no `node:fs` or Sätteri module beyond the renderer's one
allowed `fs`; every route EmDash, the adapter or Astro injects outside `/_emdash/` is classified in
`src/config/injected-routes.ts` (GW4); the fixture-only routes are absent from a production build (FR-006a);
`dist/client/_redirects` holds exactly the old file's exact source lines (G12); `dist/client/_headers` equals
`public/_headers`; the adapter's generated `wrangler.json` runs the Worker first for exactly `/api/*`,
`/_emdash/*` and `/_image` with no `not_found_handling`; no built text names the bare domain; `dist/client` holds no
`.html`; every `_astro` file is named and every named file exists (PB2, PB3, added in slice 11 after a
production-only step deleted the admin's files); the eight font faces are emitted byte-identical with no stray
font file. Deleting them without a new home would weaken real checks.

- **A (recommended; chosen).** Keep the `build` project, thinned to one file and **one** production-mode build
  (`WORKERS_CI=1`, `WORKERS_CI_BRANCH=main`, the repository's `wrangler.jsonc` written into the copy). Source-only
  checks move to the unit project; the preview build's "it builds" moves to the Workers Builds preview build,
  which `scripts/site-check/preview.ts` already waits for and fails closed on in every PR's `e2e` job. Five builds
  become one. The constitution's test-placement rule already names "build tests, which run the real `astro build`",
  so nothing needs amending. W5 and W6 are written for this option.
- **B.** Delete the `build` project as the roadmap says and move the build-output assertions into a check that
  reads the gate's own `pnpm run build` output (`dist/`) after that step, in CI and in `verify`. No extra build,
  but the gate's build is not production mode (so PB1 to PB3 in production mode and the generated deploy config
  would be read from a non-production build), it needs a custom script step in two places, and it reintroduces a
  build-order dependency inside `verify`. W5 and W6 become "write the dist-reading check, wire it after `build` in
  `ci.yml` and `verify`, delete `tests/build/`".
- **C.** Delete the `build` project and accept the loss of the invariants above. Not coverage-preserving; it
  needs Don's explicit acceptance of each lost row.

The rest of the plan does not depend on this choice except W5, W6 and the `build-tests` wording in W7.

## Scope

**In scope.** Everything in "Work items": the migration scripts and their tests and fixtures; the four absence
guards and the dead rows of `fixture-site-content.test.ts`; the migration-only helpers in
`src/lib/content/addresses.ts` and the now-unused `src/lib/content/errors.ts`; the content-only tier in
`changed-paths.ts`, `verify-needs.ts`, `ci.yml`, `package.json`, their tests, `.claude/skills/_shared/verify-gate.md`
and the one-line references in the four pipeline skills; the `build` project (option A); the gate's build moved
into the build job; the Playwright project fold; one regeneration of every visual baseline on both platforms;
the references to the deleted scripts in `docs/operations.md`, `docs/content-model.md` and
`scripts/lib/content-pull.ts`; the `docs/testing.md` rewrite; the measurements; the roadmap's slice 12 status; the
`CLAUDE.md` sentence about slices 12 and 13.

**Out of scope (slice 13, #226, or not this chore).** Retiring the `/content` skill and every mention of it
(including "`/content`" in `_shared/verify-gate.md`, `_shared/visual-baselines.md` and `_shared/preview-check.md`);
the writing guide (`docs/writing.md`); the wider rewrite of `docs/operations.md` beyond removing the deleted
scripts; `specs/` and `.specify/` history (left as written, including `.specify/chores/fixture-seed-migration-tools/`);
the live fixture machinery (`scripts/build-fixture-site.ts`, `seed/fixtures.json`, `tests/fixtures/{seed,server,worker,providers,site-check,assets}`,
`tests/fixtures/redirect-lines.ts`, `scripts/lib/jsonc.ts`, `tests/helpers/*`); the live content logic tests
(`tests/unit/content/*` other than `addresses` and `errors`, `tests/unit/cms/*`, `tests/unit/assessment/*`,
`tests/unit/content-model/*`); `content:pull`, `backup-content.sh`, `restore-drill.sh`.

**Follow-ups for the PR body.**

- If the CI after-figure is not shorter than 7:59: Playwright sharding of the `e2e` job (first-party
  `--shard`), its own chore.
- Slice 13 (#226): retire `/content` and its mentions in `_shared/`, the writing guide, the `docs/operations.md`
  overhaul, deleting the roadmap.

## Constitution Check

- **I. Test-First.** Every moved assertion is written in its new home and seen to pass before the old one goes;
  every deletion is mapped below to where its guarantee lives or to the deleted thing it guarded. The test layers
  listed are unchanged.
- **II. Automated Release Gate.** The gate keeps every check (lint, types, unit, component, build, Worker, build
  tests, E2E, accessibility, visual, budget, preview crawl); only an empty tier and redundant builds go. No check is
  skipped or loosened to get the change through.
- **III. Human Review.** One PR from `drc-agents`, Don approves; the ruleset is untouched (`verify` stays the
  required check).
- **IV. First-Party Before Custom.** Vitest `projects`, Playwright `projects`/`testIgnore`/`--list`/`--update-snapshots=all`
  and Actions `jobs.<id>.if`/`needs` are used as documented (citations below); no custom tooling is added. Option A
  keeps the existing build helper; option B would add a custom check and is not recommended.
- **V. Cached by Default.** No route, cache or rendering change.
- **VI. Content in the CMS.** Deletes the last migration tooling that read content from Git; tests keep using the
  committed fixture seed only.
- **VII. Private Data.** No change; no secrets are read or printed.
- **VIII. Cloudflare Best Practices.** No Worker, binding or deploy change; the build test keeps checking the
  generated `run_worker_first` and the absence of `not_found_handling`.
- **IX. Cost Ceiling.** No recurring cost; CI minutes go down (fewer builds).
- **X. Accessible, Fast and Private.** The `a11y` and `budget` projects are unchanged.
- **XI. Spec Kit Workflow.** Chore pipeline on `chore/test-suite-consolidation`; can run beside #226, whose shared
  files are listed under Risks.
- **Development Workflow, test placement.** Every moved check goes to the cheapest layer that observes it (named
  per item). No constitution wording needs to change under option A or B; option C would leave the "build tests"
  sentence describing an empty layer and would need a `speckit-constitution` amendment.

## Work items

Order keeps the suite green after each item: guards that name the migration files go before the files; tests
that assert the tier change before the tier code; the Playwright fold and the build-project changes before the
baselines; docs and measurements last. Every Vitest call runs as
`bash scripts/run-guarded.sh <seconds> pnpm exec vitest run <files>`; heavier runs are named per item.

### W0 — Local before-measurement (orchestrator)

- [x] On base commit `4736f3b0`, before W1 lands: run the two local timings in "Acceptance" (`verify` and `test`)
      and write the `real` figures, `RUN_EXIT`, the date and the machine load (`uptime`) into this item.

Result, 2026-12-07, base commit `4736f3b0` (tree as planned, no work item applied):

- `verify`: **real 303.22 s**, `RUN_EXIT=0`, no `RUN_KILLED=`. Load at start 2.38 4.72 5.21. Vitest 208 files and
  3335 tests, Worker 17 files and 247 tests, Playwright 2028 passed (3.0 min).
- `test`: **real 93.07 s**, `RUN_EXIT=0`, no `RUN_KILLED=`. Load at start 9.72 8.55 6.92 (taken straight after the
  `verify` run). Vitest 208 files and 3335 tests, Worker 17 files and 247 tests.

Files: none. Test: no behaviour: n/a (measurement). Needs Don's go-ahead for the full `verify`.

### W1 — Delete the content absence guards

- [x] Fold RM3 into `tests/unit/site/astro-config.test.ts` (inside the existing RM4 `describe`): `package.json`
      names none of `@astrojs/mdx`, `@astrojs/markdown-satteri`, `satteri`, `@astrojs/sitemap` as a direct
      dependency. Run it; it passes.
- [x] Delete `tests/unit/site/{file-content-removed,file-based-pages-removed,file-based-projects-removed,no-post-files}.test.ts`.
- [x] In `tests/unit/site/fixture-site-content.test.ts`, delete the three "holds no post/project/page file" rows
      and the "browser specs import no content helper" `describe`.
- [x] Run `astro-config.test.ts`, `fixture-site-content.test.ts`, `config-files.test.ts`, `no-content-reads.test.ts`.

Files: the five test files above. Test: existing tests must keep passing; one assertion group moved (layer: unit,
it reads `package.json`).

Coverage mapping:

| Removed | Where the guarantee lives now, or why it is gone |
|---|---|
| RM1 (removed paths not tracked), `file-based-*-removed` path lists, `no-post-files` "no post validator/helper/fixture/`src/content/posts`" | The paths were deleted in slices 8 to 11; these were the removal slices' red-then-green checks. `astro-config.test.ts` RM4 holds that no MDX integration, Markdown options or draft pruning is configured. The one check that still mattered, Astro's file-content API, is the trimmed guard "no file-content API" in `no-content-reads.test.ts` (review finding C1): no `src/content.config.*` and no `src/content/`, and no tracked file under `src/` or `worker/src/` calls `getCollection(` or `getEntry(`. N1 in the same file does not cover this (it allows `astro:content`). |
| RM2 (no tracked text names a removed mechanism) | The `getCollection(`, `getEntry(`, `content.config` and `src/content/` terms are held by the same trimmed guard. The `@astrojs/*` terms are RM3/RM4 in `astro-config.test.ts`. The rest guarded code that is deleted, and its allowance list named the migration files deleted in W2, so it cannot outlive them. |
| `file-based-pages-removed`: `schema-fields.ts` has no `navField`; `build-mode.ts` has no `includeDrafts` or `isIndexableBuild` | Both guarded code deleted in slices 9 and 11; the files no longer carry those names, and a new use would have no caller. |
| `no-post-files`: the scan for banned components and shiki | It scanned the code and config for the post components and shiki options that file content used. The components are deleted, RM4 in `astro-config.test.ts` bans the Markdown options, and no tracked file under `src/` names shiki. |
| `no-post-files`: no posts collection | The trimmed guard above: no content config, so no collection can be defined. |
| RM3 (four packages not in `package.json`) | Moved to `astro-config.test.ts` (this item). |
| RM5 (no file names port 4322) | The live rule is "one server on 4321": `config-files.test.ts` PW1 ("starts one web server ... 4321", "no project another address"). |
| RM7 (constitution has no Transition section; CLAUDE.md does not point at it) | Guarded the 5.0.1 amendment, which is done; constitution text changes only through the `speckit-constitution` skill in a reviewed PR. |
| `file-based-projects-removed`: no `fonts:diagrams` script, no `locals.project` in `env.d.ts`, no reading-time plugin, one `DRC_DEV` | Each guarded code deleted in slice 10; the second `DRC_DEV` definer no longer exists, so "exactly one" can only fail by a new duplicate, which typecheck/lint would not need a guard for (two exports in different modules are legal; the live one is `src/lib/content-model.ts`, covered by its own tests). |
| `file-based-pages-removed`: content config defines no pages collection; `addresses.ts` has no `assertPageAddressesFree`; `astro.config.mjs` registers no image-folder check or sitemap integration | Content config deleted (slice 11); the helper deleted (slice 9); sitemap integration: `astro-config.test.ts` "registers no @astrojs/sitemap integration" (FR-016). |
| `fixture-site-content.test.ts` "holds no post/project/page file" | `src/content/` does not exist, so the fixture copy of `src` cannot hold one. |
| `fixture-site-content.test.ts` "browser specs import no content helper" | `tests/helpers/content.ts` was deleted in slice 11. |

### W2 — Delete the migration CLI, round scripts and their tests

- [x] Delete `scripts/migrate-content/` (body, cli, entries, menus, write), `scripts/operations/migrate-{posts,pages,projects,home-about}.sh`,
      `scripts/operations/lib/migrate-round.sh` (and `lib/` if it is then empty), `scripts/operations/{page-model,project-model}.ts`.
- [x] Delete `tests/unit/migrate-content/`, `tests/fixtures/migrate-content/`,
      `tests/unit/scripts/{migrate-posts-round,migrate-pages-round,migrate-projects-round,migrate-home-about-round,page-model,project-model}.test.ts`.
- [x] `git grep` for any other importer of the deleted files (expect none outside `docs/`, `specs/`, `.specify/`,
      `src/lib/content/addresses.ts` comments and `scripts/lib/content-pull.ts` help text, which W3 and W4 handle).
- [x] Run `pnpm run typecheck` and `pnpm run lint` under the guard, and `tests/unit/scripts/` and `tests/unit/site/`.

Files: as listed. Test: no behaviour: n/a (deleted tooling); existing tests must keep passing.

Coverage mapping: every assertion in the deleted test files tested the deleted scripts (the migration CLI's body
conversion, entries, menus and writes; each round script's prompts, logs and refusals; the two model steps), which
moved content from Git to EmDash in slices 8 to 11. The move is complete and the content files they read are gone
from `main`, so the guarded code no longer exists. The fixtures under `tests/fixtures/migrate-content/` were read
only by `tests/unit/migrate-content/body.test.ts`.

### W3 — Remove references to the deleted scripts

- [x] `tests/unit/site/docs-operations-structure.test.ts`: drop the assertions that a section names
      `migrate-posts.sh`, `migrate-projects.sh`, `project-model.ts`, `migrate-home-about.sh`, and the "first parent"
      and "slice 9 going back" assertions where they exist only for the round scripts; delete the test "states where
      the migration reads the post files from" whole. Keep every assertion about writing, publishing, conventions,
      freeze and redirects.
- [x] `docs/operations.md`: in "Writing and publishing a post", "... a project story", "... a page" and "Editing Now,
      a reading path or a career step", replace the round-script and model-step passages with one past-tense sentence
      each (the entries were moved in slice N by a one-off script, removed in slice 12; its record is in git history).
      Keep the writing guidance. Minimal edit: slice 13 rewrites this file.
- [x] `docs/content-model.md` lines 13–15, 196 and 289: same past-tense rewording, no script paths.
- [x] `scripts/lib/content-pull.ts` line 92: describe the `EMDASH_HEADERS` format directly instead of pointing at
      `scripts/migrate-content/cli.ts` (help text only; check `tests/unit/scripts/content-pull*.test.ts` for a help
      assertion first and keep it passing).
- [x] `src/lib/content/addresses.ts` header comment: handled in W4.
- [x] Run `docs-operations-structure.test.ts`, `docs-content-structure.test.ts` and the content-pull tests.

Files: the four above. Test: existing tests must keep passing; assertions removed per the mapping.

Coverage mapping: the removed docs assertions held that the operations guide told Don how to run the round scripts
and model steps; those scripts are deleted (W2), so the guarded text describes nothing that exists. Every assertion
about how Don writes, publishes and reverts in the admin stays.

### W4 — Trim `src/lib/content/addresses.ts` to the live href helpers

- [x] In `tests/unit/content/addresses.test.ts`, keep the "module split" (no `node:fs`) and the `postHref`/`projectHref`
      rows; delete the `addressFromPath`, `idFromPath`, `slugFromPostPath` and `slugFromPath` rows.
- [x] In `addresses.ts`, delete those four functions, their constants and the `contentError` import; rewrite the
      header comment (href helpers only, no `node:fs`, used by the Worker-drawn pages and the feed).
- [x] `git grep -n "content/errors"`: if only `addresses.ts` and `tests/unit/content/errors.test.ts` used it, delete
      `src/lib/content/errors.ts` and `tests/unit/content/errors.test.ts`.
- [x] Run `tests/unit/content/`, `tests/component/` files that render `ProjectRow`/`StoryNav`, `tests/unit/site/feed.test.ts`;
      `pnpm run typecheck`.

Files: `src/lib/content/addresses.ts`, `src/lib/content/errors.ts`, the two tests. Test: existing tests must keep
passing (`postHref`, `projectHref`, module split).

Coverage mapping: the four path helpers and `contentError` were used only by `scripts/migrate-content/` (deleted in
W2); their rows tested deleted code. The live helpers keep their rows.

### W5 — Build tests (option A): move the source-only checks to the unit project

Write each moved assertion first in its new file and see it pass, then delete the old row in W6.

- [x] `tests/unit/site/headers.test.ts` (or `csp.test.ts`, whichever already reads `public/_headers`): no
      `frame-src` and no `drc.dev` in `public/_headers` (from `local-site.test.ts` "the page policy"). Layer unit: it
      reads a source file.
- [x] `tests/unit/site/prerender.test.ts` (it owns the route list): `src/pages/_emdash` does not exist, and
      `src/pages/{preview-link.ts,media-record.ts,empty-listing-probe.astro}` do not exist (from `on-demand-routes.test.ts`).
      Layer unit: a file-system fact of the repository.
- [x] `tests/unit/site/fixture-site-content.test.ts`: `prepareFixtureSite` copies `preview-link.ts`, `media-record.ts`
      and `empty-listing-probe.astro` into the site's `src/pages/` (from `on-demand-routes.test.ts` "is copied into the
      fixture build"; the file already covers the probe; add the other two). Layer unit: a function over a temp folder.
- [x] Run the three files.

Files: the three unit test files. Test: new rows written first (moved, see W6 mapping).

### W6 — Build tests (option A): one file, one production build

- [x] Create the new `tests/build/production-build.test.ts` holding, against **one** `buildSite({ env: { WORKERS_CI: "1",
      WORKERS_CI_BRANCH: "main" }, overrides: { "wrangler.jsonc": <repo file with the "main" line removed> } })`:
      builds; PB2; PB3; the eight font faces named and emitted byte-identical to the sources with no stray font file
      (merging the `local-site` and `production-build` font rows); the admin's entry scripts and styles; the reach rows
      (post page allowance, Projects page, project story, and the `it.each` over `[...slug]`, `404`, `500`,
      `interactive/wayfinder`, `sitemap.xml`, `robots.txt`); no prerendered home, About, Projects or story; GW3 no
      `.html` in `dist/client`; no bare-domain text; FR-006a fixture-only routes absent from the bundle; GW4 injected
      routes classified; EmDash's sitemap and robots routes absent; G12 `_redirects`; `_headers` byte-equal;
      `run_worker_first` and no `not_found_handling` at top level and per env; "(b) the pictures the pages draw" from
      `src/assets` are emitted.
- [x] Run it alone under the guard (`bash scripts/run-guarded.sh 600 pnpm exec vitest run --project build`) and see
      every row pass on the one build. If any row passes on its old build but fails on the merged one (the
      `wrangler.jsonc` override changes the output), keep a second build for that describe only and say why in the
      file and in this item.
- [x] Delete `tests/build/local-site.test.ts` and `tests/build/on-demand-routes.test.ts`, and the old
      `production-build.test.ts` content. Drop `sync` mode from `site-build.ts` if nothing calls it (`run-astro.ts`
      keeps `build`).
- [x] Update the comment on the `build` project in `vitest.config.ts` (one build; keep `maxWorkers: 2` and the group:
      `config-files.test.ts` holds the cap).
- [x] Run `config-files.test.ts`.

Files: `tests/build/*`, `vitest.config.ts`. Layer: build (only the real build's output shows these rows). Test:
existing rows kept, merged onto one build.

Coverage mapping:

| Removed | Where it lives now |
|---|---|
| `local-site` "builds" (default environment) | The gate's own `pnpm run build` (default environment) in `verify` and in CI; the production-mode build in the new file. |
| `local-site` frame rule in `public/_headers` | Unit, `headers.test.ts`/`csp.test.ts` (W5). |
| `local-site` career filter script on no built page | GW3 in the new file: `dist/client` holds no `.html`, so no built page can carry it; the script on About is held by `career-timeline.spec.ts` on the seeded server. |
| `local-site` fonts | New file, merged font row (same assertions, production build). |
| `on-demand-routes` all rows | New file, same assertions, one build. |
| `on-demand-routes` `src/pages/_emdash` absent; fixture-only source pages absent; copied into the fixture build | Unit (W5). |
| `on-demand-routes` second build with the repository's `wrangler.jsonc` | Folded into the one build via the same override. |
| `production-build` PB1 for a preview build (`WORKERS_CI_BRANCH=some-branch`) | The real Workers Builds preview build of every PR, which `scripts/site-check/preview.ts` waits for and fails closed on in the `e2e` job; the branch-dependent origin is unit-tested in `astro-config.test.ts` ("resolves via resolveSiteOrigin for a non-main branch"). |
| `production-build` PB1 to PB3, fonts, admin entries | New file, same assertions. |

### W7 — CI: three tiers, and the gate's build in the build job

Tests first: change the expectations, see them fail, then change the code.

- [x] `tests/unit/ci/verify-needs.test.ts`: tiers are exactly `skip-safe`, `docs`, `full`; `content-only` is an
      unknown tier and fails `verify`; drop the content-only cases (keep each assertion's `full` twin).
- [x] `tests/unit/ci/changed-paths.test.ts`: `Tier` values are the three; replace the `FORMER_CONTENT` describe with
      one fail-closed row (a path under the old `src/content/` alone and beside a docs file runs `full`, naming the
      path); drop `content-only` from the `toOutput` and "always a known tier" rows.
- [x] `tests/unit/ci/workflows.test.ts`: `build-tests` runs exactly `pnpm run build` and `pnpm run test:build`, with no
      step condition; no job mentions `content-only`; `e2e` runs `pnpm run test:e2e:parallel` and `pnpm run test:budget`
      and no `pnpm run build`; `verify` still needs `changes`, `static`, `build-tests`, `e2e`.
- [x] Delete `tests/unit/ci/content-tier.test.ts`.
- [x] Code: `scripts/ci/changed-paths.ts` (`Tier` type, header and slice-11 comments), `scripts/ci/verify-needs.ts`
      (`TIERS`), `.github/workflows/ci.yml` (`build-tests`: one step "Build the site" then "Run the build tests";
      `e2e`: drop "Build the site"), `package.json` (drop `test:build:content`).
- [x] Shared wording: `.claude/skills/_shared/verify-gate.md` ("build-fixture tests" → "build tests"; "content-only
      or full runs the full" → "full runs the full"); the one-line references in `.claude/skills/{chore,tweak,squash,deliver}/SKILL.md`
      ("(content-only or full)" → "(full)"), no skill restating shared text.
- [x] Run `tests/unit/ci/`, `config-files.test.ts`; `node scripts/ci/changed-paths.ts --base origin/main` prints a
      valid tier.

Files: as listed. Layer: unit (the scripts are functions; the workflow is read as text). Test: existing tests
rewritten first.

Coverage mapping:

| Removed | Where it lives now, or why gone |
|---|---|
| `content-tier.test.ts`: `test:build:content` names existing build files and the two kept ones | The script is deleted; nothing runs it. |
| `content-tier.test.ts`: no build test reads the content helper | The helper is deleted (slice 11). |
| `content-tier.test.ts`, `changed-paths.test.ts` FORMER_CONTENT: a former content path runs `full`, never `content-only` | The fail-closed row kept in `changed-paths.test.ts`; `content-only` can no longer be produced (not in `Tier`), and `verify-needs.test.ts` holds that it fails `verify` if it ever appears. |
| `verify-needs.test.ts` content-only cases | Each has a `full` twin that stays. |
| `workflows.test.ts` tier-chosen build step | The one unconditional step; the job-level `if` still skips it on skip-safe and docs. |
| `workflows.test.ts` `e2e` runs `pnpm run build` | `build-tests` runs it, asserted in the same test; the release gate still builds on every full-tier change (Principle II). |

### W8 — Fold the `sections` and `e2e` Playwright projects

- [x] Record `pnpm exec playwright test --list | tail -1` (total) before the change. **Recorded:** total 2028 tests in 46 files; fixture-seed 1, a11y 793, budget 70, visual 82, e2e 319, sections 763. **After:** total 2028; fixture-seed 1, a11y 793, budget 70, visual 82, e2e 1082 (319 + 763); no `sections`.
- [x] `playwright.config.ts`: delete `FIXTURE_SITE_SPECS` and the `sections` project; `e2e` keeps
      `testIgnore: [a11y, budget, visual]` (the setup file does not match the default `testMatch`); update the comments
      that name `sections`.
- [x] `package.json` `test:e2e:parallel`: `--project=e2e --project=a11y --project=visual`.
- [x] Comments in `tests/e2e/*.spec.ts` that say "project `sections`" (e.g. `site-links`, `pages-seeded`, `seo-seeded`,
      `headers`, `blog-pagination`): reword to `e2e`. Comments only; no assertion reads the name.
- [x] Run `config-files.test.ts` (every spec in exactly one project; every project covered once across
      `test:e2e:parallel` and `test:budget`; `fixture-seed` dependency) and `--list` again: same total.

Files: `playwright.config.ts`, `package.json`, spec comments. Test: existing `config-files.test.ts` rows must keep
passing; no Playwright run is needed beyond `--list` (the orchestrator's gate runs them). No coverage change: the
same specs run in one project instead of two.

### W9 — Fixture-site test tidy after the build change

- [x] If W6 dropped every `tests/build/` user of `fixtureCaches` other than `site-build.ts`, leave it (the build helper
      and `build-fixture-site.ts` still use it); confirm `tests/helpers/files.ts` still has a user (`site-build.ts`).
- [x] Update `tests/unit/site/fixture-site-content.test.ts` header comment if it names the removed tests.

Files: as found. Test: no behaviour: n/a (comments, dead-reference check); run `fixture-site-content.test.ts`.

### W10 — Regenerate every visual baseline on both platforms

Baselines are regenerated although **no snapshotted surface changes on purpose** in this chore; the issue asks for
one full refresh after the content slices. Read `.claude/skills/_shared/visual-baselines.md` first. Port 4321 must
be free (check with `lsof`; a sibling worktree holding it means stop and report). Every run below goes under the guard.

- [x] **Drift check, macOS.** `bash scripts/run-guarded.sh 1200 pnpm run test:visual:update` (Playwright's
      `--update-snapshots` with no value means `changed`: it rewrites only shots past the threshold). Then
      `git status --porcelain tests/e2e/visual.spec.ts-snapshots/`. Any changed `*-darwin.png` is drift.
- [x] **Drift check, Linux.** `container system status` must succeed (or `docker info`). If neither does, **stop
      and report back** to the orchestrator (it asks Don to start one); do not try to start anything. Then
      `bash scripts/run-guarded.sh 2400 pnpm run test:visual:update:linux` and the same `git status`. Any changed
      `*-linux.png` is drift.
- [x] **If either check shows drift:** do not commit those images and do not go on to the full regeneration.
      `git checkout` them, and report each shot name with the `-actual`/`-diff` images under `test-results/` to the
      orchestrator. Drift here means the render moved with nobody changing a surface: a regression to explain, not a
      baseline to refresh.
- [x] **Full regeneration, macOS.** `bash scripts/run-guarded.sh 1200 pnpm exec playwright test --project=visual --update-snapshots=all`.
- [x] **Full regeneration, Linux.** Delete the 82 `*-linux.png` files, then run `pnpm run test:visual:update:linux`
      under the guard (as above), which writes the missing shots. Count: 82 `*-darwin.png` and 82 `*-linux.png`. A
      missing file means the run did not write it: report, do not hand-copy.
- [x] `bash scripts/run-guarded.sh 1200 pnpm run test:visual` passes on macOS against the new images. Commit the
      images in one commit.

Files: `tests/e2e/visual.spec.ts-snapshots/*.png`. Test: existing `visual` project must pass. No behaviour change:
the drift check proves every new image is within the compare threshold of the old one.

Result, 2026-12-07 (run by the orchestrator, commit `2b9fb59c`): both drift checks passed (83 passed on each
platform, no image rewritten, so the drift step did not apply). The full regeneration passed on both platforms
(Linux in Apple `container`). It changed 12 `*-darwin.png` and 10 `*-linux.png` files; the other shots came out
byte-identical. Changed: the footer (desktop, both themes), the four project rows (desktop, both themes) and, on
macOS only, the retired story header (phone, both themes). Measured on three of them: the footer differs in 56
pixels, the minimal project row by at most 3 per colour channel across its picture, the retired header in 50
pixels. Counts after: 82 and 82. `pnpm run test:visual` then passed on macOS (83 passed).

### W11 — Rewrite `docs/testing.md`, record slice 12

- [x] `docs/testing.md`, rewritten: intro (what the gate is); the layer table (unit, component, build with its one
      build and what only it shows, Worker, E2E, accessibility, visual, budget, preview crawl), current; "Servers and
      the build layout" trimmed to the one seeded server, the fixture seed and changing it; "CI jobs" with three
      tiers and the build in `build-tests`; "Inner loop: `verify:quick`"; "Where a test goes" (the placement rule,
      "Invariants, not mirrors", "Content in tests"); "Visual coverage" kept current; **one** "Measured gate time"
      section with the W0/W12 figures and their method. Remove: the contract-row mapping, the build budget, the dated
      gate-time history, every `specs/` pointer used as working detail, the `content-only` row and the
      `test:build:content` paragraph.
- [x] `docs/emdash-roadmap.md`: a "Slice 12 status" section in the style of slices 10 and 11 (what was built, what was
      found, follow-ups, the measured figures), and correct the "Test simplification" bullets that the decision
      changed (the `build` project line, the 156 baseline count to 164).
- [x] `CLAUDE.md`: the sentence "with slices 12 and 13 ... still to come" says slice 12 is done and slice 13 is to
      come.
- [x] Run `tests/unit/setup/` and `tests/unit/site/docs-*` and `tests/unit/content-model/fixture-seed.test.ts`
      (none reads `testing.md` today; confirm).

Files: `docs/testing.md`, `docs/emdash-roadmap.md`, `CLAUDE.md`. Test: no behaviour: n/a (docs); existing docs
tests must keep passing. The figures are filled in after W12; write the rest first.

### W12 — After-measurement (orchestrator)

- [x] Local: the two timings from "Acceptance" on the final commit; record them in this item and in
      `docs/testing.md` and the roadmap status.

Result, 2026-12-07, commit `2584f068` (every work item applied; only these figures were written after it):

- `verify`: **real 268.44 s** (before 303.22 s), `RUN_EXIT=0`, no `RUN_KILLED=`. Load at start 1.40 2.42 5.65.
  Vitest 190 files and 2922 tests, Worker 17 files and 247 tests, Playwright 2028 passed (2.9 min).
- `test`: **real 70.18 s** (before 93.07 s), `RUN_EXIT=0`, no `RUN_KILLED=`. Load at start 6.88 5.93 6.40.
- [x] CI: after the PR's last green full-tier run, compute the wall time minus the preview-crawl step and record it
      with the run id; compare with 10:06 and 7:59.

CI result, run 48000197387 (pull request #253, first run, full tier, green): `changes` started 06:11:42Z and
`verify` completed 06:19:38Z, **7:56** wall. The step "Check the preview's sitemap and links" took 0:10, so the
comparable figure is **7:46**: shorter than the 10:06 median and 13 s shorter than 7:59. Jobs: `changes` 0:06,
`static` 2:40, `build-tests` 1:14, `e2e` 7:38 (Playwright step 5:17, budget 0:53). The run also passed the visual
project against the regenerated Linux baselines and the preview crawl, which closes those two [PREVIEW-CHECK] items.

Files: `docs/testing.md`, `docs/emdash-roadmap.md` (figures only; push before arming auto-merge). Test: no
behaviour: n/a (measurement).

## Docs citations (Principle IV)

- Vitest projects: inline `test.projects`, unique `name`, `--project` to run one
  (https://vitest.dev/guide/projects). The `build` project stays a first-party inline project.
- Playwright projects: `testMatch`/`testIgnore` split specs between projects, `dependencies` run setup first,
  `--project` selects one (https://playwright.dev/docs/test-projects). The fold uses `testIgnore` on one project in
  place of a hand-kept regex list.
- Playwright CLI: `--list` "collect all the tests and report them, but do not run"; `--update-snapshots` takes
  `all`, `changed`, `missing`, `none`, and with no value means `changed` (https://playwright.dev/docs/test-cli).
  Screenshots are per platform and should be generated in the environment that compares them
  (https://playwright.dev/docs/test-snapshots), which is why Linux baselines come from the Playwright image.
- GitHub Actions: `jobs.<job_id>.if`, `jobs.<job_id>.steps[*].if`, and `jobs.<job_id>.needs` ("If a job fails or is
  skipped, all jobs that need it are skipped" unless `always()` is used in `jobs.<job_id>.if`)
  (https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax). The `verify` job keeps
  `if: always()`, and the tier skip stays a job-level `if`.
- Astro: no Astro configuration changes. The build helper keeps using Astro's programmatic `build()` as before; if
  W6 changes how it is called, the implementer cites the Astro docs page found through the `astro-docs` MCP.

## [PREVIEW-CHECK]

- [ ] [PREVIEW-CHECK] The first full-tier push to `main` after the merge: wall time (`changes` start to `verify`
      end) shorter than the 10:06 median; report it against 7:59. Recorded in a docs follow-up if it differs from the
      PR figure.
- [x] [PREVIEW-CHECK] The PR's first CI run compares the regenerated Linux baselines and passes. If it fails on
      images the local runtime made, stop and tell Don (runtime drift is its own change; do not refresh from CI).
- [x] [PREVIEW-CHECK] The PR's `e2e` job passes the preview crawl, which now also carries the "preview build builds"
      guarantee moved out of `production-build.test.ts`.

## Risks

- **The decision.** Don chose A (2026-12-07). A
  keeps the build-tests job; it is off the CI critical path, so its cost is runner minutes, not wall time.
- **CI time may not drop visibly.** The `e2e` job is the long pole and varied 7:36 to 10:34 across the last four
  runs. The plan moves 10 s off it and measures honestly; sharding is the named follow-up.
- **Merged build differs.** Writing the real `wrangler.jsonc` into the one build could change what the other rows
  see. W6 says to keep a second build for the affected describe only, with a reason.
- **Absence guards gone.** After W1 nothing fails if someone re-adds a content collection or a deleted helper. The
  live rules (no MDX/Markdown/sitemap integration, CMS reads only under `src/lib/cms/`, one server on 4321) keep
  their guards; the rest is Principle VI and review.
- **Baseline drift or no runtime.** `container system status` failed when this plan was written (apiserver not
  running). W10 stops and reports rather than starting it. A drift found in W10 stops the regeneration.
- **Sibling worktrees.** Port 4321 is shared. W10 and the gate runs check it first. #226 (slice 13) may edit
  `docs/operations.md`, `CLAUDE.md`, `.claude/skills/*` and the roadmap; this plan's edits there are small and
  line-local (W3, W7, W11), so a conflict is a text merge. Whichever lands second rebases.
- **Docs tier.** Editing `docs/testing.md` alone would run only the docs tier, but this PR changes scripts and the
  workflow, so CI runs the full tier.
