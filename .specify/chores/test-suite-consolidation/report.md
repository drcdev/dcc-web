# Review: test-suite-consolidation (issue #225)

Fresh-eyes review of `chore/test-suite-consolidation` against `origin/main` (commits `d6860dde` to `b135f411`),
2026-12-07. Read-only. The plan's ticks and result notes were checked against the tree, not taken on trust. The
review subagent could not write this file, so the orchestrator saved its text here.

## Summary

W1 to W11 are done as planned, and all six mechanical acceptance criteria pass. The CI tiers lose nothing, the
moved build is safe, and every old build `it` is placed. One W1 mapping row (RM2) is false: see C1.

Counts: CRITICAL 1, HIGH 0, LOW 9.

## Findings

### CRITICAL

**C1. The W1 mapping for RM1/RM2 cites a guard that does not cover it.** The row is at `plan.md:202-203`.

- **What was deleted.** `tests/unit/site/file-content-removed.test.ts` RM2 (`origin/main`, lines 67-115) failed
  whenever tracked text named any of: `src/content/`, `content.config`, `astro:content` (outside
  `src/live.config.ts`), `getCollection(` or `getEntry(`.
- **What the mapping claims.** It says N1 holds that only `src/lib/cms/` reads content.
- **What N1 actually covers.** N1 is at `tests/unit/site/no-content-reads.test.ts:22-26`. It bans only EmDash
  imports, `getLiveCollection`/`getLiveEntry`, and the `CONTENT_DB` and `MEDIA` bindings. Its line 49 asserts that
  an `astro:content` import is not a violation.
- **Why RM4 does not cover it either.** RM4 in `astro-config.test.ts` bans the MDX integration and Markdown
  options. Astro's `glob()` loader reads `.md` files without either.
- **The result.** Someone could add a `src/content.config.ts` with a file collection and call
  `getCollection("posts")` in a page, and no test would fail. `git grep getCollection -- tests` finds no remaining
  guard.
- **Why CRITICAL even though it is disclosed.** The plan's Risks section says the absence guards are gone. But this
  mapping row is false as written, and the plan's own goal says no live check is weakened.

What to do: add a trimmed guard at the unit layer, about 15 lines in `no-content-reads.test.ts` or
`astro-config.test.ts`:

- `src/content.config.ts` and `src/content/` do not exist.
- No file under `src/` or `worker/src/` matches `/\bgetCollection\(|\bgetEntry\(/`.
- `astro:content` stays allowed in `src/live.config.ts`.

Then correct the mapping row. The other RM2 terms are covered by RM3/RM4, or they guarded code that is deleted.

### HIGH

None.

### LOW

1. The W1 mapping (`plan.md:198-210`) leaves out three deleted rows: `file-based-pages-removed` (`schema-fields.ts`
   has no `navField`, and the live `build-mode.ts` has no `includeDrafts`/`isIndexableBuild`); `no-post-files` (the
   scan for banned components and shiki); `no-post-files` (no posts collection, which closes with C1). The arguments
   hold; add the rows to the table.
2. `tests/build/production-build.test.ts:5` says "one build instead of four"; there were five.
3. `docs/design-source.md:62` still lists `errors.ts`, `file-format.ts`, `dates.ts` and `PageContentError`;
   `errors.ts` was deleted on this branch.
4. The new test title at `tests/unit/site/config-files.test.ts:549` claims "every spec outside the other four in
   e2e" but checks only the five project names.
5. `docs/testing.md:240` says "82 shots, each at two widths and in two themes". The 82 already includes the widths
   and themes.
6. Two wording slips in `docs/testing.md`: line 26, "Every project depends on `fixture-seed`" should say "every
   other project"; line 18, `test:e2e` runs all five projects, not only E2E.
7. `docs/testing.md:297` is one very long, unwrapped line.
8. The chore, squash and tweak `SKILL.md` files now say "full gate (full)"; drop the "(full)". No shared block is
   restated.
9. Two counts that look wrong but are not: W8 touched 25 spec files, not 22 (all 52 changed lines are comments);
   `docs/testing.md` says "16 test files" for the Worker layer but its measurement says 17. Both are right (two
   worker projects); add a note.

## Checks, item by item

