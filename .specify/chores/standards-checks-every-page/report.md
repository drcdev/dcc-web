# Review report: standards-checks-every-page (issue #263)

Fresh-eyes review of `git diff origin/main...HEAD` (commits `47e510c7` to `6516059e`) against
`plan.md` and constitution 6.0.0. The review subagent could not write this file, so the
orchestrator saved the text it returned. The work-item section is shortened; the findings,
coverage and measurement are as returned.

## Summary

Every work item W1 to W7 is done as planned, and nothing in the diff falls outside the plan's
scope. Every test the plan names is present at the layer it names. The W2 removals match the
plan's seven rows exactly. A grep of every removed `it`/`test`/`expect` line finds nothing else
removed except fixed pins moved for the new entries. Each coverage mapping holds, with the
precision given below for banner and contentinfo. The heading-order exception is filtered per
node and per address. `html-validate:standard` is the stock preset with no rule turned off, and
the e2e check fails on any error. The only `src/` change (W5) hides only a picture that was
already broken. No CRITICAL or HIGH finding. Nine LOW findings, mostly stale comments, missing
commit-message evidence and one inaccurate docs sentence.

Counts: CRITICAL 0, HIGH 0, LOW 9.

## Checks run

- `vitest run` on `html-validity.test.ts`, `rss-feed-check.test.ts`, `cms/posts.test.ts`,
  `cms/projects.test.ts`, `content-model/fixture-seed.test.ts`: 5 files, 118 tests, all pass.
- `eslint` on every changed `.ts` file: clean.
- `playwright test --list`: 1183 tests in 39 files (`a11y` 317, `e2e` 846, `budget` 19,
  `fixture-seed` 1). These match `docs/testing.md`.
- A throwaway Chromium probe (not committed) showed both new scan assertions can fail:
  `h1:not(main h1)` counts 1 for an `h1` in `header`, and the first-heading read gives `H2` when
  a `header` `h2` comes before the `main` `h1`.
- `grep -rn wcag2a tests/e2e` finds the tag list only in `axe.ts`, and no `disableRules` call
  exists. The one `withRules` call is F9's `color-contrast`, which the plan keeps.
- `ci.yml`, `playwright.config.ts`, `vitest.config.ts` and `tests/unit/ci` are unchanged.
- The lockfile adds `html-validate@10.17.1` and its dependencies, and no new `fast-xml-parser`
  version.

## Work items against the plan

- **W1.** `tests/e2e/axe.ts` holds the six WCAG tags plus `best-practice`; all three a11y specs
  import it. The exception drops a violation node only when its rule id is `heading-order` and
  its target is `#career-heading`, and only where `EXPECTED[path]` is read (the sitemap scan),
  for `/fixture-about-short/` and `/fixture-empty-about/`. `/about/` keeps full `heading-order`.
- **W2.** All seven rows applied as written, nothing else removed.
- **W3.** `html-validate` pinned at exactly 10.17.1, stock `html-validate:standard`, every rule
  at `error` except the meta rule `deprecated-rule`. `expect.soft(...).toEqual([])` fails on any
  error. Four slices cover every sitemap address and one test covers the eight outside it. No
  `html-validate-disable` directive in `src/`.
- **W4.** Done as planned. No maintained npm RSS 2.0 validator exists and the W3C service is
  online only, so the custom helper is justified (Principle III). See LOW-6.
- **W5.** The rule now matches `pages.ts` `toImage`, and `media.ts` `mediaSource` is unchanged.
  EmDash fills `meta.storageKey` when an entry is saved, not when it is read. A bare
  `{ provider: "local", id }` was drawn from `/_emdash/api/media/file/<id>`, which reads by
  storage key, so that picture was already broken. External pictures carry `src`. Every live
  listing picture is served by storage key. Verdict: a tolerance fix with no visible change for
  existing content.
- **W6.** Entries match the plan field for field; the seed diff is additions only. Every pin
  change is a fixed count or list growing by the new entry. No assertion was loosened. The three
  judgement calls (no Now entry, `fixture-path-empty` for reading paths, four pages) are honest
  and recorded in the docs.
- **W7.** `docs/testing.md` and the `complexity-review.md` B4 note are present and match the code,
  apart from LOW-7 and LOW-8.

## Coverage of the W2 removals (precise)

- **Exactly one `main`, at every scanned address:** held, by axe `landmark-one-main` and
  `landmark-no-duplicate-main`, plus `html-validate` `no-multiple-main`.
- **Exactly one `h1` in the document:** held at every address by the scan's `main h1` count
  (1, or 2 at `/fixture-h1-body/` by design) plus `h1:not(main h1)` count 0.
