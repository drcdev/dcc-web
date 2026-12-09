# Review report: ci-mechanics (issue #262)

Fresh-eyes review of `git diff origin/main...HEAD` on `chore/ci-mechanics` against `plan.md`, including its "Decisions (Don, 2026-12-08)" section. The Playwright container image (in place of `actions/cache`) and the always-run setup-check tests were Don's decisions, so they are not flagged here.

The review subagent could not write this file, so the orchestrator committed its text. LOW 1 to 3 were closed by the orchestrator after the review (see "After the review").

## Summary

All five work items are done as the plan describes. No check is weakened and nothing goes beyond the plan except two short extra notes in `docs/testing.md`. The five moved test files keep every title and body; the only line that changed in each is `repoRoot`. Together the two Playwright legs list exactly the tests of the unsplit run. The `script_tests` decision fails closed. Not one prefix on the unaffected list can reach the moved tests or the scripts they run.

Counts: **CRITICAL 0, HIGH 0, LOW 7.**

## Checks performed

### Scope and work items

- W1 to W5 are all ticked, and the diff matches each one: `changed-paths.ts`, the `scripts` Vitest project, `test:scripts`, the `static` step, the matrix with `E2E_SPLIT`, the container image, and the docs.
- `verify-needs.ts`, `setup/github-ruleset.json`, CODEOWNERS and the setup-check tests are unchanged (diff stat).
- The plan allowed `scripts/operations/backup-content.sh`, `restore-drill.sh` and `scripts/setup/cms-resources.sh` header edits. Only their comment lines changed.
- No stale reference to the old test paths remains outside `specs/` and `.specify/chores/`, which are history.

### (a) `script_tests` decision (`scripts/ci/changed-paths.ts`)

- These cases all give `true`: an unknown event, `files === null`, an empty diff, a malformed path (through `isMalformed` in `isScriptTestsUnaffected`), any path that is not recognised, and every full-tier `push`. If `main()` throws, nothing is written, so `script_tests` is unset and the step runs (`!= 'false'`).
- Each unaffected prefix was compared with what the five tests and their scripts read.
  - `src/`: no script imports from `src/`. `scripts/lib/content-pull.ts:48` only names `src/lib/site-origin.ts` in a comment. `vitest.config.ts` loads `astro.config.mjs`, which imports `src/`. So a `src/` change could stop the `scripts` project's config from loading, but it would stop the `unit` project too, and `unit` always runs on the full tier. The gate still fails, so this is not a finding.
  - `worker/`, `public/`, `migrations/`: none of the scripts or tests reads them. In `restore-drill`, "migrations" is a word in its output, not a path.
  - `seed/`: `scripts/content-pull.ts:58` reads `seed/seed.json` relative to the working directory. The runner test runs with `cwd: work`, a sandbox that writes its own `seed/seed.json`. A change to the repository's `seed/` cannot change the test's result.
  - `tests/unit/`, `tests/component/`, `tests/build/`, `tests/e2e/`, `tests/fixtures/`, `tests/helpers/`: the five moved files import only `vitest` and `node:` modules. They read only the files under `scripts/` that they copy into the sandbox.
  - Everything they do read is outside the list and runs them: `scripts/**`, `.nvmrc` (used by `run-guarded.sh`), `package.json`, the lockfile, `vitest.config.ts`, `setup/` and `tests/scripts/`.
  - Verdict: no prefix can reach them, so there is no CRITICAL finding.
- The tests in `tests/unit/ci/changed-paths.test.ts` cover every case the plan lists, and each fails if the change is reverted (`scriptTests` would be `undefined`, and `toOutput` would lose the line).

### (b) `ci.yml`

- `if: needs.changes.outputs.script_tests != 'false'`: an unset or unknown value runs the step. It is pinned in `workflows.test.ts`, together with "not tier" and "after install".
- `verify`: `needs.e2e.result` for a matrix job is the combined result of its legs. It is `success` only when every leg succeeded, and a failed or cancelled leg makes it `failure` or `cancelled`. The job-level `if:` cannot reference `matrix`, so the legs cannot be skipped one at a time. `verify-needs.ts` accepts only `success` on the full tier, so a failed or cancelled leg still fails `verify`.
- The other invariants still hold: every action is SHA-pinned (the existing test), `permissions` add no write, there is no `continue-on-error`, and each Access secret appears once in the file, inside the crawl step, which is guarded by `matrix.project == 'e2e'` (pinned).

### (c) Playwright

