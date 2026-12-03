# Chore plan: memory-guard-script

Branch: `chore/memory-guard-script`, from `main` at 0317329a (after #237 merged).
No GitHub issue: an ad-hoc chore from Don ("move the memory guard into the repository").

## Goal

On 2026-12-02 a subagent's background `pnpm run test:build`, bounded only by the
`perl -e 'alarm N; exec @ARGV'` time limit that `CLAUDE.md` and the pipeline skills prescribe,
used about 72 GB of memory and swap on Don's 32 GB Mac and crashed it. The perl alarm bounds
time only and kills only the wrapper, so child processes keep running. Since then every heavy run
has gone through a 49-line bash guard that lives only in one session's scratch folder, which a
reboot wipes. This chore commits that guard as `scripts/run-guarded.sh`, with a unit test that
proves each of its limits kills the whole process group, and points every place that prescribes
the perl alarm for a heavy run (Vitest, Playwright, `astro build`, `verify`, `verify:quick`) at
the guard instead. The usage is written once, in the `CLAUDE.md` Local toolchain section; the
shared pipeline wording and the skills refer to it. Who runs which suite does not change. No page,
test subject or snapshot changes.

## Acceptance

**Before-state** (explore phase, re-checked with `git grep -nw perl` on 0317329a):

- The guard exists only outside the repository
  (`/private/tmp/claude-501/…/scratchpad/run.sh`, 49 lines). It hard-codes this worktree's path.
  No test covers it.
- Live text that prescribes the perl alarm for a heavy run: 12 mentions in 8 files.
  1. `CLAUDE.md:17-18` (the definition, "Bound a long run with `perl -e 'alarm N; exec @ARGV'`").
  2. `.claude/skills/_shared/verify-gate.md:26` and 3. `:26-27` (targeted runs and
     `verify:quick` for implement and fix subagents).
  4. `.claude/skills/deliver/SKILL.md:203`, 5. `squash/SKILL.md:149`, 6. `tweak/SKILL.md:182`,
     7. `chore/SKILL.md:244` (the full `pnpm run verify` gate).
  8. `.claude/skills/chore/SKILL.md:190` (explore: "a local timed run under the perl alarm") and
     9. `:193` (review: "re-run the same measurement … under the perl alarm"). The explore phase
     missed these two; both time the gate, so they are heavy runs.
  10. `.claude/skills/content/SKILL.md:103` and 11. `:119` (`test:build:content`,
      `verify:quick`).
  12. `docs/testing.md:637` (the method for timing one local `pnpm run verify`).
- Not about heavy runs, left alone: the `gh pr checks --watch` "time limit" lines
  (deliver:235, squash:173, tweak:209, chore:272); history under `.specify/chores/`,
  `.specify/bugs/` and `specs/`. `git grep -w` is needed because "properly" contains "perl".

Criteria:

1. `scripts/run-guarded.sh` exists, is committed with mode `100755`, holds no path to a
   particular checkout, and `tests/unit/scripts/run-guarded.test.ts` passes on macOS and on CI's
   Linux.
2. Each limit is shown by a test to kill the **whole** process group: the guarded command starts a
   child that starts a grandchild, both record their PIDs, and after the guard returns neither
   PID is alive. One test per limit:
   - time (`<seconds>` argument) → `RUN_KILLED=TIMEOUT …`;
   - memory ceiling (`RUN_MEM_LIMIT_MB`) → `RUN_KILLED=MEMORY_LIMIT …`;
   - swap growth (`RUN_SWAP_LIMIT_MB`) → `RUN_KILLED=SWAP_GROWTH …`.
   Each prints, in this order, `RUN_KILLED=…`, `RUN_PEAK_MB=<n>` and `RUN_EXIT=137`, and the
   guard exits 137.
3. A grandchild that ignores SIGTERM is still gone after the guard returns (SIGKILL follows the
   grace period).
4. A command that passes prints no `RUN_KILLED=` line, prints `RUN_PEAK_MB=<n>` and `RUN_EXIT=0`,
   and the guard exits 0. A command that exits 3 gives `RUN_EXIT=3` and guard exit 3.
5. Sending SIGTERM to the guard itself kills the guarded group (the perl-alarm orphan case) and
   prints `RUN_KILLED=SIGNAL TERM` and `RUN_EXIT=143`.
6. When the swap probe gives no number (no `vm.swapusage`, as on Linux), the guard prints one
   line on stderr saying the swap guard is off, and the time and memory guards still work.
7. The guarded command sees `ASTRO_PREVIEW_BACKGROUND=1` unless the caller set it, and runs from
   the repository root.
8. `git grep -nw perl -- CLAUDE.md .claude/skills docs` lists only `CLAUDE.md` line(s) of the
   one sentence that keeps the perl alarm for long commands that are not test, build or verify
   runs. Every mention
   numbered 2–12 above names the guard instead (by reference to `CLAUDE.md`, Local toolchain).
9. `git diff --name-only origin/main` lists only `scripts/run-guarded.sh`,
   `tests/unit/scripts/run-guarded.test.ts`, `CLAUDE.md`, `.claude/skills/_shared/verify-gate.md`,
   the five skill files, `docs/testing.md` and `.specify/chores/memory-guard-script/**`.
   `package.json`, `.github/`, `src/`, `worker/`, `tests/e2e/` and snapshots are unchanged.

## Scope

**In:** W1–W4.

**Out (follow-ups for the PR body):**

- **Who runs whole suites.** The session that wrote the guard kept whole-suite runs
  (`pnpm test`, `test:build`, `verify`, `verify:quick`, a whole Playwright project) with the
  orchestrator and let subagents run named test files only. `_shared/verify-gate.md` still tells
  implement and fix subagents to run `pnpm run verify:quick`. Changing that is a change to the
  pipeline's rules, not a move of the script, and this chore can be written without it: the
  guard bounds each run whoever starts it, and its swap limit is system-wide, so two parallel
  guarded runs that together push the Mac into swap are both stopped. Follow-up: decide whether
  `verify:quick` and whole-project runs become the orchestrator's alone.
- **Background runs.** The crashing run was started in the background. The skills already say
  "never background a run and poll for it"; the guard does not change that rule.
- **The build memory itself.** The fixture builders' `node_modules` link (the cause of the
  9 GB builds) was fixed in slice 5; capping Vitest's build-project workers is a separate change.