**1. Scope.** W1 to W11 are done as planned. Edits outside the plan are comment-only and in scope:
`src/config/injected-routes.ts:5`, `tests/fixtures/server/{empty-listing-probe.astro,media-record.ts,preview-link.ts}`
and `docs/design-source.md:68-72`. The "Real content in tests" heading keeps its `origin/main` name; 8 spec comments
cite it. `src/` changes are comment-only, apart from W4. In `addresses.ts`, `postHref` and `projectHref` are
byte-identical, and their importers (`ProjectRow.astro`, `StoryNav.astro`, `src/lib/feed.ts`) still resolve. Nothing
still imports `errors.ts`, `contentError`, `PageContentError` or the four path helpers. Triage condition 1 holds.

**2. Coverage mappings.**

W1: RM3 moved to `astro-config.test.ts:138`. RM5 is held by the PW1 rows at `config-files.test.ts:409,416`. RM7
guarded an amendment that is done. The `fixture-site-content` rows guarded `src/content/` and
`tests/helpers/content.ts`, both gone. RM1/RM2: see C1. The omitted rows are LOW 1.

W2 and W4: the deleted rows tested only deleted code.

W5/W6, each old build `it`:

| Old row | Where it is now |
|---|---|
| local-site "builds" | removed, argument (c) |
| local-site frame rule | `headers.test.ts:23` |
| local-site career script | removed, argument (a) |
| local-site fonts + production-build "eight font faces" | merged at `production-build.test.ts:225` |
| on-demand "builds" / PB1 main | `:145` |
| (b) pictures | `:211` |
| (d) prune | `:170` |
| (c) no prerendered home/About, extended to Projects and stories | `:277` |
| post allowance / Projects page / project story | `:250` / `:257` / `:262` |
| `it.each` over six routes | `:267` |
| GW3 | `:287` |
| bare domain | `:295` |
| FR-006a, bundle half | `:305` |
| FR-006a, source half | `prerender.test.ts:27` |
| copied into the fixture build | `fixture-site-content.test.ts` (new `it.each` plus the existing probe row) |
| `_emdash` absent | `prerender.test.ts:21-24` |
| GW4 | `:331` |
| EmDash sitemap/robots | `:341` |
| G12 | `:353` |
| `_headers` | `:375` |
| deploy config (second build) | folded in via the override, `:381` |
| PB2 / PB3 / admin | `:151` / `:164` / `:203` |
| preview "builds" | removed, argument (b) |

The three argued removals:

- **(a) holds.** GW3 asserts there is no `.html` in the production build, and `prerender.test.ts:31` requires the
  literal `export const prerender = false;` in every page file whatever the environment. Nothing is lost.
- **(b) holds for the PR gate.** `scripts/site-check/preview.ts:40-45` fails when the real Workers Builds preview
  check run did not succeed or did not appear within 20 minutes. That build is more faithful than the old simulated
  one. Two things are lost, both acceptable: local `verify` makes no preview-mode build, and a push to `main` runs no
  crawl. CI on the PR is the gate, and the branch origin is unit-tested in `astro-config.test.ts`.
- **(c) holds.** The gate's `pnpm run build` is a default-environment build of the real repository, including the
  real `wrangler.jsonc`, and the Playwright fixture build is default-environment too. Nothing is lost.

W7: the mapped rows are where the plan says: `changed-paths.test.ts:77-87, 144, 193, 241`;
`verify-needs.test.ts:49, 60`; `workflows.test.ts:92-100`.

W8: 1082 = 319 + 763.

**3. No check weakened.**

- No tier lost. `origin/main`'s `decide()` never returned `content-only`, so every path that ran full still does.
- `changed-paths.ts` still fails closed. It returns full for non-PR events, a failed diff, an empty diff and
  anything unrecognised.
- `verify-needs.ts` still requires all four jobs. It allows a skip only for build-tests and e2e on the skip-safe and
  docs tiers, and it now fails an unknown tier.
- The full tier still runs everything: `static` (lint:secrets, lint, typecheck, unit, worker); `build-tests` (build,
  then the build tests); `e2e` (e2e/a11y/visual, budget, and the preview crawl on PRs).
- Nothing in `e2e` needs the moved build's `dist/`. The Playwright web server builds `.cache/fixture-site` from
  copied sources (`playwright.config.ts:34`, `build-fixture-site.ts:82`). `budget.spec.ts` reads no `dist/`.
  `preview.ts` reads only the remote preview and `setup/config.json`. The build tests copy only the
  `src`/`public`/`setup`/config files (`site-build.ts:51`).
- Local `verify` (`package.json:33`) still runs everything CI runs except the PR-only crawl, as before.

**4. Playwright.** Five projects; every non-setup project depends on `fixture-seed`. `e2e` uses `testIgnore` to skip
the other three projects' specs. `config-files.test.ts:489` (every spec in exactly one project) passes. `--list`
under the guard: "Total: 2028 tests in 46 files", `RUN_EXIT=0`. `--project=e2e` lists 1083, which is 1082 plus the
setup dependency.

