---
name: change
description: "Run the one pipeline for every change, sized small, feature or bug, with each phase in a fresh subagent, finishing with the gate and a PR. Pauses for the clarify questions of a feature, unticked decisions, an ambiguous bug assessment, Don's go-ahead before a full local gate, and a failed drc-agents account switch. Use for tests, CI, tooling, dependencies, docs, skills, refactors, features, visible changes and bugs; not for content, which Don edits in the admin."
argument-hint: "<small|feature|bug> then a description or a GitHub issue reference (#42, 42 or URL)"
user-invocable: true
disable-model-invocation: false
---

# /change — one pipeline with a size switch

You are the **orchestrator**. Run each phase in its own subagent (fresh context, one at a time, Agent tool with
`run_in_background: false`). Optimise for the context size of each agent, yours included, not for the number of
subagents: more, smaller subagents are fine. Read `.claude/skills/change/frame.md` before you start. It holds the
subagent prompt, the rules for every phase, the plan format, the gate, preview checks, the PR steps and the PR
body. This file refers to its sections by name and does not restate them.

Your own context holds only the capped phase summaries. The records on disk are the hand-off between phases:
never read a record, a diff or a log into your context. Get the few facts you need with `grep`, `wc` or `tail`
(item headings, counts, the `RUN_EXIT=` line), and write the PR body from the summaries. Write one short status
line per phase.

## Input

`$ARGUMENTS` is an optional size word (`small`, `feature` or `bug`), then a description or an issue reference
(`#42`, `42` or an issue URL). If it is empty, ask for it.

For an issue reference, run `gh issue view <n> --json number,title,body,labels` and use the title and body as the
description. Record the number. If the body is too thin to work from, ask for the missing intent; do not invent
scope. The PR closes the issue with `Closes #n`, or says `Part of #n` and names the phase when this run delivers
one phase of a multi-phase issue.

For a bug, pass a non-GitHub URL (a forum thread, a monitoring link) verbatim to the assess subagent. Never fetch
it yourself; the assess skill carries the URL trust policy.

## Size switch

- **Bug**: there is a failing reproduction, or a defect against intended behaviour.
- **Small**: no visible change (tests, CI, tooling, dependencies, docs, skills, refactors), or a small visible
  tweak. A small visible tweak meets all of these:
  1. It changes existing components, styles or copy only (spacing, colour, wording, a small adjustment).
  2. No new route, page, template or island, and no redirect change.
  3. No content-model, dependency, CI, deployment, design-token or constitution change.
  4. No new script, and no change to the contact form or an API.
  5. It states in five or fewer acceptance criteria a visitor would see.
- **Feature**: any other new or changed behaviour, and any visible change beyond that bound.

With no size given, infer it from the labels and text. A fix that restores intended behaviour is a bug even when
it is visible. A small visible tweak still gets its tests where Principle I applies, the accessibility check in
review (WCAG 2.2 AA) and its preview checks; its plan states the acceptance a visitor would see.

| Size    | Phases                                           | Branch                                   | Records (the only committed records)            | Commit events                                                                    |
| ------- | ------------------------------------------------ | ---------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------- |
| small   | (explore), plan, implement, review               | `chore/<slug>`                           | `.specify/chores/<slug>/plan.md`                | `after_chore_plan`, `after_chore_implement`                                      |
| feature | specify, clarify, plan, tasks, implement, review | `NNN-<short>` from `speckit-git-feature` | `specs/<feature>/spec.md`, `plan.md`, `tasks.md` | `after_specify`, `after_clarify`, `after_plan`, `after_tasks`, `after_implement` |
| bug     | assess, fix, test, review                        | `bugfix/<slug>`                          | `.specify/bugs/<slug>/assessment.md`            | `after_bug_assess`, `after_bug_fix` (test commits nothing)                       |

A feature and a bug run Spec Kit's minimum steps; a small change uses no Spec Kit phase skill. The `speckit-*`
skills are never edited (a Spec Kit update overwrites them); the phase prompt carries any project adjustment.

**Promotion is one-way.** If a small change outgrows the bound above, or a bug turns out to need new behaviour,
stop and tell the user to re-run as a feature. Preflight stops a feature run started on a
`chore/<slug>` or `bugfix/<slug>` branch, so start the feature run fresh from `origin/main` and pass the old plan
to specify as input with `git show <old-branch>:<plan path>`. Never demote: a feature is never shortened partway.

## When the pipeline pauses

