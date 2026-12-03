# Review report: memory-guard-script

Reviewed on 2026-12-03 against `origin/main` (`git diff origin/main...HEAD`, commits 2f0327b2 to eeba380d). I read the plan, the diff, `scripts/run-guarded.sh`, `tests/unit/scripts/run-guarded.test.ts` and the scratch `run.sh` it ports. Then I ran the new test file twice, ESLint on it, and small smoke runs of the guard.

The review subagent could not write this file, so the orchestrator committed its text unchanged.

## Summary

| Severity | Count |
| -------- | ----- |
| CRITICAL | 0 |
| HIGH | 1 |
| LOW | 9 |

## Scope

- W1, W2 and W3 are done as planned. `git diff --name-only origin/main...HEAD` lists exactly the criterion-9 files:
  - `scripts/run-guarded.sh` (mode `100755`)
  - the new test
  - `CLAUDE.md`
  - `_shared/verify-gate.md`
  - the five skills
  - `docs/testing.md`
  - the plan

  No `package.json`, `.github/`, `src/`, `worker/`, `tests/e2e/` or snapshot changed.
- W4 is outside the repository, reported done by the orchestrator, and not checked by this review.
- Nothing goes beyond the plan except the `ps` pass-through stub in the test (LOW 2).

## What holds

- **Each limit kills the whole group, grandchild included, and the test proves it.**
  - The stub `ps` holds back the first sample until the helper has written both PIDs, which it does atomically with `mv`. Every limit check runs after that sample, so no kill can come before the grandchild exists.
  - `expectAllGone` requires exactly two recorded PIDs, so a missing PID file fails the case rather than passing it.
  - The lines the test checks come from the guard, not from a stub: `awk` consumes the stub `sysctl`'s output.
  - The memory case uses the real `/bin/ps` with unchanged arguments.
  - Mutation check: a scratch copy of the guard that signals only the child, not the group, left the `sleep` grandchild alive after a 1 s timeout. The test would catch that bug.
- **Criterion 3 really tests the SIGKILL step.** The helper dies on TERM, and the grandchild that ignores TERM survives until the KILL after the 1 s grace.
- **Cleanup works when a case fails.** `afterEach` SIGKILLs any guard still running and every recorded PID. It also runs after a failed assertion or a Vitest timeout.
- **Script vs `run.sh`:** no regression found in the kill path. Improvements:
  - the repository root comes from the script's location, with no hard-coded worktree;
  - nvm is used only if present;
  - `ASTRO_PREVIEW_BACKGROUND` is defaulted, not forced;
  - POSIX `ps -A -o`;
  - a leader check before signalling a group, so the guard cannot signal its caller's group;
  - an INT/TERM/HUP trap;
  - a polled grace period, then SIGKILL, then `wait`;
  - an argument check: exit 2 on no arguments or on `1.5` (smoke-tested);
  - a `G` suffix or an unparseable swap value now reads as "no number". The old `printf "%d"` turned `1.50G` into 1.
- **Exit codes pass through correctly.** `wait "$pid"` returns the saved status even if bash has already reaped the child.
- **The swap parse is safe.** macOS `sysctl` prints `vm.swapusage` with a fixed `M` suffix (`%.2fM`). Values over 1024 M stay in M (for example `used = 7171.75M`) and parse correctly.
- **The wording is right.**
  - `git grep -nw perl -- CLAUDE.md .claude/skills docs` gives one hit, `CLAUDE.md:26`: the sentence that keeps the perl alarm for time-only commands such as a `gh` watch.
  - All 12 earlier prescriptions now name the guard. The usage is written once, in `CLAUDE.md`, and the skills only point to it.
  - Every changed sentence keeps its rules: "10 minutes", "foreground", "never background a run and poll for it", "a run that hits the limit is red" and "do not retry".
  - Nothing changes about who runs what, or about Don's go-ahead.
  - The "macOS has no `timeout`" clause removed from deliver is now in `CLAUDE.md`.
- **`docs/testing.md` needs no further update.** It describes the unit layer as `tests/unit/**` and does not list subfolders.
- **Lint and secrets are clean.** ESLint on the test file passed (`RUN_EXIT=0`). Neither new file has secret-like strings. The test's header comment and helper pattern follow `tests/unit/setup/cms-resources.test.ts`.

## Findings

### HIGH

1. **`scripts/run-guarded.sh:7-8, 93`: Playwright's browsers and `webServer` run outside the guarded group.** The memory ceiling does not see them, and the SIGKILL does not reach them.
   - **Cause:** `playwright-core@1.65.1` `launchProcess` (`lib/coreBundle.js:10331`) spawns with `detached: process.platform !== "win32"`. That makes each browser and the web server the leader of its own process group.
   - **Scenario:** in a guarded Playwright run, Chromium's memory grows. `ps … | awk '$1 == g'` sums only the guarded group (the Node runner), so `RUN_MEM_LIMIT_MB` never trips on browser memory.
   - **On a timeout:** the runner gets SIGTERM and normally shuts down what it launched. If it is hung, or does not finish within the 3 s grace, SIGKILL hits only the runner's group. The browsers and the `wrangler`/`astro preview` server are left running.
   - **What still protects the Mac:** the swap-growth limit is system-wide, so the 2026-12-02 failure is still caught.
   - **Why it is still HIGH:** the header's "so no child is left running" and `CLAUDE.md`'s "kills the whole process group" claim too much for Playwright. The problem came over unchanged from `run.sh` (not a regression), and the plan did not claim otherwise. But it is a guard that can fail to kill one of the named heavy-run types.
   - **Remedy:** track descendants by parent PID (sum and kill the whole tree, not just the group), in this PR or a follow-up. Soften the header line now either way. The unit tests cannot show this case, because the helper never starts its own group.

