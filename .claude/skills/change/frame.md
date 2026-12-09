# Pipeline frame

Read by the `/change` orchestrator and, by reference, by every phase subagent. The rules here are mandatory.
Pass them by reference ("read `.claude/skills/change/frame.md`, section X"); never paraphrase them into a prompt.
A change to shared wording edits this file, not a copy in `SKILL.md`.

## Subagent prompt

> You are running the <phase> phase of the /change pipeline, size <size>, in the current working directory (a
> git worktree or the main checkout; never `cd` elsewhere), on branch `<branch>`, record directory `<record dir>`.
> Read `.specify/memory/constitution.md` and `CLAUDE.md` first; the constitution overrides templates and your own
> judgement. Read the sections of this frame the orchestrator names. If a skill is named, invoke it with the
> Skill tool and follow it, non-interactively; skip any `before_*` commit hook. You cannot ask the user anything:
> resolve judgment calls yourself and note them, or write `[NEEDS DECISION]` where your phase allows one. Commit
> with the `speckit-git-commit` skill, event `<event>`, when you finish (none for review or a bug's test). Compare against
> `origin/main`; the local `main` may be stale. Follow `CLAUDE.md` Local toolchain for every `pnpm`, `astro`,
> `playwright` or `wrangler` call. Never print secrets. Your final message must be only a 3-6 sentence summary
> plus the items your phase returns.

## Rules for every phase

- **The constitution binds.** Where it and a template or skill disagree, the constitution wins.
- **Test-first** (Principle I). Code and behaviour-changing config get a test written first and seen to fail.
  Docs and skill wording state `no behaviour: n/a (<reason>)`. A bug starts from a failing reproduction.
- **Test placement.** One primary layer, the cheapest that can observe the behaviour ("Where a test goes" in
  `docs/testing.md`). A second layer needs a stated reason.
- **Coverage-preserving moves.** Map every removed assertion in the plan to where it now lives. Add the
  destination before removing the source, and run both files.
- **First-party before custom** (Principle III). Use the Astro Docs MCP for Astro choices and the tool's own
  docs otherwise.
- **Scope.** Do the change and nothing else. Follow-ups go to the PR body.
- **A small change stays small.** A small change makes no visible change, or a small visible tweak within the
  bound in `.claude/skills/change/SKILL.md`, "Size switch". If the work would go beyond that bound, stop and say so. That is promotion to
  a feature.
- **Context.** Read only what your phase needs: the frame sections named, your record file and the files of your
  own item, never whole directories. If your context is getting large, stop after your last commit and say what
  is left; a fresh subagent takes the rest.
- **Checks stay.** Never skip, disable or weaken a check to get a change through. A change that makes a check
  cheaper must show it still guards the same thing.
- **Secrets.** Never print or commit `.env*` or secrets.
- **Commits.** Each phase commits its own files through `speckit-git-commit` with its event, using a
  Conventional Commit message written from the diff. The committed records are `spec.md`, `plan.md` and
  `tasks.md` for a feature, `plan.md` for a small change and `assessment.md` for a bug. Never commit
  `checklists/`, `research.md`, `data-model.md`, `quickstart.md`, `contracts/`, `fix.md`, `test.md` or report
  files. `speckit-git-commit` stages everything, so delete a side file before committing; a bug's `fix.md` and
  `test.md` are kept out by `info/exclude` (`SKILL.md` preflight) and deleted by the test phase.
- **Long-running suites.** Run them in the foreground with an explicit time limit, under
  `scripts/run-guarded.sh` (`CLAUDE.md`, Local toolchain). Never background a run and poll for it. Keep the
  pass/fail result and the failing test names only; never paste raw output. A run that hits the limit is red:
  report it and do not retry in a loop.

## Plan format

For the small size only; a feature plan follows "Feature plan" below. A plan holds:

- **Goal**: one paragraph, with the issue link.
- **Acceptance**: measurable or mechanical, with the before-measurement and its source. For a small visible
  tweak, the five or fewer criteria a visitor would see.
- **Scope**: in, out and follow-ups.
- **Principles touched**: each one and how the change complies.
- **Work items**: `### W<n>: title` headings, each with a `- [ ]` line, its files, and its test (existing,
  new-first, unit over config, or `no behaviour: n/a (<reason>)`). A new or moved test names its one primary
  layer. A test move or removal carries the coverage mapping. An item a subagent cannot verify locally carries
  `[PREVIEW-CHECK]`. One fresh subagent implements each item, so size each to fit one context.
- **Risks**.

`[NEEDS DECISION]` marks a genuine fork for the user: list the options, recommended first. Do not use it for
calls the plan can make itself. The same holds in a feature plan.

## Feature plan

A feature's `plan.md` comes from `speckit-plan` and its template. On top of that:

- Keep "Principles touched" to the principles the change touches and how each complies.
- For each capability, name the Astro, Cloudflare or EmDash first-party option, or say why it falls short.
- State the expected monthly cost of anything new (Principle VIII).
- Cover every functional requirement in the spec.
- Fold what matters from `research.md`, `data-model.md`, `quickstart.md` and `contracts/` into `plan.md`
  (decisions and rejected alternatives inline), then delete those files before committing with `after_plan`.
  `speckit-tasks` and `speckit-implement` need only `spec.md`, `plan.md` and `tasks.md`. Return the validation
  scenarios and contract notes in the summary for the PR body.

## Inner loop and gate

`pnpm run verify:quick` runs secret lint, lint, type check, the unit and component tests, the worker tests and
the real `astro build`. It is the inner loop for implement and fix subagents. It leaves out the build tests and
every Playwright project, so it is never the gate. The full `pnpm run verify` runs the whole gate and is the only
check that counts for a code change.

Before the gate, commit everything (`git status --porcelain` must be empty, because the tier reads committed
changes only). Run `git fetch origin`, then `node scripts/ci/changed-paths.ts --base origin/main` to get the
tier, and run only that tier:

- skip-safe: `pnpm run lint:secrets`
- docs: `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'`
- full: `pnpm run verify`

Only the full tier needs Don's go-ahead; the others take seconds. CI recomputes the tier, narrows the gate by the
changed paths as `docs/testing.md` describes, and is the gate.

Implement and fix subagents run the targeted Vitest files or Playwright projects for the changed paths under the
guard, then `pnpm run verify:quick` under the guard. Never mark work done on a red suite. Whole-suite runs stay
with the orchestrator. A change to the gate proves itself with the gate as it is after the change.

## Preview checks

- Work a subagent cannot verify locally (it needs the preview deployment or Don's eyes) gets the suffix
  `[PREVIEW-CHECK]` on its work item in `plan.md` (small) or its task in `tasks.md` (feature). A bug lists it in
  its fix or test summary.
- Subagents leave such items unticked and list them in their summary.
- The orchestrator collects them for the PR body and the final report.
- Open items go under their own heading in the PR body. Don walks them on the preview before approving. They do
  not hold back auto-merge.

## Open the PR

1. **PR author account.** GitHub does not count an author's approval on their own PR, so open every PR from
   `drc-agents`.
   1. Push as `drcdev`.
   2. Run `gh auth switch --user drc-agents`. If it is denied, fails or the account is not in the keyring, stop
      and ask Don with `AskUserQuestion`, with the instruction in the question text. Never open the PR as
      `drcdev`.
   3. Run `gh pr create`.
   4. Run `gh auth switch --user drcdev` straight after, whether it succeeded or failed.
   5. Run `gh pr view <n> --json author`. If `author.login` is not `drc-agents`, stop and tell Don the PR must
      be closed and reopened from `drc-agents`.
2. **Auto-merge.** As `drcdev`, run `gh pr merge --auto --merge` right after the final push, and only then. It
   waits for Don's approval and a green `verify`. If the command is blocked, hand Don the command.
3. **Watching.** Find the run with `gh run list --commit $(git rev-parse HEAD) --json databaseId` (a
   `--branch` listing can return the previous run right after a push) and watch it with
   `gh run watch <id> --exit-status` (without it a failed run exits 0) under `perl -e 'alarm 1200; exec @ARGV'`. `gh pr checks --watch` can exit before `verify`
   registers. On red, a fix subagent fixes the cause (never the check), commits and pushes, and you watch again.
   Record the preview URL.

## PR body

Fill each section from subagent summaries; the orchestrator never opens the records.

- **Summary**, with `Closes #n` (or `Part of #n` for one phase of a multi-phase issue). For a feature, the
  requirements covered (specify and plan summaries). For small, the goal, acceptance and before/after
  measurement. For a bug, the symptom, root cause, verdict and severity.
- **Work done**: per work item (small) or task phase (feature), with its tests and layers (implement
  summaries). For a bug, the fix record (files, tests and layers, deviations from the assessment) and the test
  record (each check and its result, residual risks) from the fix and test summaries.
- **Design notes** (feature): the validation scenarios and contract notes from the plan summary.
- **Decisions**: gate answers, clarify answers and plan judgment calls.
- **Review**: finding counts, the LOW findings and, for a bug, the test result (verified, partial or failed).
- **Gate**: the tier and result. When acceptance is a CI measurement, read wall time from
  `gh run view <id> --json jobs`: the earliest job `startedAt` to the `verify` job's `completedAt`.
- **Preview checks** under their own heading.
- **Follow-ups**, and whether auto-merge is armed.