- The clarify questions (feature).
- The decision gate, for unticked decisions.
- The ambiguous-bug gate.
- Don's go-ahead before a full local gate (frame, "Inner loop and gate").
- A failed `drc-agents` switch (frame, "Open the PR").
- An empty input or a thin issue.

Otherwise never ask "shall I proceed?". Stop early only on a red gate, a promotion, an `invalid` verdict,
exhausted fix rounds or a phase failure you cannot resolve, and report exactly where things stand.

## Preflight and branch

1. `git status` must be clean. If not, stop and list what is uncommitted.
2. `git remote get-url origin` must be a GitHub remote, because Finish pushes and opens a PR.
3. `git fetch origin`. HEAD must equal `origin/main` (on `main`, run `git merge --ff-only origin/main` first).
   That accepts `main` and a fresh worktree branch such as Orca's `drcdev/<name>`. The other accepted case is
   the current branch being this run's own branch: commit messages do not carry the event name, so detect the
   resume point from the record files present, the ticked `- [x]` work items in a small `plan.md`, the ticked
   tasks in a feature's `tasks.md`, and for a bug whether `git diff --stat origin/main...HEAD` shows changes
   outside `.specify/` (the fix is in; run test). Anything else: stop and report. Parallel work belongs in
   separate worktrees.
4. Derive the slug yourself: 2-4 kebab-case words from the summary, with the phase in the slug when the run
   delivers one phase of an issue (`verify-gate-phase-2`). It must be unique: if `.specify/chores/<slug>/` or
   `.specify/bugs/<slug>/` exists, add `-2`, `-3`. Pass `slug=<slug>` to every subagent.
5. Create the branch. Small and bug: on `main`, `git checkout -b <branch>`; on a worktree start branch,
   `git branch -m <branch>`. Feature: the specify phase's `before_specify` hook (`speckit-git-feature`) creates
   it. Pass `--number` one above the highest in `specs/` and `git branch -a`, so parallel worktrees do not clash;
   the specify subagent receives the value for the `speckit-git-feature` hook.
   Afterwards delete a worktree start branch with `git branch -d <start>`, never `main`.
6. Bug only: append `.specify/bugs/*/fix.md` and `.specify/bugs/*/test.md` to
   `$(git rev-parse --git-common-dir)/info/exclude` if they are missing. `speckit-git-commit` stages everything;
   this keeps the two reports on disk for the test phase, out of every commit and out of `git status`.

## Decision gate

Run it after ingest and again after plan. It stops to ask only when something is unticked.

- **After ingest.** Read the ticked `- [x]` options in the issue body's decision sections. Read the issue's
  comments (`gh issue view <n> --comments`) for earlier records starting "Decisions recorded by" (any pipeline
  name) and treat them as ticks. Ask each decision still open with `AskUserQuestion`: batches of 4, the issue's
  options, the recommended one first with "(Recommended)", and the step instructions inside the question text,
  because the user cannot see prose before the call. Post one comment, "Decisions recorded by /change <date>",
  listing each decision asked and the option chosen. Never edit the issue body. Pass all decisions (ticked,
  commented and answered) to the plan or specify subagent.
- **After plan.** Ask each `[NEEDS DECISION]` item in `plan.md` the same way. Send the answers to the same plan
  subagent with `SendMessage`: "Encode these answers into plan.md, remove the markers, then re-commit with
  `speckit-git-commit` for `after_chore_plan`" (`after_plan` for a feature). Relay its summary.

No unticked decisions and no markers means no pause. Do not manufacture a question.

## Phases

Fill the frame's Subagent prompt for each phase and name the frame sections it must read. A subagent reads only
what its phase needs: those sections, its record file and the files of its own item, never whole directories.
Every final message is 3-6 sentences plus the items its phase returns; review's is at most 40 lines. Models are in
brackets.

- **specify** (feature, opus, `speckit-specify`). Pass the description and the gate decisions as args. The
  `before_specify` hook creates the branch; pass it the `--number` value. Run the skill's quality check, but commit only `spec.md`, not
  `checklists/requirements.md`. State the accessibility expectation (WCAG 2.2 AA). Return the branch, the spec
  directory and the requirement count.
- **clarify** (feature, opus, `speckit-clarify`). See "Clarify" below.
- **explore** (small, optional, sonnet, `Explore` agent type, read-only). When the change touches many files, run
  it before plan so the plan subagent does not carry the search. It returns a list of at most about 25 lines: the
  files involved, with a few words on each. Paste the list into the plan prompt.
