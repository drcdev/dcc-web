# Chore plan: dead-code-stale-comments (complexity review D2)

Branch: `chore/dead-code-stale-comments`, from `origin/main` at eba9174a (after #282). There is no issue for D2:
phases D to F of the simplification plan run without issues. The source is row D2 of `docs/complexity-review.md`
and its Decisions table (Decision 6: comments that cite a spec number stay valid). Line numbers below are as of
eba9174a.

## Goal

This chore removes code and comments that the move to EmDash left behind, and stops the one place where the tests
run different code from production. It:

- deletes `src/lib/build-mode.ts` and its test;
- removes three config keys nothing reads: the `WORKERS_CI` and `WORKERS_CI_BRANCH` entries of `env.schema` in
  `astro.config.mjs`, and `machineAccount` in `setup/config.json`;
- fixes the 22 comment sites that describe files or behaviour that no longer exist, and removes the dead `built`
  flag that two of them explain;
- stops `scripts/build-fixture-site.ts` from rewriting `PROJECT_FILTER_THRESHOLD` in its copy of the source. The
  fixture seed gets four more published projects (eleven in all), so the Projects index on the fixture site shows
  its filter with the threshold that ships.

The D2 row is then updated with what was done and the measured figures. Production shows no visible change, and
nothing changes for visitors. The fixture site gains four project stories that only the tests see.

## Acceptance

**Before state (eba9174a, measured 2026-12-09):**

| Measure | Before | Source command |
|---|---|---|
| `build-mode` code and test | 57 lines (`build-mode.ts` 20, its test 37) | `wc -l src/lib/build-mode.ts tests/unit/content/build-mode.test.ts` |
| Lines naming `build-mode` or `isProductionBuild` | 12, in 4 files (`astro.config.mjs`, `src/lib/build-mode.ts`, `src/lib/site-origin.ts`, the test) | `git grep -n "build-mode\|isProductionBuild" -- ':!specs' ':!.specify' ':!docs/complexity-review.md' \| wc -l` |
| Lines naming the threshold rewrite | 8 | `git grep -n "lowerFilterThreshold\|FIXTURE_FILTER_THRESHOLD" -- ':!specs' ':!.specify' ':!docs/complexity-review.md' \| wc -l` |
| Lines naming `astro:env/server` | 4 (two dead `vi.doMock` pairs in two component tests) | `git grep -n "astro:env/server" -- ':!specs' ':!.specify' ':!docs/complexity-review.md' \| wc -l` |
| Server entries in `env.schema` | 2 | `grep -c 'envField.string({ context: "server"' astro.config.mjs` |
| Lines naming `machineAccount` | 4 | `git grep -n "machineAccount" -- ':!specs' ':!.specify' ':!docs/complexity-review.md' \| wc -l` |
| Fixture projects | 8 entries, 7 published | `node -e 'const p=require("./seed/fixtures.json").content.projects;console.log(p.length,p.filter(x=>x.status==="published").length)'` |
| Dead `built` flag lines | 22 | `git grep -n "built: true\|NOT_FOUND_PENDING\|template.built" -- tests \| wc -l` |
| Stale comment sites | 22, in 21 files (listed under "Claims in row D2 checked against the tree") | read by hand; the list is fixed |
| Unit test files (`docs/testing.md` line 15) | 101 | `git ls-files tests/unit \| wc -l` |

**Mechanical criteria (the review phase checks each one):**

1. **build-mode gone.** `src/lib/build-mode.ts` and `tests/unit/content/build-mode.test.ts` do not exist. The
   `build-mode` command prints `0`. `SiteOriginEnv` is declared in `src/lib/site-origin.ts` itself.
2. **Rewrite gone.** The rewrite command prints `0`. `grep -ci fixture src/config/projects.ts` prints `0`, and
   `PROJECT_FILTER_THRESHOLD` is still `10` (`tests/unit/content/filter-logic.test.ts` unchanged).
3. **The fixture site runs the shipped source.** A new unit test in `tests/unit/site/fixture-site-content.test.ts`
   shows that every file under `src/` in the fixture copy is byte-identical to the repository's. The only files
   added are the four fixture-only pages in `src/pages/`. The test was seen to fail before W5 removed the rewrite.
4. **Config keys gone.** The `astro:env/server` and `machineAccount` commands print `0`, and the `env.schema`
   command prints `0`. `env.schema` holds only `PUBLIC_TURNSTILE_SITE_KEY`, and its three tests in
   `astro-config.test.ts` pass unchanged.
5. **Eleven published projects.** The fixture command prints `12 11`. A unit test in `fixture-seed.test.ts` asserts
   that the published count is greater than `PROJECT_FILTER_THRESHOLD`. `THEMES` in `projects-seeded.spec.ts` is
   unchanged (`ai-integration`, `automation`, `macos`, `parts`, `tooling`), and `TOOLING` in
   `projects-filter-seeded.spec.ts` is still `1`.
6. **The filter shows on the fixture site with the shipped threshold.** `projects-seeded.spec.ts` and
   `projects-filter-seeded.spec.ts` pass after W5, on a fixture build with no rewrite.
7. **`built` flag gone.** The `built` command prints `0`. `playwright test --list` for `geometry.spec.ts` and
   `no-js.spec.ts` gives the same test count before and after W3.
8. **Every listed stale comment site is fixed** (the W1, W2, W3 and W5 lists), and no comment outside those lists is
   changed.
9. **Kept on purpose:** `"triggers": { "crons": [] }` in `wrangler.jsonc`, `updateSnapshots: "none"` in
   `playwright.config.ts`, the comments that cite a spec (Decision 6), and D3's prerender comments (see Scope).
10. **Green.** `bash scripts/run-guarded.sh 600 pnpm run verify:quick` passes after every work item. The gate tier is
    `full` (because of the `src/`, `scripts/` and `tests/` changes), so the full `pnpm run verify` needs Don's
    go-ahead locally, or CI runs it.
11. **Row D2 updated** (W6), with the measured figures.

## Scope

**In:**
- Deleting `build-mode.ts` and its test, and moving the `BuildEnv` shape into `site-origin.ts`.
- Removing the two `env.schema` entries, `machineAccount`, the tests that pin them and the dead mocks of
  `astro:env/server`.
- The stale comment sites listed in W1, W2, W3 and W5, plus the dead `built` flag and `NOT_FOUND_PENDING` in
  `tests/e2e/templates.ts` with their two `test.fixme` calls.
- Four new published fixture projects, with the test, spec and `docs/testing.md` figures that count them.
- Removing the threshold rewrite and the unused `threshold` prop of `ProjectList.astro`.
- Updating row D2.

**Out:**
- **D3's territory.** D3 replaces the `_headers` parser, shrinks `site-origin.ts` and removes the prerender
  settings. These prerender and `_headers` comments are left for D3:
  - `astro.config.mjs:67-72` (Sharp for "pages drawn at build time") and `:101-105` (the prerender stub);
  - `src/lib/prerender/cloudflare-workers-stub.mjs:1-3`;
  - `vitest.config.ts:62-64`;
  - `src/lib/header-middleware.ts:11-13` ("static pages get their headers from `_headers`");
  - the `public/_headers` clause of `playwright.config.ts:3-8`.

  W1 moves one interface into `site-origin.ts` and changes nothing else there.
- `src/lib/cms/pages.ts:50` ("lost rule 9") and `src/lib/content/reading-path-view.ts:1` ("lost rules 26 to 28").
  Both cite numbered rules defined in spec records (`specs/055-pages-from-emdash/data-model.md:45-48`, which the
  file header of `pages.ts` cites, and `specs/057-last-content-from-emdash/data-model.md:59`). Decision 6 keeps
  such comments. `.specify/chores/trim-docs-wording-tests/plan.md:66` flagged the first; checked, it is valid.
- Comments of the form "ported from the removed X" or "carried over from the deleted X". They say the file is gone,
  so they are true.
- `"triggers": { "crons": [] }` in `wrangler.jsonc`. It looks empty but is load-bearing: an omitted list leaves
  a deployed cron in place, as `config-files.test.ts:224-226` and the `contact-bindings` setup check say.
- `updateSnapshots: "none"` in `playwright.config.ts`. No spec takes a snapshot today, but the setting makes a
  stray snapshot assertion fail rather than write a baseline. Removing it would loosen a guard ("Checks stay").
- `setup/config.json` keys that are still read (`owner`, `repo`, `workerName`, `zone`, `workersSubdomain`,
  `accessTeamDomain`). `accessTeamDomain` is not in `configSchema`. That is a gap, not dead code; it goes to
  follow-ups.
- Any comment not in the lists, and any old record under `specs/`, `.specify/chores/` or `.specify/bugs/`.

**Follow-ups (PR body):**
- `configSchema` in `scripts/setup-check/schemas.ts` does not validate `accessTeamDomain`, which
  `astro.config.mjs:212` reads.
- D3 picks up the prerender and `_headers` comments listed under "Out".

## Principles touched

- **I (Tests and the Release Gate).** The two changes with behaviour are test-first, each at the unit layer as its
  primary layer:
  - the seed (W4): the `fixture-seed.test.ts` counts change first and fail;
  - the fixture build (W5): the new "copy equals source" test fails first.

  The rest deletes code no caller reaches, config nothing reads, and comments. Those items are
  `no behaviour: n/a`, with typecheck (`astro check` types `astro:env` from the schema) and lint as the guard.
  Every removed assertion is mapped in its item. No check is weakened: the filter is still observed on the fixture
  site, now with the shipped threshold, which makes the tests closer to production.
- **II (Human Review).** Ordinary PR from `drc-agents`; Don approves.
- **V (Content in the CMS).** Only the fixture seed changes, with test-owned literal content (`docs/testing.md`,
  "Real content in tests"). No real entry and no production content is touched.
- **IX (Accessible, Fast and Private).** The four new fixture stories join the sitemap, so the axe and HTML
  validity scans cover them automatically. The budget project measures `/projects/`, which gains four rows (see
  Risks).
- III, IV, VI, VII and VIII are not touched. `machineAccount` is a public account name, not a secret.

## Decisions made in this plan

1. **Stale comments: the honest count is 22 sites in 21 files, not six.** The list is fixed; implementers fix those
   and no others. A site counts as stale when it describes as present a file, server, step or test state that is
   gone. Excluded on purpose: spec-number citations (Decision 6), "ported from the removed …" provenance, and D3's
   prerender and `_headers` comments.
2. **Unused config keys: three.** These are `env.schema.WORKERS_CI`, `env.schema.WORKERS_CI_BRANCH` and
   `setup/config.json` `machineAccount`. Nothing imports `astro:env/server`, and no setup check reads
   `machineAccount` since D1 removed `github-machine-account`. `triggers.crons` and `updateSnapshots` were
   considered and kept (Scope, out).
3. **`BuildEnv` becomes `SiteOriginEnv`.** `site-origin.ts` declares `export interface SiteOriginEnv` with the two
   optional fields, replacing `export type SiteOriginEnv = BuildEnv` and its import. The exported name callers use
   does not change.
4. **The new projects are `fixture-project-01` to `fixture-project-04`,** following the `fixture-post-NN`
   precedent:
   - titles "Fixture project 01" to "04";
   - status `published`, `project_status` `shipped`;
   - dated 2025-05-01, 2025-04-01, 2025-03-01 and 2025-02-01.

   These dates fall between `every-setting` (2025-06-01) and `retired` (2025-01-01). The index order becomes
   `minimal`, `every-part`, `every-setting`, `fixture-project-01` … `04`, `retired`, `retired-named`,
   `retired-to-draft`, `fixture-empty`. Every neighbour pair that PS7 asserts (minimal/every-part,
   retired/retired-named/retired-to-draft/fixture-empty, and fixture-empty last) is unchanged. Only `retired`'s
   previous link changes, and no test asserts it.
5. **They carry no theme (no `taxonomies`),** like `retired-named`. The tests then stay true unchanged:
   - `THEMES` in `projects-seeded.spec.ts`;
   - "exactly one (`minimal`) carries `tooling`" and "`macos` is in use by one other" in
     `projects-filter-seeded.spec.ts`;
   - PI2's "each theme in use once" (each theme button appears once).
6. **Their list picture reuses an existing fixture file:** `/fixture-media/projects/minimal/sample.png`, with
   `minimal`'s `provider` and `id` and an alt text of their own. No new binary is committed; the seed already
   shares picture ids. So each new row draws a picture, and the list-picture `loading` array in PR2/PI1 grows from
   6 entries to 10: `"eager"`, then 9 × `"lazy"`. `fixture-empty`'s picture dangles, so it still draws none.
7. **Each body is three short blocks** (a paragraph, an `h2` "Problem" and a paragraph) with keys unique in the
   file. It uses plain ASCII text, so `font-coverage.test.ts` holds.
8. **The rewrite's coverage moves to two places:**
   - "the fixture site runs the shipped source" (unit, new, in `fixture-site-content.test.ts`);
   - "the seed publishes more projects than the threshold" (unit, new, in `fixture-seed.test.ts`).

   The e2e specs keep observing the filter itself.
9. **`ProjectList.astro`'s `threshold` prop is removed.** No caller passes it (`git grep "threshold="` finds
   none), and only the rewrite made a second value possible. `ProjectList.test.ts` already tests the default.