- **A `package.json` alias** is not added (see design decision 4).
- **No shellcheck.** The repository lints TypeScript and Astro only; adding a shell linter is a
  tooling change of its own.

## Design decisions

1. **Bash, at `scripts/run-guarded.sh`.** The guard has to start before the right node is
   chosen, because it runs `nvm use` itself; a `.ts` script would need node 24 already on the
   PATH, the very thing a stale shell lacks. Bash also gives process groups (`set -m`) and group
   signals (`kill -- -<pgid>`) as documented built-ins. The repository already has two bash
   scripts in `scripts/` and a unit test that drives one with stubs on PATH
   (`tests/unit/setup/cms-resources.test.ts`), which is the pattern W2 follows. Node was
   considered: `child_process.spawn` with `detached: true` makes a process-group leader and
   `process.kill(-pid)` signals the group, so a Node port is possible, but it brings the node
   version problem back and is no easier to test, because the probes are external commands
   either way.
2. **Probes and how the test proves each limit without real memory pressure.**
   - Memory: the group's resident memory is the sum of `rss` from `ps -A -o pgid= -o rss=`
     (POSIX `-A` and `-o`, which macOS and Linux procps both accept, in place of the old
     BSD-style `-axo`). The test sets `RUN_MEM_LIMIT_MB=0`: any live process group holds more
     than 0 MB, so the limit trips on the first sample with the real `ps`. Nothing is stubbed.
   - Swap: `sysctl -n vm.swapusage`, parsed for the number after `used =`. The test puts a stub
     `sysctl` first on PATH that returns a growing `used` figure from a counter file, with
     `RUN_SWAP_LIMIT_MB=10`. Every other test uses a stub that returns a constant, so real swap
     movement on Don's Mac cannot fail a test.
   - Time: the `<seconds>` argument, `1` in the test.
   - Whole group: the guarded command is a small script that starts `sleep 60 &` (grandchild),
     writes its own PID and the grandchild's to a file, then waits. After the guard returns, the
     test polls `process.kill(pid, 0)` for up to two seconds and expects `ESRCH` for both.
   - Speed: two new knobs, `RUN_INTERVAL_SECS` (sample interval, default 2) and
     `RUN_GRACE_SECS` (time between SIGTERM and SIGKILL, default 3). The guard polls during the
     grace period and stops waiting as soon as the group is gone, instead of the old fixed
     `sleep 3`. Tests use 0.2 and 1, so each case takes about two seconds.
