# Chore plan: remove-display-pinning (issue #260)

Branch: `chore/remove-display-pinning`, at `origin/main` cc1b6b7b (after #258 and #267 merged).
Issue: https://github.com/drcdev/dcc-web/issues/260. The PR body says `Closes #260`.
Guidance: `docs/complexity-review.md` finding 2, decision 1, the phase B intro and item B1.

## Goal

[#260](https://github.com/drcdev/dcc-web/issues/260): the test suite stops comparing screenshots and stops pinning
how things look. The Playwright `visual` project goes with its 164 baseline pictures, the Linux container routine
(`scripts/visual-baselines-linux.sh`), the footer-year helper and its test, and the baseline sections in `CLAUDE.md`
and the pipeline skills. The other display pinning goes too: computed colours checked against design tokens, exact
gaps, ratios and placement, class lists and SVG markup in component tests, and unit tests that read CSS source
with a pattern. What stays, because a reader can be harmed when it fails: no sideways scroll at 320 px, contrast,
target size, forced colours, reduced motion, text spacing, focus visibility, accessible names and semantics, and
every click and keyboard test. Constitution 6.0.0 (PR #267) already says "Pixel comparison is not a test layer"
and that removing a test layer is its own reviewed change; this PR is that change. No page, component, style,
script, Worker or content model changes: only tests, test config, CI wording, docs and pipeline skills. After it,
a change to spacing or colour needs no baseline refresh and no pull request waits on a Linux container.

## Acceptance

Mechanical criteria, each checked by the review phase. "Before" was measured on cc1b6b7b.

1. **No visual project.** `playwright.config.ts` declares four projects, `a11y`, `budget`, `e2e`, `fixture-seed`
   (before: five, with `visual`); it has no `toHaveScreenshot` block and no `visual` pattern in any `testIgnore`.
   `pnpm exec playwright test --list --project=visual` errors with "Project(s) "visual" not found".
2. **No baselines.** `git ls-files '*-snapshots/*' | wc -l` is 0 (before: 164, 82 `*-darwin.png` + 82
   `*-linux.png`, about 12 MB). `tests/e2e/visual.spec.ts-snapshots/` does not exist.
3. **Files gone.** Each of these does not exist: `tests/e2e/visual.spec.ts`, `tests/e2e/footer-year.ts`,
   `tests/unit/site/visual-footer-year.test.ts`, `scripts/visual-baselines-linux.sh`,
   `.claude/skills/_shared/visual-baselines.md`, `tests/e2e/theme-tokens.spec.ts`, `tests/e2e/content-card.spec.ts`,
   `tests/unit/site/global-css.test.ts`, `tests/unit/site/portfolio-css.test.ts`,
   `tests/unit/site/design-tokens.test.ts`. `find tests/unit -name '*.test.ts' | wc -l` goes 129 → 125;
   `find tests/component -name '*.test.ts' | wc -l` stays 61; `ls tests/e2e/*.spec.ts | wc -l` goes 45 → 42.
4. **No screenshot matcher or visual script.** `grep -rn "toHaveScreenshot\|toMatchSnapshot" tests/` is empty
   (before: `visual.spec.ts` and the `config-files.test.ts` type). `package.json` has no `test:visual`,
   `test:visual:update` or `test:visual:update:linux`, and `test:e2e:parallel` is
   `playwright test --project=e2e --project=a11y`.
5. **No baseline wording left in the live instructions.**
   `grep -rniE "visual project|visual baseline|visual-baseline|test:visual|snapshotted|baselines|visual\.spec" CLAUDE.md .claude/skills/chore/SKILL.md .claude/skills/deliver/SKILL.md .claude/skills/tweak/SKILL.md .claude/skills/squash/SKILL.md .claude/skills/_shared/ docs/testing.md docs/setup.md docs/operations.md docs/content-model.md .github/ scripts/ playwright.config.ts package.json`
   is empty (before: 50+ lines across 16 files). Historical records in `specs/`, `.specify/chores/`,
   `.specify/bugs/` and `docs/complexity-review.md` are left as they are (decision 6).
6. **Display pinning gone from the named specs.** Every block marked "remove" or "trim" in W2 to W5 is gone or
   trimmed as written. `grep -c "toHaveCSS\|getComputedStyle" tests/e2e/*.spec.ts | awk -F: '{s+=$2} END {print s}'`
   drops from 189 (the review records the after figure; the kept forced-colour, focus, motion and print checks
   still use both).
7. **Guarantees kept.** Each "guarantee kept at" line in the coverage mappings below names a test that exists after
   the chore and passes. The three moved tests exist at their destinations (W2).
8. **Playwright list before/after.** Before: `pnpm exec playwright test --list` reports 2028 tests in 46 files;
   per project a11y 794, budget 71, e2e 1083, visual 83 (82 shots + the seed dependency), fixture-seed 1.
   Expected after (the implementer records the measured figures in `docs/testing.md` and the PR body): about 1868
   tests in 43 files; a11y 794, budget 71, e2e about 1005, fixture-seed 1. The e2e figure is 1083 − 78: −24 + 1
   (theme-tokens out, one moved), −10 + 2 (content-card out, two moved), −15 blog-seeded, −13 blog-cards-seeded,
   −4 career-timeline, −7 home, −5 questions, −3 contact. A different measured figure is fine if the review can
   account for it by the work items.

   **After, measured on the final tree (W6):** `--list` reports 1877 tests in 43 files; per project (each includes
   the 1-test `fixture-seed` dependency) a11y 794, budget 71, e2e 1014, fixture-seed 1; excluding the seed, as
   `docs/testing.md` counts, a11y 793, budget 70, e2e 1013. 43 spec files under `tests/` (42 in `tests/e2e/`, plus
   the setup file). Unit project files 125 under `tests/unit`, 61 component, 16 worker. Tracked PNGs under
   `tests/`: 25 (before 164 snapshots plus the others), tracked `*-snapshots/*`: 0 outside `.specify/` records.
9. **Gate green.** Lint, typecheck and the unit suite are green after each item. The full `verify` (CI's
   `verify` check) is green on the PR.

## Scope

**In**

- The `visual` project and all its machinery: spec, baselines, footer-year helper and its unit test, the Linux
  routine script, the `test:visual*` scripts, the config blocks, the CI step name and artifact path, the guard
  tests in `config-files.test.ts` that name the project, and the comment in `scripts/build-fixture-site.ts` that
  cites the routine.
- The display-pinning tests named in B1: `theme-tokens.spec.ts`, `content-card.spec.ts`, the gap, ratio and
  placement blocks in `blog-seeded`, `blog-cards-seeded`, `career-timeline`, `home`, `questions` and `contact`
  specs; component assertions on class lists and SVG markup; the CSS source regex unit tests.
- Docs and pipeline wording: `CLAUDE.md`, `docs/testing.md` (with after figures), `docs/setup.md`,
  `docs/operations.md`, `docs/content-model.md`, `.claude/skills/_shared/verify-gate.md`, and the
  `chore`, `deliver`, `tweak` and `squash` skills, including each skill's pointer to the deleted shared file.

**Out** (separate issues, not touched)

- B2 (template matrix, a11y specs, budget file), B3 (CI mechanics), B4 (HTML/feed validation, axe best-practice),
  phases C to F. `design-source.test.ts` and other doc-wording tests (C3). `.secretlintignore` (decision 6).
  `setup-walkthrough`. The constitution (no amendment needed; its sync report already names #260).
- Specs not named in B1 that hold some placement checks: `projects-seeded.spec.ts` (row visual placement, around
  line 613 to 640), `fonts.spec.ts` (which face is drawn), `shell.spec.ts`, `geometry.spec.ts`. Left alone: B1 names
  its files, and widening it makes the review harder.
- `tests/unit/content/topics.test.ts` reads `global.css` with a pattern, but to compute the contrast of colour
  classes axe cannot see (states that appear only after an action). Contrast stays, so it stays.
- `tests/component/sections/ContactForm.test.ts` line 141 reads the `.astro` source, but to prove the project line
  is set as text (no `innerHTML`, no `set:html`): an injection guard, not display. Stays.

**Follow-ups to name in the PR body**

- `projects-seeded.spec.ts` "a row's visual opens the story and dims on hover without moving anything" mixes a
  click test with a placement check (visual right of text at wide widths); a later pass can trim it.
- The `kg-width-wide` and `kg-width-full` rules in `global.css` are no longer checked by any test (the regex test
  goes in W5) and no fixture entry uses them. If wide and full-width images are a live content feature, B4's
  "everything optional" fixtures are the place to add one so `geometry.spec.ts` covers its reflow.
- Agent memory notes outside the repository that describe baseline refreshes are stale after this merges (the
  orchestrator updates them; nothing in the repository reads them).

## Principles touched

- **I. Tests and the Release Gate.** The chore applies "Pixel comparison is not a test layer" and is the reviewed
  change that removes the layer. Nothing that checks behaviour, accessibility or standards is weakened: every
  removed block is either pure display (mapped "retired under Principle I and decision 1, no replacement") or
  carries a reader guarantee that is kept by a named test (mapped "guarantee kept at"). Where a removed test held
  the only check of a guarantee (the 320 px no-sideways-scroll check in the dark theme; body-link underlines), the
  check moves first and runs before the source is deleted. The config change is test-first: W1 changes the
  `config-files.test.ts` expectations, sees them fail, then edits the config. No check is skipped or loosened to
  get the change through; `retries: 0`, `baseURL`, the one web server and `updateSnapshots: "none"` stay.
- **II. Human Review of Every Change.** The PR goes through Don's approval like any other; the coverage mapping is
  in the PR body so the review can check each removal.
- **III. First-Party Before Custom.** Counts come from Playwright's own `--list` and Vitest's own runner; files go
  with `git rm`; the projects stay Playwright's documented `projects` and `dependencies`. No script is written.
- **IX. Accessible, Fast and Private.** WCAG 2.2 AA coverage is unchanged: axe scans per template, width and theme
  (contrast), reflow at 320 px and 200% zoom, text spacing, target sizes, forced colours, reduced motion and focus
  visibility all keep their tests. The budget project is untouched.

## Work items

Every item leaves lint, typecheck and the unit suite green on its own. Run heavy commands under
`scripts/run-guarded.sh` (CLAUDE.md, Local toolchain). Playwright runs for one item name their files; sibling
worktrees may hold port 4321, so if a local Playwright run fails with mass `ECONNREFUSED` or a held port, record it
and let CI's `verify` be the gate for that item (do not change ports). After each trim, delete helpers and imports
the trim left unused (ESLint reports them; the repo has no knip).

### W1 — Remove the visual project and its machinery

- [x] Done

Files:
- `tests/unit/site/config-files.test.ts`: in "declares exactly the five Playwright projects (#225, W8)" (line 530)
  expect `["a11y", "budget", "e2e", "fixture-seed"]` and rename it "declares exactly the four Playwright projects";
  drop the `expect?: { toHaveScreenshot?: ... }` field from `TestPlaywrightConfig` (line 362). Keep "never
  auto-updates snapshots" (line 411) and `updateSnapshots`: no pixel test is left, but the setting still makes any
  future snapshot matcher (an aria snapshot, say) fail when its file is missing instead of writing it; reword its
  title to drop "baseline" ("never auto-updates snapshots (a missing snapshot fails)"). Keep "covers every
  Playwright project exactly once across test:e2e:parallel and test:budget" unchanged; it now forces the
  `package.json` edit.
- `playwright.config.ts`: delete the `visual` project (lines 77 to 81), `/visual\.spec\.ts$/` from the e2e
  `testIgnore` (line 89), and the `expect.toHaveScreenshot` block (lines 49 to 55). Keep `updateSnapshots: "none"`
  with its comment reworded ("A missing snapshot is a failure, never a silent pass"). Fix the comment at line 20
  ("the `e2e`, `a11y` and `budget` projects all run on it").
- `package.json`: `test:e2e:parallel` drops `--project=visual`; delete `test:visual`, `test:visual:update`,
  `test:visual:update:linux`.
- `.github/workflows/ci.yml`: step name at line 137 becomes "Run the end-to-end and accessibility projects"; drop
  `tests/e2e/**/*-snapshots/**` from the upload path at line 162 (the step stays).
- `scripts/build-fixture-site.ts` lines 76 to 79: reword the comment so it no longer cites the deleted script
  (keep the filter: it still keeps Finder metadata out of the copy). No code change.
- `git rm -r tests/e2e/visual.spec.ts tests/e2e/visual.spec.ts-snapshots tests/e2e/footer-year.ts
  tests/unit/site/visual-footer-year.test.ts scripts/visual-baselines-linux.sh`.

Test: unit over config, test-first. Edit `config-files.test.ts` first and run it under the guard
(`bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/site/config-files.test.ts`): the
four-projects test fails. Then edit the config and `package.json` and see it, and "covers every Playwright project
exactly once", pass. Run `tests/unit/ci/workflows.test.ts` before and after (it pins `pnpm run test:e2e:parallel`,
not the step name; it must stay green). Run `pnpm exec playwright test --list` under the guard and record the
totals and per-project counts.

Coverage mapping:
| Removed | Mapping |
|---|---|
| `visual.spec.ts`, 82 shots, 164 PNGs | Display pinning, retired under Principle I and decision 1, no replacement. What the shots stood in for is kept by `geometry.spec.ts` (layout inside the viewport, every template at 320, 390, 1280 px), `a11y.spec.ts` (axe contrast per template, width and theme), `built-in-blocks.spec.ts` and the a11y/CSP scans of `/built-in-blocks/` (EmDash block upgrades) |
| `footer-year.ts`, `visual-footer-year.test.ts` | Existed only to freeze the year for shots; the real year stays checked by `SiteFooter.test.ts` "states the build year and Don's name" and `shell.spec.ts` |
| `scripts/visual-baselines-linux.sh`, `test:visual*` scripts | Machinery of the removed layer; no test |
| `toHaveScreenshot` config, `visual` project, CI snapshot artifact path | Config of the removed layer; guarded by the edited `config-files.test.ts` tests |

### W2 — Delete `theme-tokens.spec.ts` and `content-card.spec.ts`, moving the kept checks first

- [x] Done

Files:
- `tests/e2e/pages-seeded.spec.ts`: add "links in a page body are underlined (moved from theme-tokens.spec.ts)":
  the test at `theme-tokens.spec.ts` line 371 as is (goes to `/fixture-rich-page/`, the "Architecture reviews"
  link in `#content-section`, `text-decoration-line` contains `underline`). Reason it stays: WCAG 1.4.1, a link in
  running text must not be told apart by colour alone.
- `tests/e2e/geometry.spec.ts`: add, for `/about/` and `/nope/`, "does not scroll sideways at 320 px in the dark
  theme (moved from content-card.spec.ts, SC-004)": viewport 320 × 640, reduced motion, `setTheme(page, "dark")`
  from `./color-theme.ts` before `goto`, wait for `document.fonts.ready`, check `<html>` has the `dark` class, then
  `scrollWidth <= clientWidth`. Reason it stays: `geometry.spec.ts` runs every template in the light theme only, so
  this was the only dark-theme reflow check. Add one line to the header comment saying the dark check lives here.
- `git rm tests/e2e/theme-tokens.spec.ts tests/e2e/content-card.spec.ts`. `tests/e2e/color-theme.ts` stays (used
  by `a11y`, `home`, `chrome-seeded`, `projects-*`, `theme.spec.ts` and others).

Test: move-first. Add both destination tests, run `pages-seeded.spec.ts` and `geometry.spec.ts` and the two source
files under the guard (`--project=e2e`), all green; then delete the sources and run the two destination files again.

Coverage mapping, `theme-tokens.spec.ts` (24 tests):
| Removed (line) | Mapping |
|---|---|
| "`${path}` resolves theme tokens, `${from}` then `${to}`" × 5 pages × 2 orders (353) | Display pinning (computed colours against tokens), retired, no replacement. Contrast in both themes is kept at `a11y.spec.ts` "has zero axe violations at `${size}` width in the `${theme}` theme" (every template) and the seeded-post, home and portfolio axe blocks; the theme switch itself at `theme.spec.ts` |
| Focus-ring probes inside those tests (`expectRealRing`, ring colour equals a token) | Token pinning retired. Focus visibility kept at `shell.spec.ts` "Tab walks skip link, site name, menu button (phone only) and the six links with a visible focus ring", `blog.a11y.spec.ts` "tabs through every control in DOM and visual order, each with the site's focus indicator", `a11y.spec.ts` "makes the skip link the first Tab stop..." and "keeps focus outlines and controls visible in forced-colours mode", `home.spec.ts` "social links and the call to action have the focus indicator and 24px targets", `projects-seeded.spec.ts` "Tab order is previous, all projects, next, each with a visible focus outline" |
| "links in a page body are underlined" (371) | Guarantee kept at `pages-seeded.spec.ts` "links in a page body are underlined (moved from theme-tokens.spec.ts)" (moved) |
| "series and card outlines: /writing/ edges in `${theme}`" × 2 (384) | Display pinning (border widths and colours against tokens), retired. Edges in forced colours kept at `blog.a11y.spec.ts` "keeps a visible border or outline on pills, marks, notices and code and card edges in forced colours" |
| "series banner and topic banner edges in `${theme}`" × 2 (421) | Display pinning, retired, as above |

Coverage mapping, `content-card.spec.ts` (10 tests):
| Removed (line) | Mapping |
|---|---|
| "`${path}` card is the same box and padding in both themes at `${width}` px" × 2 paths × 4 widths (45) | Display pinning (box, padding, shadow), retired. That a theme switch moves nothing a reader is reading is not a WCAG guarantee; reflow per width is kept at `geometry.spec.ts` |
| "`${path}` does not scroll sideways at 320 px in dark" × 2 (74) | Guarantee kept at `geometry.spec.ts` "does not scroll sideways at 320 px in the dark theme (moved from content-card.spec.ts, SC-004)" (moved) |

### W3 — Trim the display blocks in six Playwright specs

- [x] Done

Rule applied: remove assertions on exact pixel gaps, ratios, placement and alignment, computed colours and
font sizes; keep reflow, contrast, target size, forced colours, reduced motion, text spacing, focus visibility,
DOM and tab order, layout shift, roles and names, and every click and keyboard test. Where a test mixes both, only
the listed assertions go and the test is renamed to what it still checks.

Files and blocks:

`tests/e2e/blog-seeded.spec.ts`
| Test (line) | Action | Mapping |
|---|---|---|
| "shows the parts in order..." (63) | Keep | DOM (reading) order, not pixels |
| "shows both series links on a desktop viewport without scrolling past the lead story" (119) | Remove | Placement above the fold, retired; the links' presence and targets are kept at "reaches each series page from the lead" (107) |
| "showing the button moves no other content" (244) | Keep | Layout shift caused by script (a reader loses their place) |
| "F6: the footer box matches the title card's edges at `${width}` px" × 5 (284) | Remove | Alignment, retired |
| "F7: the footer has a 40 px gap above and below at `${width}` px" × 2 (297) | Remove | Exact gap, retired |
| "F5: the divider has 24 px above and below" (312) | Remove | Exact gap, retired |
| "A10: stacks the photo above centred text at `${width}` px, with no sideways scroll" × 3 (335) | Trim: drop the photo/heading position check and both `text-align` checks; keep `noSidewaysScroll`; rename "A10: the post page does not scroll sideways at `${width}` px" | Placement retired; reflow kept here |
| "A11: puts the photo left of left-aligned text at `${width}` px" × 2 (349) | Remove | Placement, retired |
| "puts the heading left and the links right at `${width}` px" × 2 (359) | Remove | Placement, retired |
| "stacks and centres the heading and links at `${width}` px" × 2 (382) | Remove | Placement, retired; the links' order after the heading is DOM order, kept by "F11" (419) |
| "F9: the note is 14 px italic, smaller than the author lines, and appears once" (435) | Trim: keep only `toHaveCount(1)`; rename "F9: the views note appears once" | Type size and style retired; the note's presence kept |
| "F2: orders the author part, the views note, the share part and then the related posts" (449) | Keep | Sequence of the footer's parts as read (1.3.2), not exact positions |

`tests/e2e/blog-cards-seeded.spec.ts`
| Test (line) | Action | Mapping |
|---|---|---|
| "each tile image spans the tile and is 2:1 at `${size.name}`" × 3 (156) | Remove | Ratio and alignment, retired |
| "grows to fit its text with WCAG 1.4.12 spacing at `${width}`px, focus ring inside the tile" × 2 (184) | Keep | Text spacing and focus visibility |
| "only the series tiles carry a series image" (216) | Keep | Which component draws the picture (markup), not display |
| "the strip is joined flush on top of the banner and 4:1 at `${width}`px" × 3 (230) | Remove | Ratio, radius and alignment, retired |
| "grows to fit its text with WCAG 1.4.12 spacing ..., focus rings inside the header" × 2 (255) | Keep | Text spacing and focus visibility |
| "title card width: matches the feature image at `${width}`px" × 4 (290) | Remove | Alignment, retired |
| "title card width: fills the article when there is no feature image" (300) | Remove | Alignment, retired |
| "keyboard focus outlines the card, not the link, and does not lift it" (368) | Keep | Focus visibility |
| "motion allowed: the card lifts, gains a shadow and the image grows" (396) | Remove | Hover appearance, retired |
| "reduced motion: nothing moves or scales" (406) | Trim: drop the `box-shadow` assertion (line 408); keep no movement and no scale | Reduced motion kept |
| "touch device: hover shows no lift or shadow" (416) | Remove | Hover appearance on touch; no reader harm, retired |

`tests/e2e/career-timeline.spec.ts`
| Test (line) | Action | Mapping |
|---|---|---|
| "puts the disclosure marker on the role title's line at `${size.name}`, idle and filtered" × 2 (219) | Remove, with the `markerOnRoleLine` helper (202) | Placement, retired; the summary's accessible name is kept at "names each summary by role, organization and period and gives it a 24 px target" (114) |
| "marker line without JavaScript: the marker is on the role title's line" (236) | Remove | Placement, retired; no-JS opening kept at "without JavaScript: every step is listed and can be opened..." (588) |
| "choosing Volunteer opens the volunteer steps ..." (316), its `borderLeftStyle` "solid" line (330) | Keep | The matching step's rule is the non-colour sign of the state (1.4.1) |
| "a muted step has no background image and no reduced opacity (FR-011)" (441) | Keep | Muted text keeps full contrast |
| "Variant A: a muted step has a solid tint and a dashed left rule, a matching step a solid accent rule" (463) | Trim: drop the tint checks (`muted.bg` not transparent and not `plain`, lines 471 to 472, and the `plain` read at 468) and `match.color` differs (476); keep dashed vs solid, widths ≥ 2, no image and `muted.text` equals `match.text`; rename "Variant A: a muted step has a dashed left rule and a matching step a solid one, and muted text keeps its colour" | Non-colour state sign (1.4.1) and contrast kept; tint colours retired |
| "Variant A: in forced colours the muted rule is still dashed" (481) | Keep | Forced colours |
| "Variant A: print shows neither rule nor tint" (490) | Remove | Print appearance, retired; print content kept at (542) |
| "prints the plain timeline with a category chosen..." (542) | Trim: drop the summary `backgroundImage` loop and the `[data-match]` border/weight/background loop (549 to 560); keep every detail visible and the filter and status hidden; rename "prints the timeline with a category chosen: every step open, no filter or status" | Print content kept; print styling retired |
| "shows the highlight as a left border and bold text, not colour alone" (573) | Keep | 1.4.1 |

`tests/e2e/home.spec.ts`
| Test (line) | Action | Mapping |
|---|---|---|
| "Now: sits after the intro and before Start here" (35) | Keep | DOM order |
| "topics are one column below 768 px and a 2x2 grid from it, filled row by row" (62) | Remove | Grid placement, retired; reading order kept at "shows the date, the four topics in order and the open-to link" (54) |
| "the contact link is an inline text link that goes to /contact/" (83) | Trim: drop the `display: inline` check (87); rename "the contact link goes to /contact/" | Click kept |
| "links are at least 24 px tall and one column below 768 px, two from it" (222) | Trim: drop the column checks (229 to 232); rename "path links are at least 24 px tall" | Target size kept |
| "Recent writing is the last section, below Start here, ..." (253) | Trim: drop the y-position comparison (263 to 265); rename "Recent writing is the last section, with the three newest posts and the All writing link" | DOM order kept; position retired |
| "the text below the card has no button-style links" (305) | Remove | Class list (`bg-rust`), retired |
| "social links and the call to action have the focus indicator and 24px targets" (323) | Trim: drop the exact `outline-offset` 2 check (337) | Focus visibility and target size kept |
| "stack full width at 375 with the main button on top" (373) | Remove | Placement and gap, retired |
| "share one left-aligned row at `${width}`, social row above" × 3 (386) | Remove | Placement and gap, retired |
| "equal heights of at least 44 px, links inside the card, no overflow at `${width}`" × 5 (407) | Trim: drop the equal-height check (415); rename "buttons of at least 44 px, links inside the card and apart, no overflow at `${width}`" | Target size, no clipping or overlap, reflow kept |
| "gaps are 16 px under the social row, stacked and in a row" (435) | Remove | Exact gap, retired |
| "a long second label wraps inside its button at `${width}`" × 2 (446) | Trim: drop the equal-height check (453) | Wrapping, no clipping, reflow kept |
| "second button border and focus outline are at least 3:1 ..." × 2 themes (475), "hover text is at least 4.5:1 on both buttons" × 2 (506) | Keep | Contrast and focus visibility |

`tests/e2e/questions.spec.ts`
| Test (line) | Action | Mapping |
|---|---|---|
| "is one closed bar between the title card and the body at `${width}` px with no sideways scroll (D01, D12)" × 5 (244) | Trim: drop the position checks against the title card and body (257 to 260) and the font-size check (264 to 265); keep visible, `aria-expanded` false, both text lines, content hidden, 44 × 44 target and no sideways scroll; rename "is one closed bar at `${width}` px with a 44 px target and no sideways scroll (D01, D12)" | Placement and type size retired; state, name, target size and reflow kept |
| "wraps the label at 320 px with the chevron to its right and not overlapping (D12)" (269) | Remove | Icon placement, retired; clipping at 320 kept at "clips nothing with WCAG 1.4.12 text spacing applied..." (418) |
| "keeps the closed bar slim and the first paragraph inside the first screen at `${width}x${height}` (D13)" × 2 (283) | Remove | Size and placement, retired |
| "causes no layout shift in or around the questions panel ..." × 2 (299) | Keep | Layout shift |
| "keeps the block layout at `${width}` px, the width of a zoomed 1280 px window (P21b)" × 2 (321) | Trim: keep `position: static`, drop the panel-above-body comparison (326 to 327); rename "is not sticky at `${width}` px, the width of a zoomed 1280 px window (P21b)" | Kept: a sticky panel at 400% zoom would cover the text (1.4.10); placement retired |
| "sits beside the body at `${width}` px, stays in view and stops at the body's end (P21, FR-009)" × 2 (332) | Remove | Placement and sticky offset, retired; the panel's content stays reachable at "lets every panel element scroll into view at 1280x600 ..." (379) |
| "puts the panel before the body in the DOM and tab order (P03)" (368) | Keep | DOM and tab order |
| "lets every panel element scroll into view at 1280x600 with 4 questions and drops the sticky position (P21a)" (379) | Keep | Content reachable |
| "removes the sticky class from a panel taller than the window and restores it when the window grows (P21a)" (397) | Keep (judgment) | Script behaviour that keeps a tall panel scrollable; a failure hides questions from the reader |
| "clips nothing with WCAG 1.4.12 text spacing applied ..." (418) | Keep | Text spacing |
| Remove helpers left unused (`titleCard`, and `body` if no kept test reads it) | — | — |

`tests/e2e/contact.spec.ts`
| Test (line) | Action | Mapping |
|---|---|---|
| "the page note links the privacy policy, underlined, in a new tab" (316) | Keep | 1.4.1 and new-tab warning |
| "puts the note beside the form at `${width}` px" × 2 (332) | Remove | Placement and gap, retired; the note-before-form order is kept at "tabs through the note links before Name at `${width}` px without loading the spam check" (375) |
| "caps and centres the layout at 1920 px" (353) | Remove | Width cap and centring, retired |
| "stacks the note above the form at `${width}` px with no sideways scroll" × 2 (362) | Trim: drop the position and 40 px gap checks (367 to 368); rename "does not scroll sideways at `${width}` px" | Reflow kept |

Test: existing tests keep passing. Run the six files under the guard before editing (record pass), then after
(`bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=e2e tests/e2e/blog-seeded.spec.ts
tests/e2e/blog-cards-seeded.spec.ts tests/e2e/career-timeline.spec.ts tests/e2e/home.spec.ts
tests/e2e/questions.spec.ts tests/e2e/contact.spec.ts`), then `pnpm run lint` and `pnpm run typecheck`.

### W4 — Remove class-list and SVG-markup assertions from component tests

- [x] Done

Rule: remove assertions on design classes (colours, borders, radius, padding, margins, grids, gradients, aspect,
prose) and on exact SVG markup. Keep class assertions that are the mechanism of a reader guarantee: `sr-only`
(screen-reader text), `motion-safe:` and "no transition/animation" (reduced motion), `min-h-*`/`size-6`/`py-1`
target sizes, `hidden` with the `js` variant (works without JavaScript), `underline` on a current or replacement
link and `aria-[invalid=true]:border-2` (not colour alone, 1.4.1), focus-ring classes, `[overflow-wrap:anywhere]`
and `min-w-0` (reflow), `table-wrapper` (the keyboard scroll region), and every `aria-*`, `href`, `alt`, `role`,
`tabindex`, loading and order assertion.

| File: test (line) | Action | Mapping |
|---|---|---|
| `icons.test.ts`: "`${icon}` with class `${className}`" × 8 (56) | Remove the loop and the `CAPTURES` table; keep "keeps aria-hidden and adds no role, title, focusable or label" | SVG markup, retired; decorative icons stay hidden from assistive technology (kept here) |
| `HomeIntro.test.ts`: "has a gradient wrapper around the card" (55) | Remove | Class list, retired |
| `HomeIntro.test.ts`: "renders the tagline in italics and the bio" (86) | Trim: drop the `italic` lookup; rename "renders the tagline and the bio" | Text kept |
| `HomeIntro.test.ts`: "gives the gradient border no accessible content" (155) | Remove | Located by a gradient class; the card is scanned by axe at `a11y.spec.ts` (home template) |
| `HomeIntro.test.ts`: "renders the second link after the main, filled versus outlined" (184) | Trim: keep the order check (68); drop the `bg-rust-600` and `border-dusk-500` checks; rename "renders the second link after the main" | DOM order kept |
| `HomeIntro.test.ts`: "gives both a 44 px minimum, a real border and reduced-motion-safe transitions" (193) | Keep | Target size, forced-colour border, reduced motion |
| `HomeIntro.test.ts`: "uses only theme colour classes on the buttons" (216) | Remove | Class list, retired; button contrast kept at `home.spec.ts` "second button border and focus outline are at least 3:1..." and "hover text is at least 4.5:1 on both buttons" |
| `DraftNotice.test.ts`: "opts out of prose styling" (30) | Remove | Class list, retired |
| `DraftNotice.test.ts`: "replaces the wording after the bold Draft. lead-in and keeps the structure" (36) | Trim: drop the class-equality line (37) | Wording slot and structure kept |
| `BaseLayout.test.ts`: "wraps main in the full-width container that wide and full-width images measure against" (174) | Remove | Layout wrapper class, retired; the landmark order is kept by the BaseLayout landmark tests and `a11y.spec.ts` "has exactly one main landmark" |
| `BaseLayout.test.ts`: `dark` class server-side (45), `motion-safe:scroll-smooth` (52) | Keep | Theme default before paint; reduced motion |
| `NotFound.test.ts`: "draws the same single #content-section as PageLayout, with the h1 inside" (119) | Trim: drop the class-equality line (113); rename "draws a single #content-section, with the h1 inside" | Structure kept |
| `PageLayout.test.ts`: "renders inside <main> as an <article> with the content section" (27) | Trim: drop the prose and width class loop | Structure kept |
| `post/AuthorCard.test.ts`: "F4: the section carries no box classes and no top margin" (72) | Remove | Class list, retired |
| `post/AuthorCard.test.ts`: "F9: the views note has no rule of its own and inherits the card's alignment" (89) | Remove | Class list, retired |
| `post/AuthorCard.test.ts`: "the text column breaks long words inside the box" (95) | Keep | Reflow |
| `post/LeadStory.test.ts`: "is a text-only card bordered in the main topic colour, with no image, without an image" (66) | Trim: drop the border-class loop; rename "is a text-only card with no image when the post has none" | Markup kept |
| `post/LeadStory.test.ts`: "gives an image lead story the shared cardEdge..." (75), "keeps the 2px topic border on a text-only lead story..." (81), "borders a text-only post in its series colour, else ..." (108) | Remove | Border classes, retired |
| `post/LeadStory.test.ts`: "moves only under motion-safe and never lifts on focus" (134) | Keep | Reduced motion |
| `post/PostCard.test.ts`: "shows the feature image with its alt text, size and lazy loading, outside any link" (75) | Trim: drop `aspect-[16/9]` and `object-cover` (226 to 227) | Alt, size, loading, order kept |
| `post/PostCard.test.ts`: "has no image element and is marked text-only, bordered in the main topic's colour" (96) | Trim: drop the border-class loop; rename "has no image element and is marked text-only" | Markup kept |
| `post/PostCard.test.ts`: "puts no topic border on a card that has an image" (108), "gives an image card the shared cardEdge and no dusk-700 edge" (116), "keeps the 2px topic border on a text-only card..." (123), "borders a text-only post in its series colour..." (197) | Remove | Border classes, retired |
| `post/PostCard.test.ts`: "moves only under motion-safe and never lifts on focus" (144) | Keep | Reduced motion |
| `post/PostFooter.test.ts`: "F4: carries the title card's box classes and the 40 px top gap" (25) | Remove | Class list, retired |
| `post/PostLayout.test.ts`: "puts the body in the prose column and the views note after it" (83) | Trim: drop the prose class loop; rename "puts the views note after the body" | Order kept |
| `post/SeriesBanner.test.ts`: "puts the `%s` strip first in the header, before the eyebrow" × 2 (66) | Trim: drop `mb-8`, `overflow-hidden`, `rounded-xl` (362 to 364) and `aspect-[4/1]` (374) | Image attributes and order kept |
| `post/SeriesBanner.test.ts`: "pads the text block p-6 md:p-8 and not the header" (99) | Remove | Padding classes, retired |
| `post/SeriesBanner.test.ts`: "has no transition, animate or duration class..." (56); `post/SeriesIntro.test.ts` same (86) | Keep | Reduced motion |
| `post/SeriesIntro.test.ts`: "opens each tile with its own image, outside the padded text and any link" (49) | Trim: drop the `p-5`, `overflow-hidden`, `rounded-xl` checks (401 to 403) | Order, image attributes and "no image in a link" kept |
| `post/SeriesMarker.test.ts`: "is semibold with a 2px outline, underlines on hover, and has no colour change, transition or animation" (31) | Trim: keep only the no transition/animate/duration check; rename "has no transition or animation" | Reduced motion kept; weight, border and hover styling retired |
| `post/SeriesMarker.test.ts`: target of at least 24 by 24 (41) | Keep | Target size |
| `post/Share.test.ts`: "045 F4/F5: sits in the footer box as a divided part..." (53) | Remove | Class list, retired |
| `post/Share.test.ts`: "045 F13: the links and the Share button carry the light and the dark focus ring colours" (62) | Keep (judgment) | Keeps the focus ring visible on the dark surface; focus visibility |
| `post/TopicPill.test.ts`: "renders a free-form id as a neutral dusk pill with a sentence-case label" (31) | Trim: drop the pill-class loop (474); rename "renders a free-form id as a pill with a sentence-case label" | href, data hooks and label kept |
| `post/TopicPill.test.ts`: "colours the recoloured controlled topics mauve and sand" (53) | Remove | Colour classes, retired; pill contrast kept at `tests/unit/content/topics.test.ts` "colour contrast of the topic classes" |
| `post/TopicPillRow.test.ts`: 'ends with a plain "All posts" link ... that is not a pill' (28) | Trim: drop the `rounded-full` check (495) | "Not a pill" is kept by the absent `data-topic-pill` |
| `post/ViewsNote.test.ts`: "F9: is a small italic grey caption with no border or padding" (24) | Remove | Class list, retired; the note's text and contrast are covered by the other ViewsNote test and the axe scans |
| `project/Pill.test.ts`: "renders the mauve tone as a filled pill" (22) | Trim: drop the `bg-mauve-*` checks; rename "renders the mauve tone" | `data-tone` kept |
| `project/Pill.test.ts`: "uses one pill style for every tone" (30) | Remove | Class list, retired; the pill's forced-colour border kept at `projects-forced-colors.spec.ts` "the status pill keeps a border" |
| `project/StoryHeader.test.ts`: "draws a draft's notice with the site's DraftNotice, before the h1" (79) | Trim: drop the `rounded-lg` check (550) | Shared markup and order kept |
| `project/StoryHeader.test.ts`: "links the replacement's name in the same tab" (119) | Keep | Underline: link not told apart by colour alone |
| `sections/ContactForm.test.ts`: "L1 lays out a 5:7 grid from lg with a 48 px gap" (272) | Remove | Grid classes, retired |
| `sections/ContactForm.test.ts`: "L7 and L11 give each link a focus outline, a 24 px minimum height and wrapping" (308) | Trim: drop the `max-w-prose` and `lg:max-w-none` checks (630 to 631) | Focus, target size, wrapping kept |
| `sections/ContactForm.test.ts`: "N1 renders no note, links or grid" (335) | Trim: drop the grid-class check (646) and the root class check (648); rename "N1 renders no note or links" | Markup kept |
| `sections/ContactForm.test.ts`: 83, 98, 115, 121, 141, 223, 245, 304, 325 | Keep | aria-hidden icons, label, 24 px checkbox, hidden trap, text-only project line (injection guard), error icon and thicker invalid border (not colour alone), shrinkable columns (reflow) |
| `sections/RecentWriting.test.ts`: "shows the 3 newest posts as cards with h3 titles, in a 3-across grid from md" (22) | Trim: drop the `md:grid-cols-3` check (657 to 658); rename "shows the 3 newest posts as cards with h3 titles" | Selection and order kept |
| `SiteHeader`, `SkipLink`, `ThemeToggle`, `QuestionsPanel`, `ProjectRow`, `ServerError`, `SiteFooter`, `BlockTable`, `Pagination`, `ContactPage` class or SVG hits | Keep | All are `sr-only`, `aria-hidden` SVGs, `js`-variant hiding, underline-not-colour, target size, the table region or `ignores a menu item's class` (CMS input dropped): behaviour |

Test: existing tests keep passing; run the component suite before and after under the guard
(`bash scripts/run-guarded.sh 600 pnpm exec vitest run --project unit tests/component`), then lint and typecheck
(remove imports left unused, such as `cardEdge` or `topicStyles` where nothing else in the file reads them).

### W5 — Delete the CSS source regex unit tests

- [x] Done

Files: `git rm tests/unit/site/global-css.test.ts tests/unit/site/portfolio-css.test.ts
tests/unit/site/design-tokens.test.ts`. Leave `tests/unit/content/topics.test.ts` (it reads `global.css` to compute
contrast, which stays).

Test: no behaviour: n/a (test deletion; the unit suite must stay green, run it under the guard after).

Coverage mapping:
| Removed (file: test) | Mapping |
|---|---|
| `global-css.test.ts` (6 tests: container query, no containment on `.page-container` or `body`, `kg-width-wide` clamp, `kg-width-full` cqw, captions centred) | CSS source patterns, retired. Reflow kept at `geometry.spec.ts` (every template at 320/390/1280) and `a11y.spec.ts` "reflows without horizontal scroll at 200% zoom"; no transitions on load kept at `a11y.spec.ts` "runs no CSS transitions while loading..." (the regression the containment test guarded). `kg-width-*` has no fixture: follow-up named in Scope |
| `portfolio-css.test.ts` "guards every scroll-driven animation by no-preference and animation-timeline support", "keeps each timeline out of the rule that holds the animation shorthand" | Guarantee kept at `projects-motion.spec.ts` "with reduced motion: has no progress bar and no animation on a part heading", "switching to reduced motion without a reload removes the bar..." and "with motion allowed: shows a progress bar that fills as the page scrolls" |
| `portfolio-css.test.ts` "drives the progress bar from the root scroll and nothing else" | Guarantee kept at `projects-motion.spec.ts` "shows a progress bar that fills as the page scrolls" |
| `portfolio-css.test.ts` "hides the progress bar by default and in print, and shows it only under the guards" | Guarantee kept at `projects-motion.spec.ts` "printing shows every part and the full comparison, and no progress bar" and the reduced-motion tests |
| `portfolio-css.test.ts` "has no sticky panel and no heading reveal", "never hides content by default..." | Guarantee kept at `projects-motion.spec.ts` "still shows every part heading and the whole comparison" and `projects-reflow.spec.ts` |
| `portfolio-css.test.ts` "opts in to cross-document view transitions once, only where motion is allowed" | Guarantee kept at `projects-motion.spec.ts` "opts in to cross-document view transitions and names the title" and "has no view transition on either page" |
| `portfolio-css.test.ts` "keeps focused elements and anchors clear of the bar and the header with a scroll margin" | Guarantee kept at `a11y.spec.ts` "focus is never hidden under sticky or fixed content on /projects/every-part/" |
| `portfolio-css.test.ts` "gives the progress bar a system colour in forced colours" | Guarantee kept at `projects-forced-colors.spec.ts` "the progress bar is drawn in a system colour as the page scrolls" |
| `design-tokens.test.ts` palette BASE and derived shades (14), accent base and shades (2), dark and js custom variants (2), palette comment (1), `.prose-accent` heading colours (1), `.table-wrapper` defined (1) | CSS source patterns, retired. Contrast kept at the axe scans and `topics.test.ts`; the `dark` and `js` variants are exercised by every theme and no-JavaScript e2e test (`theme.spec.ts`, `no-js.spec.ts`); the table region at `built-in-blocks.spec.ts` and `projects-reflow.spec.ts` |
| `design-tokens.test.ts` "defines a visible focus ring of at least 2px with 2px offset in the accent colour" | Guarantee kept at `shell.spec.ts` "...with a visible focus ring", `blog.a11y.spec.ts` "tabs through every control ... each with the site's focus indicator" (width ≥ 2) |
| `design-tokens.test.ts` "has a forced-colors fallback for the focus ring using a system colour" | Guarantee kept at `a11y.spec.ts` "keeps focus outlines and controls visible in forced-colours mode" and `projects-forced-colors.spec.ts` "keyboard focus is outlined" |
| `design-tokens.test.ts` font variables and mono rules (5), "has no @font-face", "has no @import or url() pointing at another host" | Guarantee kept at `fonts.spec.ts` "every font request is the site's own hashed file...", "a code block is drawn in JetBrainsMono-Regular (M13)", "inline code is drawn in the mono face its weight selects (M13)" and the CSP tests (`csp.test.ts`, `headers.spec.ts`) that allow only `'self'` sources |

### W6 — Docs, CLAUDE.md and pipeline skills, with the after figures

- [x] Done

Files:
- `git rm .claude/skills/_shared/visual-baselines.md`.
- `CLAUDE.md`: delete the "`container` is normally running; Docker Desktop is normally off" bullet (lines 28 to 33;
  it exists only for the Linux baselines) and the `## Visual baselines` section (lines 35 to 39).
- `.claude/skills/_shared/verify-gate.md` line 12: "every Playwright project — E2E, accessibility and performance
  budget".
- `.claude/skills/chore/SKILL.md`: line 209 "If the change alters what a reader sees, stop — a chore changes no
  user-visible behaviour — and say so."; delete Verify step 3 "Visual baselines" (253 to 256) and renumber; drop
  "whether Linux visual baselines are pending," from Finish step 3 (269).
- `.claude/skills/deliver/SKILL.md`: drop the visual-baselines sentence from the tasks row (102); delete the
  "Visual baselines" bullet (210 to 212); drop "whether Linux visual baselines are pending," (229) and "whether
  baselines were updated," (238).
- `.claude/skills/tweak/SKILL.md`: drop "and whether any rendered page changes appearance (that decides the
  visual-baseline step in Finish)" from the specify row (142) and the baselines sentence from the tasks row (145);
  delete Verify step 3 "Visual baselines" (189 to 191) and renumber; drop the two "baselines" phrases (205, 214).
- `.claude/skills/squash/SKILL.md`: drop the visual-project sentence from the fix row (107); delete step 3 "Visual
  baselines" (157 to 159) and renumber; drop "whether Linux visual baselines are pending," (170).
- `docs/testing.md`: line 7 drop the pointer to the shared file; Layers table: drop the Visual row, drop "the
  theme token each key component resolves to in both themes" from the E2E row, and set the e2e, a11y and budget
  counts and the unit file count (125) to the measured after figures; lines 24 to 28: four projects, the measured
  `--list` total and file count, `test:e2e:parallel` runs `e2e` and `a11y`; line 186 "Accessibility tests cover
  templates, not stories."; line 191 "The accessibility and CSP checks run on that page"; delete the
  "**Visual:**" bullet (241); replace the `## Visual coverage` section with `## Where each template is covered`:
  keep the subject table with every "pixels in ..." clause and the "home intro card's pixels are review-only" clause
  removed, delete the shots list, the footer-year paragraph and the `theme-tokens.spec.ts` paragraph, keep one
  sentence that specs needing a colour theme before first paint share `tests/e2e/color-theme.ts`, and in the
  Fonts paragraph drop `design-tokens.test.ts` from the list. Add one sentence near the Layers table: "There is no
  pixel comparison (Principle I); a test checks behaviour, accessibility or a standard, never exact spacing,
  colour or class names."
- `docs/setup.md` line 291 to 292: delete the two sentences on Linux visual baselines.
- `docs/operations.md` line 39 and `docs/content-model.md` line 493: "the accessibility and CSP checks".

Test: no behaviour: n/a (docs and skill wording are not test-first, Principle I). Run acceptance 5's grep (empty)
and the unit suite under the guard (docs-reading tests such as `changed-paths.test.ts` and the
`docs-*-structure` tests must stay green; none pins the "Visual coverage" heading or the deleted shared file).
Take the after figures from W1's and W2's `--list` runs, re-run `pnpm exec playwright test --list` under the guard
on the final tree, and record before and after in the PR body.

## Risks

- **Port collisions.** Sibling worktrees (issues #259 to #266) share ports 4321 and 4322; a local Playwright run
  can fail with mass `ECONNREFUSED` that is not this change. Record it and use CI's `verify` as the gate for the
  e2e items; never change ports.
- **Sibling PR conflicts.** B2 (#261) also edits `config-files.test.ts`, `playwright.config.ts`, `package.json`
  and `docs/testing.md`. This PR lands first per the plan; B2 rebases. Only real conflicts need resolving.
- **Lint after trims.** Removing blocks leaves unused helpers and imports (`markerOnRoleLine`, `titleCard`,
  `edges`, `cardEdge`, `topicStyles`, `findTopic`, `setTheme`); ESLint's unused-vars rule catches them. Run lint
  after each item.
- **A judgment call reads as weakening.** The plan keeps any assertion whose failure could harm a reader and maps
  every removal; the review should check each "guarantee kept at" target exists and runs. Judgment calls made:
  keep `updateSnapshots: "none"` and its guard; keep the questions panel sticky-toggle test (397); keep
  `Share.test.ts` focus-ring colours; keep `topics.test.ts` and the `ContactForm` source read; remove the touch
  hover test and the `global-css` `kg-width` checks (follow-up named).
- **The orchestrator's own skill changes mid-run.** W6 edits `.claude/skills/chore/SKILL.md`, which the running
  pipeline follows. The removed step (visual baselines) does not apply to this chore, so the remaining phases are
  unaffected.
- **Counts drift.** The expected after figures assume the current spec files; if `main` moves before merge, the
  measured figures win and the PR body says so.

## Review round 1

Closed the three LOW findings from the review.

- **LOW 1**: removed the palette-class assertions from the four kept component tests the review named
  (SeriesMarker, TopicPill, SeriesBanner, TopicBanner). The fix subagent also removed class-based tests in twelve
  other component files and four more in these (target size, reduced motion, forced colours, focus rings, skip
  link, long-word wrapping, the current-link underline). Those carry guarantees the issue says stay and the plan
  kept on purpose, so the orchestrator restored them: the twelve files are as the review saw them, and
  SeriesMarker and SeriesBanner keep their no-transition, target-size and forced-colours tests.
- **LOW 3**: dropped "whether any page's appearance changed" from the fix-phase return list in
  `.claude/skills/squash/SKILL.md`.
- **LOW 8**: wrapped the Fonts paragraph in `docs/testing.md` and the comment at `tests/e2e/geometry.spec.ts` line 9.

Net effect on component tests: one test removed (TopicBanner "uses the topic's colour classes"); the rest are
assertion trims inside kept tests. Component test file count is unchanged at 61.