10. **The `built` flag in `tests/e2e/templates.ts` is dead code.** Every template is `built: true`, so the two
    `test.fixme(!template.built, NOT_FOUND_PENDING)` calls never fire. It goes in W3 with the comment that
    explains it.
11. **The dead `astro:env/server` mocks** in `WayfinderPage.test.ts:92-105` and `ProjectLayout.test.ts:76-99` mock
    a module nothing imports. Robots meta is decided at request time (`site-environment.ts`;
    `site-environment.test.ts:26` says the build variables decide nothing). The assertions stay. Only these go:
    - the `vi.doMock` and `vi.doUnmock` lines;
    - the `vi.resetModules` calls and `afterEach` blocks that exist only for the mocks;
    - "in a main build" in the describe names and the comment.
12. **The D2 row's PR number and final figures** are filled in by the orchestrator after `gh pr create` and before
    auto-merge is armed: "Done in #<PR>: …", as D1 did, in one more commit. W6 writes "Done: …" with the figures
    measured at that point.

## Work items

Each item ends with `bash scripts/run-guarded.sh 600 pnpm run verify:quick` green, plus the targeted files it
names, run under the guard. Playwright items run only the named spec files on the one fixture server (port 4321).
If a sibling worktree holds the port, say so and leave the Playwright run to the orchestrator or CI.

