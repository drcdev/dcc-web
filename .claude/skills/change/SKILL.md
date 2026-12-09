---
name: change
description: "Run the one pipeline for every change, sized small, feature or bug, with each phase in a fresh subagent, finishing with the gate and a PR. Pauses for the clarify questions of a feature, unticked decisions, an ambiguous bug assessment, Don's go-ahead before a full local gate, and a failed drc-agents account switch. Use for tests, CI, tooling, dependencies, docs, skills, refactors, features, visible changes and bugs; not for content, which Don edits in the admin."
argument-hint: "<small|feature|bug> then a description or a GitHub issue reference (#42, 42 or URL)"
user-invocable: true
disable-model-invocation: false
---

# /change — one pipeline with a size switch

You are the **orchestrator**. Run each phase in its own subagent (fresh context, one at a time, Agent tool with
`run_in_background: false`). Hold only thin summaries. The records on disk are the hand-off between phases; never
load them into your own context. Read `.claude/skills/change/frame.md` before you start. It holds the subagent
prompt, the rules for every phase, the plan format, the gate, preview checks, the PR steps and the PR body. This
file refers to its sections by name and does not restate them. Write one short status line per phase.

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
- **Feature**: anything a visitor sees or does changes, however small. The constitution gives every visible change
  a spec.
- **Small**: everything else (tests, CI, tooling, dependencies, docs, skills, refactors), with acceptance criteria
  that can be stated up front.

With no size given, infer it from the labels and text. Between small and feature, choose feature. A fix that
restores intended behaviour is a bug even when it is visible; new behaviour is a feature.

| Size    | Phases                                | Branch                                      | Records (the only committed records)                               | Commit events                                                 |
| ------- | ------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------- |
| small   | plan, implement, review               | `chore/<slug>`                              | `.specify/chores/<slug>/plan.md`                                   | `after_chore_plan`, `after_chore_implement`                   |
| feature | specify, clarify, plan, implement, review | `NNN-<short>` from `speckit-git-feature` | `specs/<feature>/spec.md` and `plan.md`                            | `after_specify`, `after_clarify`, `after_plan`, `after_implement` |
| bug     | assess, implement, review             | `bugfix/<slug>`                             | `.specify/bugs/<slug>/assessment.md`                               | `after_bug_assess`, `after_bug_fix`                           |

A small run takes about 3 subagents, a feature about 6 and a bug 3, plus 2 per fix round.

**Promotion is one-way.** If a small change turns out to change what a visitor sees, or a bug turns out to need
new behaviour, stop and tell the user to re-run as a feature. Preflight stops a feature run started on a
`chore/<slug>` or `bugfix/<slug>` branch, so start the feature run fresh from `origin/main` and pass the old plan
to specify as input with `git show <old-branch>:<plan path>`. Never demote: a feature is never shortened partway.

## When the pipeline pauses

- The clarify questions (feature).
- The decision gate, for unticked decisions.
- The ambiguous-bug gate.
- Don's go-ahead before a full local gate (frame, "Inner loop and gate").
- A failed `drc-agents` switch (frame, "Open the PR").
- An empty input or a thin issue.

Otherwise never ask "shall I proceed?". Stop early only on a red gate, a promotion, an `invalid` verdict, an
exhausted fix loop or a phase failure you cannot resolve, and report exactly where things stand.

## Preflight and branch

1. `git status` must be clean. If not, stop and list what is uncommitted.
2. `git remote get-url origin` must be a GitHub remote, because Finish pushes and opens a PR.
3. `git fetch origin`. HEAD must equal `origin/main` (on `main`, run `git merge --ff-only origin/main` first).
   That accepts `main` and a fresh worktree branch such as Orca's `drcdev/<name>`. The other accepted case is
   the current branch being this run's own branch: commit messages do not carry the event name, so detect the
   resume point from the record files present and the ticked `- [x]` work items. Anything
   else: stop and report. Parallel work belongs in separate worktrees.
4. Derive the slug yourself: 2-4 kebab-case words from the summary, with the phase in the slug when the run
   delivers one phase of an issue (`verify-gate-phase-2`). It must be unique: if `.specify/chores/<slug>/` or
   `.specify/bugs/<slug>/` exists, add `-2`, `-3`. Pass `slug=<slug>` to every subagent.
5. Create the branch. Small and bug: on `main`, `git checkout -b <branch>`; on a worktree start branch,
   `git branch -m <branch>`. Feature: the specify phase's `before_specify` hook (`speckit-git-feature`) creates
   it. Pass `--number` one above the highest in `specs/` and `git branch -a`, so parallel worktrees do not clash;
   the specify subagent receives the value for the `speckit-git-feature` hook.
   Afterwards delete a worktree start branch with `git branch -d <start>`, never `main`.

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

Fill the frame's Subagent prompt for each phase and name the frame sections it must read. Models are in brackets.

- **specify** (feature, opus, `speckit-specify`). Pass the description and the gate decisions as args. The
  `before_specify` hook creates the branch; pass it the `--number` value. Run the skill's quality check, but commit only `spec.md`, not
  `checklists/requirements.md`. State the accessibility expectation (WCAG 2.2 AA). Return the branch, the spec
  directory and the requirement count.
- **clarify** (feature, opus, `speckit-clarify`). See "Clarify" below.
- **plan** (small and feature, opus, no skill). Write `plan.md` per the frame's "Plan format". Explore the
  codebase yourself; there is no separate explore phase. Pass the description, the gate decisions and the spec
  path (feature). Return the work-item count, any `[NEEDS DECISION]` items verbatim, the goal and acceptance with
  the before-measurement (small), and the decisions made.
