# Plan: remove the Spec Kit skills, hooks and scripts nothing uses

## Goal

Remove the agent tooling that nothing calls, and stop the secret scan reading the old per-change
records on every run, as issue [#265](https://github.com/drcdev/dcc-web/issues/265) and item C2 of
`docs/complexity-review.md` (phase C) describe. Four Spec Kit skills (tasks to issues, and the git
initialize, remote and validate skills), the setup walkthrough skill, the Spec Kit workflow file, the
hooks that do nothing, and the PowerShell and Python copies of the git scripts go. The records under
`specs/`, `.specify/chores` and `.specify/bugs` stay in the tree and go into `.secretlintignore`. The
`/change` pipeline keeps every skill and commit event it uses. No visible change.

## Acceptance

Before-measurements were taken on 2026-12-08 at `origin/main` 6c1116df (this branch had no changes yet).

1. **The removed files are gone.** Before: 20 tracked files, 2,910 lines (`git ls-files <path> | xargs wc -l`):
   the five skill directories (`speckit-taskstoissues` 112, `speckit-git-initialize` 53, `speckit-git-remote` 49,
   `speckit-git-validate` 53, `setup-walkthrough` 255 lines), `.specify/workflows/` (2 files, 90),
   `speckit.git.{initialize,remote,validate}.md` (3 files, 143), `scripts/powershell/` and `scripts/python/`
   under `.specify/extensions/git/` (8 files, 1,942), `scripts/bash/initialize-repo.sh` (54) and
   `tests/unit/setup/skill-behaviour.test.ts` (159). After: `git ls-files` on each path prints nothing.
   Tracked files go from 1,451 to 1,433 (minus 20, plus the new secret-scan test and this plan).
2. **Nothing outside the records names a removed thing.** Source: `git grep -lE
   'setup-walkthrough|speckit-taskstoissues|speckit[-.]git[-.](initialize|remote|validate)|scripts/python|initialize[-_]repo|workflow-registry|before_constitution|taskstoissues|init_commit_message'
   -- . ':!specs/' ':!.specify/chores/' ':!.specify/bugs/'`. Before: 23 files, 75 lines. After: exactly 3
   files, each kept on purpose: `.claude/skills/speckit-constitution/SKILL.md` (Spec Kit's generic hook text,
   never edited in place), `.specify/extensions/git/config-template.yml` (Spec Kit's install template, left as
   shipped) and `scripts/setup-check/types.ts` (cites `specs/001-setup-walkthrough`, a kept record).
   `git grep -l scripts/powershell` with the same exclusions goes from 9 files to exactly 4: the kept
   `speckit-git-feature` and `speckit-git-commit` skills and `speckit.git.{feature,commit}.md`, left unedited
   (decision 3).
3. **Only live hooks remain, and every kept event keeps its setting.** Parsed with `python3` and `yaml`:
   - `.specify/extensions.yml` `hooks` keys go from 18 to 9: `before_specify`, `after_constitution`,
     `after_specify`, `after_clarify`, `after_plan`, `after_tasks`, `after_implement`, `after_checklist`,
     `after_analyze`. The git `extension.yml` `hooks` block has the same 9 keys.
   - `git-config.yml` `auto_commit` keys go from 21 to 13: `default` (false), the 8 `after_*` events above
     (all `enabled: true`) and `after_bug_assess`, `after_bug_fix`, `after_chore_plan`,
     `after_chore_implement` (all `enabled: true`, untouched). `commit_style` stays `conventional`.
   - `extension.yml` `provides.commands` and `.registry` `registered_commands.claude` for git both list
     exactly `speckit.git.feature` and `speckit.git.commit`; `.registry` `manifest_hash` for git equals
     `sha256:` + `shasum -a 256 .specify/extensions/git/extension.yml`.
   - `.specify/integrations/claude.manifest.json` has no `speckit-taskstoissues` entry and still parses.
4. **The secret scan skips the records and still scans the live tree.** Before: `.secretlintignore` lists 5
   patterns and secretlint scans every tracked file, including 717 record files with 110,077 lines
   (`specs/` 572 files, 75,767 lines; `.specify/chores` 118, 31,639; `.specify/bugs` 27, 2,671; `git ls-files
   -z <dir> | xargs -0 cat | wc -l`). `bash scripts/run-guarded.sh 300 pnpm run lint:secrets` took 2.6 s
   wall time, `RUN_EXIT=0` (two runs, same time). After: the new test in W1 was seen to fail first and
   passes: a planted secret is reported in each live sample path and in none of the three record roots;
   `pnpm run lint:secrets` is `RUN_EXIT=0`, and its time is recorded in the PR body (expected lower; the
   time is reported, not a pass condition).
5. **The gate is green.** `node scripts/ci/changed-paths.ts --base origin/main` gives the full tier (test
   and `.secretlintignore` changes); CI's `verify` passes. The targeted files
   (`tests/unit/ci/changed-paths.test.ts`, the new secret-scan test, `tests/unit/setup/`) pass locally under
   the guard, then `pnpm run verify:quick`.

## Scope

In:

- Delete the five skills, the workflow file and its registry, the three dead git command docs, the
  PowerShell and Python git scripts, `initialize-repo.sh`, and the walkthrough's test.
- Remove the dead hook entries from `extensions.yml`, the git `extension.yml` and `git-config.yml`, and
  the removed commands from `extension.yml`, `.registry` and `claude.manifest.json`; update the git
  `README.md` to match.
- Add the three record roots to `.secretlintignore`, with a test that the scan still covers the live tree.
- Replace the removed sample paths in `tests/unit/ci/changed-paths.test.ts` with live ones.
- Reword the prose that names the walkthrough (`docs/setup.md` line 6, the comment at
  `scripts/setup-check/items.ts` line 2) and the secretlint scope in `docs/testing.md`.
- Record C2 as done in `docs/complexity-review.md`, and one sentence in `CLAUDE.md` on what a git extension
  reinstall brings back.

Out:

- The kept `speckit-*` skills and Spec Kit's command docs for `feature` and `commit` (their PowerShell
  lines stay; decision 3). `config-template.yml` (decision 4).