**5. Layers.** The moved rows are unit tests: one reads `public/_headers`, one checks repository file facts, and one
runs `prepareFixtureSite` on a temp folder. Each is the cheapest layer that can see it. The build rows stay in the
build layer.

**6. Shared blocks.** None is restated. The skills' tier references match `_shared/verify-gate.md` (wording nit:
LOW 8).

**7. `docs/testing.md` against the tree.** Correct: 128 unit and 61 component files; 190 Vitest files including the
build file; 16 Worker test files; 5 projects; e2e 1082, a11y 793, budget 70, visual 82, setup 1; 2028 in 46 files;
the tier and job tables; what `verify:quick` runs; `maxWorkers: 2`; port 4321; the build-project bullets. Errors:
LOW 5, 6, 9. The roadmap's slice 12 status, its corrected bullets and the 164 count are right, and so is the
`CLAUDE.md` sentence. `AFTER-PENDING` appears exactly twice: `docs/testing.md:295` and `docs/emdash-roadmap.md:957`.

Stale-reference grep: `content-only`, only the three hits judged under item 8; `test:build:content`, only the
`workflows.test.ts` assertion that it is absent; `migrate-content`, `FIXTURE_SITE_SPECS`, the `sections` project,
none; `local-site.test`, only "ported from the removed" history in `pages-seeded.spec.ts:335, 394, 445`;
`on-demand-routes.test`, none; `errors.ts`, `design-source.md:62` (LOW 3).

**8. Acceptance criteria.**

1. PASS.
2. PASS. The three hits are legitimate: `tweak/SKILL.md:3` means a content edit, not the tier;
   `verify-needs.test.ts:60-62` asserts the unknown tier fails; `workflows.test.ts:99` asserts `ci.yml` lacks the
   word.
3. PASS.
4. PASS (2028 / 2028).
5. PASS (`buildSite(` count = 1).
6. PASS (82 + 82).

**9. Baselines.** 22 files changed: 12 darwin (footer desktop in both themes, the four project rows on desktop in
both themes, the retired story header on phone in both themes) and 10 linux (the footer and the project rows). The
size changes are 1 to 223 bytes, and the counts are 82 + 82. Nothing in the diff can move a render: no style,
template, component, `public/`, `astro.config.mjs` or `visual.spec.ts` change. The deltas are encoding and
anti-aliasing noise within the threshold, consistent with drift checks that rewrote nothing.

**10. Prose.** The rewritten docs are plain and accurate, with no inflated claims. The only false or vague
statements are LOW 5 and 6.

Cheap check run under the guard: `vitest --project unit tests/unit/ci tests/unit/site
tests/unit/content/addresses.test.ts` passed 43 files and 951 tests (`RUN_EXIT=0`).

## Measurement

Taken by the orchestrator under the guard, as the plan's Acceptance prescribes; the review did not repeat it.

| Gate | Before (base `4736f3b0`) | After (`2584f068`) |
|---|---|---|
| Local `pnpm run verify` | real 303.22 s | real 268.44 s |
| Local `pnpm run test` | real 93.07 s | real 70.18 s |
| Vitest | 208 files, 3335 tests | 190 files, 2922 tests |
| Worker | 17 files, 247 tests | 17 files, 247 tests |
| Playwright | 2028 | 2028 |

All runs had `RUN_EXIT=0` and no `RUN_KILLED=`. CI before was 7:59 (run 47988143044), against a median of 10:06; CI
after is pending the PR run.

The drop adds up. The 18 fewer files are exactly the deleted Vitest files. The 413 fewer tests are roughly
accounted for: 266 plain `it` calls and about 140 `it.each` rows in deleted files, less about 26 rows added, an
estimated net drop of about 405. None is unexplained.

## Follow-ups for the PR body

- Fix C1.
- Fold in LOW 1 to 9, or defer them to #226.
- Fill `AFTER-PENDING` from the PR's last green full-tier run, minus the crawl step, and compare it with 10:06 and
  7:59. If it is not under 7:59, Playwright sharding of `e2e` becomes its own chore.
- [PREVIEW-CHECK] items as in the plan: the first full-tier push to `main`; the Linux baselines passing on the PR's
  CI; the PR's preview crawl, which now carries "the preview build builds".
- Slice 13 (#226): retire `/content`, including `tweak/SKILL.md:3` and the `_shared/` mentions; write the writing
  guide; overhaul `docs/operations.md`.