### W1: Delete `src/lib/build-mode.ts` and its test

- [x] Delete `src/lib/build-mode.ts` and `tests/unit/content/build-mode.test.ts`. In `src/lib/site-origin.ts`,
  replace the import on line 9 and the alias on line 17 with `export interface SiteOriginEnv { WORKERS_CI?: string
  | undefined; WORKERS_CI_BRANCH?: string | undefined; }` (decision 3). In `docs/testing.md` line 15, change "101
  files" to "100 files".
- Check first: `git grep -n "isProductionBuild\|BuildEnv"` outside the old records lists only these files.
- Stale comment sites removed with the files: `build-mode.ts:1-4` (cites the deleted
  `src/lib/prune-unreferenced-assets.ts`) and `build-mode.test.ts:1-3` (the same).
- Test: `no behaviour: n/a (deletes a function no code calls; the type move is checked by typecheck)`. Coverage
  mapping: every `isProductionBuild` case covers only the deleted function. How the site origin reads
  `WORKERS_CI` and `WORKERS_CI_BRANCH` stays covered by `tests/unit/site/site-origin.test.ts` and
  `tests/unit/site/astro-config.test.ts:29-50`.
- Run `tests/unit/site/site-origin.test.ts`, `tests/unit/site/astro-config.test.ts`,
  `tests/unit/site/deploy-preview.test.ts` and `pnpm run typecheck`.

