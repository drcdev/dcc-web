# Plan: remove the Spec Kit skills, hooks and scripts nothing uses

## Goal

Remove the agent tooling that nothing calls, as issue [#265](https://github.com/drcdev/dcc-web/issues/265)
and item C2 of `docs/complexity-review.md` (phase C) describe. Four Spec Kit skills (tasks to issues, and the
git initialize, remote and validate skills), the setup walkthrough skill, the Spec Kit workflow file, the hooks
that do nothing, and the PowerShell and Python copies of the git scripts go. This run delivers the removals of
#265, and its PR says `Part of #265`. The other part of #265, adding the records under `specs/`,
`.specify/chores` and `.specify/bugs` to `.secretlintignore`, moved to bug issue
[#277](https://github.com/drcdev/dcc-web/issues/277) (decision 7). The `/change` pipeline keeps every skill and
commit event it uses. No visible change.

## Acceptance

Before-measurements were taken on 2026-12-08 at `origin/main` 6c1116df, before this branch had changes; the
tracked-file total was re-taken after this plan's first commit.

1. **The removed files are gone.** Before: 20 tracked files, 2,910 lines (`git ls-files <path> | xargs wc -l`):
   the five skill directories (`speckit-taskstoissues` 112, `speckit-git-initialize` 53, `speckit-git-remote` 49,
   `speckit-git-validate` 53, `setup-walkthrough` 255 lines), `.specify/workflows/` (2 files, 90),
   `speckit.git.{initialize,remote,validate}.md` (3 files, 143), `scripts/powershell/` and `scripts/python/`
   under `.specify/extensions/git/` (8 files, 1,942), `scripts/bash/initialize-repo.sh` (54) and
   `tests/unit/setup/skill-behaviour.test.ts` (159). After: `git ls-files` on each path prints nothing.
   Tracked files (`git ls-files | wc -l`) go from 1,452 (with this plan committed) to 1,432.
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
4. **The gate is green.** `node scripts/ci/changed-paths.ts --base origin/main` gives the full tier (a test
   file changes); CI's `verify` passes. The targeted files (`tests/unit/ci/changed-paths.test.ts`,
   `tests/unit/setup/`) pass locally under the guard, then `pnpm run verify:quick`.

## Scope

In:

- Delete the five skills, the workflow file and its registry, the three dead git command docs, the
  PowerShell and Python git scripts, `initialize-repo.sh`, and the walkthrough's test.
- Remove the dead hook entries from `extensions.yml`, the git `extension.yml` and `git-config.yml`, and
  the removed commands from `extension.yml`, `.registry` and `claude.manifest.json`; update the git
  `README.md` to match.
- Replace the removed sample paths in `tests/unit/ci/changed-paths.test.ts` with live ones.
- Reword the prose that names the walkthrough (`docs/setup.md` line 6, the comment at
  `scripts/setup-check/items.ts` line 2).
- Record the C2 removals as done in `docs/complexity-review.md`, and one sentence in `CLAUDE.md` on what a git
  extension reinstall brings back.

Out:

- The `.secretlintignore` change for the records and its test, and the secretlint scope wording in
  `docs/testing.md`: moved to #277 (decision 7).
- The kept `speckit-*` skills and Spec Kit's command docs for `feature` and `commit` (their PowerShell
  lines stay; decision 3). `config-template.yml` (decision 4).
- The hand-enabled `after_bug_*` and `after_chore_*` events, `after_constitution`, `after_checklist`,
  `after_analyze` (decision 2), `setup/`, `scripts/setup-check/`, `pnpm setup:check` and its tests, the
  bash git scripts other than `initialize-repo.sh`, `.specify/scripts/bash/*`, and the `.py`/`.ps1`
  extensions in `scripts/ci/changed-paths.ts` (generic path rules).
- The stale hypothetical skill names in the `changed-paths` sample lists (`deliver`, `tweak`, `squash`,
  `chore`, `_shared`): they test path rules, not files, and are not named by the issue.

Follow-ups (PR body):

