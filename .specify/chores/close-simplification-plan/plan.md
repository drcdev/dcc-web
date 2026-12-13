# Chore plan: close-simplification-plan (phase F of `docs/complexity-review.md`, no issue)

## Goal

Close the simplification plan in one pull request: do the cut-down phase F list Don set on 2026-12-12 and delete
`docs/complexity-review.md`. Don's decisions, not reopened: F1 no build (Don takes a backup by hand each month); F2
dropped; F3 one test only; F4 dropped; F5 closed as it is (each private-table read already has a seeded test); F6 no
build, and the two PDFs in `public/files` stay because live content links to them. The one open step after this PR
is Don's own run of `node scripts/operations/model-change.ts baseline <backup directory>` on a production backup
(`docs/operations.md`, "Changing the content model", step 5).

## Acceptance

Before: `origin/main` at 7eb4207d, measured 2026-12-12 on this branch with no changes.

1. A unit test lists every file under `src/pages` and fails if one is neither matched by `CACHE_ROUTES` nor in a
   named exception list (before: no such test; 16 page files, 11 match, 5 are exceptions).
2. `git grep -nE '2592000|max-age=300' -- tests` goes from 9 lines to 2: the deliberate pin at
   `astro-config.test.ts:317` and the unrelated fake response at `middleware.test.ts:96`.
3. `rg -U -c '6\s+minutes' docs` goes from 2 (`docs/writing.md`) to 0; `git grep -n 'offsite export' -- docs` from 1
   to 0.
4. `.claude/skills/speckit-{analyze,checklist,converge}` gone (3 files, 917 lines); `git grep -nE
   'speckit-(analyze|checklist|converge)|after_(analyze|checklist)' -- . ':!specs/' ':!.specify/chores/'
   ':!.specify/bugs/'` goes from 22 lines to exactly 4, all kept on purpose: `.specify/templates/checklist-template.md`
   (2, core template) and `.specify/extensions/git/config-template.yml` (2, install template, left as shipped).
5. `git grep -n updateSnapshots` outside records goes from 4 lines (config, its test, the plan doc) to 0.
6. A request for a missing file under `/_astro/` keeps its own `Cache-Control` (no `immutable`), asserted by one new
   unit case.
7. `docs/complexity-review.md` is deleted (218 lines); `rg -n complexity-review docs CLAUDE.md .claude scripts src
   tests` outside the file itself goes from 3 lines (`docs/operations.md:441`, `docs/testing.md:14,213`) to 0. Tracked files go from 1,393 (before this plan) to 1,389 + this plan.
8. The targeted Vitest files pass under the guard, `pnpm run verify:quick` passes, and CI's `verify` is green.

## Scope