### W2: Remove the three unused config keys and the dead mocks

- [x] Remove `WORKERS_CI` and `WORKERS_CI_BRANCH` from `env.schema` in `astro.config.mjs` (lines 196-197) and the
  comment at lines 190-193. Keep the Turnstile comment at 185-189 and the `PUBLIC_TURNSTILE_SITE_KEY` entry
  unchanged. Remove `machineAccount` from `setup/config.json`, `configSchema` in
  `scripts/setup-check/schemas.ts:13`, `SetupConfig` in `scripts/setup-check/types.ts:100` and the `valid` fixture
  in `tests/unit/setup/schemas.test.ts:18`.
- Files, beyond those:
  - `tests/unit/site/astro-config.test.ts`: delete "declares typed env.schema entries for the two Workers Builds
    variables" (lines 100-112) and "gives WORKERS_CI_BRANCH no default …" (lines 114-120). Keep every
    `process.env` reset; the site-origin tests use it.
  - `tests/component/assessment/WayfinderPage.test.ts:92-105` and `tests/component/project/ProjectLayout.test.ts:76-99`:
    drop the dead mock plumbing and keep each assertion (decision 11). In `ProjectLayout.test.ts`, `renderMain` can
    become the file's own `render` (line 35) if its props match; otherwise keep it without the mock.