- #277: make the secret scan detect secrets again, and move the records into `.secretlintignore` (the
  remaining part of #265).
- `speckit-checklist`, `speckit-analyze` and `speckit-converge` are also unused by `/change`; removing them
  (and the `after_checklist`/`after_analyze` hooks) would be a separate decision for Don.

## Principles touched

- **I. Tests and the Release Gate.** Deleting `skill-behaviour.test.ts` removes tests whose subject is
  deleted; it is not a layer removal, and the coverage mapping is in W1. The `changed-paths` sample swaps keep
  every assertion. No check is skipped or narrowed; the gate runs as it is after the change.
- **Workflow.** `/change` keeps every skill and commit event it uses (`speckit-specify`, `-clarify`, `-plan`,
  `-tasks`, `-implement`, `-bug-assess`, `-bug-fix`, `-bug-test`, `-git-commit`, `-git-feature`,
  `-constitution`; events listed in acceptance 3). Out-of-scope work goes to #277 and the follow-ups.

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
6. **`docs/complexity-review.md` is updated**, because it tracks status (C1 carries "Done in #264").
7. **The secret-scan part moved to #277 (2026-12-08).** The implement subagent for the old secret-scan item
   found, and the orchestrator confirmed, that the secret scan detects nothing: `.secretlintrc.json` names
   `@secretlint/secretlint-rule-preset-recommend`, which is not in `package.json`, `pnpm-lock.yaml` or
   `node_modules`, and secretlint 14.0.1 ships no rules, so `pnpm run lint:secrets` exits 0 whatever a file
   contains. A test of the ignore file could not be seen to fail for the right reason. Don chose to fix the scan
   in bug issue #277, which also takes the `.secretlintignore` change; this run does the removals and docs only.

## Work items

Order: W1, W2, W3. W1 and W2 touch different files; each leaves the tree green.

### W1: Remove the setup walkthrough skill and its test

- [x] Files: delete `.claude/skills/setup-walkthrough/` and `tests/unit/setup/skill-behaviour.test.ts`; edit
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

### W2: Remove the unused Spec Kit skills, workflow, commands, hooks and scripts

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
  README and docs that W3 edits, the `python3 -c 'import yaml'` key sets, JSON parse of `.registry` and
  `claude.manifest.json`, the `manifest_hash` match). Then `pnpm run verify:quick` under the guard.

### W3: Docs that describe the removed tooling

- [ ] Files: `.specify/extensions/git/README.md`, `CLAUDE.md` ("Spec Kit extensions"),
  `docs/complexity-review.md` (row C2).
- `README.md`: remove the rows for the three removed commands and the 9 removed hooks, the PowerShell script
  lines (around lines 118-119), the `init_commit_message` example line, and the "initialization" and "remote
  detection" mentions in the opening lines, so the README describes what is installed.
- `CLAUDE.md`: one sentence after the reinstall note: a reinstall of the git extension also brings back the
  removed commands, hooks and the PowerShell and Python scripts, which are deleted again. Avoid the removed
  names as literals (acceptance 2).
- `docs/complexity-review.md`: append to C2's second cell that the removals are done in #265, with the
  measured figures (files and lines removed, hooks from 18 to 9), and that the records' move into
  `.secretlintignore` moved to #277 with the fix for the secret scan. Follow C1's style and avoid the literal
  removed names.
- Test: `no behaviour: n/a (docs)`. Mechanical check: acceptance 2 exact remaining-file lists. Run
  `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'`.

## Risks

- **A Spec Kit update or git extension reinstall** restores the removed skills, scripts, commands and hooks
  (and drops the hand-enabled bug and chore events, as `CLAUDE.md` already warns). The new `CLAUDE.md`
  sentence covers it.
- **The secret scan currently detects nothing** (decision 7). This run neither fixes nor depends on it; #277
  does, and the PR body says so.
- **Sibling worktrees** may edit `tests/unit/ci/changed-paths.test.ts` or `CLAUDE.md`; conflicts are textual
  and resolved at merge.