- **In:** the nine items of Don's list, grouped below.
- **Out (Don's limits):** no new script, doc or test beyond the F3 test and the `/_astro/` case; no lifetime change
  and no test of EmDash's purge call; no build for F1, F2, F4, F5 or F6; nothing in the EmDash admin; old records
  under `specs/` and `.specify/{chores,bugs}/` stay as written; no follow-up PR that only records status or figures.
  `docs/operations.md:248-249` ("A copy outside the account is a follow-up.") is not on the list and stays.
- **Follow-ups (PR body):** none new.

## Principles touched

- **I. Tests:** the F3 test and the `/_astro/` case are new-first (the `/_astro/` case seen to fail first; the F3 test
  passes on today's tree by design, so it is checked by temporarily removing one rule and seeing it fail). Removed
  checks carry a mapping (W3). Replacing literals keeps every check (W1).
- **IV. Architecture:** no route, cache rule or lifetime changes; `CACHE_ROUTES` is unchanged.
- **VII. Security headers:** the header contract and `public/_headers` stay byte-equal; only the application to an
  error response changes.
- **Size bound:** no visible change, no new route, dependency, CI or constitution change, no new script. Small.

## Work items

### W1: F3 coverage test and `CACHE_LIFETIME` imports

- [x] Add the coverage test, then replace the repeated literals.
  - Files: `tests/unit/site/astro-config.test.ts` (one new `it` in "on-demand platform settings": read `src/pages`
    recursively, turn each file into its route pattern (strip extension and `index`), expect it in `CACHE_ROUTES` or
    in `UNCACHED`, a named list with a reason each: `/404` and `/500` (no-store answers), `/sitemap-[collection].xml`
    (301 or 404, `no-store`), `/writing/topics/drift/[...page]` and `/writing/topics/convergence/[...page]` (301
    forwards, `no-store`, `src/lib/topic-redirects.ts`); also expect every `UNCACHED` entry to still exist so the list
    cannot go stale. About 15 lines. Line 320: `toEqual({ ...CACHE_LIFETIME })`; line 317 stays as the one pin of the
    decided values. `tests/e2e/{posts-preview-seeded,projects-seeded,home-about-seeded}.spec.ts`: import
    `CACHE_LIFETIME` from `src/config/cache.ts` and build the `max-age=`/`stale-while-revalidate=` strings from it.
  - Test: new-first, layer unit (the cheapest that can read the file tree and the config). Literal replacement:
    existing; each assertion still checks that the header reaches the response with the configured values, and the
    values themselves stay pinned once at line 317.
  - Commands: `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/site/astro-config.test.ts`;
    the three seeded specs under `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=e2e <files>`
    (leave to CI if a sibling holds port 4321).

### W2: `/_astro/` 404 keeps its own Cache-Control

- [x] Qualifies (about 2 lines and one test). In `applyHeaderContract` (`src/lib/header-contract.ts`), skip the
  contract's `cache-control` when `response.status >= 400`, so a missing file keeps the `no-store` that
  `answerNotFound` sets; update the function's doc comment and the `HEADER_RULES` comment ("`/_astro/*` on a miss").
  - Test: new-first, layer unit: `tests/unit/site/header-contract.test.ts`, one case: a 404 `Response` with
    `cache-control: no-store` through `applyHeaderContract` at `/_astro/missing.js` keeps `no-store` and still gets
    the `/*` headers. Existing must pass: `header-contract.test.ts` (byte parity with `_headers` unchanged),
    `tests/unit/site/middleware.test.ts`, `tests/e2e/headers.spec.ts`.
  - Commands: `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/site/header-contract.test.ts tests/unit/site/middleware.test.ts`.

### W3: Remove the three unused Spec Kit skills and `updateSnapshots`

- [x] Delete `.claude/skills/speckit-{analyze,checklist,converge}/`. Remove the `after_checklist` and
  `after_analyze` hooks from `.specify/extensions.yml`, `.specify/extensions/git/extension.yml`,
  `.specify/extensions/git/git-config.yml` and the two rows of `.specify/extensions/git/README.md`; drop the three
  entries in `.specify/integrations/claude.manifest.json`; recompute the git `manifest_hash` in
  `.specify/extensions/.registry` as `sha256:` + `shasum -a 256 .specify/extensions/git/extension.yml` (precedent:
  `.specify/chores/remove-unused-speckit-tooling/plan.md`). Leave `config-template.yml` and
  `.specify/templates/checklist-template.md` (shipped templates). In `tests/unit/ci/changed-paths.test.ts`, replace
  the deleted-skill samples (`deliver`, `tweak`, `squash`, `chore`, `_shared/*`) with live paths of the same class
  (`speckit-plan/SKILL.md`, `speckit-git-commit/SKILL.md`, `speckit-bug-fix/SKILL.md`, `change/frame.md`,
  `speckit-tasks/SKILL.md`), keeping each list's length. `playwright.config.ts`: remove `updateSnapshots` and its
  comment.
  - Test: `tests/unit/site/config-files.test.ts` "never auto-updates snapshots" and the `updateSnapshots?` type
    field are removed. Mapping: no `toHaveScreenshot`/`toMatchSnapshot` call and no `*-snapshots` directory remains,
    so the option guards nothing; destination none. `changed-paths.test.ts` is existing (same classes, live samples).
    The rest is `no behaviour: n/a (unused skills and their hooks)`.
  - Commands: `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/ci/changed-paths.test.ts tests/unit/site/config-files.test.ts`;
    parse the three YAML files and the JSON files after editing.

### W4: Docs and comment fixes, delete the plan document

- [x] `docs/operations.md:255-256`: "Nothing runs on a schedule; a scheduled offsite export is a follow-up." becomes
  "Nothing runs on a schedule: Don takes the monthly backup by hand." `docs/writing.md:95` and `:140-141`: replace
  "within 6 minutes" with the `docs/operations.md` wording (shows after the first visit once the 5 minutes are up,
  which still gets the old copy, or after the next deploy). `src/config/topics.ts:7-9`: drop "and a route in
  src/config/injected-routes.ts"; say the series route, its cache rule and its injected-route class follow from the
  list. Delete `docs/complexity-review.md`; reword `docs/operations.md:441` ("What the routine settled:"),
  `docs/testing.md:14` (state the reason for skipping the old records without "decision 6") and `docs/testing.md:213`
  (drop "(B3 in ...)").
  - Test: `no behaviour: n/a (documentation and a comment)`; `tests/unit/site/docs-named-paths.test.ts` proves no
    doc names the deleted file.
  - Commands: `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/site/docs-named-paths.test.ts`,
    then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`.

## Risks

- Seeded Playwright specs fail with connection errors when a sibling worktree holds port 4321; leave them to CI.
- A Spec Kit update or git-extension reinstall brings the removed skills and hooks back; `CLAUDE.md` already says to
  delete them again.
- The F3 test's file-to-pattern mapping is simple; a future page with an unusual name may need the mapping widened,
  which the test's failure message makes plain.