- Stale comment sites fixed here: `astro.config.mjs:191-193` ("read by src/lib/build-mode.ts") and
  `ProjectLayout.test.ts:76` ("In the indexable (main) build").
- Check first:
  - `git grep -n "astro:env/server"` finds only the two test files;
  - `git grep -n "machineAccount"` finds only the four lines above.
- Test: `no behaviour: n/a (removes schema entries and a config key that nothing reads)`. `astro check` generates
  the `astro:env` types from the schema, so an import of a removed name would fail typecheck. Coverage mapping:
  - The two deleted `astro-config.test.ts` tests pinned the entries being removed; nothing else depended on them.
  - The robots meta assertions in the two component tests stay, word for word.
  - `configSchema`'s required-field, empty-string and `workersSubdomain` tests stay. `pnpm setup:check` still
    validates the committed `setup/config.json` against the schema at run time (`validateSetupJson` in
    `scripts/setup-check/cli.ts`). No unit test parses the committed file; that is unchanged.
- Run `tests/unit/site/astro-config.test.ts`, `tests/unit/site/csp.test.ts`,
  `tests/component/assessment/WayfinderPage.test.ts`, `tests/component/project/ProjectLayout.test.ts`,
  `tests/unit/setup/` and `tests/unit/setup-check/`.

### W3: Fix the stale comments and remove the dead `built` flag

- [x] Fix each site below by deleting or rewording only the stale clause; keep every spec citation and every true
  sentence around it. Change no other comment (memory: open-ended "find similar" briefs cause damage).
  1. `playwright.config.ts:3-8`: drop "and the generated config's `not_found_handling` (dist/server/wrangler.json,
     from wrangler.jsonc)". No config has one (`config-files.test.ts:138-140`). Leave the `public/_headers` clause
     for D3.
  2. `tests/build/production-build.test.ts:171-173`: drop "and no preview or test server runs the production-only
     prune step, so only this build shows what it removed". The prune step is gone
     (`astro-config.test.ts:134`).
  3. `tests/e2e/no-js.spec.ts:113`: drop ", because the real-content server holds no posts". Port 4321 is the only
     server.
  4. `src/live.config.ts:1-3`: drop "Slice 5 installs the CMS and moves no page onto it, so no public route calls
     it yet (N1 …)". Every public route now reads EmDash. Keep the first sentence. Keep the
     `no-content-reads.test.ts` reference only if it still says why this file is allowed (it is in that test's
     `ALLOWED` list).
  5. `src/lib/content-model.ts:3-5`: drop "The file schemas of content still in files keep their own copies … until
     slice 11 removes those schemas." Slice 11 removed them.
  6. `tests/unit/content-model/seed.test.ts:3` and `:187`: "the constants the file schemas export" becomes "the
     constants `src/lib/content-model.ts` exports". That is where the test imports them from.
  7. `tests/e2e/home-about-seeded.spec.ts:15-16`: drop the two lines ("arrive in Phase 8 … not yet built"). The
     items are seeded.
  8. `tests/e2e/posts-preview-seeded.spec.ts:17-18`: drop "Until the page exists these cases fail at the link,
     which is the data path not yet built."
  9. `tests/e2e/templates.ts:9-11`: drop the paragraph about Phase 7 and `fixme`. Remove the `built: true` property
     from every `TEMPLATES` row (lines 39-59) and `NOT_FOUND_PENDING` (line 62). Remove
     `test.fixme(!template.built, NOT_FOUND_PENDING);` and the `NOT_FOUND_PENDING` import from
     `tests/e2e/geometry.spec.ts` (lines 26 and 37) and `tests/e2e/no-js.spec.ts` (lines 9 and 88).
  10. "Failing until Phase 7 (…)." in the header of seven component tests: `tests/component/post/CardGrid.test.ts:2`,
      `FeaturedGrid.test.ts:2`, `LeadStory.test.ts:3`, `PostCard.test.ts:3`, `PostHero.test.ts:3`,
      `PostLayout.test.ts:3` and `RelatedPosts.test.ts:2`. Drop that sentence only.
  11. `tests/component/post/fixtures.ts:21-22`: drop "Phase 7 (T043) makes this shape the one `PostSummary`; until
      then the cards still read `src`, so tests that use these fixtures fail at run time, not at type-check time."
      `PostSummary.featureImage` is the EmDash value now (`src/lib/content/post-summary.ts:22`).
