# Chore plan: standards-checks-every-page (issue #263)

Phase B, item B4 of `docs/complexity-review.md`. Branch `chore/standards-checks-every-page`. The PR says
**`Closes #263`**.

## Goal

Add the standards cover a CMS can actually break, on every page
([#263](https://github.com/drcdev/dcc-web/issues/263)). Every address the fixture sitemap lists, and every address
the scan keeps outside it, is checked once for valid HTML on the served markup. The served feed is checked as an
RSS 2.0 feed, not only as XML. The fixture seed gains entries whose optional fields are all empty and whose
references all point at nothing, so the sitemap scan holds each template to the constitution's tolerance rule
(Principle V: "a template MUST NOT fail on content it cannot use"). axe's `best-practice` rules join the WCAG tags
in every axe call, and the hand-written heading and landmark assertions they replace are removed, with a written
mapping for each. The content security policy half of the first bullet is already done: since #261 `scanAddress`
records policy violations on every sitemap address and every outside-sitemap address (see Scope). No page changes
for real content. Where an empty or dangling entry breaks a template, the fix in `src/` leaves the missing value
out and changes nothing for content that has it.

## Acceptance

Before-figures. Source: `docs/testing.md` (lines 21–30, 250–254, 344, 354–356), a read of the test files on
`origin/main` at `a2278a21`, and `gh api repos/drcdev/dcc-web/actions/runs/48218807764/jobs`.

| Measure | Before |
|---|---|
| Playwright tests (`playwright test --list`) | 1175 in 37 files: `a11y` 324 (283 in `a11y.spec.ts`), `e2e` 831, `budget` 19, `fixture-seed` 1 |
| Fixture sitemap | 56 addresses; 8 outside it; 256 axe scans (56 × 4 + 8 × 4) |
| axe tags | `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22a`, `wcag22aa`, held in 3 copies of `TAGS` (`a11y.spec.ts` l.19, `self-assessment.a11y.spec.ts` l.14, `career-timeline.a11y.spec.ts` l.9). No `best-practice` |
| HTML validation | none (no validator in `package.json`) |
| Feed checks | R6 (`posts-seeded.spec.ts` l.247): status, `xml` content type, `<rss`, item count, slugs. Nothing checks it against the RSS 2.0 rules |
| Entries with every optional field empty and every reference dangling | none, except the reading path `fixture-path-empty` (see W6) |
| Hand-written heading and landmark tests | per-template structure test ×17, blog "one h1 … FR-048" ×7, blog "skip link … landmarks" ×7, writing landing lead ×1, blog states "one h1 … landmarks" ×3, `pages-seeded` T1 T8 ×1 and "exactly the foundation's landmarks" ×7 (W2 has the exact list) |
| CI, full tier (push to `main`, run 48218807764) | whole run 304 s; `e2e (budget)` leg 287 s (critical path; holds `a11y`); `e2e (e2e)` leg 215 s; `static` 165 s; `build-tests` 74 s |

Mechanical criteria:

1. One module, `tests/e2e/axe.ts`, exports the axe tag list: the six WCAG tags plus `best-practice`. The three a11y
   specs import it, and no spec declares its own tag list (`grep -rn "wcag2a" tests/e2e` hits only `axe.ts`). No
   axe rule is disabled globally. Any per-address handling is a literal in `EXPECTED` with a comment naming why
   (W1).
2. `scanAddress` also asserts, for every scanned address, that no `h1` sits outside `main` and that the page's first
   heading is an `h1` (W1).
3. Every test or assertion listed in W2 is removed or trimmed exactly as listed. No other test changes in W2. Each
   removed assertion maps to a named check (W2 table).
4. `html-validate` is a devDependency at an exact version (`10.17.1`). Every sitemap address, and every
   outside-sitemap address, has its served HTML validated once with the `html-validate:standard` preset, with zero
   errors. The check runs in the `e2e` project, not `a11y` (W3).
5. A helper, `rssProblems(xml)`, checks the RSS 2.0 rules listed in W4. A unit test shows it rejects each broken
   case and accepts `@astrojs/rss` output. The served `/writing/rss.xml` gives `[]` (W4).
6. The post and project readers leave out a picture whose media record is gone, as the page reader already does
   (W5). Unit tests cover the new branch. Every existing unit, component and seeded test passes unchanged.
7. `seed/fixtures.json` holds one published empty entry for posts, projects and career steps, and one per page
   template (four pages). Each sets only the required fields. Each relation names that collection's draft, and each
   image names a media record that is not in the library. A unit test pins that shape. No existing entry is
   changed or re-dated (W6).
8. Every new sitemap address passes the scan (status 200, one `main h1`, zero axe violations, no CSP violation) and
   the HTML check. A new seeded spec shows that the dangling picture, the draft relation targets and the draft
   replacement are left out of each page that draws them (W6).
9. `docs/testing.md` states the new layers, counts and placement. Its "Measured gate time" section is one table
   that replaces the two there now. `docs/complexity-review.md` B4 carries the outcome note (W7).
10. `ci.yml`, `playwright.config.ts`, `vitest.config.ts`, `workflows.test.ts` and `config-files.test.ts` are
    unchanged. The new specs fall into existing projects by file name.
11. CI-only effects:
    - The PR's first full-tier run is green on both legs. `[PREVIEW-CHECK]`
    - After-measurement: from that run, and from the first full-tier push to `main` after the merge, record the
      whole run, both legs and the test counts in the `docs/testing.md` table, using its Method. The orchestrator
      does this. Target: the issue's "about 20 seconds". The whole run should take at most about 345 s (304 + 40)
      and the `budget` leg at most about 330 s. A larger figure is recorded and named in the PR body, not tuned
      away. `[PREVIEW-CHECK]`

Expected cost. axe with `best-practice` runs about 30 more rules per scan, roughly 5–10% more axe time. Six new
sitemap addresses add 24 scans. Seven blog landmark tests go. Net, about +70 worker-seconds on `a11y`, about +18 s
on the `budget` leg at 4 workers, and that leg is the critical path. HTML validation is about 70 requests and
validations, under 15 worker-seconds, in the `e2e` leg. That leg has about 70 s of slack.

## Scope

In:

- axe `best-practice` everywhere axe runs, from one shared tag list (W1).
- Two generic heading assertions in `scanAddress`, then the removal of the hand-written heading and landmark
  assertions (W1, W2).
- HTML validation of every scanned address (W3), with `sitemapPaths` and `OUTSIDE_SITEMAP` moved to a shared
  module so the address list stays single.
- An RSS 2.0 check of the served feed (W4).
- A tolerance fix in the post and project picture readers (W5).
- The empty fixture entries, the pins they move, and a seeded spec for what they leave out (W6).
- `docs/testing.md` and the B4 note in `docs/complexity-review.md` (W7).

Out, deliberately:

- **The CSP bullet needs no new work.** `scanAddress` (`a11y.spec.ts` l.82–121) calls `recordCspViolations` before
  every navigation and asserts `cspViolations(page)` is `[]`. It does this for each sitemap address at both widths
  and both themes, and for all 8 `OUTSIDE_SITEMAP` addresses. The new addresses from W6 are covered the same way,
  because the scan reads the sitemap. The feed is XML and runs no policy-governed content, so it has no CSP check.
  The interaction-state axe tests (menu open, contact states, questions states, probe pages) do not record CSP
  today. They draw no new resource after a press, so they stay as they are. If Don wants them covered, that is a
  follow-up.
- **No empty Now entry.** Every Now field is required, and Now has no reference, so no Now entry can have an empty
  optional field or a dangling reference. An entry of minimal strings would need to be the shown (newest) one. That
  would rewrite the home page's Now pins and test nothing the tolerance rule covers. W7 records this as a
  judgement for the review.
- **No new reading path.** `fixture-path-empty` already sets only required fields (all four are required), and
  every item names an entry that does not exist. It is that collection's empty entry. W6's unit test names it as
  such.
- **Four pages, not one.** A page's `template` picks one of four templates, and each template reads different
  optional fields (`intro_*` on home, `content_after` on about, `contact_note` on contact). The rule is per
  template, so the seed holds one empty page per template. This goes beyond the issue's "one entry per collection"
  on purpose.
- Live-site checks (F2) and the scheduled check (decision 9) are not part of this.
- No change to `ci.yml`, the Playwright projects or the change tiers.

Follow-ups for the PR body:

- `html-validate` is pinned at `10.17.1`, not the newest `11.27.0`. Version 11 declares
  `engines.node: ^22.22.0 || >= 24.8.0`, and the local nvm Node is 24.4.1. CI resolves `.nvmrc` (`24`) to the
  latest 24.x and would be fine. Move to 11 once the local Node is 24.8 or later (`nvm install 24`).
- Issue #273 (https://github.com/drcdev/dcc-web/issues/273): the About template draws Career as an h3 whatever the
  body holds. Its fix removes the `heading-order` exception for both `/fixture-about-short/` (W1) and `/fixture-empty-about/` (W6).
- CSP recording on the interaction-state axe tests (see Out), if wanted.
- The after-measurement (criterion 11).

## Principles touched

- **I. Tests and the Release Gate.**
  - The new checks are the standards Principle I names: valid HTML, the content security policy, the feed and WCAG.
  - No check is weakened. Each removed heading or landmark assertion maps to a named check (W2), mostly axe rules
    that now run on every address rather than only on 17 templates. The guarantees axe lacks are kept: exactly one
    `h1`, `h1` first, the title suffix, `lang="en"`, and the skip link on the blog templates. They are added to the
    scan or left in the trimmed tests.
  - axe noise is handled per address, in `EXPECTED`, with a reason. No rule is disabled globally.
  - Layers. Pure helpers (`htmlErrors`, `rssProblems`, the picture readers) are unit tests. Served markup and the
    served feed are seeded e2e, the only layer that sees real entries drawn by the running site. The empty entries
    are seed content, checked by the existing sitemap scan plus one request-only seeded spec. The second-layer
    reasons are given in W3, W4 and W6.
  - The `src/` change in W5 is test-first (unit). It changes behaviour only for a picture whose media record is
    gone.
- **III. First-Party Before Custom.**
  - Astro, Cloudflare and EmDash offer no HTML or feed validator. Playwright's own option is `@axe-core/playwright`,
    already used; `best-practice` is one of its built-in tags.
  - HTML: `html-validate` (`html-validate.org`) runs in Node with no network or Java. Its built-in preset
    `html-validate:standard` holds only rules that check against the HTML standard: it includes `no-dup-id`,
    `no-multiple-main`, `element-permitted-content` and `close-order`, and leaves out style rules. Its own API is
    used: `new HtmlValidate(new StaticConfigLoader({ extends: ["html-validate:standard"] }))` and
    `validateString`. A static loader means no `.htmlvalidate.json` lookup. Considered and rejected: the Nu Html
    Checker (`vnu.jar`), which needs a Java runtime that the Playwright image and the Mac do not carry; the W3C
    online service, which needs the network in CI and is rate-limited.
  - Feed: no maintained npm RSS validator exists. The W3C Feed Validation Service is online only, and its Python
    source (`w3c/feedvalidator`) is not published as a package. So the check is a short custom helper over the
    rules of the RSS 2.0 specification (`rssboard.org/rss-specification`). It parses with `fast-xml-parser`, the
    parser `@astrojs/rss` itself depends on, added as a direct devDependency at the version already in the lockfile
    (`5.12.1`).
  - Versions: `html-validate@10.17.1` was published 2026-11-25. `fast-xml-parser@5.12.1` was published 2026-11-13.
    Both are older than pnpm 11's default `minimumReleaseAge` of 1 day (`pnpm-workspace.yaml`), so no exclusion
    is needed. Both are pinned exactly.
- **V. Content in the CMS, Code in Git.** The tolerance rule is what W5 and W6 enforce. The fixture seed is
  test-owned and holds nothing real.
- **VII. Access and Security.** The CSP assertion stays on every scanned address, the new ones included.
- **IX. Accessible, Fast and Private.** WCAG 2.2 AA plus axe best practice on every public address. The budget
  project is untouched.
- II, IV, VI and VIII: not touched. The new packages are devDependencies with no running cost.

## Work items

Each item is done by a fresh subagent, in order, and leaves the suite green. Before starting, read `CLAUDE.md`
(Local toolchain) and `.claude/skills/_shared/verify-gate.md`. Run every Vitest and Playwright call under the
guard. Examples:

- `bash scripts/run-guarded.sh 300 pnpm exec vitest run <file>`
- `bash scripts/run-guarded.sh 900 pnpm exec playwright test <spec files> --project=e2e` (or `--project=a11y`)

Playwright starts the fixture server on 4321, and sibling worktrees share that port. If every test fails with
`ECONNREFUSED`, or the server is a sibling's, stop and report it; do not change ports. Read the `RUN_EXIT=` line.
Do not run the full suite or `pnpm run verify` in an item; the orchestrator runs the gate.

Triage rule, for every item that runs a new check against the site:

- **A finding in this site's template markup that a validity fix removes without changing what a reader or
  assistive technology gets** (a duplicate id, a wrong nesting the browser already repairs, a stray attribute).
  Allowed only when: (1) the diff touches only the offending markup; (2) for each affected address, the
  `page.locator("body").ariaSnapshot()` and `main` `innerText` taken before and after the change, on the same
  server build, are equal; (3) every existing test passes unchanged. Record each fix in the commit message.
- **Anything else stops the item.** That includes a fix that changes text, order, headings, landmarks, names or
  layout; a finding in markup EmDash's renderers produce (a site renderer is allowed only for CSP or accessibility,
  Principle III); and an axe best-practice finding on a template's own markup. Report the address, the rule and the
  markup; the orchestrator takes it to Don. Do not exclude, disable or soften a rule to get through.

### W1 — axe best-practice in every axe call, and two generic heading checks in the scan

- [x] Done.

Finding and decision (8 December 2026): `heading-order` fails on `/fixture-about-short/` at `#career-heading`, because
`CareerTimeline.astro` draws Career as an h3 straight after the h1 when the About body has no h2. Don chose not to
change the template: one `axeExceptions` entry (rule `heading-order`, selector `#career-heading`, that address only)
overrides step 5's "no exception" expectation. Tracked in issue #273, whose fix removes the exception.

Update (W6): the exception now names two addresses, `/fixture-about-short/` and `/fixture-empty-about/`, both
About-template pages with no h2 before the timeline. The second was added by W6's empty About page. Same defect,
same issue #273.

Files: new `tests/e2e/axe.ts`; `tests/e2e/a11y.spec.ts`; `tests/e2e/self-assessment.a11y.spec.ts`;
`tests/e2e/career-timeline.a11y.spec.ts`.

Test: existing tests, stricter. Primary layer: the `a11y` project. axe's rules are tested upstream, so no
seen-to-fail step applies to the tag change. For the two new scan assertions, show once that each can fail: run
them in a throwaway local probe (not committed) against `/empty-listing-probe/?listing=topic`, or against a page
string with an `h1` in the header. Name the result in the commit message.

Steps:

1. `tests/e2e/axe.ts`: export
   `AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa", "best-practice"] as const`,
   with a comment. It names the axe docs page for tags
   (`github.com/dequelabs/axe-core/blob/develop/doc/API.md#axe-core-tags`). It says experimental and deprecated
   rules stay off by axe's own default, and that no rule is disabled globally. Per-address exceptions go in
   `EXPECTED` in `a11y.spec.ts`.
2. Replace the local `TAGS` in each of the three specs with an import of `AXE_TAGS`; change `.withTags(TAGS)` to
   `.withTags([...AXE_TAGS])` (or whatever type `withTags` accepts). Leave the two calls without tags as they are:
   `.include("[data-series-intro]").analyze()` already runs every enabled rule, and F9's
   `.withRules(["color-contrast"])` is a targeted check.
3. In `scanAddress`, after the `main h1` count, add two soft assertions with the address in the message:
   - `page.locator("h1:not(main h1)")` has count 0 (`${shown}: no h1 outside main`);
   - the first of `page.locator("h1, h2, h3, h4, h5, h6")` evaluates to tag `H1`
     (`${shown}: the first heading is an h1`).
   Update the file's top comment and the `scanAddress` comment to say the scan also checks these. `/fixture-h1-body/`
   meets both: its page title is the first `h1`, and both `h1`s are inside `main`.
4. Add an optional field to `ScanExpectation`, `axeExceptions?: { rule: string; selector: string; why: string }[]`.
   When it is set, the scan drops only violations whose rule id and target selector both match. Use it only if
   step 5 needs it. If nothing needs it, do not add it.
5. Run `--project=a11y` (all three a11y specs). For each new failure, apply the triage rule above.
   - A best-practice finding that comes only from test-owned fixture content as written (a body heading drawn as
     written, lost rule 32) gets an `EXPECTED` entry with `axeExceptions` naming that address, that rule and that
     element, with the rule 32 reason. The fixture bodies were checked in the plan phase: none skips a heading
     level. `/fixture-h1-body/` repeats an `h1`, which `heading-order` allows. So no exception is expected.
   - `region` is noisy on some sites. Here every template already passes the per-template landmark checks, and axe
     exempts the skip link, so a `region` finding is a real defect. It stops the item.

### W2 — Remove the hand-written heading and landmark assertions axe now covers

- [x] Done.

Files: `tests/e2e/a11y.spec.ts`, `tests/e2e/pages-seeded.spec.ts`. No other file.

Test: removal, with the coverage mapping below. Primary layer of the replacing checks: `a11y` (the scan).
Afterwards, list the test titles of both files with `pnpm exec playwright test --list` (no server needed). The
only differences from `origin/main` must be the renames and the 7 removals below.

Exact edits:

| # | File, test title (as on `origin/main`) | Edit |
|---|---|---|
| 1 | `a11y.spec.ts`, per template (`${template.name} template`): `has one main landmark, one h1 with no skipped heading levels, a non-empty title and lang="en"` (×17) | Rename to `has a non-empty title and lang="en"`. Delete the `main` count, the `h1` count and the heading-level loop. Keep the title-length and `lang` assertions as they are. |
| 2 | `a11y.spec.ts`, blog templates (`${template.name} template (blog checks)`): `has one h1, no skipped heading levels, and the document title of FR-048` (×7) | Rename to `has the skip link and the document title of FR-048`. Delete `h1` count 1, the `levels` read, `levels[0]` is 1 and the loop. Keep the three title assertions (ends with `SUFFIX`, longer than `SUFFIX`, a post's title is `h1 + SUFFIX`). Add the skip-link line from row 3. |
| 3 | `a11y.spec.ts`, blog templates: `has the skip link, one banner, one main and one footer landmark` (×7) | Delete the test. Its skip-link count of 1 moves into row 2. |
| 4 | `a11y.spec.ts`: `the writing landing lead keeps heading levels in order and has no axe violations` | Rename to `the writing landing series intro has two level-3 headings and no axe violations`. Delete the `levels` read and its two assertions. Keep the `intro` h3 count of 2 and the scoped axe call. |
| 5 | `a11y.spec.ts`, blog states (`${target.name}`): `has one h1, no skipped heading levels, the landmarks and the title of FR-048` (×3) | Rename to `has the skip link and the title of FR-048`. Delete `h1` count 1, the `levels` read, `levels[0]` is 1, the loop, and the banner, main and contentinfo counts. Keep the exact title and the skip-link count of 1. |
| 6 | `pages-seeded.spec.ts`: `T1 T8 a default page has one h1, the page title, first in main, and the landmarks` | Rename to `T1 T8 a default page draws its title as the h1, its body, the main navigation and the skip link first`. Delete `main h1` count 1, the `firstHeading` read and its assertion, `header` count 1, `main` count 1 and `footer` count 1. Keep `lang`, the `h1` text, the `main` text, `header nav[aria-label="Main"]` count 1 and the Tab-to-`#main` check. |
| 7 | `pages-seeded.spec.ts`: `T1 ${address} has exactly the foundation's landmarks` (×7, `SEEDED_PAGES`) | Rename to `T1 ${address} has no landmark beyond the foundation's`. Delete the `banner`, `main` and `contentinfo` counts. Keep both `navigation` counts, the `main` region locator count of 0 and the `aside, [role=complementary], [role=search]` count of 0. These are design rules axe does not hold. |

Kept unchanged on purpose: `pages-seeded.spec.ts` `T1 the rich fixture page has one h1 for the page title, first
in main, and its body headings follow`. It checks that a seeded body's own `h2` is drawn after the title, which is
a behaviour of that page. Also unchanged: `chrome-seeded.spec.ts` NF (`… has one main heading`), `home.spec.ts`
(`shows the card with one h1 equal to the name …`), `projects-seeded.spec.ts` PS1 PS2 and PB1,
`self-assessment.spec.ts`, and `no-js.spec.ts`. They check structure specific to one page.

Coverage mapping (removed assertion → where the guarantee now lives):

| Removed | Now held by |
|---|---|
| Exactly one `main` (rows 1, 3, 5, 6, 7) | axe `landmark-one-main` and `landmark-no-duplicate-main` in the scan, on every sitemap address (each `TEMPLATES` path but `not-found` is in it; the guard test `the sitemap lists every template …` holds that) and on `/nope/` in `OUTSIDE_SITEMAP`. Also `html-validate` `no-multiple-main` (W3). |
| Exactly one `h1` in the document (rows 1, 2, 5) | The scan's `main h1` count (1, or 2 at `/fixture-h1-body/` by design) plus W1's `no h1 outside main`. |
| `main h1` count 1 (row 6) | The scan's `main h1` count at `/work-with-me/`. |
| No skipped heading level (rows 1, 2, 4, 5) | axe `heading-order` in the scan, over the whole document, at every address. |
| First heading is `h1`: implied by row 1's loop from level 0, explicit in rows 2, 4, 5, 6 | W1's `the first heading is an h1` in the scan, at every address. |
| One banner, one contentinfo (rows 3, 5, 6, 7) | axe `landmark-no-duplicate-banner` and `landmark-no-duplicate-contentinfo` and `region` in the scan. Presence is held per template by the no-JS test in `a11y.spec.ts` (`is readable with JavaScript off …`: `getByRole("banner")` visible in strict mode, and `contentinfo` count 1), and by `no-js.spec.ts` and `chrome-seeded.spec.ts` NF. The three blog-state addresses use the `writing-all` and `writing-topic` templates, which that test covers. |
| Skip link count 1 on blog templates (row 3) | Row 2, same templates. |
| Skip link count 1 on the blog states (row 5) | Kept in row 5. |
| `header` element count 1 (row 6) | axe `landmark-no-duplicate-banner`, plus the kept `header nav[aria-label="Main"]` count 1. |

Run: `--project=a11y` for `a11y.spec.ts`, and `--project=e2e` for `pages-seeded.spec.ts`.

### W3 — Valid HTML on every scanned address

- [x] Done.

Files: `package.json` and `pnpm-lock.yaml` (`html-validate` `10.17.1`, exact); new `tests/e2e/addresses.ts`;
`tests/e2e/a11y.spec.ts` (imports only); new `tests/helpers/html-validity.ts`; new
`tests/unit/site/html-validity.test.ts`; new `tests/e2e/html-validity.spec.ts`.

Test: new-first.

- Unit (`html-validity.test.ts`): the helper's own contract. Primary layer: unit, because it is a pure function
  over a string.
- e2e (`html-validity.spec.ts`): the served markup. Primary layer: seeded e2e on 4321, the only place the real
  templates draw real entries. Request-only: no browser page is needed. The file name does not end in
  `a11y.spec.ts`, so the `e2e` project takes it and it runs on the shorter CI leg.

Steps:

1. Install with `pnpm add -D --save-exact html-validate@10.17.1`. Check that `package.json` reads `"10.17.1"`, with
   no `^`. Check that pnpm added no `minimumReleaseAgeExclude`. If pnpm refuses for release age, stop.
2. `tests/helpers/html-validity.ts`:
   `export async function htmlErrors(html: string): Promise<string[]>`. It uses one module-level
   `new HtmlValidate(new StaticConfigLoader({ extends: ["html-validate:standard"] }))` and returns
   `ruleId line:column message` for each message with `severity === 2`. Add a comment naming the preset and why: it
   holds only the HTML standard's rules (Principle III). Check the import names against the installed package's
   `dist/types/index.d.ts`.
3. Unit test first (see it fail before the helper exists):
   - a minimal valid document gives `[]`;
   - a duplicate `id` gives one `no-dup-id` error;
   - two `<main>` give a `no-multiple-main` error;
   - `<ul><div></div></ul>` gives an `element-permitted-content` error.
4. `tests/e2e/addresses.ts`: move `ScanExpectation`, `EXPECTED`, `previewOf`, `OUTSIDE_SITEMAP` and `sitemapPaths`
   here unchanged, except that `previewOf` takes an `APIRequestContext` (`page.request` in `a11y.spec.ts`).
   `a11y.spec.ts` imports them, and its guard test and scan loops stay as they are. Keep the comments with what
   they describe.
5. `tests/e2e/html-validity.spec.ts`. Four tests, `slice N of 4: the served HTML of every sitemap address in this
   slice is valid`. Each gets `sitemapPaths(request)`, keeps index `% 4 === slice`, and for each address runs
   `test.step(address)`, `request.get`, status 200 (soft) and
   `expect.soft(await htmlErrors(await response.text()), \`${address}: html-validate\`).toEqual([])`. Add one
   test, `the served HTML of every address outside the sitemap is valid`. It goes over `OUTSIDE_SITEMAP`,
   resolving function addresses with `request`, and checks the same way, with the expected status when one is
   set. A top comment gives the layer, why it is request-only, and why it runs once per address: the served HTML
   is the same at every width and theme.
6. Run the unit test, then `--project=e2e tests/e2e/html-validity.spec.ts`, and apply the triage rule to each
   error. Then run `--project=a11y tests/e2e/a11y.spec.ts` to show the moved module changed nothing there.

### W4 — The served feed is a valid RSS 2.0 feed

- [x] Done.

Files: `package.json` and `pnpm-lock.yaml` (`fast-xml-parser` `5.12.1`, exact, the version `@astrojs/rss` already
resolves in the lockfile); new `tests/helpers/rss-feed.ts`; new `tests/unit/site/rss-feed-check.test.ts`;
`tests/e2e/posts-seeded.spec.ts` (one new test beside R6).

Test: new-first.

- Unit: the checker, with a valid sample made by `@astrojs/rss`'s `getRssString(feedOptions([...]))` from
  `src/lib/feed.ts`, so the real generator's output is checked without a server. Primary layer: unit.
- e2e: the served feed. Primary layer: seeded e2e. Second-layer reason: only the server shows what the route
  serves for the seeded posts, the W6 empty post included.

Steps:

1. `pnpm add -D --save-exact fast-xml-parser@5.12.1`. The lockfile should gain no new package version.
2. `tests/helpers/rss-feed.ts`: `export function rssProblems(xml: string): string[]`. It returns one plain message
   per broken rule. The checks follow the RSS 2.0 specification (`rssboard.org/rss-specification`); cite it at the
   top, with the reason this is custom (Principle III, above):
   - well-formed XML (`XMLValidator.validate`);
   - root `rss` with `version="2.0"`, exactly one `channel`;
   - `channel` has non-empty `title`, `link` (an absolute `http`/`https` URL) and `description`;
   - `language`, if present, is a language tag (`/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i`);
   - `pubDate` and `lastBuildDate` (channel and items), if present, are RFC 822 dates: an optional weekday, a
     1–2-digit day, a month name, a 2- or 4-digit year, `hh:mm` with optional `:ss`, and a zone (`GMT`, `UT`, a
     US zone, a military letter or `±hhmm`). The date must exist and the weekday must match it;
   - every `item` has a `title` or a `description`. A `link`, if present, is an absolute `http`/`https` URL. A
     `guid`, if present, is unique among items and is an absolute URL unless `isPermaLink="false"`. A `category`,
     if present, is non-empty;
   - every element or attribute prefix used is declared by an `xmlns:<prefix>` attribute on `rss`;
   - `dcterms:modified`, if present, parses as an ISO 8601 date-time.
3. Unit test first, see it fail: the `getRssString` sample gives `[]`. Each of these gives a message naming its
   rule: malformed XML, a missing channel `description`, a relative item `link`, a `pubDate` of `2026-01-01`, a
   wrong weekday, a duplicate `guid`, an item with neither `title` nor `description`, an undeclared `dc:` prefix.
4. `posts-seeded.spec.ts`, directly after R6: `R6 the served feed is a valid RSS 2.0 feed`. Get
   `/writing/rss.xml` and assert `expect(rssProblems(await response.text())).toEqual([])`. Leave R6 unchanged.
5. Run the unit test, then `--project=e2e tests/e2e/posts-seeded.spec.ts`. A finding in the feed is markup
   `@astrojs/rss` writes from `src/lib/feed.ts`. A fix to `feedOptions` that changes nothing a feed reader shows
   (an encoding or namespace detail) follows the triage rule. Anything else stops.

### W5 — The post and project readers leave out a picture whose media record is gone

- [x] Done.

Files: `src/lib/cms/posts.ts` (`toFeatureImage`), `src/lib/cms/projects.ts` (`toImage`),
`tests/unit/cms/posts.test.ts`, `tests/unit/cms/projects.test.ts`.

Test: new-first, unit. Primary layer: unit, because the readers are plain functions; W6's seeded spec is the
second layer (see there).

Why: `toPageView` already drops a picture that has neither `src` nor `meta.storageKey` (`src/lib/cms/pages.ts`
`toImage`, T6). EmDash fills `meta.storageKey` from the media record when it reads a local picture, so a value
without one names a record that is gone. The post and project readers accept a bare `id`, so a dangling picture
would be drawn as a broken image, or as a share image that 404s. The project share image would also fail
`seo-seeded.spec.ts`, which allows its own picture only on `/fixture-rich-page/`.

Steps:

1. Before editing, confirm in `node_modules/emdash/dist` that the read path the post and project readers use
   (`getEmDashCollection` / `getEmDashEntry`) runs the same local-media normalisation as for pages
   (`normalize-*.mjs`: `needsStorageKey`). Name the function in the commit message. If posts or projects are read
   by a path that does not fill `storageKey`, stop: the fix would hide real pictures.
2. Unit tests first, see them fail:
   - `toPostSummary` with `feature_image: { provider: "local", id: "gone" }` has no `featureImage`;
   - with `{ provider: "local", id: "m", meta: { storageKey: "m.jpg" } }`, it keeps the picture;
   - the same two cases for `toProjectSummary` `list_image`, and `toProjectView` `share_image`.
3. Change only the acceptance test in the two functions to the pages rule: usable when `src` is a non-empty string,
   or `meta.storageKey` is a non-empty string. Leave everything else alone. Update the comment on each to say why,
   as `pages.ts` does.
4. Run `tests/unit/cms` and `tests/component`. Every existing test must pass unchanged; the existing cases all
   carry `src`. A change for content that has a picture would show up here, and would stop the item.

### W6 — Empty, dangling entries in the fixture seed, the pins they move, and what they leave out

- [x] Done.

Pins the plan missed, moved mechanically: the `fixture-seed` career-steps pin, `blog-pagination` ALL 19 to 20, and
the `projects-seeded` PR4 title and comments.

Files: `seed/fixtures.json`; `tests/unit/content-model/fixture-seed.test.ts`; new
`tests/e2e/empty-entries-seeded.spec.ts`; the pinned specs listed in step 3. Edit `src/` only under the tolerance
rule in step 5.

Test: the seed's shape is unit (`fixture-seed.test.ts`), written first. That the templates draw the pages is the
existing sitemap scan (`a11y`) and W3's HTML check, with no edit. What is left out is the new seeded spec, which
is request-only. Its second-layer reason: the readers are unit-tested (W5), and only the seeded server shows a
real template drawing the real entry.

Steps:

1. Add these entries to `seed/fixtures.json`. Append each at the end of its collection's array. Use plain ASCII
   text (font coverage reads the seed). Do not touch any existing entry.
   - **posts** `fixture-empty` (id `posts:fixture-empty`), published. `title` "A post with nothing optional",
     `summary` (one sentence), `date` `2020-01-01T00:00:00.000Z`, so it is the oldest post: last in every listing,
     on page 2 of `/writing/all/`, never in a related, recent or featured list. `feature_image`
     `{ "provider": "local", "id": "fixture-absent-post-picture" }`. No `updated`, `featured`, `content` or
     `taxonomies`.
   - **projects** `fixture-empty`, published. `title`, `problem` (one sentence ending in `.`, 140 characters at
     most, per the field pattern), `description`, `project_status` `"retired"` (so `replaced_by` is read),
     `date` `2020-01-01T00:00:00.000Z` (last in the index), `list_image` (required)
     `{ "provider": "local", "id": "fixture-absent-project-list" }`, `share_image` and `diagram` with ids
     `fixture-absent-project-share` and `fixture-absent-project-diagram`, `replaced_by` `"$ref:projects:draft"`.
     No other field and no `taxonomies`.
   - **pages**, four, published, each with `title`, a one-sentence `description`, `path` and `template`, and
     `share_image`, `feature_image` and `intro_photo` naming absent records (`fixture-absent-page-<template>-share`,
     `-feature` and `-photo`). No other field.
     - `fixture-empty-default`, `/fixture-empty-default/`, `default`
     - `fixture-empty-home`, `/fixture-empty-home/`, `home`
     - `fixture-empty-about`, `/fixture-empty-about/`, `about`
     - `fixture-empty-contact`, `/fixture-empty-contact/`, `contact`
   - **career_steps** `00-empty-step`, published. `role`, `organization`, `start` `2005-01`, `end` `2008-12` (the
     oldest step, last in the timeline), `scope`, and `related_posts` `["$ref:posts:fixture-draft"]`. No other
     field.
   - **reading_paths**: none. `fixture-path-empty` is that collection's empty entry. **now**: none (see Scope).

   A relation dangles by naming the draft. EmDash skips a `$ref` to an entry that does not exist when it applies
   the seed, and the relation test requires a seeded target. A visitor never sees a draft, so for them the
   reference resolves to nothing. That is the case the tolerance rule is about. A picture dangles by naming an
   absent media record, the form `fixture-missing-picture` already uses.
2. `fixture-seed.test.ts`, test-first:
   - New test: `holds one entry per collection, and one page per template, with every optional field empty and
     every reference dangling`. It pins the slugs above and `fixture-path-empty`. For each, it checks that the
     data keys are the collection's required fields plus only reference and image fields. Each relation value
     names the collection's draft (`$ref:posts:fixture-draft`, `$ref:projects:draft`). Each image is
     `{ provider: "local", id: /^fixture-absent-/ }`. There are no `taxonomies`. Each is published. For
     `fixture-path-empty`, every item's `entry` names no seeded entry.
   - `holds the fixture posts, …`: posts 21 → 22, projects 7 → 8, career steps 5 → 6. `PAGE_SLUGS` gains the four
     page slugs. Reading paths 7 and Now 3 are unchanged.
   - `gives every field a value of its type`, `case "image"`: replace the single `fixture-missing-picture` special
     case with a literal list of the allowed absent pictures, as `[slug, field]` pairs: the existing one plus every
     pair above. A local picture outside that list still fails.
   - `has six published projects and one draft` → `has seven published projects and one draft`, with
     `fixture-empty` in the sorted list.
   - Leave the other tests alone; the relation-order and drafts tests should pass as they are.
3. Rebuild and run the seeded specs. Each pin that moves is a fixed literal; update it to include the new entry at
   its predicted place. Known pins:
   - `posts-seeded.spec.ts`: `NEWEST_FIRST` gains `"fixture-empty"` after `"built-in-blocks"`; update the top
     comment's list. `PUBLISHED`, `PAGE_2`, the R1 canonical loop, R3 page 2, R6's item count and slugs, and the
     sitemap row follow from it. Page 1, the landing page lists, R4 and R5 do not move.
   - `projects-seeded.spec.ts`: `PUBLISHED` gains `"fixture-empty"` last, and its comment says seven. In the PR2 PI1
     title, "six" → "seven". PS7: `retired-to-draft`'s `next` becomes `/projects/fixture-empty/`; add a visit to
     `fixture-empty` that expects no `next` and `prev` `/projects/retired-to-draft/`.
   - `projects-filter-seeded.spec.ts`: `ALL` 6 → 7.
   - `chrome-seeded.spec.ts` G9 (l.138–147): the posts list gains `fixture-empty`. The pages list gains the four
     paths. The projects list gains `fixture-empty`.
   - `career-timeline.spec.ts`: `stepIds` gains `"00-empty-step"` last. HC1: count 5, `data-total` `"5"`, starts
     gain `"2005-01"`, and its title "four" → "five". HC5: `data-categories` gains `""`; the muted list for the
     volunteer filter gains `00-empty-step`. Update the top comment's step list.
   - `career-timeline.a11y.spec.ts` l.48 and l.50: 4 → 5. Check whether the empty step draws a detail; if it does
     not, l.50 stays 4, and say why.
   - `seo-seeded.spec.ts`: `SHARED_TITLE` gains `"/fixture-empty-home/"`. A home-template page draws no page
     title, as the comment above it says.
   - `home-about-seeded.spec.ts` L4 `published`: no change. The empty post is in no reading path.
   - `docs/testing.md` counts: W7.

   Rules for any other failure:
   - (i) A fixed list or count that now includes the new entry, at its predicted place: update the literal.
   - (ii) A loop over every published post or project that fails only on the empty entry, because the assertion
     reads a part the entry lacks (for example PB7's `has an article`, if a project with no body draws none): leave
     the assertion as it is for every other entry. Skip only the empty slug, with
     `.filter((slug) => slug !== EMPTY)` and a comment: the empty entry has no such part, and
     `empty-entries-seeded.spec.ts` covers it. Record each in the commit message.
   - (iii) Anything else is a tolerance finding. That includes a 5xx, a missing `h1`, an axe, CSP or HTML error on
     a new address, a drawn link to a draft, and an exception in the server log. Go to step 5.

   Run, under the guard: the unit test; then `--project=e2e` on `posts-seeded`, `projects-seeded`,
   `projects-filter-seeded`, `chrome-seeded`, `career-timeline`, `home-about-seeded`, `pages-seeded`,
   `seo-seeded`, `blog-seeded`, `blog-cards-seeded`, `blog-pagination`, `site-links`, `html-validity` and
   `empty-entries-seeded`; then `--project=a11y`.
4. `tests/e2e/empty-entries-seeded.spec.ts`, request-only (`request.get`). Write it before step 5's fixes, and see
   it fail if a fix is needed. One test per entry:
   - each new sitemap address (`/writing/fixture-empty/`, `/projects/fixture-empty/` and the four pages) answers
     200. Its HTML has an `<h1>` holding the entry's title (or, for `fixture-empty-home`, the title fallback the
     home template uses). It does not contain `fixture-absent-`, `/writing/fixture-draft/` or `/projects/draft/`;
   - `/projects/` lists `/projects/fixture-empty/` and contains no `fixture-absent-`;
   - `/projects/fixture-empty/` contains no `Draft project`, the draft replacement's title;
   - `/about/` holds `data-step="00-empty-step"`. That step's markup holds no link to `/writing/fixture-draft/`;
     cut out the `<li>` or element that carries `data-step="00-empty-step"`, or use a browser page only if a string
     cut is unreliable.
5. Tolerance fixes, if step 3 (iii) or step 4 finds one. The fix is in `src/` and makes the template leave the
   missing value or unresolved reference out. It is a robustness fix, not a visible change, only when all of these
   hold:
   - the diff adds a guard on the absent or unresolved input and changes no markup drawn when the value is present;
   - a unit or component test for that guard is written first and seen to fail;
   - every existing unit, component and seeded test passes unchanged;
   - for one existing address per affected template, the `body` aria snapshot and `main` `innerText` are equal
     before and after the change.

   If the fix would change what an existing page draws, or a reader-visible part of a template (an empty-state
   message, a new label, a changed heading), stop the item and report it. The plan phase found none besides W5. The
   readers drop missing optional text (`text()`, `toLink`, `paragraphs`), and listings skip entries with no title or
   date.

### W7 — docs/testing.md and the B4 note

- [ ] Done.

Files: `docs/testing.md`, `docs/complexity-review.md`.

Test: no behaviour: n/a (docs only).

Steps:

1. Recount with `pnpm exec playwright test --list` (no server) and `pnpm exec vitest list --project unit` under the
   guard. Count the sitemap from the W6 run's guard test or from a `request.get` of `/sitemap.xml`. Use the real
   figures, not the plan's estimates.
2. `docs/testing.md`:
   - Layers table: the Unit file count; the E2E row gains "valid HTML of every scanned address and the RSS 2.0
     rules of the served feed" with the new count; the Accessibility row says "WCAG 2.2 AA and axe best practice".
     Update the counts paragraph (l.25–30).
   - "Where a test goes", the axe-scan bullet: the address count, the outside count and the scan total. Say that the
     scan also checks no `h1` outside `main` and an `h1` first, and that axe runs the WCAG tags plus
     `best-practice` from `tests/e2e/axe.ts`, with per-address exceptions only in `EXPECTED`.
   - New bullets: HTML validity (`html-validity.spec.ts`, `html-validate:standard`, once per address on the served
     HTML, in `e2e`; the helper in `tests/helpers/html-validity.ts`); the feed (`rssProblems`, unit plus R6 in
     `posts-seeded`); the empty entries (the tolerance rule, which slugs, how a relation or picture dangles, and that
     `empty-entries-seeded.spec.ts` checks what is left out). Add a line to "Changing the seed": the empty entries
     must stay empty, and `fixture-seed.test.ts` pins them.
   - "Real content in tests": the seed counts (22 posts, 8 projects, 6 career steps, the four empty pages, the
     reading paths and Now unchanged).
   - "Measured gate time": replace both tables (the #261 one and "CI mechanics (B3, #262)") with one table for
     this change. Before = run 48218807764 (whole run 304 s, `e2e` leg 215 s, `budget` leg 287 s, 1175 tests in
     37 files). After = the PR's first full-tier run and the first push to `main`; leave those cells as
     "to be measured" for the orchestrator to fill. Move the sentence about the docs tier waiting for #266 to the
     "Change tiers" section, so it is not lost. Keep the Method list. Replace the l.344 line ("about 81 s") with the
     W6 run's local `a11y.spec.ts` time if one was measured, or delete it.
3. `docs/complexity-review.md`, B4 row, "Removes or saves" cell: append a short outcome note in B3's style. Name
   `html-validate:standard` once per address in `e2e`, the RSS 2.0 check, empty entries for posts, projects,
   career steps and the four page templates, `fixture-path-empty` as the reading-path one, no Now entry (every
   field is required), and `best-practice` replacing the heading and landmark tests.
4. Check `docs/content-model.md` l.15; it needs no change unless it lists fixture entries.
5. Run `bash scripts/run-guarded.sh 300 pnpm run test:unit` (docs-reading tests).

## Risks

- **`html-validate:standard` may flag real markup** (inline SVG attributes, a custom element's content, EmDash
  block markup). The triage rule decides. A finding in EmDash's renderer markup stops W3 and goes to Don; it is not
  excluded. The plan phase could not run the validator against the served site (no server in this phase).
- **`best-practice` may flag template markup** (`landmark-unique`, `region`, `empty-heading`). The old tests passed
  every template for heading order and landmarks, so most are unlikely. Any finding on a template's own markup
  stops W1, because fixing it changes what assistive technology hears.
- **The W5 premise.** If EmDash does not fill `meta.storageKey` for every collection read, W5's rule would hide real
  pictures. W5 step 1 checks this before editing.
- **Pins beyond the list.** Six new addresses and four new entries reach every sitemap-wide or list-wide test. W6's
  rules (i) to (iii) bound what a subagent may change. Rule (ii) is the one place an assertion is skipped, and only
  for the entry that lacks the part, recorded in the commit.
- **Port 4321 is shared** with sibling worktrees. A clash shows as a mass `ECONNREFUSED` or as foreign content. Stop
  and report; the orchestrator may let CI verify, as before.
- **CI time.** The estimate is +18 s on the `budget` leg. If `best-practice` costs more than expected, the leg grows.
  The figure is recorded, not tuned by dropping rules.
- **`fast-xml-parser` as a direct dependency.** It is pinned to the version `@astrojs/rss` already resolves. A later
  `@astrojs/rss` upgrade may move its own copy, and the two then differ harmlessly.
- **`seed/fixtures.json` and `tests/e2e/a11y.spec.ts` are shared hot files.** A sibling PR that touches them makes a
  merge conflict. Resolve it by keeping both sides' entries and literals. Never re-date an existing post.