3. **What the script stops hard-coding.** The repository root comes from the script's own
   location (`cd "$(dirname "$0")/.."`, as `scripts/visual-baselines-linux.sh` does). nvm is
   sourced only when `$HOME/.nvm/nvm.sh` exists, then `nvm use` reads `.nvmrc`; with no nvm (CI,
   the tests, which set a temporary `HOME`) the guard runs with the node it was given. This
   follows the `CLAUDE.md` rule (nvm, never a hard-coded version path). `ASTRO_PREVIEW_BACKGROUND`
   defaults to `1` but a caller's value wins. Kept unchanged: the defaults 12000 MB and 4000 MB,
   `RUN_TRACE=1`, exit 137 when a limit trips, and the three result lines, because the
   pipelines read `RUN_EXIT=`. Added: the guard checks that the child really leads its own
   process group before signalling the group, and otherwise signals only the child, so it can
   never signal its caller's group; a trap on INT, TERM and HUP kills the group and exits
   128 + the signal number; after a kill it `wait`s for the child so no zombie is left.
4. **No `package.json` alias; usage written once.** `pnpm run guarded …` would need the right
   node before the guard can choose it, and adds a pnpm layer above the group. Callers run
   `bash scripts/run-guarded.sh <seconds> <cmd...>` (with `bash`, so a lost executable bit does
   not matter). The usage lives in the `CLAUDE.md` Local toolchain section and the script's
   header comment; `_shared/verify-gate.md` and the skills say "under the guard (`CLAUDE.md`,
   Local toolchain)".
5. **Off macOS.** The time and memory limits work wherever bash and a POSIX `ps` exist. The swap
   limit needs macOS's `vm.swapusage`; where the probe gives no number the guard prints
   `run-guarded: swap guard off (no vm.swapusage)` on stderr once and carries on. CI never runs
   the guard; it runs only the unit test, which covers this path with a failing `sysctl` stub.
6. **`docs/testing.md:637` is in scope.** It is the recipe for timing one local
   `pnpm run verify`, which is a heavy run, and the chore and review phases use it. The line
   changes from "under `perl -e 'alarm N'`" to "under the guard (`CLAUDE.md`, Local toolchain)";
   the measured figures above it stay.
7. **Skill wording.** Only the words that name the perl alarm change. The "10 minutes",
   "foreground", "never background a run and poll for it", "a run that hits the limit is red"
   and "do not retry in a loop" rules stay as they are. Nothing about the tiered gate or Don's
   go-ahead changes.

## Constitution Check

Judged against constitution 5.0.0.

- **I. Test-First:** W2 writes the guard's unit test first and sees it fail (no script), then W1
  makes it pass. Wording edits have no behaviour to test.
- **II. Automated Release Gate:** no check is skipped, disabled or weakened; the new unit test
  joins `test:unit`, which runs in CI. This PR is full tier (`scripts/`, `tests/` change).
- **III. Human Review of Every Change:** the PR opens from `drc-agents`, auto-merge is armed, Don
  approves.
- **IV. First-Party Before Custom:** no Astro or Cloudflare feature is involved, so no Astro Docs
  lookup is needed. First-party options considered: GNU `timeout` (not on macOS, time only);
  `ulimit -v`/`-m` (macOS does not enforce a resident-memory limit, and a per-process limit
  cannot see the group or swap); Node's `--max-old-space-size` (V8 heap of one process only);
  Vitest's worker cap (limits parallelism, not memory). None bounds a process tree's memory and
  swap, so the existing custom guard is kept and made testable. Docs cited below.
- **V. Cached by Default:** unaffected.
- **VI. Content in the CMS, Code in Git:** unaffected.
- **VII. Private Data:** unaffected; the script holds no secret or token (secretlint runs on it).
- **VIII. Cloudflare Best Practices:** unaffected.
- **IX. Cost Ceiling:** no recurring cost.
- **X. Accessible, Fast and Private:** unaffected.
- **XI. Spec Kit Workflow:** chore branch and `.specify/chores/` layout as the `/chore` skill
  defines.

## Work items

### W2 — Guard unit test, written first [x] (red until W1)

(Listed first because it runs first.)