- With `E2E_SPLIT` unset, the config is the same as on `origin/main` (budget depends on `["fixture-seed", "e2e", "a11y"]`).
- Tests were listed under the guard; none of these runs starts a server.
  - Unsplit: `pnpm exec playwright test --list` gives 1175 tests (1 + 324 + 19 + 831).
  - `E2E_SPLIT=1 --project=e2e` gives 832 (fixture-seed 1, e2e 831).
  - `E2E_SPLIT=1 --project=budget` gives 344 (fixture-seed 1, a11y 324, budget 19).
  - The union of the two legs, de-duplicated, equals the unsplit list. Nothing is missing, and the only test in both legs is `fixture-seed`.
- On its leg, `budget` still depends on `a11y`, keeps `workers: 1`, and no project depends on it, so it runs last and alone.
- Nothing `a11y` or `budget` relies on was set up by `e2e`. In the unsplit run, `a11y` already ran beside `e2e`, with no ordering between them. The state-writing `e2e` specs are `contact`, `analytics`, `self-assessment` and `questions`. They write submissions, events and rate-limit counters, and nothing that changes the weight or render of a page `budget` measures. `budget` turns the cache off and opens a fresh context for each page.
  - What changed: before, `budget` measured a server that `e2e` and `a11y` had both warmed. Now it measures one warmed by `a11y` alone, which visits every template, and it runs in a container. See LOW 6.

### (d) Vitest

- Each moved file runs in exactly one project. `unit` includes `tests/unit/**` and `tests/component/**`, `scripts` includes `tests/scripts/**`, and `build` includes `tests/build/**`.
- `pnpm test` (`vitest run`, all projects), `verify` (through `test`) and `verify:quick` (`test:scripts` added) all run them.
- Titles: the `describe`, `it` and `test` titles from `git show origin/main:<old path>` and from each moved file match for all five files. `test:scripts` ran 194 tests, which is 97 + 23 + 15 + 37 + 22.
- The `unit` include globs are unchanged. `tests/unit` has 120 test files, against 125 on `origin/main`: exactly the five that moved. The `unit` and `scripts` projects together ran 181 + 5 files.
- `config-files.test.ts` holds the `scripts` include and the empty `tests/scripts` entry in `unit`. The split test re-imports the config after `vi.stubEnv` and `vi.resetModules()`, and its dependency assertion (`["a11y", "fixture-seed"]`) fails if the module was not re-evaluated, so it is not vacuous.

### (e) Container image

- The tag and digest are pinned (`v1.65.1-noble@sha256:1507cbfc…525579`, the digest the plan recorded). The test captures the tag version and compares it with `devDependencies["@playwright/test"]`. It also requires an exact version and fails if the two differ or the digest is missing.
- Node still comes from `.nvmrc` (`actions/setup-node` with `node-version-file: .nvmrc` in the `e2e` job). However, no test pins that (LOW 5).
- No step installs a browser or OS packages (the test pins that `playwright install` is gone).

### Coverage mappings

- W2's mapping is true: titles and bodies are unchanged, the counts match, and the five files run where the plan says.
- W3's claim that the two legs cover every project is true by both the config test and the `--list` comparison.

### Docs and shared skills

- `docs/testing.md`: the job table, the tier table, the layer table (120 unit files, 5 script files, 831 e2e tests), the split bullet, the container bullet and the B3 measurement table are true of this branch, apart from LOW 1 and LOW 2.
- `.claude/skills/_shared/verify-gate.md` makes no statement that became false:
  - Its `verify:quick` list is not exhaustive.
  - Its local docs tier, `lint:secrets && test:unit`, still matches CI's docs tier, which does not run the script tests.
  - Its full tier is `verify`, which runs them.
- No shared block is restated in a pipeline skill: the diff touches no `.claude/` file.

### `[PREVIEW-CHECK]` items

- The plan marks its CI-only effects with the marker and leaves them unticked, as `.claude/skills/_shared/preview-check.md` requires. See LOW 7 on who checks them.

## Findings

### CRITICAL

None.

### HIGH

None.

### LOW

1. **`docs/testing.md:203`.** The line says the tests "run on every push to `main`, whatever the paths". The code skips them on a push in the skip-safe or docs tier (`decide()` returns `scriptTests: false` before the push rule), and the next sentence of the doc says so. The same over-statement is in `scripts/ci/changed-paths.ts:19` ("Every push to `main` runs them") and the comment at `vitest.config.ts:19`.
   - To close: say "every full-tier push to `main`" in all three places. The behaviour itself is right, and it is what plan criterion 1 asks for.
2. **`docs/testing.md:188`.** The line says `changed-paths.ts --base origin/main` "prints the `script_tests` value too", and the plan's "Local gate" says the same. `main()` prints only `tier=<tier>: <reason>` (`changed-paths.ts:225`). The value shows only as the reason suffix on the full tier, and not at all on the narrow tiers or for an unknown event or a null or empty diff.
   - To close: print a `script_tests=<value>` line in `main()`, or change the doc to say it appears in the full-tier reason.