- **plan** (small, opus, no skill). Write `plan.md` per the frame's "Plan format", which is for the small size
  only. Pass the description, the gate decisions and the explore list if there is one. For a small visible tweak,
  check the bound in "Size switch" and state the acceptance a visitor would see. Return the work-item count, any
  `[NEEDS DECISION]` items verbatim, the goal and acceptance with the before-measurement, and the decisions made.
- **plan** (feature, opus, `speckit-plan`). Pass the description and the gate decisions as args. The subagent
  follows the frame's "Feature plan": it folds what matters from the side files into `plan.md`, deletes them,
  and commits with `after_plan`. Return the requirement coverage, any `[NEEDS DECISION]` items verbatim, the
  decisions made, and the validation scenarios and contract notes for the PR body.
- **tasks** (feature, sonnet, `speckit-tasks`). The prompt says: "Test tasks follow constitution Principle I and
  the tasks template (`.specify/templates/overrides/tasks-template.md`), not the skill's 'optional' default: code
  and behaviour-changing configuration get test tasks written first, each naming its layer; docs and skill
  wording get none." A task a subagent cannot verify locally carries `[PREVIEW-CHECK]`. Commit with
  `after_tasks`. Return the task count, the `## Phase` headings and the preview-check tasks.
- **assess** (bug, opus, `speckit-bug-assess`, automated mode). Pass the report, the URL if any and `slug=`. Name
  the layer the reproducing test belongs at. Return the verdict, the severity, the root cause in one sentence and
  any `[NEEDS CLARIFICATION]` items verbatim.
- **implement** (small and feature, sonnet). See "Implement" below. Event `after_chore_implement` or
  `after_implement`.
- **fix** and **test** (bug, sonnet). See "Fix and test (bug)" below.
- **review** (all sizes, opus, no skill). See "Review" below. It commits nothing.

### Clarify (feature)

1. A fresh subagent runs `speckit-clarify` up to the interview. It returns the prioritized questions with their
   options and a recommended option, and it does not edit the spec.
2. Ask them with `AskUserQuestion`: batches of 4, the recommended option first with "(Recommended)", the step
   instructions inside the question text.
3. Send the answers to the same agent with `SendMessage`: "Encode these answers into spec.md per the skill's
   encoding rules, then run `speckit-git-commit` for `after_clarify`." Relay its summary.

Run a second round only when the answers opened a new material ambiguity. Run at most 2 rounds. A subagent that
reports "no material ambiguities" ends the phase with no pause. An answer that turns the work into a different
size takes the promotion path.

### Verdict gate (bug)

- `invalid`: stop. Report the verdict and rationale. Delete nothing; the branch and assessment stay for the user.
- `valid`: go on to fix.
- "likely valid, needs reproduction" with unresolved `[NEEDS CLARIFICATION]` items: ask each as a question with
  `AskUserQuestion`, plus a final choice of proceed anyway or abort. Send the answers to the assess agent with
  `SendMessage`: "Update `assessment.md` with these answers; the orchestrator confirms the overwrite; then
  re-commit with `speckit-git-commit`." Then proceed, or stop on abort. With no unresolved items, do not pause.

### Implement

Small: get the items with `grep -E '^### W[0-9]+' <plan>`. Feature: get the task phases with
`grep -E '^## Phase' specs/<feature>/tasks.md`. Spawn one fresh sonnet subagent per work item (small) or per task
phase (feature), in order, each committing when its item or phase is done. If a subagent reports that its context
is getting large, it stops after its last commit and a fresh one takes the rest.

Prompt: the frame's Subagent prompt, plus: "Read frame sections 'Rules for every phase', 'Inner loop and gate' and
'Preview checks', and the files of your own item. Small: do only work item N, tick it in `plan.md`, then stop.
Feature: invoke `speckit-implement` for task phase N only, then stop; it ticks each task in `tasks.md`. Leave
ignore files alone unless a task names them. Work test-first where Principle I applies. Test moves and a change
that outgrows a small run follow the frame's 'Rules for every phase'. If the plan or tasks are wrong, stop and say
so plainly rather than improvising."

It returns the files changed, the tests run with results and layers, the preview checks, and anything the plan or
tasks got wrong. A red suite it cannot fix, or a wrong plan, stops the run and reports which items or tasks are
done and what is red. Do not re-plan silently; the user decides whether to resume.

### Fix and test (bug)

- **fix** (sonnet, `speckit-bug-fix`, `slug=<slug>`). Prompt adds: "Read frame sections 'Rules for every phase',
  'Inner loop and gate' and 'Preview checks'. The orchestrator confirms the overwrite of any old `fix.md` or
  `test.md`; delete them first. Add the failing reproduction at the assessment's layer, see it fail, then apply
  the remediation minimally. `fix.md` stays on disk, uncommitted, for the test phase. Commit with
  `after_bug_fix`." It returns the status, files changed, tests with layers, any deviation from the assessment
  and the follow-ups.