- The hand-enabled `after_bug_*` and `after_chore_*` events, `after_constitution`, `after_checklist`,
  `after_analyze` (decision 2), `setup/`, `scripts/setup-check/`, `pnpm setup:check` and its tests, the
  bash git scripts other than `initialize-repo.sh`, `.specify/scripts/bash/*`, and the `.py`/`.ps1`
  extensions in `scripts/ci/changed-paths.ts` (generic path rules).
- The stale hypothetical skill names in the `changed-paths` sample lists (`deliver`, `tweak`, `squash`,
  `chore`, `_shared`): they test path rules, not files, and are not named by the issue.

Follow-ups (PR body):

- `speckit-checklist`, `speckit-analyze` and `speckit-converge` are also unused by `/change`; removing them
  (and the `after_checklist`/`after_analyze` hooks) would be a separate decision for Don.
- New record files are no longer secret-scanned. If that matters, a later change could scan only the
  record files a pull request adds or changes.

## Principles touched

- **I. Tests and the Release Gate.** The `.secretlintignore` change alters what a check covers, so it starts
  with a unit test seen to fail (W1). Deleting `skill-behaviour.test.ts` removes tests whose subject is
  deleted; it is not a layer removal, and the coverage mapping is in W2. The `changed-paths` sample swaps keep
  every assertion. The gate runs as it is after the change. "Checks are never weakened": the scan of code,
  config, docs and skills is unchanged and W1's test pins that; dropping the records from the scan is Don's
  decision 6 in `docs/complexity-review.md`, carried by this issue.
- **III. First-Party Before Custom.** Uses secretlint's own ignore file; the test drives the secretlint CLI
  rather than re-implementing its matching.
- **VI. Privacy and Secrets.** Secrets stay out of the tree: the scan still runs on every file that can ship
  or configure the site. The planted test secret is built at run time so no matchable literal is committed.
- **Workflow.** `/change` keeps every skill and commit event it uses (`speckit-specify`, `-clarify`, `-plan`,
  `-tasks`, `-implement`, `-bug-assess`, `-bug-fix`, `-bug-test`, `-git-commit`, `-git-feature`,
  `-constitution`; events listed in acceptance 3).

## Decisions made in planning

1. **`initialize-repo.sh` goes too.** Its only callers are the initialize command and the
   `before_constitution` hook, both removed; it is "tooling that nothing calls". `init_commit_message`, read
   only by it, leaves `git-config.yml` and `extension.yml`'s `config.defaults`.
2. **Hooks removed: the 9 that cannot do anything.** `before_constitution` (calls the removed initialize
   command; it was a no-op in an existing repository), the 7 `before_*` commit hooks whose `auto_commit` flag
   is `false` (`before_clarify`, `before_plan`, `before_tasks`, `before_implement`, `before_checklist`,
   `before_analyze`, `before_taskstoissues`), and `after_taskstoissues` (its skill goes). `default` is `false`,
   so deleting the `enabled: false` entries from `git-config.yml` changes no behaviour. `after_checklist` and
   `after_analyze` stay: they are enabled and their skills remain (follow-up).
3. **Kept `speckit-*` skills and their command docs are not edited.** `CLAUDE.md` says the `speckit-*` skills
   are never edited in place; the skills are generated from `speckit.git.{feature,commit}.md`, so those stay
   as shipped too. Their PowerShell lines are platform alternatives that never run here.