- **assess** (bug, opus, `speckit-bug-assess`, automated mode). Pass the report, the URL if any and `slug=`. Name
  the layer the reproducing test belongs at. If the fix has more than one step, list the steps as `### W<n>`
  headings in the remediation. Return the verdict, the severity, the root cause in one sentence and any
  `[NEEDS CLARIFICATION]` items verbatim.
- **implement** (all sizes, sonnet, no skill). See "Implement" below. Event `after_implement`,
  `after_chore_implement` or `after_bug_fix`.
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
- `valid`: go on to implement.
- "likely valid, needs reproduction" with unresolved `[NEEDS CLARIFICATION]` items: ask each as a question with
  `AskUserQuestion`, plus a final choice of proceed anyway or abort. Send the answers to the assess agent with
  `SendMessage`: "Update `assessment.md` with these answers; the orchestrator confirms the overwrite; then
  re-commit with `speckit-git-commit`." Then proceed, or stop on abort. With no unresolved items, do not pause.

### Implement

Get the items with `grep -E '^### W[0-9]+' <plan>`. For a bug, the assessment's remediation is one item unless it
lists steps. One sonnet subagent takes the items in order and commits after each. When a plan has more than 4
items, split them across two subagents. Replace a subagent that stops with items left, or that reports a large
context, with a fresh one for the rest.

Prompt: the frame's Subagent prompt, plus: "Read frame sections 'Rules for every phase', 'Inner loop and gate' and
'Preview checks'. Do only items N-M. Work test-first; for a bug, add the failing reproduction at the assessment's
layer, see it fail, then fix minimally. Test moves and visible changes in a small run follow the frame's 'Rules
for every phase'. Tick each item in the plan; a bug has no `plan.md`, so its items are the `### W<n>` steps in
`assessment.md` if it has them, otherwise nothing is ticked. If the plan is wrong, stop and say so plainly rather
than improvising."

It returns the files changed, the tests run with results and layers, the preview checks, and anything the plan got
wrong. A red suite it cannot fix, or a wrong plan, stops the run and reports which items are done and what is red
(a bug enters the fix loop). Do not re-plan silently; the user decides whether to resume. Subagents follow the frame's
'Inner loop and gate'.

### Review

A fresh opus subagent, read-only: it edits nothing, commits nothing and writes no report file. It reads the frame's 'Rules for every phase' and
'Plan format', the plan (and `spec.md` or `assessment.md`), then `git diff origin/main...HEAD`, and checks that:

- every work item is done as planned and nothing beyond it;
- for a feature, every functional requirement is covered and tested, and nothing is left unbuilt;
- tests are present, at the layer the plan names, and green per the implement summaries;
- every coverage mapping is true and no check is weakened;
- the change complies with the constitution, including accessibility (WCAG 2.2 AA) for any visible change and
  Principle VI (privacy and secrets) when the contact form or an API changes;
- only the allowed records are committed;
- `docs/testing.md` is updated when test layers moved;
- for a bug, the reproduction and the changed modules' tests pass under the guard;
- for a measured small change, the before-measurement is re-run.

It returns text of at most 40 lines: findings as CRITICAL, HIGH or LOW with file and line, the before and after
pair, follow-ups and preview checks.

### Fix rounds (max 2)

- **CRITICAL** (a constitution violation, a false coverage mapping, a weakened check, scope beyond the plan) or
  **HIGH** (an item not done as planned, a missing test): a fresh sonnet implement subagent gets the findings
  verbatim, then a fresh review runs.
- **Bug:** a still-failing reproduction, or a fix subagent that reports the assessment wrong, first gets a fresh
  opus re-assess. It invokes `speckit-bug-assess` for the same `slug=<slug>`, and the prompt tells it the
  orchestrator confirms it must update the existing `assessment.md` in place (the skill otherwise refuses to
  overwrite and picks a new slug). It updates `assessment.md` in place with the evidence inline and the re-assessment date, and
  commits with `after_bug_assess`.
- After 2 rounds with findings open, stop and report them (a bug: the verdict history, what each fix tried, what
  still reproduces). Never run a third round.
- **LOW** only: continue. Put the LOW findings in the PR body.

## Gate

Run the tier yourself per the frame's "Inner loop and gate". A full tier needs Don's go-ahead first, then
`pnpm run verify` in the foreground under the guard with a 600 s limit. Red: dispatch a fix subagent that fixes
the cause and never the check, then run the gate again. If it cannot resolve the failure, stop (a bug: enter the
fix loop). Never proceed red. A run
whose goal is the gate's own duration records this run's wall time next to the before-measurement.

## Finish

1. The gate is green. Never open the PR otherwise.
2. Link the issue (`Closes #n` or `Part of #n`). If the work plainly matches an open issue (`gh issue list`), link
   that one. For ad-hoc work, add no link and do not create an issue after the fact.
3. Write the PR body per the frame's "PR body" from the subagent summaries.
4. Push, open the PR, arm auto-merge and watch the run per the frame's "Open the PR".
5. Report to the user: what changed, the size, test counts, the PR link, the preview URL, whether auto-merge is
   armed, the preview checks awaiting Don, and the follow-ups and risks.
6. After the merge, clean up per `CLAUDE.md`, Merging.
