# Chore plan: ci-mechanics (issue #262)

Phase B, item B3 of `docs/complexity-review.md`. Branch `chore/ci-mechanics`.

## Goal

Make CI faster without weakening it ([#262](https://github.com/drcdev/dcc-web/issues/262)). Three changes:
the browser that Playwright needs is ready without the slow install that cost two of the last thirty runs ten
minutes. The Playwright run is split across two runners. The five slow tests that drive shell scripts run only
when something they depend on could have changed (and on every push to `main`). The `verify` check stays the only
required check, and every tiering decision still fails closed. The docs tier cannot become secretlint-only until the
doc-wording tests are deleted (#266, C3), so that bullet is a follow-up, and the PR body says **`Part of #262`**,
not `Closes #262` (see Scope).

## Acceptance

Before-figures. Source: `gh run view <id> --json jobs` over the last 30 green `ci.yml` runs (explore phase), plus
the job logs named below (plan phase). Wall time runs from the earliest job start to `verify` completed.

| Measure | Before | Source |
|---|---|---|
| Full tier, whole run | median 524 s (range 435–670 s, 21 runs). Two outliers: 1096 s and 1134 s | runs 48103723401 and 48132451407 were the outliers. 48210893343 (435 s, after #261) is typical |
| Docs tier, whole run | median 138 s (range 107–168 s, 9 runs) | e.g. 48211328045 (107 s) |
| `e2e` job | about 460–500 s; Playwright step 344 s in 48210893343 | 48210893343 log |
| Playwright step parts (48210893343) | fixture build and server about 17 s; seed 3 s; `a11y` and `e2e` together about 290 s at 4 workers (`a11y` 581 worker-s over 324 tests, `e2e` 536 worker-s over 831 tests); `budget` 33 s over 19 tests | e2e job log, per-test durations summed |
| Chromium install, normal | 15–42 s | explore phase |
| Chromium install, outliers | 625 s and 602 s. **Both were apt** fetching the OS packages (`Fetched 35.1 MB in 9min 41s (60.4 kB/s)`). The browser download itself took about 18 s in both | logs of 48103723401 and 48132451407 |
| Unit step (`test:unit`) | 42–50 s on full runs, 42–62 s on docs runs | explore phase |
| Shell-script test files (local, `--reporter=json`, plan phase) | `restore-drill` 53.5 s, `cms-resources` 13.3 s, `backup-content` 12.3 s, `run-guarded` 7.9 s, `content-pull-runner` 7.9 s. Every setup-check test file together: 0.4 s | `bash scripts/run-guarded.sh 400 pnpm exec vitest run --project unit tests/unit/scripts tests/unit/setup-check tests/unit/setup --reporter=json` |

Mechanical criteria (each held by a unit test unless marked):

1. `scripts/ci/changed-paths.ts` writes `tier=` and `script_tests=` (`true` or `false`). `script_tests` is `false`
   only when the diff was computed, the event is a pull request or `local`, or the event is a push and the tier
   is not full, and every changed file is skip-safe, docs or under a prefix the shell-script tests cannot read.
   Every other case, including an unknown event, a failed diff, an empty diff, a malformed path and any
   unrecognised path, is `true`. `tests/unit/ci/changed-paths.test.ts` covers each case.
2. The five shell-script test files live in `tests/scripts/` in a Vitest project named `scripts`.
   `pnpm run test:scripts` runs them. `verify` still runs them (through `vitest run`), and so does `verify:quick`.
   The `static` job runs them unless `script_tests` is `'false'`.
3. The `e2e` job is a two-leg matrix (`project: [e2e, budget]`) with no `--shard`. The `e2e` leg runs fixture-seed
   and e2e. The `budget` leg runs fixture-seed, then a11y, then budget alone at one worker. Together the two legs
   cover all four Playwright projects. The preview crawl and its two Access secrets appear once, on the `e2e` leg.
4. No step in `ci.yml` installs Playwright browsers or OS packages at run time (option A). Option B is the
   cached-browser form described in W4.
5. `verify-needs.ts`, its job list and `setup/github-ruleset.json` are unchanged. `verify` stays the one required
   check.
6. CI-only effects: `[PREVIEW-CHECK]`
   - The PR's first full-tier run is green. It touches `ci.yml`, so `script_tests=true` and the script tests run.
     Both `e2e (e2e)` and `e2e (budget)` legs pass. The `e2e` leg log shows 832 tests and the `budget` leg log 344
     (1 + 324 + 19), with the `[budget]` lines last. `[PREVIEW-CHECK]`
   - Option A: the `Initialize containers` step pulls the Playwright image, and Chromium launches with no install
     step. Record the pull time. Option B: a second run shows `cache-hit` `true`. `[PREVIEW-CHECK]`
   - The preview crawl runs once, on the `e2e` leg, in the PR run. `[PREVIEW-CHECK]`
   - After the merge, measure one full-tier push run on `main` and one docs-tier run, using the method in
     `docs/testing.md` ("Measured gate time"). Targets: a full run of 4 to 5 minutes, expected about 5 minutes;
     the docs run under 1 minute is not expected until #266 (see Scope). Record the figures in `docs/testing.md`,
     following the after-figures pattern of #261/#270. `[PREVIEW-CHECK]`

Expected time per `e2e` leg. Each leg rebuilds and reseeds the fixture site:

| Part | `e2e` leg | `budget` leg |
|---|---|---|
| checkout, pnpm/Node setup, install | 25–50 s | 25–50 s |
| image pull (A) / browser restore + `install-deps` (B) | 30–60 s (estimate, not yet measured) | same |
| fixture build, server, seed | about 20 s | about 20 s |
| tests | `e2e` about 140 s | `a11y` about 150 s, then `budget` 33 s |
| crawl (pull requests only) | about 11 s | none |
| **leg total** | about 230–280 s | about 260–310 s |

A full run is `changes` (about 15 s), then the slower leg, then `verify` (about 15 s): about 5 to 5.5 minutes,
against a median of 8.7 today. The `static` job grows by about 50 s when the script tests run. At about 185 s it
stays off the critical path.

## Scope

In:

- `script_tests` decision in `scripts/ci/changed-paths.ts` (W1).
- `tests/scripts/` and a Vitest `scripts` project, the `test:scripts` script, and the `static` step (W2).
- The two-runner Playwright split, with the env-switched `budget` dependency (W3).
- Providing the browser and its OS dependencies without a run-time apt install (W4; `[NEEDS DECISION]` below).
- Docs: `docs/testing.md` and `docs/complexity-review.md` (W5).

Out, deliberately:

- **Setup-check tests stay in the always-run unit project.** The issue names them, but all of them together cost
  0.4 s of test time (measured above). They include the `github-*` checks and `drift.test.ts`, which hold the
  ruleset and CODEOWNERS in step with CI and read `.github/` and `setup/`. Making them path-conditional would save
  nothing and widen what could slip through. `tests/unit/setup/dns-baseline-schema.test.ts`, `schemas.test.ts`,
  `drift.test.ts` and `tests/unit/scripts/content-pull.test.ts` (0.01 s) stay in `unit` for the same reason.
- `tests/unit/setup/docs-structure.test.ts` and `skill-behaviour.test.ts` are untouched. #266 deletes them.
- No change to `verify-needs.ts`, its tiers, job ids, the ruleset or CODEOWNERS.
- No Playwright blob report or merge-reports job. The reporter stays `list`, and each leg uploads its own failure
  artifact.
- The local gate keeps the same commands (see "Local gate" below).

Follow-ups for the PR body:

- **Docs tier secretlint-only.** This waits for #266 (C3), which deletes the doc-wording unit tests. Until then a
  docs run still runs `test:unit`, now without the shell-script tests: expected about 80–100 s, not under 60 s.
  When #266 lands, its PR (or a follow-up) changes the docs tier to run secretlint only. That means the `test:unit`
  `if:` in `ci.yml`, the docs row and reason in `changed-paths.ts` and `docs/testing.md`, and the docs line in
  `.claude/skills/_shared/verify-gate.md`. Then it measures a docs run. The orchestrator should add a comment to
  #266 saying so.
- The after-measurement of a full run and a docs run (the last `[PREVIEW-CHECK]`).
- PR body: **`Part of #262`**, because the docs-under-a-minute target and the secretlint-only docs tier cannot land
  before #266. If Don chooses option B in the decision below, also say that a browser cache does not prevent the
  apt stall that caused the two ten-minute runs.

### Local gate

- `pnpm run verify` is unchanged. `pnpm run test` is `vitest run && …`, which runs every Vitest project, the new
  `scripts` project included. So the full local gate always runs the shell-script tests.
- `pnpm run verify:quick` gains `pnpm run test:scripts` after `pnpm run test:unit`, so the inner loop covers the
  same tests as before.
- `.claude/skills/_shared/verify-gate.md` needs no change. Its docs tier (`lint:secrets && test:unit`) cannot be
  affected by the script tests, because a docs-tier change cannot touch anything they read. Its full tier is
  `verify`. Running the script tests only on a path match is a CI-only narrowing, described in `docs/testing.md`.
- `node scripts/ci/changed-paths.ts --base origin/main` also prints the `script_tests` value. It writes no file,
  as before.

## Principles touched

- **I. Tests and the Release Gate.**
  - CI config and scripts are test-first. Each work item changes the pinning test first and sees it fail.
  - No check is weakened. The script tests still run in CI whenever anything they read could have changed, and
    whenever the decision is uncertain, and on every push to `main`. That last rule means `main`, which is what
    deploys, always has a green run of the whole suite across its pushes.
  - Every other layer still runs on every full-tier change. The Playwright projects are divided between two
    runners, not dropped; a config test proves the two legs together cover all four projects.
  - `budget` keeps its guarantee: on its runner it starts only after `a11y` finishes, at one worker, with nothing
    else running. Locally the dependency on `e2e` is unchanged.
  - Moving five test files to a new directory and project is not a test removal. Each assertion is kept
    word-for-word (coverage mapping in W2).
- **II. Human Review.** `verify` is still the single required check (`if: always()`, `toJSON(needs)`, no
  install), and its job ids are unchanged. A matrix job's `needs.e2e.result` is the combined result of both
  legs, so a failed or cancelled leg fails `verify`.
- **III. First-Party Before Custom.** Every mechanism is the tool's own:
  - Vitest projects for the separate test set.
  - GitHub Actions `strategy.matrix` for two runners.
  - Playwright's `--project` with project dependencies, which run in full for the selected project
    (playwright.dev/docs/test-projects: "If those tests belong to a project with dependencies, all tests from
    those dependencies will also run").
  - Option A uses Playwright's own Docker image, the form Playwright's CI docs give for GitHub Actions
    (`container: image: mcr.microsoft.com/playwright:v<version>-noble`, `options: --user 1001`).
  - Options considered and rejected:
    - **`--shard`.** Any shard that selects a `budget` test runs all of `e2e` and `a11y` too. That was checked:
      `pnpm run test:e2e --project=budget --list` lists all 1175 tests. Splitting at random would also put
      `budget` beside other work.
    - **A browser cache on its own (option B).** Playwright's CI docs say "Caching browser binaries is not
      recommended, since the amount of time it takes to restore the cache is comparable to the time it takes to
      download the binaries". They also say OS dependencies "are not cacheable". The measured outliers were apt.
    - **A hand-made `.deb` cache.** Custom scripting, where the image does the same job.
  - The one custom piece is the `E2E_SPLIT` switch on `budget`'s dependency list, three lines in
    `playwright.config.ts`. No first-party option lets a selected project wait for a dependency while skipping
    another dependency's tests: `--no-deps` drops the ordering as well.
- **VII. Access and Security.**
  - The Access service token stays in exactly one step, on one leg, guarded by
    `matrix.project == 'e2e'`.
  - New third-party references are pinned. Option A pins the image by tag and `sha256` digest. Option B pins
    `actions/cache` by commit SHA (`55cc8345863c7cc4c66a329aec7e433d2d1c52a9`, v6.1.0, resolved with `gh api`).
  - No write permissions are added.
- **VIII. Cost Ceiling.** GitHub Actions minutes on a public repository's standard runners cost nothing. The second
  leg adds runner minutes but no money. There is no recurring cost.
- IV, V, VI and IX: not touched.

## [NEEDS DECISION] How the e2e job gets Chromium and its OS packages

Evidence: both ten-minute runs stalled in apt (35 MB at 60 kB/s from the Ubuntu mirror). The browser download took
about 18 s. A browser cache, which is what the issue asks for, saves those 15–40 s on a normal run but leaves the
apt step and its stall in place.

- **A (recommended): run the `e2e` job in Playwright's own image,
  `mcr.microsoft.com/playwright:v1.65.1-noble`, pinned by digest.** The image already contains Chromium and its OS
  packages, so there is no apt or browser download at run time. This is the container form in Playwright's GitHub
  Actions docs. The cost is an image pull per leg (estimated at 30–60 s, measured in the PR run). A unit test ties
  the image tag to `@playwright/test` in `package.json`, so a Playwright bump fails until the image moves with it.
- **B: cache `~/.cache/ms-playwright` with `actions/cache`, keyed on the Playwright version, and run
  `playwright install-deps chromium` on a cache hit.** This is the issue's literal wording. It saves the download
  on a hit, but every run still goes through apt, so the ten-minute stall can recur. Playwright's docs recommend
  against it.

W4 is written for A, with the exact B variant at its end. The implementer follows A unless Don picks B.

## Work items

Each item is done by a fresh subagent, in order. Each leaves `pnpm run test:unit` (and `test:scripts` once it
exists) green. Read `CLAUDE.md` (Local toolchain) and `.claude/skills/_shared/verify-gate.md` first. Run single
test files under the guard, for example
`bash scripts/run-guarded.sh 300 pnpm exec vitest run tests/unit/ci/changed-paths.test.ts`.

### W1 — `script_tests` decision in changed-paths.ts

Files: `scripts/ci/changed-paths.ts`, `tests/unit/ci/changed-paths.test.ts`.

Test: new tests first, in `tests/unit/ci/changed-paths.test.ts`. Primary layer is unit: a pure function over a
path list. Watch them fail, then implement.

Change:

- Add `scriptTests: boolean` to `ChangeDecision`. Every `decide()` return sets it.
- Add the exported constant below, with a comment. The shell-script tests in `tests/scripts/` run copies of files
  under `scripts/` in a sandbox. None of them reads these directories, so a change confined to them cannot change
  their result. Anything not listed (root config files, `package.json`, `pnpm-lock.yaml`, `.nvmrc`,
  `vitest.config.ts`, `.github/`, `setup/`, `scripts/`, `tests/scripts/`, unknown paths) runs them (fail closed).
  ```ts
  export const SCRIPT_TESTS_UNAFFECTED_PREFIXES: readonly string[] = [
    "src/", "worker/", "public/", "seed/", "migrations/",
    "tests/unit/", "tests/component/", "tests/build/", "tests/e2e/", "tests/fixtures/", "tests/helpers/",
  ];
  ```
- Add `export function isScriptTestsUnaffected(path: string): boolean`. It returns `false` for a malformed path
  (reuse `isMalformed`). It returns `true` if `isSkipSafe(path) || isDocs(path)` or the path starts with one of the
  prefixes.
- The rule in `decide()`:
  - unknown event, `files === null`, empty diff: `scriptTests: true`, alongside `tier: "full"` as today.
  - `skip-safe` and `docs` tiers: `scriptTests: false`. Every file there is unaffected by definition.
  - `full` tier and event `push`: `scriptTests: true`. Every push to `main` runs them.
  - `full` tier, other events (`pull_request`, `local`): `scriptTests: !files.every(isScriptTestsUnaffected)`.
  - Append to the full-tier `reason`: `; shell-script tests run` or `; shell-script tests skipped (no changed
    path can reach them)`.
- `toOutput()` returns `` `tier=${d.tier}\nscript_tests=${d.scriptTests}\n` ``.
- Update the file's top comment to describe the second output.

New and changed assertions in `changed-paths.test.ts`:

- `toOutput()`: the `it.each` becomes `toOutput({ tier, reason: "", scriptTests: false })` →
  `` `tier=${tier}\nscript_tests=false\n` ``. Add one case with `scriptTests: true`.
- `decide()` gives `scriptTests: true` for:
  - an unknown event (`workflow_dispatch`), `files: null`, `files: []`;
  - a `pull_request` that changes any of `scripts/operations/restore-drill.sh`, `scripts/run-guarded.sh`,
    `scripts/lib/jsonc.ts`, `tests/scripts/restore-drill.test.ts`, `package.json`, `pnpm-lock.yaml`, `.nvmrc`,
    `vitest.config.ts`, `.github/workflows/ci.yml`, `setup/github-ruleset.json`, `wrangler.jsonc` or `notes.txt`;
  - `["src/pages/index.astro", "scripts/setup/cms-resources.sh"]` (mixed);
  - `["src/../scripts/run-guarded.sh"]` (malformed, and full tier);
  - a `push` with `["src/pages/index.astro"]`.
- `decide()` gives `scriptTests: false` for a `pull_request` with:
  - `["src/pages/index.astro"]`;
  - `["src/lib/a.ts", "tests/e2e/a.spec.ts", "tests/unit/site/x.test.ts", "worker/src/index.ts"]`;
  - `["public/robots.txt", "seed/fixtures.json", "tests/fixtures/x.json", "tests/helpers/content.ts"]`;
  - `["docs/testing.md"]` (docs tier), `["CLAUDE.md"]` (skip-safe tier);
  - the same docs and skip-safe lists as a `push` (false: narrow tiers).
- `decide()` gives `scriptTests: false` for `local` with `["src/pages/index.astro"]`.
- `isScriptTestsUnaffected` has an `it.each` over the true and false paths above.
- Existing tier assertions stay. Where they compare a whole `decide()` result with `toEqual`, add the
  `scriptTests` field. Do not loosen them to `toMatchObject`.

Nothing reads `script_tests` yet, and the extra `GITHUB_OUTPUT` line is harmless until W2 declares it.

### W2 — Shell-script tests in their own Vitest project, run by static when needed

Files:

- `git mv` these five files into `tests/scripts/`, keeping their names:
  - `tests/unit/scripts/restore-drill.test.ts`
  - `tests/unit/scripts/backup-content.test.ts`
  - `tests/unit/scripts/run-guarded.test.ts`
  - `tests/unit/scripts/content-pull-runner.test.ts`
  - `tests/unit/setup/cms-resources.test.ts`
- `vitest.config.ts`, `package.json`, `.github/workflows/ci.yml`.
- `tests/unit/site/config-files.test.ts`, `tests/unit/ci/workflows.test.ts`.
- The header comments of `scripts/operations/backup-content.sh`, `scripts/operations/restore-drill.sh`,
  `scripts/setup/cms-resources.sh`, and `scripts/run-guarded.sh` if it names its test.

Test: change the pinning tests first and see them fail. These are unit tests over the config files. The moved
files must pass unchanged in `tests/scripts/` (only their `repoRoot` changes). Primary layer for the moved tests
stays unit; only their Vitest project changes.

Steps:

1. In each moved file, `repoRoot` goes up two directories, not three:
   `join(dirname(fileURLToPath(import.meta.url)), "..", "..")`.
   - Then `grep -n '\.\./' tests/scripts/*.ts` and fix any other relative path or import to the new depth.
   - Then `grep -rn --exclude-dir=node_modules --exclude-dir=.git -E 'unit/scripts/(restore-drill|backup-content|run-guarded|content-pull-runner)|unit/setup/cms-resources'`
     across the repo and update every hit outside `specs/` and `.specify/chores/` (those are history).
   - `tests/unit/scripts/content-pull.test.ts` stays where it is.
2. `vitest.config.ts`: add a third project after `unit`:
   ```ts
   {
     // The tests that run Don's shell scripts and the content:pull runner in a sandbox (scripts/operations,
     // scripts/setup, scripts/run-guarded.sh, scripts/content-pull.ts). They take about a minute, so CI runs them
     // only when a path they can read changed, and on every push to main (scripts/ci/changed-paths.ts,
     // script_tests). `vitest run` (pnpm test, verify) always runs them.
     extends: true,
     test: { name: "scripts", include: ["tests/scripts/**/*.test.ts"] },
   },
   ```
   Do not give it a `maxWorkers` or `sequence.groupOrder`; it shares the unit group.
3. `package.json`:
   - add `"test:scripts": "vitest run --project scripts"` after `test:unit`;
   - `verify:quick` becomes
     `pnpm run lint:secrets && pnpm run lint && pnpm run typecheck && pnpm run test:unit && pnpm run test:scripts && pnpm run test:worker && pnpm run build`;
   - `verify` and `test` are unchanged.
4. `config-files.test.ts`:
   - "covers every Vitest project from test:unit and test:build": `scripted` adds
     `...projectFlags(pkg.scripts["test:scripts"])`. Rename it to "…from test:unit, test:scripts and test:build".
   - "runs every verify:quick member…": `viaTest` becomes
     `verifyMembers.includes("test") && (testMembers.includes(name) || name === "test:unit" || name === "test:scripts")`.
   - In the `vitest.config.ts` describe, add a test. The `scripts` project's `include` equals
     `["tests/scripts/**/*.test.ts"]`. The `unit` project's `include` has no entry starting with `tests/scripts`.
   - Add a test that `pkg.scripts["test:scripts"]` is `"vitest run --project scripts"`.
5. `ci.yml`:
   - `changes` job `outputs:` adds the line `      script_tests: ${{ steps.changes.outputs.script_tests }}`
     after `tier`.
   - In `static`, directly after the "Run the unit and component tests" step, add:
     ```yaml
           - name: Run the shell-script tests
             if: needs.changes.outputs.script_tests != 'false'
             run: pnpm run test:scripts
     ```
     `!= 'false'` is deliberate: an unset output runs them (fail closed).
6. `workflows.test.ts`:
   - `owners.static` adds `"pnpm run test:scripts"`.
   - The "exposes exactly one changes output, tier…" test becomes "exposes exactly the tier and script_tests
     outputs, and no leftover boolean outputs", with `toEqual(["tier", "script_tests"])`.
   - In "gates each static step…", add
     `expect(stepBlock(staticJob, "run: pnpm run test:scripts")).toContain("if: needs.changes.outputs.script_tests != 'false'\n")`.
   - Add: `stepBlock(staticJob, "run: pnpm run test:scripts")` does not contain `tier`, and in `staticJob` the
     index of `run: pnpm run test:scripts` is greater than that of `pnpm install --frozen-lockfile`.

Coverage mapping: each of the five files moves whole. Every `it` in it keeps the same title and body (only
`repoRoot` changes) and now runs in Vitest project `scripts`, by `test:scripts`, `vitest run` (`test`, `verify`),
`verify:quick`, and CI `static` when `script_tests != 'false'`. Check afterwards: the test titles listed by
`pnpm exec vitest list --project scripts` (under the guard) equal the titles the five files had on `origin/main`,
and the counts are 97, 23, 15, 37 and 22.

Run: the edited unit test files, then `bash scripts/run-guarded.sh 300 pnpm run test:scripts`.

### W3 — Split the Playwright run across two runners

Files: `playwright.config.ts`, `.github/workflows/ci.yml`, `tests/unit/site/config-files.test.ts`,
`tests/unit/ci/workflows.test.ts`.

Test: pinning tests first, see them fail (unit layer over the config files). No Playwright run is needed to prove
the split: the config test proves which projects each leg selects. CI proves the rest (`[PREVIEW-CHECK]`).

Steps:

1. `playwright.config.ts`:
   - Add above `export default`:
     ```ts
     // CI runs Playwright on two runners (.github/workflows/ci.yml, job e2e, matrix project): one runs
     // `--project=e2e`, the other `--project=budget`. With E2E_SPLIT=1, budget waits for a11y only, because e2e runs
     // on the other runner, so the budget runner does fixture-seed, then a11y, then budget alone at one worker.
     // Without it (every local run), budget waits for e2e and a11y as before.
     const split = process.env.E2E_SPLIT === "1";
     ```
   - The budget project's `dependencies:` becomes
     `split ? ["fixture-seed", "a11y"] : ["fixture-seed", "e2e", "a11y"]`.
   - Extend the existing `workers` comment by one sentence pointing at the split.
2. `config-files.test.ts`, in the `package.json scripts` describe:
   - The existing "runs the budget project alone, at one worker, after e2e and a11y" test is unchanged, but
     starts with `vi.stubEnv("E2E_SPLIT", "")` and `vi.resetModules()` before its import, so it holds the
     default whatever the environment.
   - Add a test, "in CI's split, budget waits for a11y only, and the two legs cover every project":
     - `vi.stubEnv("E2E_SPLIT", "1")`, `vi.resetModules()`, then import the config.
     - Assert budget `workers` is 1, and its dependencies sorted equal `["a11y", "fixture-seed"]`.
     - Assert no project depends on `budget`.
     - Compute each leg's closure, the selected project plus its transitive dependencies, for
       `["e2e", "budget"]`. `closure("e2e")` sorted is `["e2e", "fixture-seed"]`. `closure("budget")` sorted is
       `["a11y", "budget", "fixture-seed"]`. Their union sorted equals all four project names.
     - Finish with `vi.unstubAllEnvs()` and `vi.resetModules()` (or in `afterEach`).
     - Import `vi` from `vitest` if the file does not already.
3. `ci.yml`, job `e2e`. Keep the id, `needs`, the job-level `if:` line exactly as it is, and the permissions.
   - Set `name: e2e (${{ matrix.project }})`.
   - Add, between `runs-on` and `permissions`:
     ```yaml
         strategy:
           fail-fast: false
           matrix:
             # Two runners, each with its own fixture server: `e2e` runs fixture-seed and e2e; `budget` runs
             # fixture-seed, a11y, then budget alone at one worker (E2E_SPLIT, playwright.config.ts).
             project: [e2e, budget]
         env:
           E2E_SPLIT: "1"
     ```
   - The test step becomes:
     ```yaml
           - name: Run this runner's Playwright projects
             run: pnpm run test:e2e --project=${{ matrix.project }}
     ```
     pnpm forwards the flag; `pnpm run test:e2e --project=budget --list` was checked in the plan phase.
   - The crawl step's `if:` becomes
     `if: github.event_name == 'pull_request' && matrix.project == 'e2e'`. Its env is unchanged.
   - The upload step's artifact `name:` becomes `playwright-output-${{ matrix.project }}`.
4. `workflows.test.ts`:
   - `owners.e2e` becomes `["pnpm run test:e2e --project=${{ matrix.project }}"]`.
   - Add `expect(runCount(contents, "pnpm run test:e2e")).toBe(0)` (the bare form is gone) and
     `expect(contents).not.toMatch(/--shard/)`.
   - New test "splits e2e across two runners by project, never by shard". On `job(contents, "e2e")`:
     - It contains the line `        project: [e2e, budget]` and `      fail-fast: false`.
     - It contains `E2E_SPLIT: "1"`, and `contents.split('E2E_SPLIT').length - 1` is 1.
     - It has no `--project=budget` or `--project=e2e` literals (the matrix value supplies them).
   - Preview crawl describe: add
     `expect(step).toContain("if: github.event_name == 'pull_request' && matrix.project == 'e2e'")`. The secret
     tests stay as they are; each Access secret still appears exactly once.
   - Add: the e2e job contains `name: playwright-output-${{ matrix.project }}`.
   - The job-level `if:` regex test and the `verify` needs test are unchanged and must still pass.

Do not touch `verify-needs.ts`: a matrix job reports one combined `result` under `needs.e2e`.

### W4 — Chromium and its OS packages without a run-time install (option A unless Don picks B)

Files: `.github/workflows/ci.yml`, `tests/unit/ci/workflows.test.ts`.

Test: pinning tests first, see them fail (unit layer over `ci.yml` and `package.json`).

Option A steps:

1. Confirm the digest for the version in `package.json` (`@playwright/test` is `1.65.1` today):
   ```sh
   curl -sI -H "Accept: application/vnd.oci.image.index.v1+json" \
     -H "Accept: application/vnd.docker.distribution.manifest.list.v2+json" \
     https://mcr.microsoft.com/v2/playwright/manifests/v1.65.1-noble | grep -i docker-content-digest
   ```
   On 2026-12-08 the plan phase got
   `sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579`.
2. In job `e2e`, after `runs-on: ubuntu-latest`, add:
   ```yaml
       # Playwright's own image carries Chromium and its OS packages, so no run-time apt install (two runs once lost
       # ten minutes to a slow Ubuntu mirror). The tag must match @playwright/test (workflows.test.ts).
       container:
         image: mcr.microsoft.com/playwright:v1.65.1-noble@sha256:<digest>
         options: --user 1001
   ```
   `--user 1001` is the form in Playwright's GitHub Actions docs. It matches the runner's workspace owner.
3. Delete the "Install Playwright's Chromium browser" step. Leave checkout, pnpm, Node (from `.nvmrc`; it shadows
   the image's Node) and `pnpm install --frozen-lockfile` as they are.
4. `workflows.test.ts`, new test "runs e2e in Playwright's image, pinned to the installed Playwright version":
   - Read `package.json` and take `v = devDependencies["@playwright/test"]`.
   - The e2e job matches
     `^      image: mcr\.microsoft\.com/playwright:v(\d+\.\d+\.\d+)-noble@sha256:[0-9a-f]{64}$` (m flag).
   - The captured version equals `v`.
   - It contains `      options: --user 1001`.
   - `contents` does not match `/playwright install/`.

Option B (only if Don picks it), in place of steps 2–4:

- After "Install dependencies", add three steps.
  - A step `id: playwright` that runs
    `echo "version=$(node -p "require('@playwright/test/package.json').version")" >> "$GITHUB_OUTPUT"`.
  - `uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0`, with `id: browser-cache`,
    `path: ~/.cache/ms-playwright` and
    `key: playwright-${{ runner.os }}-chromium-${{ steps.playwright.outputs.version }}`. No `restore-keys`: a
    partial match would restore the wrong browser build.
  - The existing install step gets `if: steps.browser-cache.outputs.cache-hit != 'true'`.
- Add a step "Install Chromium's OS packages" with `if: steps.browser-cache.outputs.cache-hit == 'true'` and
  `run: pnpm exec playwright install-deps chromium`. The OS packages are not in the cache (Playwright's CI docs:
  "not cacheable"), so they install on every run.
- Test: the e2e job uses `actions/cache@<40-hex>` (already covered by the SHA test). The cache key contains
  `steps.playwright.outputs.version`. The install step's `if` is `cache-hit != 'true'` and the `install-deps`
  step's is `cache-hit == 'true'`.

### W5 — Docs

Files: `docs/testing.md`, `docs/complexity-review.md`.

Test: `no behaviour: n/a (docs wording only)`. Run the existing doc tests (`tests/unit/setup/docs-structure.test.ts`
and any test that greps `docs/testing.md`) after editing.

Changes:

- `docs/testing.md`, "CI jobs":
  - `changes` row: "Writes two outputs, `tier` and `script_tests`."
  - `static` row: add `pnpm run test:scripts`, which runs "when `script_tests` is not `false`".
  - `e2e` row: "two runners (matrix `project: [e2e, budget]`): `pnpm run test:e2e --project=<leg>`; the crawl runs on
    the `e2e` leg on pull requests".
  - Replace the "Playwright runs at 4 workers in CI, in one run on one server" bullet. Say: two runners, each with
    its own fixture server and seed, at 4 workers. `E2E_SPLIT=1` makes `budget` depend on `fixture-seed` and
    `a11y` only, so on the `budget` runner it still runs last and alone at one worker. Locally nothing changes.
    Say why not `--shard`: a shard that picks a budget test runs all of its dependencies.
  - Add a bullet on where Chromium comes from (the option chosen in W4) and the rule that the image tag moves with
    `@playwright/test`, with the digest command from W4.
- `docs/testing.md`, "Change tiers":
  - Add a subsection "Shell-script tests" after the tier table. Say which test files they are (`tests/scripts/`,
    Vitest project `scripts`) and the `script_tests` rule from W1, with the unaffected prefixes.
  - Say they fail closed, run on every push to `main`, and why the setup-check tests are not in the set (0.4 s,
    and they guard `.github/` and `setup/`).
  - In the "Local tier" paragraph, add one sentence: the full local gate (`verify`) and `verify:quick` always run
    the shell-script tests; only CI narrows them.
  - Docs-tier "What runs" cell: "secretlint and the unit and component tests (not the shell-script tests)".
- `docs/testing.md`, "Where a test goes" or the layer list, if it lists test directories: add `tests/scripts/`.
- `docs/testing.md`, "Measured gate time": add a short B3 before/after table. Fill in the before column from this
  plan's Acceptance. Mark the after cells "measured after merge" for the orchestrator (the last
  `[PREVIEW-CHECK]`). Keep the existing Method list.
- `docs/complexity-review.md`:
  - Row B3: append a sentence. The ten-minute installs were the apt step, not the browser download, so
    <chosen option>. The docs-tier cut waits for C3 (#266).
  - "Not yet verified", the CI-savings bullet: say B3's split is measured in its PR. Point to `docs/testing.md`.
- `.claude/skills/_shared/verify-gate.md`: no change. Its tier commands are unchanged (see "Local gate"). Do not
  restate CI detail there; shared pipeline wording lives once in `.claude/skills/_shared/`.
- `CLAUDE.md`: no change. It holds no CI-tier text.

## Risks

- **`script_tests` misses a dependency.** For example, a script later imports from `src/`. Then a pull request
  that changes only `src/` skips a test that could fail. Mitigations: the push to `main` always runs them, so the
  break shows within one merge (as #147 does for merge breakage). The `SCRIPT_TESTS_UNAFFECTED_PREFIXES` comment
  says to remove a prefix when a script starts reading it.
- **The container leg behaves differently.** `wrangler dev`/workerd, pnpm's store cache or `--user 1001` file
  ownership might not work in the container, and the pull time is not yet measured. Caught by the PR's first CI
  run (`[PREVIEW-CHECK]`). Fallback is option B. The `budget` figures may shift slightly on a container's CPU
  share. Its thresholds are not loosened in this chore. A budget failure that only appears in the container is
  reported, not "fixed" by a threshold change.
- **Image upkeep.** Dependabot here updates Actions only and will not bump the image. The W4 test fails the first
  time `@playwright/test` is bumped without the image. The digest command is in `docs/testing.md`.
- **Leg imbalance.** `a11y` + `budget` (about 185 s of tests) against `e2e` (about 140 s). If B4 (#263) adds page
  checks to `a11y`, rebalance by moving a spec, not by sharding `budget`.
- **Matrix check names.** The checks become `e2e (e2e)` and `e2e (budget)`. The ruleset requires only `verify`, so
  nothing in branch protection changes. `drift.test.ts` reads only `verify`.
- **Vitest config import in tests.** `vi.resetModules()` with a stubbed env re-imports `playwright.config.ts`.
  If Vitest caches it differently, use `vi.stubEnv` before a fresh dynamic import with a query string
  (`?split`). Either way the assertion must observe both modes.
- **Full-run target.** The estimate is about 5 to 5.5 minutes, at the top of the 4 to 5 minute target or just over
  it. The orchestrator measures it after the merge, and the PR body reports the figure honestly.