3. **`docs/complexity-review.md:109`.** Row B3 still says the setup-check tests become path-conditional, and the appended sentence does not mention Decision 2.
   - To close: add "The setup-check tests stay always-run (0.4 s; Don, 2026-12-08)."
4. **Small additions to `docs/testing.md` beyond W5.** One is the `--ipc=host` advice (lines 162–164). The other is the note that `pnpm run test:scripts -- --reporter=json` drops the flag (lines 210–211), which the review did not verify. Both are harmless.
   - To close: keep them or drop them. They do not affect behaviour.
5. **No test pins that the `e2e` job's Node comes from `.nvmrc`.** This gap existed before the change. It matters more now, because the Playwright image carries its own Node: deleting the `setup-node` step would make the job use the image's Node without any test failing.
   - To close: a follow-up assertion in `workflows.test.ts` that every job with a `pnpm` step has `actions/setup-node` with `node-version-file: .nvmrc`.
6. **The `budget` leg now measures a server warmed by `a11y` alone, in a container,** where before it measured one warmed by `e2e` and `a11y` on a bare runner. `budget` turns the cache off and opens a fresh context for each page, and `a11y` visits every template, so the numbers should be comparable. This is still a change in how the numbers are measured.
   - To close: compare the `[budget]` lines of the PR's first `e2e (budget)` leg with run 48210893343. Do not loosen any threshold; the plan's Risks section says so.
7. **Who checks the `[PREVIEW-CHECK]` items.** All of them can be checked from CI run logs or the GitHub API; none needs the preview deployment or Don's eyes. "Record the pull time" and the after-merge measurement are recordings the orchestrator can take from `gh run view` itself.
   - To close: in the PR body, mark them as orchestrator-checked CI items, so Don is not asked to record figures.

## After the review

The orchestrator closed LOW 1 to 3 with wording-only edits, in the same commit as this report:

- LOW 1: "every full-tier push to `main`" in `docs/testing.md`, `scripts/ci/changed-paths.ts` and `vitest.config.ts`.
- LOW 2: `docs/testing.md` now says the full-tier reason ends by saying whether the shell-script tests run.
- LOW 3: row B3 of `docs/complexity-review.md` records that the setup-check tests stay in the always-run set.

LOW 4 is kept as written. LOW 5 is a follow-up. LOW 6 and 7 are checked on the PR's first full-tier run.

## Measurement

| Step | Before (plan) | After (local, this review) |
|---|---|---|
| Unit step (`test:unit`) | CI: 42–50 s on full runs, 42–62 s on docs runs (it included the five shell-script files) | Local, under the guard: Vitest 6.76 s (181 files, 2677 tests), 11 s wall. The machine's load average was about 4.4 |
| Shell-script tests | Local per-file sum (plan phase): 53.5 + 13.3 + 12.3 + 7.9 + 7.9 = 94.9 s of test time | `test:scripts` locally: Vitest 48.65 s (5 files, 194 tests), 51 s wall |
| Pinning tests | — | `tests/unit/ci` and `config-files.test.ts`: 5 files, 308 tests, green |

- The local figures do not compare directly with the CI before-figures, because CI runners differ from this machine.
- What they do show: the `unit` project without the shell-script tests is small enough that the plan's target (about 12 s for the CI unit step) is plausible. They also show the shell-script tests run in about 50 s when they run in parallel.

These can only be measured in CI, from the PR's first runs and after the merge:

- the CI unit step;
- `static` with and without `test:scripts`;
- the time of each `e2e` leg and the image pull;
- the full-tier and docs-tier wall time;
- the budget figures in the container.

## Follow-ups for the PR body

- **`Part of #262`, not `Closes`.** The secretlint-only docs tier and the docs-under-a-minute target wait for #266 (C3). Add a comment on #266 listing what that PR must change: the `test:unit` `if:`, the docs row in `changed-paths.ts` and `docs/testing.md`, and the docs line in `verify-gate.md`.
- **The browser comes from Playwright's container image, pinned by digest, not a cache** (Decision 1). The two ten-minute runs stalled in `apt`.
- **The setup-check tests stay always-run** (Decision 2).
- **CI checks to read from the PR's first full-tier run:**
  - both legs are green;
  - the `e2e` leg shows 832 tests and the `budget` leg 344, with the `[budget]` lines last;
  - `Initialize containers` pulls the image, and there is no install step;
  - the crawl runs once, on the `e2e` leg;
  - the budget figures are in line with run 48210893343 (LOW 6).
- **After the merge:** measure one full-tier push run and one docs-tier run, and fill in the "After" column in `docs/testing.md`.
- **A follow-up pinning test** for `.nvmrc` in the `e2e` job (LOW 5).