4. **Spec Kit-owned metadata that names removed things is edited; templates are not.** `extension.yml`,
   `.registry`, `extensions.yml`, `claude.manifest.json` and the git `README.md` would otherwise name commands,
   hooks, skills and scripts that do not exist, so they change together. The `.registry` `manifest_hash` is
   the sha256 of `extension.yml` (checked: it matches today) and is recomputed; Spec Kit writes it but does
   not check it. `claude.manifest.json`'s `check_modified` skips missing files, so dropping the entry is for
   accuracy only. `config-template.yml` is read only at install and is replaced by a reinstall, so it stays as
   shipped. A git extension reinstall or Spec Kit update would bring all of this back; `CLAUDE.md` gets one
   sentence saying so next to its existing reinstall note.
5. **The three command docs `speckit.git.{initialize,remote,validate}.md` go.** Not named by the issue, but
   they are the sources of the removed skills and are dropped from `provides.commands` and
   `registered_commands`.
6. **This change's own record directory falls under the new ignore.** It holds only this plan, which
   contains no secrets; that is the accepted trade-off of decision 6 (follow-up above).
7. **`docs/complexity-review.md` is updated**, because it tracks status (C1 carries "Done in #264").

## Work items

Order: W1 first (adds a test; the tree stays green), then W2, W3, W4. W2 and W3 touch different files.

### W1: Secret scan skips the records and still scans the live tree

- [ ] Files: new `tests/unit/ci/secretlint-ignore.test.ts`; `.secretlintignore`; `docs/testing.md` (line 14,
  the secretlint "Whole repository" scope cell).
- Test (new-first, primary layer unit, Vitest `unit` project): in a temp directory under `os.tmpdir()`, copy
  the repository's `.secretlintrc.json` and `.secretlintignore`, symlink the repository's `node_modules`, and
  write the same planted secret to live sample paths (`src/x.ts`, `docs/x.md`, `scripts/x.ts`,
  `.specify/memory/x.md`, `.specify/extensions/git/x.yml`, `.claude/skills/x/SKILL.md`, `x.json`) and record
  sample paths (one under each of `specs/`, `.specify/chores/`, `.specify/bugs/`). Run the repository's
  `node_modules/.bin/secretlint "**/*"` with that cwd and assert: non-zero exit, every live path named in the
  output, no record path named. Build the secret at run time from parts (for example a private key block for
  the recommend preset's private-key rule) so the committed file holds no matchable literal; the "every live
  path reported" assertion proves the sample is detected. If the CLI cannot resolve the preset from the temp
  cwd, pass `--secretlintrc` and `--secretlintignore` with absolute paths instead; the assertions do not
  change. Run it and see it fail on the record paths before editing `.secretlintignore`.
- Change: add `specs/`, `.specify/chores/`, `.specify/bugs/` to `.secretlintignore` (keep the five existing
  lines). Reword the `docs/testing.md` scope to "Whole repository except the per-change records (`specs/`,
  `.specify/chores/`, `.specify/bugs/`)".
- Verify: the new test and `pnpm run lint:secrets` under `scripts/run-guarded.sh`; record the lint time
  (acceptance 4).

### W2: Remove the setup walkthrough skill and its test

- [ ] Files: delete `.claude/skills/setup-walkthrough/` and `tests/unit/setup/skill-behaviour.test.ts`; edit
  `tests/unit/ci/changed-paths.test.ts`, `docs/setup.md` (line 6), `scripts/setup-check/items.ts` (comment,
  line 2).