- **Files:** `tests/unit/scripts/run-guarded.test.ts` (new folder `tests/unit/scripts/`, inside
  the `unit` project's `tests/unit/**/*.test.ts` include).
- **Test:** new-first. **Primary layer: unit.** The behaviour is a shell script's handling of
  processes and output; it needs no build, browser or Worker, and the `unit` project already
  drives `cms-resources.sh` the same way. No second layer.
- **What:** each case copies `scripts/run-guarded.sh` into a temporary repository (with
  `scripts/` inside it), puts a stub `sysctl` first on PATH, sets a temporary `HOME`,
  `RUN_INTERVAL_SECS=0.2` and `RUN_GRACE_SECS=1`, and runs `bash <copy> <secs> <cmd…>` with
  `spawn` (async, so case 6 can signal the guard). The guarded command is a helper script written
  into the temp folder that starts a grandchild and records both PIDs. Cases, each titled with its
  criterion number:
  1. time limit (criterion 2);
  2. memory limit with `RUN_MEM_LIMIT_MB=0` and the real `ps` (criterion 2);
  3. swap growth with a counter-driven stub and `RUN_SWAP_LIMIT_MB=10` (criterion 2);
  4. grandchild with `trap '' TERM` is gone after the grace period (criterion 3);
  5. pass-through of exit codes 0 and 3, no `RUN_KILLED=` (criterion 4);
  6. SIGTERM to the guard kills the group, `RUN_KILLED=SIGNAL TERM`, `RUN_EXIT=143`
     (criterion 5);
  7. stub `sysctl` that fails: stderr names the swap guard as off, and the time limit still
     trips (criterion 6);
  8. the command sees `ASTRO_PREVIEW_BACKGROUND=1` by default and a caller's value otherwise, and
     its working directory is the temp repository root (criterion 7).
  Result lines are asserted by prefix and order (`RUN_KILLED=TIMEOUT`, `RUN_PEAK_MB=` followed by
  digits, `RUN_EXIT=137`), not by full text (docs/testing.md "Invariants, not mirrors").
  Per-case timeout 15 s. The file's header comment says what it covers, as
  `cms-resources.test.ts` does.
- **Run:** the guard does not exist yet, so this one red run (a single test file, seconds long)
  uses the perl alarm: `perl -e 'alarm 120; exec @ARGV' pnpm exec vitest run --project unit
  tests/unit/scripts/run-guarded.test.ts`; expect every case to fail because the script is
  missing.

### W1 — Commit the guard script [x]

- **Files:** `scripts/run-guarded.sh` (new, mode 755).
- **Test:** W2 (new-first); run only `tests/unit/scripts/run-guarded.test.ts`, under the new
  guard: `bash scripts/run-guarded.sh 120 pnpm exec vitest run --project unit
  tests/unit/scripts/run-guarded.test.ts`.
- **What:** port the scratchpad `run.sh` with the design decisions above: repository root from
  the script location; nvm only if present; `ASTRO_PREVIEW_BACKGROUND` defaulted, not forced;
  `ps -A -o pgid= -o rss=`; `RUN_INTERVAL_SECS` and `RUN_GRACE_SECS`; polled grace then SIGKILL;
  group-leader check before signalling the group; INT/TERM/HUP trap; `wait` after a kill; swap
  guard off with one stderr line when the probe gives no number. Usage check: with fewer than
  two arguments or a non-integer `<seconds>`, print the usage on stderr and exit 2. Header
  comment: usage, the three limits and their variables, the three output lines, the exit codes
  (command's own, 137 on a limit, 128 + n on a signal), what happens off macOS, and why it
  exists (the 2026-12-02 crash, in one sentence).

### W3 — Point the wording at the guard [x]

- **Files:** `CLAUDE.md` (Local toolchain), `.claude/skills/_shared/verify-gate.md`,
  `.claude/skills/{deliver,squash,tweak,chore,content}/SKILL.md`, `docs/testing.md` (line 637).
- **Test:** no behaviour: n/a (agent guidance and docs). `tests/unit/site/docs-content-structure.test.ts`
  reads `docs/` and `.claude/skills/` and must stay green; run that one file under the guard.
- **What:**
  - `CLAUDE.md`: replace the "macOS has no `timeout` binary" bullet with **"Run heavy commands
    under the guard."** Every Vitest, Playwright, `astro build`, `pnpm test`, `verify` and
    `verify:quick` call runs as `bash scripts/run-guarded.sh <seconds> <cmd...>`. One sentence
    each: it uses nvm's node from `.nvmrc` and sets `ASTRO_PREVIEW_BACKGROUND=1`; it kills the
    whole process group on the time limit, on group memory over `RUN_MEM_LIMIT_MB` (12000) or on
    swap growth over `RUN_SWAP_LIMIT_MB` (4000); read `RUN_EXIT=`, and a `RUN_KILLED=` line means
    the run is red; `RUN_TRACE=1` prints a per-sample trace. Why: on 2026-12-02 a run bounded
    only by time used 72 GB and crashed the Mac. Then one sentence: macOS has no `timeout`; for
    other long commands that need only a time limit (a `gh` watch), `perl -e 'alarm N; exec
    @ARGV' <cmd...>` still works, but it kills only the top process. The nvm bullet stays and
    gains "(the guard does this itself)".
  - `_shared/verify-gate.md:25-27`: "under the `perl` alarm" (both) → "under the guard
    (`CLAUDE.md`, Local toolchain)". Nothing else in the file changes.
  - `deliver:203`, `squash:149`, `tweak:182`, `chore:244`: "via the `perl` alarm (CLAUDE.md,
    Local toolchain)" → "under the guard (`CLAUDE.md`, Local toolchain)"; deliver's "— macOS has
    no `timeout`" clause goes, because `CLAUDE.md` says it.
  - `chore:190` and `chore:193`: "under the perl alarm" → "under the guard". These rows are long
    table cells; change only those words.
  - `content:103`: "(node version, `perl` alarm for a long run)" → "(node version, the guard for a
    test or build run)"; `content:119`: "under the `perl` alarm" → "under the guard".
  - `docs/testing.md:637`: "under `perl -e 'alarm N'`" → "under the guard (`CLAUDE.md`, Local
    toolchain)".
  - Then run the criterion-8 `git grep` and confirm the single remaining hit.