- Before editing, run `pnpm exec playwright test tests/e2e/geometry.spec.ts tests/e2e/no-js.spec.ts --list` (no
  server needed) and keep the count. Run it again after the edit; it must match.
- Test: `no behaviour: n/a (comments; test.fixme(false) never fires, so removing it and the always-true flag changes
  no test)`. Typecheck and lint show nothing else reads `built` or `NOT_FOUND_PENDING`.
- Run `pnpm run typecheck`, `pnpm run lint`, the `--list` comparison, and the seven component files plus
  `tests/unit/content-model/seed.test.ts`. The build test file is not run: it holds a comment-only change and costs
  one production build. CI runs it.

### W4: Seed four more published fixture projects

- [x] Test-first. Change the unit counts, see them fail, then add the four entries of decisions 4 to 7 to
  `content.projects` in `seed/fixtures.json`, after `every-setting`. Then update the e2e expectations and the docs
  figure.
- Order:
  1. `tests/unit/content-model/fixture-seed.test.ts`:
     - line 97: `toHaveLength(8)` becomes `toHaveLength(12)`;
     - lines 330-336: rename the test "has eleven published projects and one draft" and add the four slugs to the
       sorted list;
     - add, in the same describe, "publishes more projects than PROJECT_FILTER_THRESHOLD, so the fixture index
       shows the filter with the shipped threshold". It imports `PROJECT_FILTER_THRESHOLD` from
       `src/config/projects.ts` and asserts the published count is greater.

     Run the file and see the first two fail. The new test fails too, at 7 against 10.
  2. Add the four entries. Copy the shape of `minimal` for the required fields (`title`, `problem` of at most 140
     characters ending in `.`, `description`, `date`, `project_status`, `list_image`), with a three-block `content`
     and no `taxonomies`.
  3. Run the file again; all pass, including `validateSeed` and the unique-id, media-file and reference-order
     checks.
  4. `tests/e2e/projects-seeded.spec.ts`:
     - lines 5-8: the header list of published projects, in the new order;
     - line 28: the comment, "eleven";
     - line 29: `PUBLISHED` in the new order;
     - line 57: the test title, "eleven";
     - line 66: the `loading` array, 10 entries (decision 6);
     - line 463: the test title, "eleven";
     - line 597: the comment, "eleven".

     `THEMES` (line 33) and PS7 (lines 209-224) stay unchanged (decisions 4 and 5).
  5. `tests/e2e/projects-filter-seeded.spec.ts`: line 5, "eleven published projects"; line 11, `ALL = 11`.
     `TOOLING` stays `1`.
  6. `docs/testing.md:310`: "8 projects (7 published and the draft `draft`)" becomes "12 projects (11 published and
     the draft `draft`)". Line 346 ("82 tests") stays, because no test is added or removed in that spec.
- The threshold rewrite is still in place during this item, so the filter shows either way and the suite is green.
- Test: new-first, unit layer as primary (the seed is test-owned data and `fixture-seed.test.ts` is its home).
  The e2e changes are expectation updates for the new data, not new tests. No assertion is removed.
- Run `tests/unit/content-model/fixture-seed.test.ts`, `tests/unit/site/font-coverage.test.ts`,
  `tests/unit/site/fixture-site-content.test.ts`, then
  `bash scripts/run-guarded.sh 1200 pnpm exec playwright test tests/e2e/projects-seeded.spec.ts tests/e2e/projects-filter-seeded.spec.ts tests/e2e/projects-preview-seeded.spec.ts tests/e2e/empty-entries-seeded.spec.ts --project=e2e`.

