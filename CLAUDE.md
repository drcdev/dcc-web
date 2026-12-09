# CLAUDE.md

Working notes for agents in this repository. The constitution at
`.specify/memory/constitution.md` governs what gets built and how it is reviewed; this file
records the local conventions that are not written down anywhere else. When the two conflict,
the constitution wins.
Constitution 6.1.0 governs a site whose content lives in EmDash. The move of content into the CMS is done,
and the writing guide and the pipeline skill describe it as it is now. How the site runs, route by
route and binding by binding, is in `docs/architecture.md`.

## Local toolchain

- **Node comes from nvm.** `.nvmrc` pins the major and `package.json` `engines` enforces it.
  Before any `pnpm`, `astro`, `playwright` or `wrangler` command, run `node -v`. If it is not
  the `.nvmrc` version, run `source ~/.nvm/nvm.sh && nvm use` in the **same** Bash command as
  the toolchain call. The Bash tool does not keep shell state between calls, and a shell that
  inherited an older node keeps it. Never hard-code an nvm version path. The guard below does
  this itself.
- **Run heavy commands under the guard.** Every Vitest, Playwright, `astro build`, `pnpm test`,
  `verify` and `verify:quick` call runs as `bash scripts/run-guarded.sh <seconds> <cmd...>`. It
  uses nvm's node from `.nvmrc` and sets `ASTRO_PREVIEW_BACKGROUND=1`. It kills the command's process
  group and every group its descendants were seen in on the time limit, on their memory over
  `RUN_MEM_LIMIT_MB` (12000) or on swap growth over `RUN_SWAP_LIMIT_MB` (4000). Read the
  `RUN_EXIT=` line; a `RUN_KILLED=` line (exit 137 on a limit) means the run is red. `RUN_TRACE=1` prints a trace of each sample. Why: on 2026-12-02 a run bounded only
  by a time limit used 72 GB of memory and swap and crashed the Mac. macOS has no `timeout`
  binary; for other long commands that need only a time limit (a `gh` watch),
  `perl -e 'alarm N; exec @ARGV' <cmd...>` still works, but it kills only the top process.

## Merging

- **Open every PR from the `drc-agents` account.** The `main` ruleset requires an approving
  review on every PR, with code-owner review and CODEOWNERS `* @drcdev`. GitHub does not count
  an author's approval on their own PR, so Don (`drcdev`) can approve only a PR he did not
  author. Both accounts are in the local `gh` keyring. Run
  `gh auth switch --user drc-agents` immediately before `gh pr create`, and
  `gh auth switch --user drcdev` straight after (the setup check reads as Don). A PR opened
  under `drcdev` by mistake must be closed and reopened from `drc-agents`; do not work around
  the ruleset.
- **What branch protection enforces** (ruleset `main-protection`, committed as
  `setup/github-ruleset.json`): a PR is required, with one approving review from a code owner
  (Don); stale approvals are dismissed on push; the `verify` check is required; merge commits
  are the only merge method, and a Copilot PR not attributed to a person needs one extra
  approval; no force-push or deletion, and no bypass actors. A PR that falls behind `main` can merge without
  catching up, and only real conflicts need resolving. The CI run on the push to `main` catches
  breakage that only shows when two PRs are combined (#147).
- The repository allows **merge commits only**; squash and rebase merges are disabled. Any
  `--squash` or `--rebase` form of `gh pr merge` fails.
- **Arm auto-merge on every PR.** Run `gh pr merge --auto --merge` right after the final push
  (`.claude/skills/change/frame.md`, "Open the PR"). Branch protection holds the merge until Don approves
  and `verify` is green, then it lands on its own.
- Open `[PREVIEW-CHECK]` items are listed in the PR body under their own heading. Don checks
  them on the preview before approving, so they do not hold back auto-merge.
- **Clean up after the merge.** Once the PR has merged, switch to `main`, pull, and delete the
  local feature branch (`git branch -d <branch>`; the remote branch is removed by GitHub's
  delete-on-merge setting, or remove it with `git push origin --delete <branch>` if it
  lingers). Do not leave merged branches behind.

## Orchestration skills

`/change` in `.claude/skills/change/` is the one pipeline for every change. It is sized small (no
visible change, or a small visible tweak to existing components or copy; plans into `.specify/chores/<slug>/` on `chore/<slug>`), feature (spec, plan and tasks
in `specs/<NNN-slug>/` on a numbered branch, through Spec Kit's specify, clarify, plan, tasks and
implement) or bug (assessment in `.specify/bugs/<slug>/` on `bugfix/<slug>`, through the bug extension's
assess, fix and test), and each size runs only the phases it needs. It began as a merge of four ported and local
pipelines; the ported ones came from Don's `cadence` project (read-only clone at `.reference/cadence`,
gitignored like `.reference/flux` for the design theme). Wording shared by the skill and its subagents lives
once in `.claude/skills/change/frame.md`. There is no content pipeline: content is written and published in
the EmDash admin, not in a pipeline (see Content below).

## Content

Content lives in the EmDash admin: the production database is `dcc-web-content` and the media bucket is
`dcc-web-media`. Don writes and publishes there. Agents have no CMS account, never sign in to the admin,
never publish and never edit an entry. An agent drafts text in the conversation or a scratch file
for Don to put in. The constitution permits one Contributor machine account that drafts only (it
cannot publish or change a published entry), with the MCP endpoint off. None exists until #254 is
done. The author guide is `docs/writing.md`, the fields are in `docs/content-model.md`, and backups,
purges and the resources above are in `docs/operations.md`.

Previews are one Worker: every non-`main` branch is a Worker Preview of `dcc-web` behind Access, at
`<alias>-dcc-web.drc-dev.workers.dev`.

## Spec Kit extensions

The Spec Kit `git` extension creates the numbered feature branch for a feature and auto-commits after each
phase with conventional commit messages (`.specify/extensions/git/git-config.yml`). The pipeline commits through
`speckit-git-commit` with `after_specify`, `after_clarify`, `after_plan`, `after_tasks` and `after_implement`
(feature), `after_chore_plan` and `after_chore_implement` (small), and `after_bug_assess` and `after_bug_fix`
(bug; the bug test phase commits nothing). The bug and chore events are enabled **by hand** in that config file, because no extension declares them. Do not remove
them as unused, and re-add them if the git extension is ever reinstalled from its template. A reinstall also brings back the unused commands, hooks and
PowerShell and Python scripts that were deleted; delete them again.

The `speckit-*` skills are never edited in place, because a Spec Kit update overwrites them; the pipeline
adjusts their behaviour through the prompt it gives the phase subagent. The project's tasks template lives in
`.specify/templates/overrides/tasks-template.md`, which Spec Kit reads before its own template and an update
leaves alone.