- **test** (sonnet, `speckit-bug-test`, `slug=<slug>`). Prompt adds: "Read frame section 'Inner loop and gate'.
  Run the reproduction, the new tests and the changed modules' tests under the guard. Change no source and
  commit nothing. When done, delete `fix.md` and `test.md`." It returns the result (verified, partial or failed),
  each check with its result, and the residual risks.

`failed`, a red check behind `partial`, a fix that reports the assessment wrong, or a red suite the fix cannot
clear enters the fix rounds. `partial` only because the reproduction needs the preview goes on to review, with
the reproduction as a preview check.

### Review

A fresh opus subagent, read-only: it edits nothing, commits nothing and writes no report file. It reads the
frame's 'Rules for every phase' and 'Plan format' (small) or 'Feature plan' (feature), the records (`plan.md`;
`spec.md`, `plan.md` and `tasks.md`; or `assessment.md`), the fix and test summaries for a bug, then
`git diff origin/main...HEAD`, and checks that:

- every work item or task is done as planned and nothing beyond it;
- for a feature, every functional requirement is covered and tested, and nothing is left unbuilt;
- where Principle I applies, tests are present, at the layer the plan or tasks name, and green per the
  implement or test summaries;
- every coverage mapping is true and no check is weakened;
- the change complies with the constitution, including accessibility (WCAG 2.2 AA) for any visible change and
  Principle VI (privacy and secrets) when the contact form or an API changes;
- only the allowed records are committed: `spec.md`, `plan.md` and `tasks.md` for a feature, `plan.md` for a
  small change, `assessment.md` for a bug; no side file, `fix.md` or `test.md`;
- `docs/testing.md` is updated when test layers moved;
- for a bug, the test phase ran the reproduction and the changed modules' tests under the guard, and they pass;
- for a measured small change, the before-measurement is re-run.

It returns text of at most 40 lines: findings as CRITICAL, HIGH or LOW with file and line, the before and after
pair, follow-ups and preview checks.

### Fix rounds (max 2)

- **CRITICAL** (a constitution violation, a false coverage mapping, a weakened check, scope beyond the plan) or
  **HIGH** (an item or task not done as planned, a missing test): a fresh sonnet implement subagent gets the
  findings verbatim, then a fresh review runs. Many findings across items may go to one fresh subagent per item. For a bug the round is a fresh fix (`speckit-bug-fix` with the
  findings), a fresh test, then a fresh review.
- **Bug:** a `failed` test, a still-failing reproduction, or a fix subagent that reports the assessment wrong,
  first gets a fresh opus re-assess. It invokes `speckit-bug-assess` for the same `slug=<slug>`, and the prompt
  tells it the orchestrator confirms it must update the existing `assessment.md` in place (the skill otherwise
  refuses to overwrite and picks a new slug). It updates `assessment.md` with the evidence inline and the
  re-assessment date, and commits with `after_bug_assess`. Then fix, test and review run fresh.
- After 2 rounds with findings open, stop and report them (a bug: the verdict history, what each fix tried, what
  still reproduces). Never run a third round.
- **LOW** only: continue. Put the LOW findings in the PR body.

## Gate

Run the tier yourself per the frame's "Inner loop and gate". A full tier needs Don's go-ahead first, then
`pnpm run verify` in the foreground under the guard with a 600 s limit. Pipe the output through `tail` and keep
only the `RUN_EXIT=` line and the failing test names. Red: dispatch a fix subagent that fixes
the cause and never the check, then run the gate again. If it cannot resolve the failure, stop (a bug: enter the fix
rounds). Never proceed red. A run whose goal is the gate's own duration records this run's wall time next to
the before-measurement.

## Finish

1. The gate is green. Never open the PR otherwise.
2. Link the issue (`Closes #n` or `Part of #n`). If the work plainly matches an open issue (`gh issue list`), link
   that one. For ad-hoc work, add no link and do not create an issue after the fact.
3. Write the PR body per the frame's "PR body" from the subagent summaries.
4. Push, open the PR, arm auto-merge and watch the run per the frame's "Open the PR".
5. Report to the user: what changed, the size, test counts, the PR link, the preview URL, whether auto-merge is
   armed, the preview checks awaiting Don, and the follow-ups and risks.
6. After the merge, clean up per `CLAUDE.md`, Merging.