- **No skipped heading level:** axe `heading-order` over the whole document, stricter than the
  old loops over `main`. The exception is the single gap, at two test-owned addresses.
- **First heading is an `h1`:** the scan's new assertion, at every address.
- **Banner and contentinfo:** "at most one" at every address (axe
  `landmark-no-duplicate-banner` and `landmark-no-duplicate-contentinfo`). "At least one" is
  asserted only at each template's own address, by the no-JavaScript test. The three blog-state
  addresses and the seven `SEEDED_PAGES` addresses lost their own presence check; they draw
  templates the per-template test covers, through the same shell. axe `region` would catch a lost
  header or footer only indirectly. The plan's mapping table says exactly this.
- **`header` element count 1 (row 6):** replaced by the role-based banner rules. Nothing now
  fails on a `<header>` inside an article, which was never a landmark guarantee.
- **Skip link:** kept in rows 2 and 5, the same addresses as before.

## Findings

### CRITICAL

None.

### HIGH

None.

### LOW

1. **The exception was extended without Don.** `tests/e2e/addresses.ts` l.39–48 carries the
   `/fixture-empty-about/` exception. Don approved `/fixture-about-short/` only. Same defect,
   same #273, and the address is new, so no earlier check is weakened. Fix: name it in the PR
   body for Don to confirm.
2. **An exception can go stale.** Nothing fails when an `axeExceptions` entry matches no node
   (`a11y.spec.ts` l.104–112). Fix: soft-assert that each exception matched at least one node.
3. **Stale comment in `addresses.ts`** l.21–23: "The two addresses that differ from the default";
   `EXPECTED` now has four.
4. **`axe.ts` l.5 names the wrong file** for `EXPECTED`; it lives in `addresses.ts`.
5. **No test-first evidence in the commit messages.** W1's seen-to-fail result and W2's list
   comparison are missing, and `cd0972ec` names a function that fills `storageKey` on save, not
   on read. Fix: state these in the PR body.
6. **The RSS checker passes unknown unprefixed elements** (`tests/helpers/rss-feed.ts`). Fix:
   allow-lists of the spec's channel and item elements, plus one unit case.
7. **`docs/testing.md` "Empty entries" says a reference dangles by naming a slug that does not
   exist.** The seed names the collection's draft.
8. **`docs/testing.md` "Measured gate time" carries a `[PREVIEW-CHECK]` marker**, which belongs
   in the PR body.
9. **Cosmetic leftovers in `a11y.spec.ts`:** three blank lines at l.22–24 and an unevenly
   wrapped top comment.

## Measurement

| Measure | Before (run 48218807764, push to `main`) | After |
|---|---|---|
| Playwright tests | 1175 in 37 files (`a11y` 324, `e2e` 831, `budget` 19, `fixture-seed` 1) | 1183 in 39 files (`a11y` 317, `e2e` 846, `budget` 19, `fixture-seed` 1) |
| Fixture sitemap / axe scans | 56 addresses + 8 outside; 256 scans | 62 + 8; 280 scans |
| CI full tier, whole run | 304 s | pending this PR's CI run |
| CI `budget` leg | 287 s | pending CI |
| CI `e2e` leg | 215 s | pending CI |

Plan target: whole run at most about 345 s and the `budget` leg at most about 330 s. A larger
figure is recorded and named in the PR body, not tuned away.

## Follow-ups for the PR body

- Don to confirm the second exception address (LOW-1).
- Issue #273: its fix removes both `axeExceptions` entries.
- `html-validate` is pinned at 10.17.1, not 11.x, because 11 needs Node 24.8 or later.
- Content security policy recording on the interaction-state axe tests, if wanted.
- The after-measurement from this PR's first full-tier run.
- Test-first evidence (LOW-5).

## Round 2

Closed:

- LOW-2: `scanAddress` now soft-asserts that each `axeExceptions` entry matched a node; a probe selector of `#nope` failed with the real heading-order violation and the "matched nothing" message.
- LOW-3: the `addresses.ts` comment now reads "The addresses that differ from the default".
- LOW-4: the `axe.ts` comment names `addresses.ts` as where `EXPECTED` lives.
- LOW-6: `rss-feed.ts` has channel and item element allow-lists from the RSS 2.0 specification; two unit cases (unknown unprefixed item and channel element) were seen failing first.
- LOW-7: `docs/testing.md` says a reference dangles by naming the collection's draft, and a picture by naming a media record not in the library.
- LOW-9: the blank lines in `a11y.spec.ts` are collapsed and the top comment rewrapped.

Remaining for the PR body: LOW-1, LOW-5 and LOW-8.