### W5: Stop the fixture build rewriting the threshold

- [x] Test-first. Add the "copy equals source" test, see it fail, then remove the rewrite.
- Order:
  1. `tests/unit/site/fixture-site-content.test.ts`: replace the describe "the fixture site's filter threshold"
     (lines 39-58) with a describe "the fixture site's source". It holds one test: "copies every file under src/
     unchanged, and adds only the four fixture-only pages". After `prepareFixtureSite(root)` it lists every file
     under the repository's `src/` and the copy's `src/`. It asserts:
     - each repository file is byte-identical in the copy;
     - the copy's extra files are exactly `src/pages/header-probe.astro`, `src/pages/empty-listing-probe.astro`,
       `src/pages/preview-link.ts` and `src/pages/media-record.ts`.

     Remove the `lowerFilterThreshold` import. Run the file; the new test fails on `src/config/projects.ts`.
  2. `scripts/build-fixture-site.ts`: delete `FIXTURE_FILTER_THRESHOLD` and `lowerFilterThreshold` (lines 13-22),
     the call and its comment (lines 85-87), and any import left unused (lint names it).
  3. `src/config/projects.ts`: delete the comment lines 2-3 about the fixture build (the stale comment this change
     creates). Keep line 1 and the constant.
  4. `src/components/project/ProjectList.astro`: remove the `threshold` prop (lines 13 and 16) and pass
     `PROJECT_FILTER_THRESHOLD` to `showsThemeFilter` directly (decision 9).
  5. `tests/e2e/projects-seeded.spec.ts:74`: the PI2 title "shows at the fixture threshold" becomes "shows above
     the threshold of 10".
  6. Run the unit file again; it passes.
- Test: new-first, unit layer as primary (what the fixture build copies is a property of `prepareFixtureSite`).
  Coverage mapping for the removed tests:
  - "is 0 in the copy": replaced by the new test, which is stronger (no file differs).
  - "stays 10 in the repository": `tests/unit/content/filter-logic.test.ts:15-16`, unchanged.
  - "fails loudly when the constant is not found exactly once": covered only the deleted `lowerFilterThreshold`;
    nothing to map.
  - The behaviour "the filter shows on the fixture site" is still observed in the browser, now with the shipped
    threshold:
    - `projects-seeded.spec.ts` PI2 (`project-filter[data-ready]` count 1, line 76);
    - every `projects-filter-seeded.spec.ts` test that waits for `project-filter[data-ready]`;
    - the unit guard added in W4 (published count greater than the threshold).
  - "plain list at 10, filter at 11" stays in `tests/component/project/ProjectList.test.ts`.
- Run `tests/unit/site/fixture-site-content.test.ts`, `tests/unit/content/filter-logic.test.ts`,
  `tests/component/project/ProjectList.test.ts`, then
  `bash scripts/run-guarded.sh 1200 pnpm exec playwright test tests/e2e/projects-seeded.spec.ts tests/e2e/projects-filter-seeded.spec.ts --project=e2e`.
  The Playwright web server rebuilds the fixture site, so this run uses the build without the rewrite.

### W6: Measure and update row D2

- [x] Run every acceptance command and record the after figures. Replace the "Removes or saves" cell of row D2 in
  `docs/complexity-review.md`: keep the text there, then add "Done: …", as D1 and C3 do. Cover:
  - What went:
    - `build-mode.ts` and its test;
    - the two `env.schema` entries and `machineAccount`;
    - the dead `built` flag and the dead `astro:env/server` mocks;
    - the threshold rewrite and the unused `threshold` prop.
  - What changed: the fixture seed has eleven published projects, so the fixture build copies `src/` unchanged and
    tests run the code that ships.
  - Where the row was wrong (see the next section):
    - `build-mode.ts` was not imported only by its test, since `site-origin.ts` imported its type;
    - "six comments" was 22 sites in 21 files;
    - the row named no config keys, and three were found.
  - The measured lines, from `git diff --stat origin/main...HEAD` limited to code (`src`, `scripts`,
    `astro.config.mjs`, `playwright.config.ts`, `setup`) and to tests (`tests`), with the seed (`seed/fixtures.json`)
    stated on its own as added lines.
  - What was kept on purpose: `triggers.crons`, `updateSnapshots`, and the spec-citing comments.
