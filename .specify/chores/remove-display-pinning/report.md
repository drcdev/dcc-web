# Review: remove-display-pinning (issue #260)

Reviewed `git diff origin/main...HEAD` on `chore/remove-display-pinning` (head 04456c31) against
`plan.md`, constitution 6.0.0 and issue #260. The review subagent could not write this file, so
the orchestrator committed its text unchanged.

## Verdict

W1 to W6 are done as planned. The only change outside the plan's file list is one stale comment
(LOW 2). Every "guarantee kept at" target exists and asserts what the plan says. Both moved checks
run at the layer the plan names and pass. The guards on the four remaining projects, `retries: 0`,
`updateSnapshots: "none"` and "every project runs in CI and in `verify`" are intact. No file under
`src/`, `public/` or `worker/` changed. CRITICAL 0, HIGH 0, LOW 8.

## Checks run

All under `scripts/run-guarded.sh`, all `RUN_EXIT=0`:

- `playwright test --list`: 1877 tests in 43 files.
- `vitest --project unit` over `tests/component`, `config-files.test.ts` and `workflows.test.ts`:
  636 tests in 63 files passed.
- `playwright --project=e2e` on `geometry.spec.ts` and `pages-seeded.spec.ts` with
  `--grep "moved from"`: 4 passed.
- The six trimmed specs: 209 passed.
- `pnpm run lint`: clean.

Other checks:

- The acceptance-5 grep hits only `dnsBaselineSchema`.
- `git grep` for the deleted file names hits only the intended "(moved from ...)" titles.
- `git diff --stat -- src public worker` is empty.

## Measurement

| Measure | Before | After |
|---|---|---|
| `--list` | 2028 tests in 46 files | 1877 tests in 43 files |
| a11y (excluding seed) | 793 | 793 |
| budget (excluding seed) | 70 | 70 |
| e2e (excluding seed) | 1082 | 1013 |
| visual | 82 | gone |
| fixture-seed | 1 | 1 |
| PNGs under `tests/e2e` | 164 | 0 |
| PNGs under `tests/` | 189 | 25 |
| `*-snapshots/*` | 164 | 0 |
| Unit test files | 129 | 125 |
| Component test files | 61 | 61 |
| e2e spec files | 45 | 42 |
| `toHaveCSS`/`getComputedStyle` hits | 189 | 138 |

The e2e drop is −69: theme-tokens −15 (+1 moved), content-card −10 (+2 moved), blog-seeded −15,
blog-cards-seeded −13, career-timeline −4, home −7, questions −5, contact −3. The plan's −78
estimate counted theme-tokens as 24 tests; the file held 15. The figures in `docs/testing.md`
match.

## Coverage mappings verified

(a) The landmark order is still covered: `BaseLayout.test.ts:69` "places header before main before
footer" and `a11y.spec.ts:138` "has exactly one main landmark".

(b) Every reader guarantee found in a removed hunk is still asserted elsewhere:

- **career-timeline:** the accessible name at `:114`; hand-opening a muted step at `:253`, `:338`
  and `:385`; the no-JS native disclosure at `:515`.
- **contact:** note-then-form DOM and tab order at `contact.spec.ts:339`.
- **questions:** sticky at 1280+ and dropping it when the panel is too tall at `:326` (sticky
  asserted at `:335` and `:342`); content reachable at `:308`; panel before the body in DOM and tab
  order at `:297`.
- **home:** reading order at `:54` and in the section-order check.
- **blog-seeded:** F11 at `:299`; series link targets at `:107`.
- **W2 and W5 targets:** all present at
  - `shell.spec.ts:117`
  - `blog.a11y.spec.ts:75` and `:175`
  - `a11y.spec.ts:114`, `:166`, `:187`, `:203` and `:621`
  - `projects-motion.spec.ts:48`, `:61`, `:128`, `:142`, `:150`, `:163` and `:173`
  - `projects-forced-colors.spec.ts:49`, `:57` and `:65`
  - `fonts.spec.ts:107`, `:118` and `:223`
  - `topics.test.ts:188`
  - `SiteFooter.test.ts:123`
  - `csp.test.ts`

No reader-harm guarantee is left unasserted.

## Guards

- **`playwright.config.ts`:** keeps `retries: 0`, `baseURL`, `updateSnapshots: "none"`, and four
  projects each depending on `fixture-seed`.
- **`config-files.test.ts`:** pins the four projects (`:529`), `updateSnapshots` (`:410`),
  `test:e2e` with no project filter (`:509`), and every project exactly once across the two scripts
  (`:536`).
- **`workflows.test.ts:47`:** still pins both scripts in CI.
- **CI:** the step was renamed, and only the snapshot path left the upload step.

## Findings

CRITICAL: none. HIGH: none.

LOW:

1. **Palette-class assertions remain in kept component tests:** `post/SeriesMarker.test.ts:27`,
   `post/TopicPill.test.ts:25-27`, `post/SeriesBanner.test.ts:50-53` and
   `post/TopicBanner.test.ts:23-26` and `:34`. This misses part of the issue's "class lists in
   component tests". The plan did not name them. Recommendation: drop them in this PR, or name them
   as a follow-up.
2. **`built-in-blocks.spec.ts:7-8` comment edit outside the plan's file list.** It removes a
   reference to the deleted `visual.spec.ts`. Accepted.
3. **`squash/SKILL.md:107` still returns "whether any page's appearance changed".** Nothing reads
   it now. Harmless.
4. **The acceptance-5 grep matches `dnsBaselineSchema`** in `scripts/setup-check/cli.ts:10,221` and
   `schemas.ts:45,142`. False positive.
5. **Plan miscounts.** theme-tokens held 15 tests, not 24, and the "three moved tests" are two
   sources giving three instances. The measured figures account exactly.
6. **Accepted follow-up:** the placement check in the `projects-seeded.spec.ts` row test.
7. **Accepted follow-up:** no test or fixture covers `kg-width-wide` or `kg-width-full`.
8. **Cosmetic:** unwrapped lines in the Fonts paragraph of `docs/testing.md` and at
   `geometry.spec.ts:9`.

## Follow-ups for the PR body

- The LOW 1 palette-class assertions, unless they are fixed in this PR.
- The placement check in `projects-seeded.spec.ts` "a row's visual opens the story and dims on
  hover without moving anything".
- A `kg-width` fixture in B4, so `geometry.spec.ts` covers its reflow.
- Stale baseline-refresh notes in agent memory outside the repository.
