# Chore plan: one-pipeline-size-switch (issue #264)

Phase C, item C1 of `docs/complexity-review.md` (decision 7). Branch `chore/one-pipeline-size-switch`. The PR says
**`Closes #264`**.

## Goal

Replace the four pipeline skills `/deliver`, `/tweak`, `/squash` and `/chore` with one pipeline skill, `/change`,
that takes a size: **small**, **feature** or **bug**
([#264](https://github.com/drcdev/dcc-web/issues/264)). Small runs plan, implement, one fresh-eyes review, the gate
and a pull request. Feature runs specify and clarify first, then the same. Bug runs assess, fix, the same review and
the gate. The checklist, resolve, analyze, converge, tasks, explore and bug-test phases go. A change commits only its
spec and plan (a feature) or its plan (a small change; a bug's plan is its assessment); what tasks.md, research.md,
the checklists, the bug fix and test reports and the chore report recorded goes in the PR body, carried there from
subagent summaries. The wording the old skills shared (`_shared/verify-gate.md`, `open-pr.md`, `preview-check.md`)
folds into one frame file, `.claude/skills/change/frame.md`, that the pipeline and its subagents read. Fixed along
the way: the tasks template says tests are required (and gains the layer field the 6.0.0 Sync Impact Report left to
C1), so the override sentences go; the ported-project leftovers (Fly.io, yarn/npm detection, the bootstrap case);
the hard-coded repository path that is wrong in a worktree; and "the only pause is …", which the gate rule
contradicts. The constitution's Workflow section names the four skills, so it gets a PATCH amendment through
`speckit-constitution`. No site code changes.

## Acceptance

Before-figures (source: `wc -l` on `origin/main` at `9a2e9919`; the explore notes; `specs/056`, `specs/057`).

| Measure | Before | After (target) |
|---|---|---|
| Pipeline skill text (`wc -l`) | 961: deliver 236, tweak 213, squash 175, chore 278, `_shared/` 59 | `SKILL.md` + `frame.md` ≤ 380 (aim ≈ 350) |
| Subagents per feature run | 15–17 | about 6 (specify, clarify, plan, implement 1–2, review; +2 per fix round) |
| Files committed per feature | 15 (`specs/057`) to 18 (`specs/056`) | 2: `spec.md`, `plan.md` |
| Files committed per bug / chore | 3 (`assessment`, `fix`, `test`) / 2 (`plan`, `report`) | 1: `assessment.md` / `plan.md` |
| Pipeline skills | 4 directories + `_shared/` | 1 directory, `.claude/skills/change/` (2 files) |

Mechanical criteria (each a command the review re-runs):

1. `wc -l .claude/skills/change/SKILL.md .claude/skills/change/frame.md` totals ≤ 380.
2. `ls .claude/skills/deliver .claude/skills/tweak .claude/skills/squash .claude/skills/chore .claude/skills/_shared`
   fails for all five.
3. `grep -n -E '[Ff]ly\.io|fly\.toml|yarn|package-lock|[Bb]ootstrap|/Users/doncoleman/Repos/dcc-web|[Oo]nly (user )?pause|[Pp]auses only|OPTIONAL|\(if (tests )?requested\)|\(if included\)|<pm>'`
   (case-sensitive on purpose: "optional" in ordinary prose is fine)
   over `.claude/skills/change/*.md` and `.specify/templates/tasks-template.md` prints nothing.
4. `git grep -n -E '/(deliver|tweak|squash|chore)\b|skills/_shared' -- . ':!specs' ':!.specify/chores' ':!.specify/bugs'`
   prints nothing except `tests/unit/ci/changed-paths.test.ts` (left alone; see Scope) and the Sync Impact Report
   comment at the top of the constitution, which may name the old skills as history.
5. The constitution is 6.0.1, its Workflow section names no skill that does not exist, and it was made with
   `speckit-constitution` (its Sync Impact Report says so).
6. `node scripts/ci/changed-paths.ts --base origin/main` reports the **docs** tier, and that tier
   (`pnpm run lint:secrets && pnpm run test:unit`, under `scripts/run-guarded.sh`) is green. In particular
   `tests/unit/site/docs-content-structure.test.ts` stays green (no new file under `.claude/skills/` contains its
   forbidden words, and every new file there is `.md`).
7. The new skill states every user pause honestly (W3's list) and preserves each item in "Must not be lost" below;
   the review checks the list item by item.

## Scope

**In:**

- New `.claude/skills/change/SKILL.md` (orchestrator) and `.claude/skills/change/frame.md` (shared frame).
- Delete `.claude/skills/{deliver,tweak,squash,chore}/` and `.claude/skills/_shared/`.
- Constitution Workflow bullet 1 (PATCH 6.0.0 → 6.0.1, through `speckit-constitution`).
- `.specify/templates/tasks-template.md`: tests required, layer field.
- Direct references: `CLAUDE.md` (Merging bullet on auto-merge, Orchestration skills, Spec Kit extensions);
  `docs/testing.md` line 6; `.specify/extensions/git/git-config.yml` (comments; drop `after_bug_test` and
  `after_chore_review`, which nothing commits through any more); the C1 row of `docs/complexity-review.md` gets a
  "Done in #264" note in the style of the B4 row.

**Out (follow-ups for the PR body):**

- **#265 (C2)** removes what nothing calls. After this change these skills have no caller: `speckit-checklist`,
  `speckit-analyze`, `speckit-converge`, `speckit-taskstoissues`, `speckit-tasks`, `speckit-plan`,
  `speckit-implement`, `speckit-bug-fix`, `speckit-bug-test` (plus `setup-walkthrough`, already on #265's list).
  With them go `.specify/templates/checklist-template.md`, `plan-template.md` and `tasks-template.md` (fixed here
  anyway, as the issue asks), their `before_*`/`after_*` hooks in `.specify/extensions.yml` and the matching
  `git-config.yml` events (`after_tasks`, `after_checklist`, `after_analyze`, `after_taskstoissues`). Still called:
  `speckit-specify`, `speckit-clarify`, `speckit-bug-assess`, `speckit-git-feature`, `speckit-git-commit`,
  `speckit-constitution`.
- **#266 (C3)**: `tests/unit/ci/changed-paths.test.ts` uses the old skill paths as fixture strings (lines 31–33,
  93–98, 194–204). They are hypothetical paths the classifier treats like any other `.claude/skills/**/*.md`, so
  the test stays true; editing a `.ts` file under `tests/` would move this PR from the docs tier to the full gate.
  #266 edits that file anyway. The rest of `CLAUDE.md` trimming is #266's.
- Old records in `specs/`, `.specify/chores/`, `.specify/bugs/` stay untouched (decision 6).
- The auto-memory files outside the repository that name the old skills are Don's/the orchestrator's to update.

**Judgment calls made here (no decision needed):**

- **Name `/change`.** `/ship`, `/run`, `/loop`, `/schedule`, `/code-review`, `/simplify`, `/steward`, `/init` are
  taken or confusing. The constitution amendment does not name the skill, so a rename later touches only `CLAUDE.md`
  and the skill directory.
- **A visible change is a feature.** The constitution says "A feature or visible change also gets a spec". The
  small size therefore covers work with no user-visible change (today's chores); any visible change, however small,
  runs as a feature, which is now lighter than today's `/tweak` (no tasks phase; clarify ends with no pause when it
  finds no material ambiguity). A bug fix restores intended behaviour and keeps its assessment as its plan, as
  `/squash` does today. This keeps the spec rule and the three branch/record shapes in the constitution as written;
  only the skill names need amending.
- **One plan format for every size**, held in the frame: the chore-style plan with `### W<n>` work items. The
  feature plan phase does not use `speckit-plan` (its research, data-model, contracts and quickstart files are what
  the issue stops committing); decisions and rejected alternatives go inline in `plan.md`. Implement chunks on the
  `### W<n>` headings, so `speckit-tasks` and `speckit-implement` are not called.
- **Bug: fix and review replace `speckit-bug-fix` and `speckit-bug-test`.** The assess phase keeps
  `speckit-bug-assess` (verdict, severity, URL trust policy); its `assessment.md` is the bug's one committed file.
- **Commit events**: feature `after_specify`, `after_clarify`, `after_plan`, `after_implement`; small
  `after_chore_plan`, `after_chore_implement`; bug `after_bug_assess`, `after_bug_fix`. Review commits nothing.
  `after_chore_review` and `after_bug_test` are removed from `git-config.yml`.

## Principles touched

- **I. Tests and the release gate.** Test-first does not apply to docs or skill wording (A2), so every item but W5's
  config edit is `no behaviour`. The pipeline keeps test-first, the test-placement rule, coverage-preserving test
  moves and "never proceed red" word for word in the frame. The gate is the tier `changed-paths.ts` reports (docs
  here). No check is weakened: the checklist, analyze and converge phases are removed by decision 7, and their
  guarantees move to the review (spec and plan coverage, constitution compliance, test layers, scope) and to Don's
  PR review.
- **II. Human review.** Every PR still opens from `drc-agents` with auto-merge waiting on Don's approval; the frame
  keeps `open-pr.md` intact.
- **III. First-party before custom.** The pipeline keeps the rule (and the Astro Docs MCP for Astro choices).
  This chore uses the Spec Kit and Claude Code skill mechanisms as they are; no custom scripting.
- **VI. Privacy and secrets.** The "never print or commit `.env*` or secrets" rule is kept in the frame.
- **Workflow.** Amended (PATCH) only where it names the four skills. Branch and record names stay as written: a
  numbered feature branch with `specs/`, `chore/<slug>` with `.specify/chores/<slug>/`, `bugfix/<slug>` with
  `.specify/bugs/`. Scope rule and "a plan names any principle it touches" are kept in the frame.
- **Governance.** The amendment goes through `speckit-constitution` (W1) and is reviewed in this PR.

## Must not be lost (W2 and W3 carry each; the review checks each)

Size switch with one-way promotion (small → feature; never demote; a feature is never shortened); issue ingest
(`gh issue view <n> --json number,title,body,labels`; thin body → ask; `Closes #n`, or `Part of #n` with the phase
name for one phase of a multi-phase issue; ad-hoc → no issue); non-GitHub URL passed verbatim to assess; the
decision gate (after ingest and after plan; comment "Decisions recorded by …"; never edit the issue body; no
manufactured questions); clarify protocol (generate questions without editing; AskUserQuestion batches of 4,
recommended option first with "(Recommended)", step instructions inside the question text; SendMessage to the same
agent to encode); the bug verdict gate (`invalid` stops and deletes nothing; ambiguous with `[NEEDS CLARIFICATION]`
→ ask with proceed-anyway/abort) and failure loop with re-assess (max 2 rounds); the review severity rule
(CRITICAL/HIGH → fix round, max 2 rounds; LOW → PR body); test-first and test placement; coverage-preserving test
moves (destination before source removal); "a change to the gate proves itself with the gate after the change";
the gate tiers and "full gate needs Don's go-ahead"; long-running suites (foreground, time limit, under the guard,
never background-and-poll, pass/fail and failing names only, a timeout is red); `[PREVIEW-CHECK]`; the PR account
switch and auto-merge after the final push; watching checks by run id (`gh pr checks --watch` can exit before
`verify` registers); fix subagents fix the cause, never the check; scope rule; secrets rule; Local toolchain rule;
first-party rule; slug rules (2–4 kebab words, unique, phase in slug); a CI-measurement chore reads wall time from
`gh run view <id> --json jobs`; post-merge cleanup per `CLAUDE.md`.

## Work items

Each item runs in one fresh subagent that reads this plan and does only that item. Every item: run from the
worktree root (the current directory), compare against `origin/main`, follow `CLAUDE.md` Local toolchain, commit
with the `speckit-git-commit` skill, event `after_chore_implement`, and tick the item's checkbox here.

### W1: Amend the constitution Workflow section (PATCH 6.0.1)

- [x] Done

**Files:** `.specify/memory/constitution.md` only.

Invoke the `speckit-constitution` skill with this input and keep the amendment to it: "PATCH 6.0.0 → 6.0.1 (#264).
Workflow bullet 1 names the four pipeline skills `/deliver`, `/tweak`, `/squash` and `/chore`, which this change
replaces with one pipeline skill that takes a size. Replace the first sentence of that bullet with: 'Work runs
through the one pipeline skill in `.claude/skills/`, sized as a feature, a small change with no visible effect, or
a bug.' Keep the rest of the bullet word for word, including 'A feature or visible change also gets a spec.' (a
visible change runs as a feature). Change nothing else in the body." Then: set Version to 6.0.1 and Last Amended to
the current date; replace the Sync Impact Report comment with a short one for 6.0.1 (version change, PATCH rationale:
names only, no rule changes; modified: Workflow bullet 1; follow-ups: none from 6.0.1, and the 6.0.0 report's
"tasks-template layer field in phase C1" is done in #264). Do not edit templates or other files the skill offers to
propagate to (W4 and W5 own them). If the skill's own `after_constitution` hook commits, that commit suffices;
otherwise commit with event `after_chore_implement`.

**Test:** no behaviour: n/a (governance wording; `.specify/` is skip-safe and no test reads the Workflow section).

### W2: Write the frame file and delete `_shared/`

- [x] Done

**Files:** new `.claude/skills/change/frame.md`; delete `.claude/skills/_shared/` (all three files).

**Budget:** ≤ 140 lines, lines wrapped at about 110 characters (the repository's Markdown style). No tables wider
than needed. Must not contain the words the docs-content-structure test forbids (`TextBlock`, `Offering`,
`Offerings`).

**Structure** (H1 then these H2 sections, in order):

1. `# Pipeline frame` — 3 lines: read by the `/change` orchestrator and, by reference, by every phase subagent;
   rules here are mandatory; pass them by reference ("read `.claude/skills/change/frame.md`, section X"), never
   paraphrase them into a prompt. A change to shared wording edits this file, not a copy in `SKILL.md`.
2. `## Subagent prompt` — the common prompt frame, as a quoted block the orchestrator fills in. Carry over the
   union of the four old frames (deliver:81–93, tweak:125–138, squash:92–101, chore:175–186) without the hard-coded
   path: "You are running the <phase> phase of the /change pipeline, size <size>, in the current working directory
   (a git worktree or the main checkout; never `cd` elsewhere), on branch `<branch>`, record directory
   `<record dir>`. Read `.specify/memory/constitution.md` and `CLAUDE.md` first; the constitution overrides
   templates and your own judgement. Read the sections of this frame the orchestrator names. If a skill is named,
   invoke it with the Skill tool and follow it, non-interactively; skip any `before_*` commit hook. You cannot ask
   the user anything: resolve judgment calls yourself and note them, or write `[NEEDS DECISION]` where your phase
   allows one. Commit with the `speckit-git-commit` skill, event `<event>`, when you finish (none for review).
   Compare against `origin/main`; the local `main` may be stale. Follow `CLAUDE.md` Local toolchain for every
   `pnpm`, `astro`, `playwright` or `wrangler` call. Never print secrets. Your final message must be only a 3–6
   sentence summary plus the items your phase returns."
3. `## Rules for every phase` — bullets, each one or two lines: constitution binds; **test-first** (Principle I:
   code and behaviour-changing config get a test written first and seen to fail; docs and skill wording state
   `no behaviour: n/a (<reason>)`; a bug starts from a failing reproduction); **test placement** (one primary layer,
   the cheapest that can observe the behaviour, "Where a test goes" in `docs/testing.md`; reason for any second
   layer); **coverage-preserving moves** (every removed assertion mapped in the plan to where it now lives; add the
   destination before removing the source and run both files); **first-party before custom** (Principle III; the
   Astro Docs MCP for Astro choices; the tool's own docs otherwise); **scope** (do the change, nothing else;
   follow-ups go to the PR body); **no visible change in a small change** (stop and say so; that is promotion);
   **secrets** (never print or commit `.env*` or secrets); **commits** (each phase commits its own files through
   `speckit-git-commit` with its event; Conventional Commit message from the diff; the committed records are only
   `spec.md` and `plan.md` for a feature, `plan.md` for small, `assessment.md` for a bug; never commit
   `checklists/`, `research.md`, `tasks.md` or report files; delete any a skill creates before committing);
   **long-running suites** (carry deliver:199–208 and the chore Verify wording: foreground, explicit time limit,
   under `scripts/run-guarded.sh`; never background and poll; keep pass/fail and failing names only; a run that
   hits the limit is red, no retry loop).
4. `## Plan format` — what a plan contains, for every size (carry chore:191's list): **Goal** (one paragraph, issue
   link); **Acceptance** (measurable or mechanical, with the before-measurement); **Scope** (in, out, follow-ups);
   **Principles touched** (each and how it complies); **Work items** as `### W<n>: title` headings with a `- [ ]`
   line, each with files, its test (existing / new-first / unit over config / `no behaviour: n/a (<reason>)`), the
   one primary layer for a new or moved test, and the coverage mapping for test moves or removals; items a subagent
   cannot verify locally carry `[PREVIEW-CHECK]`; **Risks**. Feature extras (from deliver:99 and tweak:144): for
   each capability name the Astro / Cloudflare / EmDash first-party option or why it falls short; state the
   expected monthly cost of anything new (Principle VIII); record decisions and rejected alternatives inline (what
   research.md held); the work items cover every functional requirement in the spec, and the plan says which item
   covers which. `[NEEDS DECISION]` marks a genuine fork for the user (options, recommended first); not for calls the
   plan can make. Keep work items to about 3–6.
5. `## Inner loop and gate` — carry `_shared/verify-gate.md` lines 7–27 nearly verbatim (verify:quick is the inner
   loop, never the gate; commit everything, `git fetch origin`, `node scripts/ci/changed-paths.ts --base
   origin/main`, run only that tier: skip-safe `pnpm run lint:secrets`, docs `pnpm run lint:secrets && pnpm run
   test:unit`, full `pnpm run verify`; only the full tier needs Don's go-ahead; CI recomputes the tier and is the
   gate; implement and fix subagents run targeted files then `verify:quick` under the guard; whole-suite runs stay
   with the orchestrator). Add: a change to the gate proves itself with the gate as it is after the change.
6. `## Preview checks` — carry `_shared/preview-check.md` lines 7–12; the artifact that holds the marker is the work
   item in `plan.md` (left unticked).
7. `## Open the PR` — carry `_shared/open-pr.md` lines 6–20 verbatim in substance (push as `drcdev`; switch to
   `drc-agents`, and if that fails stop and ask Don with AskUserQuestion with the instruction in the question text;
   `gh pr create`; switch back to `drcdev` whatever happened; check `author.login`; `gh pr merge --auto --merge` as
   `drcdev` after the final push only; if blocked, hand Don the command). Then **watching**: find the run with
   `gh run list --branch <branch> --limit 1 --json databaseId` and watch it (`gh run watch <id>` under
   `perl -e 'alarm 1200; exec @ARGV'`), because `gh pr checks --watch` can exit before `verify` registers. Red → a
   fix subagent fixes the cause (never the check), commits, pushes; watch again. Record the preview URL.
8. `## PR body` — the sections, each filled from subagent summaries (the orchestrator never opens the records):
   summary and `Closes #n` / `Part of #n`; for a feature, the requirements covered (specify and plan summaries); for
   small, the goal, acceptance and before/after measurement (plan and review summaries); for a bug, symptom, root
   cause, verdict and severity (assess summary); **Work done** per work item with tests and layers (implement
   summaries; what tasks.md and fix.md recorded); **Decisions** (gate answers, clarify answers, plan judgment
   calls; what research.md and the checklists recorded); **Review** (finding counts, the LOW findings, the
   bug's reproduction result; what report.md and test.md recorded); **Gate** (tier and result; CI wall time when
   acceptance is a CI measurement, from `gh run view <id> --json jobs`, earliest job `startedAt` to the `verify`
   job's `completedAt`); **Preview checks** under their own heading; **Follow-ups**; whether auto-merge is armed.

**Test:** no behaviour: n/a (skill wording). Run `tests/unit/site/docs-content-structure.test.ts` under the guard
before committing (`bash scripts/run-guarded.sh 300 pnpm exec vitest run tests/unit/site/docs-content-structure.test.ts`).

### W3: Write the `/change` skill and delete the four old skills

- [x] Done

**Files:** new `.claude/skills/change/SKILL.md`; delete `.claude/skills/deliver/`, `tweak/`, `squash/`, `chore/`.
Read `.claude/skills/change/frame.md` (written by W2) first and refer to its sections by name; restate none of it.

**Budget:** ≤ 240 lines (and W2 + W3 together ≤ 380). Same wrapping and forbidden-word rules as W2.

**Frontmatter:** `name: change`; `description:` one sentence of what it does (the one pipeline for every change,
sized small, feature or bug; each phase in a fresh subagent) and one of when it pauses, listing them honestly
(clarify questions for a feature, unticked decisions, an ambiguous bug, Don's go-ahead before a full local gate, a
failed account switch); not for content (Don edits content in the admin); `argument-hint: "<small|feature|bug>
then a description or a GitHub issue reference (#42, 42 or URL)"`; `user-invocable: true`;
`disable-model-invocation: false`.

**Sections, in order:**

1. `# /change — one pipeline with a size switch` — orchestrator role (deliver:11–14 merged with chore:11–15): run
   each phase in a fresh subagent, hold only thin summaries, never load the records; read `frame.md` before
   starting; one short status line per phase.
2. `## Input` — `$ARGUMENTS` = optional size word, then description or issue reference; empty → ask. Issue ingest
   (`gh issue view <n> --json number,title,body,labels`; thin body → ask for the missing intent; record the number;
   `Closes #n`, or `Part of #n` with the phase name when this run delivers one phase of a multi-phase issue). For a
   bug, a non-GitHub URL is passed verbatim to assess, never fetched by the orchestrator (squash:23–25).
3. `## Size switch` — the rules, as a short list: **bug** when there is a failing reproduction or a defect against
   intended behaviour; **feature** when anything a visitor sees or does changes, however small (the constitution
   gives every visible change a spec); **small** otherwise (tests, CI, tooling, dependencies, docs, skills,
   refactors), with acceptance criteria statable up front. No size given → infer it from labels and text; between
   small and feature choose feature. Then a compact table, one row per size: phases; branch (`chore/<slug>`;
   numbered `NNN-<short>` from `speckit-git-feature`; `bugfix/<slug>`); record directory and the only committed
   files (`.specify/chores/<slug>/plan.md`; `specs/<feature>/spec.md` + `plan.md`;
   `.specify/bugs/<slug>/assessment.md`); commit events (small `after_chore_plan`, `after_chore_implement`; feature
   `after_specify`, `after_clarify`, `after_plan`, `after_implement`; bug `after_bug_assess`, `after_bug_fix`);
   typical subagents (small 3, feature about 6, bug 3, plus 2 per fix round). Then **promotion is one-way**
   (tweak:64–72, chore:56–63): if a small change turns out to change what a visitor sees, or a bug turns out to need
   new behaviour, stop and tell the user to re-run as a feature; the branch and plan stay on disk as input. Never
   demote; a feature is never shortened partway.
4. `## When the pipeline pauses` — the honest list, replacing every "the only pause is": the clarify questions
   (feature); the decision gate; the ambiguous-bug gate; Don's go-ahead before a full local gate (frame, Inner loop
   and gate); a failed `drc-agents` switch (frame, Open the PR); an empty input or a thin issue. Otherwise never ask
   "shall I proceed?". Stop early only on a red gate, a promotion, an `invalid` verdict, an exhausted fix loop or a
   phase failure, and report exactly where things stand.
5. `## Preflight and branch` — worktree-aware: (1) `git status` clean, else stop and list what is uncommitted;
   (2) `git remote get-url origin` is GitHub; (3) `git fetch origin`; HEAD must equal `origin/main` (on `main`,
   `git merge --ff-only origin/main` first) — this accepts `main` and a fresh worktree branch such as Orca's
   `drcdev/<name>`; or the current branch is this run's own branch (resume from the first phase whose commit is
   missing); else stop and report. Slug (chore:129–141, squash:71–85): 2–4 kebab words, phase in the slug for one
   phase of an issue, unique against `.specify/chores/` or `.specify/bugs/` with `-2`, `-3`; pass `slug=` to every
   subagent. Branch: small and bug → on `main` `git checkout -b <branch>`, on a worktree start branch
   `git branch -m <branch>`. Feature → the specify phase's `before_specify` hook (`speckit-git-feature`) creates the
   branch; pass `--number` one above the highest in `specs/` and `git branch -a` so parallel worktrees do not clash;
   afterwards delete a worktree start branch with `git branch -d <start>` (never `main`). Parallel work runs in
   separate worktrees.
6. `## Decision gate` — carry chore:143–168, tightened: after ingest, read ticked `- [x]` options in decision
   sections of the issue body and earlier records in comments starting "Decisions recorded by" (any pipeline
   name); ask what is unticked (AskUserQuestion, batches of 4, issue's options, recommended first with
   "(Recommended)", step instructions inside the question text); post one comment
   "Decisions recorded by /change <date>"; never edit the issue body; pass all decisions to the plan (or
   specify) subagent. After plan: `[NEEDS DECISION]` items in `plan.md` are asked the same way and sent back to the
   same plan subagent (SendMessage) to encode, remove the markers and re-commit. Nothing unticked → no pause.
7. `## Phases` — a table: phase, sizes, model, skill, what the subagent does and returns (keep each cell short;
   detail lives in the frame):
   - **specify** (feature, opus, `speckit-specify`): description and gate decisions as args; the hook creates the
     branch; run the skill's quality check but commit only `spec.md` (no `checklists/requirements.md`); state the
     accessibility expectation; return branch, spec directory, requirement count.
   - **clarify** (feature, opus, `speckit-clarify`): protocol below.
   - **plan** (small and feature, opus, no skill): write `plan.md` per frame "Plan format"; explore the codebase
     itself (no separate explore phase); return work-item count, `[NEEDS DECISION]` items verbatim, the goal and
     acceptance with the before-measurement (small), decisions made.
   - **assess** (bug, opus, `speckit-bug-assess`, automated mode): report, URL, `slug=`; name the reproducing
     test's layer; the assessment's remediation lists the fix as `### W1` style steps if more than one; return
     verdict, severity, root cause in one sentence, `[NEEDS CLARIFICATION]` items verbatim.
   - **implement** (all sizes, sonnet, no skill): below. Event `after_implement`, `after_chore_implement` or
     `after_bug_fix`.
   - **review** (all sizes, opus, no skill): below.
   Then H3 subsections:
   - `### Clarify (feature)` — deliver:107–130 condensed: fresh subagent generates the prioritized questions with
     options and a recommended one, without editing the spec; ask with AskUserQuestion (batches of 4, recommended
     first, instructions inside the question text); SendMessage the answers to the same agent to encode and commit
     `after_clarify`. A second round only when the answers opened a new material ambiguity; at most 2 rounds. "No
     material ambiguities" ends the phase with no pause. An answer that changes the size takes the promotion path.
   - `### Verdict gate (bug)` — squash:110–123: `invalid` stops, deletes nothing; `valid` proceeds; "likely valid,
     needs reproduction" with `[NEEDS CLARIFICATION]` asks each as a question plus proceed-anyway / abort, sends the
     answers to the assess agent to update and re-commit.
   - `### Implement` — get the items with `grep -E '^### W[0-9]+' <plan>` (bug: the assessment's remediation is one
     item unless it lists steps). One sonnet subagent takes the work items in order, committing after each; when a
     plan has more than 4 items, split them across two subagents. A subagent that stops with items left or reports a
     large context is replaced by a fresh one for the remaining items. Prompt: the frame's Subagent prompt plus
     "read frame sections Rules for every phase, Inner loop and gate, Preview checks; do only items N–M; work
     test-first (a bug: add the failing reproduction at the assessment's layer, see it fail, then fix minimally);
     tick each item; if the plan is wrong, stop and say so". Return: files changed, tests run with results and
     layers, preview checks, anything the plan got wrong. Red suite it cannot fix or a wrong plan → stop and report
     (bug: enter the fix loop). Subagents run targeted tests and `verify:quick` under the guard only; whole-suite
     runs stay with the orchestrator, so implement fits the memory guard.
   - `### Review` — fresh opus subagent, read-only (edits nothing, commits nothing, writes no report file; the first
     review of a run is often blocked from writing anyway): read the plan (and `spec.md` or `assessment.md`), then
     `git diff origin/main...HEAD`; check every work item done as planned and nothing beyond it; for a feature,
     every functional requirement covered and tested (what analyze and converge checked); tests present, at the
     layer named, and green per the implement summaries; coverage mappings true; no check weakened; constitution
     compliance; only the allowed records committed; `docs/testing.md` updated when test layers moved; for a bug,
     run the reproduction and the changed modules' tests under the guard (what bug-test did); for a measured small
     change, re-run the before-measurement. Return as text (≤ 40 lines): findings CRITICAL / HIGH / LOW with file
     and line, the before/after pair, follow-ups, preview checks.
   - `### Fix rounds (max 2)` — CRITICAL (constitution violation, false coverage mapping, weakened check, scope
     beyond the plan) or HIGH (item not done as planned, missing test) → a fresh sonnet implement subagent gets the
     findings verbatim, then a fresh review. Bug: a still-failing reproduction, or a fix subagent that reports the
     assessment wrong, first gets a fresh opus re-assess that updates `assessment.md` in place with the evidence
     inline and the re-assessment date (event `after_bug_assess`). After 2 rounds with findings open, stop and
     report (bug: verdict history, what each fix tried, what still reproduces). Never a third round. LOW only →
     continue; LOW findings go in the PR body.
8. `## Gate` — the orchestrator runs the tier per frame "Inner loop and gate" (full tier: ask Don first, then
   `pnpm run verify` in the foreground under the guard, time limit 600 s). Red → fix subagent (fix the cause, never
   the check), run again; unresolved → stop (bug: fix loop). Never proceed red.
9. `## Finish` — (1) gate green; (2) link the issue (`Closes` / `Part of`; plainly matching open issue via
   `gh issue list`; ad-hoc → none); (3) PR body per frame "PR body"; (4) push, open the PR, arm auto-merge and
   watch per frame "Open the PR"; (5) final report: what changed, size, test counts, PR link, preview URL,
   auto-merge state, preview checks for Don, follow-ups and risks; (6) after the merge, clean up per `CLAUDE.md`
   Merging.

**Must also be absent:** any hard-coded repository path; `<pm>` or package-manager detection; a bootstrap or
"missing verify script" case; Fly.io; "Pauses only" or "the only pause"; "tests are mandatory, not optional" or any
sentence overriding the tasks template; the Astro Docs MCP outside the first-party rule in the frame.

**Test:** no behaviour: n/a (skill wording). Run `tests/unit/site/docs-content-structure.test.ts` under the guard
before committing, and Acceptance criteria 1–3 by hand.

### W4: Tasks template says tests are required

- [x] Done

**Files:** `.specify/templates/tasks-template.md` only.

Line 12 becomes: "**Tests**: Tests are required (constitution Principle I). Each story gets the test tasks its
behaviour needs, written before the implementation they cover and seen to fail first. Each test task names its one
primary layer, the cheapest layer that can observe the behaviour (\"Where a test goes\" in `docs/testing.md`), and
the reason for any second layer." Lines 83, 109, 131: `### Tests for User Story N (required, written first) ⚠️`.
Line 157: drop "(if requested)". Line 182: "Tests MUST be written and FAIL before implementation". Line 202: drop
"(if tests requested)". Change the example test-task lines (87–88, 111–112, 133–134) to show the layer field, e.g.
`- [ ] T010 [P] [US1] [layer: unit] Test for [behaviour] in tests/unit/[name].test.ts`, and add one line to the
Format section explaining `[layer: …]`. Nothing else.

**Test:** no behaviour: n/a (template wording; `.specify/` is skip-safe). Check Acceptance criterion 3 on the file.

### W5: Update the direct references

- [x] Done

**Files:** `CLAUDE.md`, `docs/testing.md`, `.specify/extensions/git/git-config.yml`, `docs/complexity-review.md`.

- `CLAUDE.md`, Merging, the "Arm auto-merge" bullet: `.claude/skills/_shared/open-pr.md` →
  `.claude/skills/change/frame.md`, "Open the PR".
- `CLAUDE.md`, "Orchestration skills" (lines 58–70): rewrite in at most 8 lines: `/change` in
  `.claude/skills/change/` is the one pipeline, sized small (no visible change; plans into `.specify/chores/<slug>/`
  on `chore/<slug>`), feature (spec and plan in `specs/<NNN-slug>/` on a numbered branch) or bug (assessment in
  `.specify/bugs/<slug>/` on `bugfix/<slug>`); phases per size in one sentence; it began as a merge of four ported
  and local pipelines (keep the `.reference/cadence` and `.reference/flux` notes); shared wording lives in
  `frame.md`, which the skill and its subagents read; no content pipeline (keep that sentence).
- `CLAUDE.md`, "Spec Kit extensions" (lines 86–93): the git extension creates the numbered feature branch for a
  feature and auto-commits per phase; the pipeline commits through `speckit-git-commit` with `after_specify`,
  `after_clarify`, `after_plan`, `after_implement` (feature), `after_chore_plan`, `after_chore_implement` (small)
  and `after_bug_assess`, `after_bug_fix` (bug); the bug and chore events are enabled **by hand** in
  `git-config.yml`; do not remove them as unused, and re-add them if the git extension is reinstalled.
- `docs/testing.md` line 6: "The pipeline skill's frame file, `.claude/skills/change/frame.md`, holds the gate
  rules; they are not repeated here."
- `.specify/extensions/git/git-config.yml`: comments at 80–82 and 92–93 name the pipeline as `/change` (bug size,
  small size); delete the `after_bug_test` and `after_chore_review` keys with their message lines. Leave every other
  key (C2 prunes the rest). Keep the file valid YAML.
- `docs/complexity-review.md`, C1 row, third column: append "Done in #264: one `/change` skill and a frame file,
  <N> lines in place of 961; a feature runs about 6 subagents and commits `spec.md` and `plan.md`; a small change or
  bug commits one file." with N the measured `wc -l` total.

**Test:** existing: `tests/unit/ci/changed-paths.test.ts` and `tests/unit/site/docs-content-structure.test.ts` run
before and after under the guard and stay green (no `.ts` file is edited). For the YAML: `node -e` parse with the
repository's `yaml` dependency if present, else `ruby -ryaml -e 'YAML.load_file(ARGV[0])'`; it must parse. Then run
Acceptance criteria 4 and 6 (the docs tier, `bash scripts/run-guarded.sh 600 pnpm run lint:secrets` and
`bash scripts/run-guarded.sh 600 pnpm run test:unit`).

## Risks

- **Less checking before implement.** Checklist, analyze and converge go (decision 7). The review now carries their
  checks (requirement coverage, constitution compliance, unbuilt work), and Don's PR review is the backstop. Watch
  the first two features for gaps the review missed.
- **Skill instructions fight the frame.** `speckit-specify` writes `checklists/requirements.md`, and
  `speckit-bug-assess` assumes a fix and test phase follow. The frame's commit rule (only the allowed records;
  delete the rest before committing) and the review's "only allowed records committed" check catch drift. C2 may
  later trim those skills.
- **Line budget squeezes out a rule.** 961 → ≤ 380 risks dropping something. "Must not be lost" is the checklist
  the review walks; budget overruns of a few lines are acceptable over losing a rule.
- **Tasks template fixed then deleted.** If #265 removes `speckit-tasks`, the W4 fix goes with it; it is still
  right while the file exists, and the issue asks for it.
- **Worktree branch handling.** Renaming a worktree start branch or deleting it after `speckit-git-feature` is new.
  The preflight only acts on a clean branch at `origin/main`, never on `main` itself, so the worst case is a
  leftover empty branch.
- **This run uses the old `/chore` to replace itself.** The old skill files are deleted in W3 while the orchestrator
  is mid-run; it has already loaded `/chore` and `_shared` wording into its context. W3 runs after W2, so
  `_shared/` is gone before the review; the orchestrator's verify and PR steps must follow the copies it already
  holds (or `frame.md`, which carries the same wording).
- **Stale fixture strings.** `changed-paths.test.ts` keeps the old skill paths until #266; they are hypothetical
  inputs, so the test's meaning does not change.

## Amendment after review (Don, 8 December 2026)

Don reviewed the skill and decided the following. These decisions supersede this plan's choice of a custom plan
and a plain implement subagent for features and bugs.

1. When the pipeline uses Spec Kit, it uses Spec Kit's minimum steps. A feature runs `speckit-specify`,
   `speckit-clarify`, `speckit-plan`, `speckit-tasks` and `speckit-implement`, then the shared review and the
   gate. Checklist, analyze and converge stay out.
2. A feature commits three records: `spec.md`, `plan.md` and `tasks.md`. What matters from `research.md`,
   `data-model.md`, `quickstart.md`, `contracts/` and `checklists/` is folded into `plan.md` or returned for the
   PR body, and those files are deleted before the phase commit, because `speckit-git-commit` stages everything.
3. A bug runs the bug extension's three steps: `speckit-bug-assess`, `speckit-bug-fix` and `speckit-bug-test`,
   then the shared review and the gate. Only `assessment.md` is committed; what `fix.md` and `test.md` record
   goes in the PR body, and those files are never committed.
4. The small size does not use Spec Kit and stays as planned: a custom `plan.md` with `### W<n>` items, a plain
   implement subagent and the review.
5. A small visible tweak runs as the small size: a plan, implement, review and the gate, with no spec. The skill
   bounds it (existing components, styles or copy only; no new route, page, template or island; no content-model,
   dependency, CI, deployment, design-token or constitution change; no new script and no contact-form or API
   change; five or fewer acceptance criteria). Anything beyond the bound is a feature. Constitution Workflow
   bullet 1 is amended to match (6.1.0).
6. The pipeline optimises for the context size of each agent and the orchestrator, not for the number of
   subagents. Implement runs one fresh subagent per work item or task phase, a small plan may be preceded by a
   read-only explore subagent with a capped list, and the orchestrator keeps only capped phase summaries.
7. The `speckit-*` skills are not edited in place, because a Spec Kit update overwrites them. The edit to
   `speckit-tasks` is reverted; the pipeline's tasks prompt carries the project rule, and the tasks template
   moved to `.specify/templates/overrides/tasks-template.md`, which Spec Kit resolves first.
8. Tests are required only where constitution Principle I applies: code and behaviour-changing configuration.
   A task or work item that changes only docs or skill wording has none.