### W4 — Agent memory (outside the repository) [x]

- **Files** (in `/Users/doncoleman/.claude/projects/-Users-doncoleman-Repos-dcc-web/memory/`):
  `memory-guard-for-heavy-runs.md`, `dcc-web-local-toolchain.md`,
  `perl-alarm-orphans-verify-children.md`, `verify-from-agent-shell.md`, and their index lines in
  `MEMORY.md`.
- **Test:** no behaviour: n/a (memory files are outside the repository; nothing reads them in
  CI). Not committed; the implement summary lists the files changed.
- **What:** replace "rewrite `scratchpad/run.sh` at the start of a pipeline run" and any perl
  alarm advice for heavy runs with "use `bash scripts/run-guarded.sh` (committed by the
  memory-guard-script chore; an older branch gets it by merging `origin/main`)". Keep the
  history (the crash, the cause, the RSS-under-reports lesson) and the "subagents run named test
  files only" practice as recorded working practice, marked as the open follow-up in Scope. Do
  not touch the per-issue historical notes.

## Docs citations

- Fractional `sleep` (the guard's `sleep 0.1` and `sleep "$interval"`): macOS `man 1 sleep`
  ("Intervals can be written in any form allowed by strtod(3)") and GNU coreutils
  https://www.gnu.org/software/coreutils/manual/html_node/sleep-invocation.html ("may be a
  floating point number").
- Playwright launches its browsers and its `webServer` detached, each leading its own process
  group: `playwright-core@1.65.1`, `lib/coreBundle.js` `launchProcess` (`detached:
  process.platform !== "win32"`, "makes child process a leader of a new process group"), and
  `playwright@1.65.1`, `lib/runner/index.js` (the webServer's `launchProcess` call).

- Bash job control: with `set -m`, "background processes run in a separate process group".
  https://www.gnu.org/software/bash/manual/bash.html#The-Set-Builtin and
  https://www.gnu.org/software/bash/manual/bash.html#Job-Control-Basics
- Bash `kill` and `wait` built-ins (job control built-ins):
  https://www.gnu.org/software/bash/manual/bash.html#Job-Control-Builtins ; `trap` and `SECONDS`:
  https://www.gnu.org/software/bash/manual/bash.html#Bourne-Shell-Builtins and
  https://www.gnu.org/software/bash/manual/bash.html#Bash-Variables
- POSIX `kill` utility: a negative PID sends the signal to that process group; `--` ends options
  so the negative number is read as a PID.
  https://pubs.opengroup.org/onlinepubs/9799919799/utilities/kill.html
- POSIX `ps` `-A` and `-o` with `pgid`:
  https://pubs.opengroup.org/onlinepubs/9799919799/utilities/ps.html . `rss` is an extension
  both platforms document in kilobytes: macOS `man 1 ps` (keyword `rss`, "resident set size",
  1024-byte units) and procps `ps(1)` https://man7.org/linux/man-pages/man1/ps.1.html (`rss`,
  KiB).
- macOS `sysctl`: `man 8 sysctl`; `vm.swapusage` prints `total = …M  used = …M  free = …M`.
  Its format is not spelled out in the man page (see Risks).
- Bash `ulimit` (why it is not used): https://www.gnu.org/software/bash/manual/bash.html#index-ulimit
- Node `child_process.spawn` `detached` (the Node option considered): "On non-Windows platforms,
  if `options.detached` is set to `true`, the child process will be made the leader of a new
  process group and session." https://nodejs.org/api/child_process.html#optionsdetached ;
  `process.kill(pid, 0)` to test that a process exists, used by the test:
  https://nodejs.org/api/process.html#processkillpid-signal
- Vitest per-test timeout (third argument of `test`): https://vitest.dev/api/#test

### W5 — Review round 1 fixes [x]

- **Files:** `scripts/run-guarded.sh`, `tests/unit/scripts/run-guarded.test.ts`, `CLAUDE.md`
  (guard bullet), this plan.
- **Test:** unit, same file, test-first: each case below was seen failing before the script change.
- **What:**
  - HIGH 1: every sample walks the descendants of the command by parent PID (one `ps -A -o pid=
    -o ppid= -o pgid= -o rss=`), remembers every process group seen for the whole run, sums the
    memory of all remembered groups and current descendants, and the kill sends TERM then (after
    the grace period) KILL to every remembered group, never the guard's own. The header and the
    `CLAUDE.md` guard bullet say a process that detaches and loses its parent between two samples
    can be missed. Cases: a detached grandchild is killed on the time limit; a `ps` stub with a
    huge rss on the detached PID trips a 1000 MB limit.
  - LOW 1: the stub `ps` waits for the PID record only when `PS_WAIT=1`, set for cases whose
    helper writes it.
  - LOW 2, LOW 9: design decision 2 corrected; fractional `sleep` and Playwright citations added.
  - LOW 3: the signal traps are set before the command starts; a signal before the PID exists
    kills nothing.
  - LOW 5: the four numeric knobs are validated; a bad value prints a message naming it on
    stderr and exits 2 before the command starts. Four cases.
  - LOW 6: `nvm use` failing prints one stderr line and carries on; one case with a stub
    `nvm.sh` in the temp HOME.
  - LOW 7: `CLAUDE.md` says exit 137 on a limit.
  - LOW 4 (a process left in a remembered group after the command exits) is not handled and
    stays as written in the script header; LOW 8 untouched.

## Risks

- **`set -m` without a terminal on Linux.** Bash allows job control in a non-interactive script,
  but CI's runner has no terminal. Case 1 on CI proves the group really is separate; if it is
  not, the leader check in W1 makes the guard signal only the child rather than its caller's
  group, and the test fails visibly instead of killing Vitest.
- **PID reuse and zombies in the test.** A killed grandchild is reparented and reaped by the
  system's init asynchronously; the test polls for up to two seconds. PID reuse within that
  window is very unlikely and would show as a pass, not a hang.
- **`vm.swapusage` format.** If a macOS update changes it, the probe gives no number and the swap
  guard turns itself off with a stderr line, rather than misreading. The memory and time limits
  still hold.
- **Memory limit 0 in the test** depends on the real `ps` reporting a non-zero `rss` for a live
  bash. Both macOS and procps do; if a runner ever reports 0, case 2 fails visibly.
- **Unit project time.** Eight cases at about two seconds each, run in one file, add roughly
  15 s to `test:unit` in CI and locally.
- **Sibling worktrees** keep using the perl alarm until they merge `origin/main`; W4's memory
  note says so.
- **This PR is full tier in CI.** The local gate is the full `pnpm run verify`, which needs Don's
  go-ahead (or CI as the gate when local load is high, per his standing okay). Subagents run only
  the named test files above.