- The orchestrator changes "Done:" to "Done in #<PR>:" and fills in the final figures in one more commit, after
  `gh pr create` and before arming auto-merge (decision 12). Say so in the summary.
- Leave every other row alone.
- Test: `no behaviour: n/a (docs)`. `tests/unit/site/docs-named-paths.test.ts` must stay green. The row must name no
  deleted path as if it exists. A path named as removed is fine only if that test allows it; otherwise name the
  file without its path, as row D1 does.
- Run `tests/unit/site/docs-named-paths.test.ts`.

## Claims in row D2 checked against the tree

- "`src/lib/build-mode.ts` (imported only by its own test)": **partly true.** `isProductionBuild` has no caller
  outside its test, but `src/lib/site-origin.ts:9` imports the `BuildEnv` type, and `astro.config.mjs:192` names
  the file in a comment. Deleting it needs the four-line interface moved (W1).
- "unused config keys": **true; the row names none.** There are three: `env.schema.WORKERS_CI`,
  `env.schema.WORKERS_CI_BRANCH` (nothing imports `astro:env/server`; only two dead test mocks name it) and
  `setup/config.json` `machineAccount` (no reader since D1). `wrangler.jsonc` `triggers.crons: []` looks unused
  but is deliberate.
- "six comments that describe files or behaviour that no longer exist": **the count is 22 sites in 21 files:**
  - `build-mode.ts:4` and `build-mode.test.ts:2-3` (the deleted prune module);
  - `astro.config.mjs:191-193`;
  - `ProjectLayout.test.ts:76`;
  - the 18 sites of W3: `playwright.config.ts`, `production-build.test.ts`, `no-js.spec.ts`, `live.config.ts`,
    `content-model.ts`, `seed.test.ts` (two sites), `home-about-seeded.spec.ts`, `posts-preview-seeded.spec.ts`,
    `templates.ts`, seven post component tests and `post/fixtures.ts`.

  `src/config/projects.ts:2-3` becomes stale with W5 and is fixed there. `src/lib/cms/pages.ts:50`, flagged by an
  earlier plan, cites a spec rule and stays.
- "seed eleven fixture projects": **true.** `showsThemeFilter` is strictly greater-than (`themes.ts:16-17`), and
  the index counts published projects only (`projects/index.astro:51`). The seed has 7 published, so it needs 4
  more.
- "About 100 lines": not settled until W6 measures it. The deletions alone come to about 57 (build-mode) + 21
  (tests pinning the keys) + 20 (rewrite and its tests) + 22 (`built` flag) lines. The seed adds about 200 lines of
  JSON.

## Risks

- **CI time.** The four new stories join the sitemap. The sliced a11y scan gains 16 axe scans (4 addresses × 2
  widths × 2 themes), and the HTML validity and SEO sitemap checks gain 4 addresses each. The loops over
  `PUBLISHED` in `projects-seeded.spec.ts` take 4 more page loads each. Expect a few seconds of wall time; the test
  count does not change.
- **Budget on `/projects/`.** The index gains four rows. Their pictures are lazy and reuse one small PNG, but rows
  near the top at the mobile viewport may load. If the budget project fails on transfer size, stop and report;
  do not raise a limit.
- **Hand-edited fixture JSON.** `fixture-seed.test.ts` runs `validateSeed` and the id, key, media and
  reference-order checks, so a malformed entry fails at the unit layer before any browser run.
- **Port 4321.** A sibling worktree's Playwright run holds the same port. W4 and W5 then cannot run their e2e files
  locally, and the orchestrator or CI runs them (memory: parallel worktree Playwright port collision).
- **The `env.schema` removal changes the production build's `astro:env` module.** Nothing imports the server
  entries, and typecheck proves that. `PUBLIC_TURNSTILE_SITE_KEY` and its Workers Builds rule are unchanged and
  keep their three tests.
- **Shared files across items.** `projects-seeded.spec.ts` is edited in W4 and W5, and `astro.config.mjs` in W2
  only. The items run in order on one branch, so they do not conflict.