### LOW

1. **`tests/unit/scripts/run-guarded.test.ts:59-62, 195-211, 234-242`: the criterion 4 and 7 cases finish only 1.3 s under their 15 s timeout.**
   - The stub `ps` waits up to 100 × `sleep 0.05` for a PID file that `bash -c "exit 0"`, the `exit3` helper and the criterion-7 probe never write.
   - Measured: criterion 4 took 13,686 ms and criterion 7 took 13,682 ms. Each makes two guard runs, and each run stalled about 6.8 s, at load average 5.
   - On a slower or loaded CI runner those 100 `sleep` forks take longer and the case times out: a false red on a required check.
   - It also makes the file take about 32 s instead of the planned 15 s.
   - Fix before the PR if it is cheap: make the stub wait only when asked (for example `WAIT_FOR_PIDS=1`, set only by the plain and ignoreterm helper cases), or end the wait as soon as the guarded PID is gone.
2. **`tests/unit/scripts/run-guarded.test.ts:6-10` vs plan design decision 2.** The plan says the memory case uses the real `ps` and "Nothing is stubbed", but the test wraps `ps` in a pass-through stub. The change is sound: it is what stops a kill before the grandchild exists, and it passes arguments unchanged to `/bin/ps`. The plan text is now inaccurate.
3. **`scripts/run-guarded.sh:84-88`: the signal traps are set after the command starts.** A TERM, INT or HUP that arrives between `"$@" &` and `trap` kills the guard with no cleanup and leaves the group running. The window is tiny. Setting the traps before the launch, with a check for an empty `$pid`, would close it.
4. **`scripts/run-guarded.sh:92`: monitoring stops when the leader exits.** If the command exits but leaves members of its group running (a background server), the guard neither measures nor kills them. Same as `run.sh`.
5. **`scripts/run-guarded.sh:38-41, 97, 103`: the limit variables are not validated.**
   - `RUN_MEM_LIMIT_MB=abc` (smoke-tested) prints `integer expression expected` on every sample, and the memory limit is off. The same applies to `RUN_SWAP_LIMIT_MB`.
   - A non-numeric `RUN_INTERVAL_SECS` makes `sleep` fail at once, and the loop spins.
   - Only a caller's typo causes this. An exit-2 check like the one on `<seconds>` would make it fail closed.
6. **`scripts/run-guarded.sh:29-33`: a failed `nvm use` is silent.** If nvm is present but the `.nvmrc` version is not installed, the command runs on the inherited node with no note on stderr. Meanwhile `CLAUDE.md:19` says the guard "uses nvm's node from `.nvmrc`". Same as `run.sh`. One stderr line on failure would match the swap-off note.
7. **`CLAUDE.md:22`: "a `RUN_KILLED=` line (exit 137)" is too narrow.** The signal path prints `RUN_KILLED=SIGNAL TERM` with exit 143 (128 + n). The script header has it right.
8. **`scripts/run-guarded.sh:96`: the `RUN_TRACE=1` line drops the `procs=` count** that `run.sh` printed. This affects diagnostics only.
9. **Plan "Docs citations" and line wrapping.**
   - Two things the guard relies on, or that matter to it, are not cited: fractional `sleep` (`RUN_INTERVAL_SECS=0.2` and the 0.1 s grace poll; POSIX `sleep` takes integers, while macOS and GNU accept decimals), and Playwright's detached spawn (HIGH 1).
   - Lines at `.claude/skills/_shared/verify-gate.md:27` and `.claude/skills/deliver/SKILL.md:203` were not re-wrapped. No Markdown formatter runs, so this is cosmetic.

Not a finding, but a risk for the gate: only the CI run can show whether `set -m` gives the child its own group on ubuntu-latest, which has no terminal. If it does not, the leader check makes the guard signal only the child, and cases 1-4 and 6 fail visibly. They cannot pass without proving the kill (mutation check).

## Measurement

| | Before (plan) | After (this review) |
| --- | --- | --- |
| Where the guard lives | Only in one session's scratch folder (`run.sh`, 49 lines, hard-coded worktree path), no test | `scripts/run-guarded.sh`, committed `100755`, no checkout path |
| Perl-alarm prescriptions for heavy runs | 12 mentions in 8 files | 0. `git grep -nw perl -- CLAUDE.md .claude/skills docs` = 1 hit, `CLAUDE.md:26` (time-only commands) |
| Guard unit test | none | 8/8 passed, run twice: 31.89 s (`RUN_PEAK_MB=831`, `RUN_EXIT=0`) and 31.76 s (`RUN_PEAK_MB=802`, `RUN_EXIT=0`) |

## Follow-ups for the PR body

- Track descendants (the parent-PID tree) as well as the process group, so Playwright's detached browsers and web server count toward the memory ceiling and get killed (HIGH 1), unless this PR does it.
- Decide whether `verify:quick` and whole-project runs become the orchestrator's alone (plan Scope).
- Cap the Vitest build project's workers (plan Scope).
- Optional hardening: validate the `RUN_*` limits, set the traps before the launch, and print a stderr note when `nvm use` fails (LOW 3, 5, 6).
- Sibling worktrees keep using the perl alarm until they merge `origin/main`.