- `changed-paths.test.ts` (existing test; every assertion kept, only sample paths change):
  - line 24, `SAFE`: `.specify/extensions/git/scripts/python/auto_commit.py` becomes `.specify/x.py` (same
    rule: a non-code file under `.specify/` is skip-safe).
  - line 31, `UNSAFE`: `.claude/skills/setup-walkthrough/SKILL.md` becomes `.claude/skills/change/SKILL.md`
    (a skill's Markdown is never skip-safe).
  - line 100, `DOCS_TRUE`: the same swap to `.claude/skills/change/SKILL.md`.
  - lines 223-224, the whole `it`: kept, retitled "runs the docs tier when a skill's Markdown changes", with
    `.claude/skills/change/SKILL.md` as its one file; it still asserts tier `docs`.
- `docs/setup.md` line 6 and the `items.ts` comment: drop the walkthrough; the runbook and registry are read
  by `pnpm setup:check`. `no behaviour: n/a (prose and a code comment)`.
- Coverage mapping for `tests/unit/setup/skill-behaviour.test.ts` (9 tests, all read
  `.claude/skills/setup-walkthrough/SKILL.md`):
  1. "lists only the allowed read-only commands": subject removed.
  2. "forbids cat .env, printenv, gh auth token and debug/verbose flags": subject removed.
  3. "every mutating command example lies inside a fenced code block introduced as shown for Don": subject
     removed.
  4. "shows the d1 create, d1 delete and secret put commands only in blocks for Don": subject removed.
  5. "has a contact email step ...": subject removed (the steps live in `docs/setup.md`, whose own tests in
     `tests/unit/setup/` are unchanged).
  6. "has a live hosts step ...": subject removed (same).
  7. "never shows an --env preview command": subject removed.
  8. "has a content management step ... never names the version-level commands": subject removed.
  9. "never signs in, changes DNS or handles credentials": subject removed (the agent rules on credentials
     stay in `CLAUDE.md` and the constitution, which no test reads).
  None guards live behaviour: each asserts wording of the deleted skill.
- Verify: `tests/unit/ci/changed-paths.test.ts` and `tests/unit/setup/` under the guard, then
  `pnpm run verify:quick` under the guard.

### W3: Remove the unused Spec Kit skills, workflow, commands, hooks and scripts

- [ ] Files, delete: `.claude/skills/speckit-taskstoissues/`, `.claude/skills/speckit-git-initialize/`,
  `.claude/skills/speckit-git-remote/`, `.claude/skills/speckit-git-validate/`,
  `.specify/workflows/speckit/workflow.yml`, `.specify/workflows/workflow-registry.json`,
  `.specify/extensions/git/commands/speckit.git.{initialize,remote,validate}.md`,
  `.specify/extensions/git/scripts/powershell/` (4 files), `.specify/extensions/git/scripts/python/` (4 files),
  `.specify/extensions/git/scripts/bash/initialize-repo.sh`.
- Files, edit:
  - `.specify/extensions/git/extension.yml`: drop the three commands from `provides.commands`, the 9 hooks of
    decision 2 from `hooks`, and `init_commit_message` from `config.defaults`.
  - `.specify/extensions/.registry`: git `registered_commands.claude` becomes `speckit.git.feature`,
    `speckit.git.commit`; `manifest_hash` becomes the new `sha256` of `extension.yml` (compute it last).
  - `.specify/extensions.yml`: drop the same 9 hook entries; everything else as is.
  - `.specify/extensions/git/git-config.yml`: drop the 7 `before_*` entries, `after_taskstoissues`, and
    `init_commit_message` with its comment. Leave every other key, comment and the bug and chore events.
  - `.specify/integrations/claude.manifest.json`: drop the `speckit-taskstoissues` entry.
- Do not edit: `config-template.yml`, any kept `.claude/skills/speckit-*`, `speckit.git.{feature,commit}.md`,
  the other bash scripts.
- Test: `no behaviour: n/a (agent tooling only; the removed hooks were no-ops, and no site, CI or test code
  reads these files)`. Mechanical check: acceptance 1 to 3 (`git ls-files`, the `git grep` counts minus the
  README and docs that W4 edits, the `python3 -c 'import yaml'` key sets, JSON parse of `.registry` and
  `claude.manifest.json`, the `manifest_hash` match). Then `pnpm run verify:quick` under the guard.

### W4: Docs that describe the removed tooling

- [ ] Files: `.specify/extensions/git/README.md`, `CLAUDE.md` ("Spec Kit extensions"),
  `docs/complexity-review.md` (row C2).
- `README.md`: remove the rows for the three removed commands and the 9 removed hooks, the PowerShell script
  lines (around lines 118-119), the `init_commit_message` example line, and the "initialization" and "remote
  detection" mentions in the opening lines, so the README describes what is installed.
- `CLAUDE.md`: one sentence after the reinstall note: a reinstall of the git extension also brings back the
  removed commands, hooks and the PowerShell and Python scripts, which are deleted again. Avoid the removed
  names as literals (acceptance 2).
- `docs/complexity-review.md`: append "Done in #265: ..." to C2's second cell with the measured figures
  (files and lines removed, record lines no longer scanned, the secretlint time before and after), in the
  style of C1's row, without the literal removed names.
- Test: `no behaviour: n/a (docs)`. Mechanical check: acceptance 2 exact remaining-file lists. Run
  `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'`.

## Risks

- **New records are not secret-scanned.** A secret pasted into a plan or assessment would pass the local and
  CI scan. Accepted by decision 6; follow-up named above. GitHub's own secret scanning, if on, is unaffected.
- **A Spec Kit update or git extension reinstall** restores the removed skills, scripts, commands and hooks
  (and drops the hand-enabled bug and chore events, as `CLAUDE.md` already warns). The new `CLAUDE.md`
  sentence covers it.
- **The W1 test depends on the secretlint CLI** resolving its preset from a temp directory; the fallback in
  W1 covers it. A preset change that stops detecting the planted sample fails the "every live path reported"
  assertion loudly rather than passing silently.
- **Sibling worktrees** may edit `tests/unit/ci/changed-paths.test.ts` or `CLAUDE.md`; conflicts are textual
  and resolved at merge.
