# Plan: prove the secret scan detects a secret, and stop it scanning the old records

## Goal

Add a test that proves the secret scan reports a planted secret, and add the old per-change records under
`specs/`, `.specify/chores/` and `.specify/bugs/` to `.secretlintignore`, as issue
[#277](https://github.com/drcdev/dcc-web/issues/277) asks. This is also the last part of
[#265](https://github.com/drcdev/dcc-web/issues/265) (decision 6 and item C2 in `docs/complexity-review.md`). The
PR says `Closes #277` and `Closes #265`. Issue #277 was first filed as "The secret scan detects nothing". A bug
assessment on 2026-12-08 found that wrong, and the orchestrator confirmed it with its own probe. secretlint 14
ships the recommended rule set inside `@secretlint/core`, so `.secretlintrc.json` loads it with no separate
package. A fake GitHub-token shape is reported by `@secretlint/secretlint-rule-github` with exit 1. The probe
behind the report used two values the rules exempt on purpose: the AWS documentation key and a short
placeholder private key. The docs that repeat the wrong claim are corrected. No visible change, no dependency
change, no CI workflow or script change.

## Acceptance

Before-measurements were taken on 2026-12-08 at `origin/main` `c8e42617`, before this branch had changes,
with node 24.23.0.

1. **The scan reports a planted secret on live paths.** Source: the new `tests/unit/ci/secretlint.test.ts`,
   which runs the repository's secretlint with the repository's own `.secretlintrc.json` and
   `.secretlintignore` in a temporary directory. Before: no test proves detection
   (`tests/unit/ci/workflows.test.ts` checks only that CI runs the scan). After: the test passes. It asserts
   exit status 1 and a `@secretlint/secretlint-rule-github` message on every live sample file: `src/`, `docs/`,
   `.claude/skills/`, `.specify/memory/`, `scripts/`, and a nested `src/specs/` directory.
2. **The scan skips the records.** Source: `node_modules/.bin/secretlint --format json "**/*"` from the
   repository root, files and lines counted per path from the JSON. Before: 1,429 files scanned, 0 findings;
   718 of them records (`specs/` 572 files and 75,767 lines, `.specify/chores/` 119 and 31,852,
   `.specify/bugs/` 27 and 2,671; 110,290 lines in all). After: no scanned file is under the three record
   paths, the live file count is the 711 others plus whatever this branch adds outside them, and there are
   0 findings. The new test also asserts no message on a planted file under each record path.
3. **The scan gets cheaper.** Source: `bash scripts/run-guarded.sh 300 pnpm run lint:secrets` timed with
   `/usr/bin/time -p`. Before: 2.55 s, `RUN_EXIT=0`. After: `RUN_EXIT=0`, the time recorded in the PR body.
   The time is a report, not a pass mark; the fewer files is the guaranteed part.
4. **No doc says the scan detects nothing.** Source: `git grep -n -i -E 'detects? nothing' -- . ':!specs/'
   ':!.specify/chores/' ':!.specify/bugs/'`. Before: 1 hit, the C2 row of `docs/complexity-review.md`. After:
   0 hits. The `docs/testing.md` secretlint row's "Files" cell no longer says "Whole repository" alone.

## Scope

In:

- New unit test `tests/unit/ci/secretlint.test.ts`.
- Three anchored entries in `.secretlintignore`: `/specs/`, `/.specify/chores/`, `/.specify/bugs/`.
- `docs/testing.md`: the secretlint row's scope. `docs/complexity-review.md`: the C2 row's last sentence.

Out:

- Installing `@secretlint/secretlint-rule-preset-recommend`. The built-in preset already loads and wins over an
  installed package, so it would add a dependency that does nothing.
- Any change to `package.json`, the lockfile, `.secretlintrc.json`, CI workflows or scripts.
- The kept record `.specify/chores/remove-unused-speckit-tooling/plan.md`, decision 7, which repeats the wrong
  claim. Records are history and are not rewritten (decision 3 below).
- The stale "122 files" count in the `docs/testing.md` Unit row (there are 121 unit test files today).

Follow-ups (for the PR body):

- New records are no longer scanned. A later change could scan only the record files a PR changes, for example
  a CI step that runs secretlint on the changed paths under the three directories.
- The issue body of #277 still says the scan detects nothing. The PR body says plainly that the scan worked
  and why the probe misled.

## Principles touched

- **I. Tests and the Release Gate.** `.secretlintignore` is configuration that changes what a check does, so it
  is test-first: the new test is written and seen to fail on its record-path assertion before the ignore
  entries are added. The test's primary layer is unit, because what it observes is a file-system fact about
  what a tool returns ("Where a test goes" in `docs/testing.md`). It is not in `tests/scripts/`, because that
  project is for Don's shell scripts and the `content:pull` runner. The check is made cheaper, not weaker. The
  test's live-path assertions show it still guards every live path, and the nested `src/specs/` sample catches
  an ignore pattern that is too broad.
- **VI. Privacy and Secrets.** The planted value is an obviously fake GitHub-token shape assembled at run time
  (`"gh" + "p_"` plus 36 characters generated by a loop). The committed test file holds no string the scan
  matches, so it does not trip the scan itself. It is never a real credential and is never printed: the test
  reads only rule ids and file paths from the JSON output.
- **Workflow.** One change on `chore/secret-scan-records-ignore`, with records in
  `.specify/chores/secret-scan-records-ignore/`.

## Work items

### W1: Secret-scan test, then the record paths in `.secretlintignore`

- [x] Add the test, see it fail, add the ignore entries, see it pass.

Files: `tests/unit/ci/secretlint.test.ts` (new), `.secretlintignore`.

Test (new-first, unit layer, Vitest `unit` project, which picks up `tests/unit/**/*.test.ts`):

- `beforeEach`: make a temp directory with `fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-"))`. Copy the
  repository's own `.secretlintrc.json` and `.secretlintignore` into it, read from the repository root, so the
  test guards the real config. Write one planted file (for example `planted.md`, content `token=<value>`)
  under each of these paths: live `src/`, `docs/`, `.claude/skills/`, `.specify/memory/`, `scripts/` and
  `src/specs/`; records `specs/001-example/`, `.specify/chores/example/` and `.specify/bugs/example/`.
  `afterEach`: remove the directory (`fs.rmSync(dir, { recursive: true, force: true })`).
- Build the value as `"gh" + "p_"` plus 36 characters from `[A-Za-z0-9]`, generated by a loop. Never write the
  joined literal in the source.
- Run `spawnSync(<repo>/node_modules/.bin/secretlint, ["--format", "json", "**/*"], { cwd: dir, encoding:
  "utf8" })`. Parse `stdout` as JSON: an array of `{ filePath, messages: [{ ruleId }] }`. Compare paths
  relative to the real path of the temp directory (`fs.realpathSync`), because macOS `os.tmpdir()` is a
  symlink under `/private`.
- Assertions, one `it` each:
  1. exit status 1, and every live sample file has a message with ruleId
     `@secretlint/secretlint-rule-github` (this one passes on `main` and locks in that the preset keeps
     loading after a future upgrade or config edit);
  2. no file under `specs/`, `.specify/chores/` or `.specify/bugs/` has a message (this one fails before the
     ignore change: the red).
- Never print `stdout` or the planted value in an assertion message; on failure, report rule ids and relative
  paths only.

Timing: one secretlint run on 9 small files took about 130 ms in a probe (2026-12-08), well inside the unit
project's default 5 s `testTimeout`. Run secretlint once per test, or once in a `beforeAll` shared by both
`it`s with the temp directory removed in `afterAll`; either fits the timeout. No timeout change.

Order:

1. Write the test. Run `bash scripts/run-guarded.sh 120 pnpm exec vitest run --project unit
   tests/unit/ci/secretlint.test.ts`: assertion 1 passes and assertion 2 fails, naming the record files.
2. Append these lines to `.secretlintignore`:

   ```
   /specs/
   /.specify/chores/
   /.specify/bugs/
   ```

   They are anchored with a leading `/` on purpose. A probe on 2026-12-08 showed that unanchored `specs/` also
   ignores a nested `tests/unit/specs/` directory, while `/specs/` ignores only the top-level one (decision 1).
3. Run the test again: both pass. Run `bash scripts/run-guarded.sh 300 pnpm run lint:secrets`: `RUN_EXIT=0`.
   Re-take acceptance 2 and 3 and keep the figures for the PR body.
4. Run `bash scripts/run-guarded.sh 900 pnpm run verify:quick`.

### W2: Correct the docs about the scan's scope and the wrong claim

- [ ] Update the two doc rows.

Files: `docs/testing.md`, `docs/complexity-review.md`.

Test: no behaviour: n/a (docs wording).

- `docs/testing.md`, "Layers" table, the "secretlint, lint, typecheck" row: in the Files cell, replace "Whole
  repository" with "Whole repository; secretlint skips the old records under `specs/`, `.specify/chores/` and
  `.specify/bugs/` (decision 6 in `docs/complexity-review.md`). `tests/unit/ci/secretlint.test.ts` proves it
  reports a planted secret on live paths and skips those three". Lint and typecheck keep the whole repository.
- `docs/complexity-review.md`, row C2: replace the sentence "The move of the records into `.secretlintignore`
  moved to #277, with the fix for the secret scan, which detects nothing today." with a sentence saying #277
  added the records to `.secretlintignore` (the scan reads 718 fewer files, 110,290 fewer lines) and a test
  that proves the scan reports a planted secret. Add that the scan was never broken: secretlint 14 ships the
  recommended rules in its core, and the probe that said otherwise used values the rules exempt on purpose.
  Also correct "105,000 lines" in the same row's effect cell to "110,000 lines" (the measurement above).
- Check acceptance 4 with the `git grep` above.
- Plain language per `docs/writing.md` and `VOICE.md` where it applies; no hype.

W2 is independent of W1 and can run in either order; each leaves the tree green.

## Gate

Everything committed, then `node scripts/ci/changed-paths.ts --base origin/main`. The tier will be full: the
change has a new `.ts` test and a `.secretlintignore` change (`tests/unit/ci/changed-paths.test.ts` lists
`.secretlintignore` as not skip-safe). A full local `pnpm run verify` needs Don's go-ahead; otherwise CI is the
gate.

## Decisions

1. **Anchored ignore patterns** (`/specs/`, not `specs/`). The unanchored form uses Git-style matching at any
   depth, so it would also hide a directory named `specs` anywhere in the live tree. No such directory exists
   today, but the nested `src/specs/` sample in the test pins that the live tree stays scanned.
2. **No dependency.** The issue's original fix (install the preset package) is dropped. The built-in preset
   already loads.
3. **Historical records stay as written.** `.specify/chores/remove-unused-speckit-tooling/plan.md` repeats the
   wrong claim in its decision 7. Records are not rewritten, and after this change they are not scanned.
   Acceptance 4 excludes them.
4. **One test file, two assertions, unit layer.** It does not run `pnpm run lint:secrets` on the real tree,
   because that would write into the working tree and scan about 1,400 files per run.
5. **Six live samples, not one**, so that an ignore pattern that is too broad or a wrongly scoped entry shows
   as a failure on the live path it hides.

## Risks

- **New records are not scanned (accepted under decision 6).** From this change on, every new `plan.md`,
  `spec.md`, `tasks.md` and `assessment.md` is skipped, this plan included. The records are agent-written
  Markdown reviewed in every PR, and agents never print secrets. Decision 6 accepts the trade for about 110,000
  fewer lines per run. The follow-up above, scanning only the record files a PR changes, would close the gap.
- The test depends on the GitHub rule staying in secretlint's recommended preset. It is in
  `@secretlint/core`'s built-in `recommendedRules` and is the most stable rule to pin. If a future upgrade
  drops it, the test fails loudly, which is the point.
- secretlint's JSON shape (`filePath`, `messages[].ruleId`) could change in a major upgrade. The test would
  fail, not pass silently, because it asserts findings exist.
- macOS's temp-directory symlink (`/var` to `/private/var`) can make relative paths wrong; the test resolves
  the real path first.
