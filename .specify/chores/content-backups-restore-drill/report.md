# Review: content backups, a restore drill and copying content between environments

Chore `content-backups-restore-drill`, branch `chore/content-backups-restore-drill`, issue #220. Reviewed 2026-12-03 against `origin/main...HEAD` (head 276311ee). The reviewer took no part in the implementation. Review was read-only, apart from one temporary mutation of `scripts/content-pull.ts`, restored with `git checkout`; `git status --short` was empty afterwards. The review subagent could not write this file, so the orchestrator committed its text unchanged.

## Summary

All six work items are done, and every file in the diff belongs to a work item or a recorded drill fix. The six named test files pass (232 tests). The drill record matches `.cache/operations/` line for line. The bash scripts' write guards hold. Both HIGH findings are in `content:pull`: the preview-URL check accepts production's version addresses (H1), and no test holds the stop when the Time Travel bookmark can't be read (H2). Counts: CRITICAL 0, HIGH 2, LOW 11.

## Findings

### HIGH

**H1. `--preview-url` accepts production's version addresses, so the import can be aimed at a Worker with production bindings.** `scripts/lib/content-pull.ts:45` and `:116-125`.

The pattern matches `<8 hex>-dcc-web.<sub>.workers.dev`. With `preview_urls: true` (`wrangler.jsonc:17`), those addresses run production's bindings and secrets (`docs/emdash-roadmap.md:401`). Analyze and confirm-import can therefore target production's database, and only EmDash's not-empty refusal stops a write. The drop and the seed-relation delete go by database name, so they still hit only the preview.

What closes it: refuse an 8-hex label before `-dcc-web`. Add unit and runner tests for `https://0a1b2c3d-dcc-web.drc-dev.workers.dev`. Update the help text and the doc.

**H2. No test holds the stop when the Time Travel bookmark can't be read before the preview drop.** `scripts/content-pull.ts:201-204`, and the listing stop at `:215-218`.

A mutation to `if (false)` left all 17 runner tests green.

What closes it: runner cases for a failed `time-travel info`, a missing bookmark, and a failed listing. Each asserts a non-zero exit, no `--file` call and no drop file.

### LOW

- **L1. Media gate.** `restore-drill.sh:465-552`. Per-object SHA-256 proves the bytes better than the plan's count and size check, and it does not depend on lagging bucket figures. It covers less: objects no `media` row names, such as `backups/`, are not checked. The replaced tests asserted the count and size check, which no longer exists, and every guarantee of the new check is asserted. The gap is stated at `:546` and in `operations.md:143-146`. Follow-up: a listing-based completeness check.
- **L2. Email address in the drill log.** `restore-drill.sh:190` logs `$who`, and `:335` tees the backup's output, including `backup-content.sh:93`. The logs are gitignored, but the plan says logs hold names, sizes and counts only. What closes it: show the identity on the terminal only.
- **L3. Full bookmarks printed or logged.** `content-pull.ts:205-206` does it on purpose (the undo command). `restore-drill.sh:372` logs the scratch database's bookmark and could truncate it. No bookmark, token, R2 key or email is in the diff or the doc. The bookmarks in the tests are fixtures that don't match the real one.
- **L4. "`--to local` needs no token" is wrong for a pull that exports.** In the help text at `lib/content-pull.ts:56` and in `operations.md:175`. One `EMDASH_TOKEN` is also sent to both the production export and the preview import, though tokens belong to one site. What closes it: per-site wording, and point to export first, then `--package`.
- **L5. The `--reset` dry run lists 7 steps.** It includes clear, analyze and confirm, which never run after a reset, and it doesn't mention the typed confirmation (`lib/content-pull.ts:225-250`, `content-pull.ts:106-114`). What closes it: end the plan at the reset, and add a test.
- **L6. Unconfirmed preview write.** A preview pull without `--reset` runs the seed-relation DELETE without the typed confirmation (`content-pull.ts:235-243`). It only runs on an empty site; the risk is acceptable.
- **L7. Restoring steps with no cited procedure.** `operations.md:69-70` (a non-production binding) and `:75-76` (an empty bucket) don't say how, and the drill didn't do them. What closes it: mark them Unknown or give the steps.
- **L8. W3 (a) not re-run.** The plan (line 290) has review re-run it; the review brief limited the run to the named tests.
- **L9. Plan text is stale.** W5 and Risks still describe the count and size check, and the citations lack `r2/api/tokens` and `r2/buckets/delete-buckets`. What closes it: the PR body, or a plan amendment.
- **L10. One drill claim isn't in the logs.** "More than 20 minutes after both migrations completed" (`operations.md:131-134`) rests on Don's view of the dashboard. Every other figure matches the logs.
- **L11. The static guard test only matches `wr`.** `restore-drill.test.ts:315`. What closes it: also match `pnpm exec wrangler`.

## Checks

1. **Scope.** There are 13 files, all accounted for:
   - `--local-url` and clear-seed-relations come from W3.
   - `--yes`, the bookmark file and `COMPLETE` come from W4.
   - `--from`, `--cleanup`, `--resume-media`, `--check-target`, the Empty Bucket step and the SHA gate come from W5 and the drill.
   - Stopping after `--reset` is necessary, because users don't travel.
2. **Tests.** 232 pass:
   - `content-pull` 32
   - runner 17
   - backup 21
   - drill 95
   - docs 6
   - `config-files` 61

   Peak memory was 1,574 MB.
3. **Layer.** All unit tests, as the plan and `docs/testing.md` say. The doc stays in the docs tier, which runs the unit tests, so `docs/testing.md` needs no row.
4. **Quality.** The tests assert behaviour: refusals, call order, arguments, no protected name in any write, no secrets. `--check-target` tests every write verb against every protected name (47 cases fail if the guard is removed). The wrong-confirmation case asserts no call at all. H2 is the gap.
5. **Safety.**
   - Production is only ever the export source, and the target database is always the preview's.
   - The preview is wiped only after the typed name and a bookmark read, but the bookmark stop is untested (H2).
   - Every drill write goes through `guard_target`.
   - The backup's only write is creating `dcc-web-media-backup`.
   - `BACKUP_DIR` inside the tree is refused, including through a symlink. Everything else goes under the ignored `.cache/`.
   - `--env-file /dev/null` is on every Wrangler call, and the `CLOUDFLARE_*` variables are unset.
   - There is no `versions secret put` or `versions deploy`.
6. **Doc.**
   - Six sections, in order.
   - The EmDash commands it names were checked against the 1.7.0 `--help`.
   - It cites the docs pages, and says "Unknown" where the docs say nothing.
   - The drill figures match the logs: 81 tables, the durations, the 1 object of 820,204 bytes with SHA prefix `1d3078a47799`, and the run times.
   - Plain style.
7. **Constitution.**
   - I: tests exist for each behaviour except H2.
   - II: no CI check is weakened.
   - IV: citations are present, except L9.
   - VII: nothing is committed (L2 aside).
   - Scope respected; `src/` untouched; no skill wording restated.

## Before and after

- **Before** (plan, 18db6c78): no doc, no `content:pull`, no backup or restore scripts or tests, no drill, no backup bucket.
- **After** (verified): the doc has six sections. `--help` exits 0, a bare call exits 1, and the preview dry run exits 0 with no call and the token hidden. The named tests are green, 232 in all. The drill passed on 2026-12-03/04, and the backup bucket exists.

## Acceptance

| # | Criterion | Status |
|---|---|---|
| 1 | `content-pull.test.ts` passes with the listed guards | Met, but see H1 |
| 2 | `--help`, the preview dry run and the bare call behave as specified | Met (L5 aside) |
| 3 | Backup and drill tests pass against a stub `pnpm` | Met |
| 4 | Local proof (W3) recorded | Met; not re-run (L8) |
| 5 | Doc sections, held by the structure test | Met |
| 6 | Drill record filled from the log | Met, checked against the logs |
| 7 | `lint`, `typecheck`, `lint:secrets`, `config-files.test.ts` | `config-files` met; the rest is the orchestrator's gate |
| Don | `content:pull --to local` | Open: `[PREVIEW-CHECK]` |
| Don | Preview reset and pull | Open: `[PREVIEW-CHECK]` |

## Follow-ups for the PR body

- H1 and H2: fix before merge, or name them as accepted follow-ups.
- L4 and L5.
- `.emdash/schema.json` with slice 8.
- A scheduled offsite export, and a copy outside the account.
- A setup-check item for `dcc-web-media-backup`.
- Orphaned objects in `dcc-web-media-preview`.
- Roadmap content moves to the doc in slice 13.
- A listing-based media completeness check (L1).
- The email out of the drill log (L2).
- `[PREVIEW-CHECK]` ×2.

## Round 2 (2026-12-04)

Reviewed `origin/main...HEAD` at e16f31f0, the fix-round commit, read on its own and in the whole diff. The reviewer took part in neither earlier round. The review was read-only, apart from one temporary mutation of `scripts/content-pull.ts`, restored with `git checkout`; `git status --short` was empty afterwards. The review subagent could not write this file, so the orchestrator committed its text unchanged.

### Summary

Every claimed closure holds when checked against the code and tests.

- **H1 closed.** Production version addresses are refused before anything is called. The other address shapes I tried that would run with production's bindings are refused too.
- **H2 closed.** A mutation of both guards turned all three new runner tests red.
- **L2, L5, L7, L9, L10 and L11 closed** as described.
- **L4 partly closed.** That leaves one new HIGH (H3): in a `--to preview --package` run the import falls back to `EMDASH_TOKEN`, which can still hold production's token, and the help text, the doc and the runner's printed next step describe the token routing differently.
- **Scope is clean:** `src/`, `.github/` and `.claude/` are untouched, and there is no secret, real email address or real bookmark in the diff.

Counts: CRITICAL 0, HIGH 1, LOW 2.

### Round 1 findings

| Finding | Status | Evidence |
|---|---|---|
| H1 | Closed | `^https://[0-9a-f]{8}-dcc-web\.` is refused in `parsePullArgs`, and the runner test asserts no call, with and without `--reset`. These shapes are all refused (exit 1): upper-case hex, userinfo, a port, a path, `www.doncoleman.ca`, the bare `dcc-web.<sub>.workers.dev`. Branch aliases come from `wrangler preview` with the previews bindings. |
| H2 | Closed | I mutated the bookmark guard to `if (false)` and dropped `listed.code !== 0`. All 3 new tests failed. |
| L1 | Left on purpose | The gap is stated in `operations.md` at lines 149–152. |
| L2 | Closed | The identity goes to the terminal only, and the backup prints none under `--yes`. Three tests assert there is no `@` in any log. |
| L3 | Left on purpose | The full bookmark is still printed (`content-pull.ts:216-217`, `restore-drill.sh:373`). |
| L4 | Not fully closed | See H3. |
| L5 | Closed | The plan ends at the reset: 4 preview steps and 2 local steps, matching the runner. The confirmation note is printed. Tested. |
| L6 | Left on purpose | Unchanged. |
| L7 | Closed | `operations.md` lines 69–71 and 76–80 now say Unknown. |
| L8 | Not re-run | See below. |
| L9 | Closed | Plan amended: the W5 and Risks notes, and the two R2 citations. |
| L10 | Closed | The logged facts and Don's observation are separated (`operations.md` lines 135–139). |
| L11 | Closed | The guard test also matches `pnpm exec wrangler`. |

### Findings

#### HIGH

**H3. In a `--to preview --package` run, production's token can reach the preview, and the doc, help text and runner disagree about which token goes where.**

1. **The fallback.** `scripts/content-pull.ts:141` falls back from `EMDASH_PREVIEW_TOKEN` to `EMDASH_TOKEN` when `--package` is given. After a reset run, `EMDASH_TOKEN` still holds production's Admin token from the export, and the runner prints the next command, `--package <pkg>` (`:241`). That token is then sent to a preview Worker.
2. **The printed next steps.** `:240` tells Don to export the new preview token as `EMDASH_TOKEN`, which contradicts the help text and the doc. An old `EMDASH_PREVIEW_TOKEN` that is still set would win over it.
3. **The help text and the doc.** The help text (`lib/content-pull.ts:84-86`) and `operations.md:184-187` say `--package` uses `EMDASH_TOKEN`. That is false when `EMDASH_PREVIEW_TOKEN` is set. The doc's "sends `EMDASH_TOKEN` only to the production export" is contradicted by the fallback.
4. **The doc's own after-reset steps.** `operations.md:204-205` describes a fresh export. That is not the `--package` route.
5. **Untested.** No test covers the printed next step or a `--package` run with both tokens set.

What closes it:
- For `--to preview`, send only `EMDASH_PREVIEW_TOKEN` to the analyze and import steps, with no fallback.
- Change `:240` to name `EMDASH_PREVIEW_TOKEN`.
- Make the help text and the doc describe one flow.
- Test that `EMDASH_TOKEN` never reaches a preview import, and test the printed next step.

#### LOW

- **L12.** The dry-run header for a reset says "steps to copy production content into …", but a reset copies nothing (`content-pull.ts:107`).
- **L13.** "A branch alias can be any lowercase slug" (`lib/content-pull.ts:46-49`, `operations.md:194-197`) is imprecise. `previewAlias` always starts the alias with a letter, so only an 8-hex alias starting a–f is ambiguous.

### Checks

1. **Tests.** The six named files pass, 245 tests (runner 25). Peak memory 1,608 MB.
2. **Commands.**
   - `--help` exits 0.
   - A bare call exits 1 with usage.
   - The preview dry run for a made-up alias lists export, clear-seed-relations, analyze and confirm.
   - The `--reset` preview dry run lists export, bookmark, list and drop, plus the confirmation note.
   - The local `--reset` dry run lists 2 steps.
   - Both tokens show as "not set" and are never printed.
3. **Scope.** The fix commit touches only the round-1 findings, the declared truncation of the local-reset plan and `EMDASH_PREVIEW_TOKEN`. No assertion was weakened: the `planSteps` expectations moved to the truncated plan, and the guard regex was widened.
4. **Privacy.** The only email in the diff is the fixture `don@example.test`. The only bookmark is the fixture in `backup-content.test.ts`.
5. **L8 (W3 local re-proof): not re-run.** It takes well over ten minutes. The fix commit leaves the local execution path unchanged; its runner changes are only the preview token branch, the token deletion and the dry-run note. The local flow is still proved only by the implementer's W3 record.

### After

`content:pull` refuses production version addresses before calling anything. The three stops before the preview drop are held by tests. The drill and backup logs carry no email address, and reset plans end at the reset. One token-routing gap is open (H3).

### Follow-ups for the PR body

- H3: fix before merge.
- L12 and L13 wording.
- L3: full bookmarks printed (on purpose, for the undo command).
- L6: unconfirmed seed-relation delete on an empty preview (accepted).
- L8: W3 not re-run in review.
- `.emdash/schema.json` with slice 8.
- A scheduled offsite export, and a copy outside the account.
- A setup-check item for `dcc-web-media-backup`.
- Orphaned objects in `dcc-web-media-preview`.
- Roadmap content moves to the doc in slice 13.
- A listing-based media completeness check (L1).
- `[PREVIEW-CHECK]` ×2.

## Round 3 (2026-12-04)

I reviewed fix commit 3304af93 on its own, then read the current `scripts/content-pull.ts`, `scripts/lib/content-pull.ts`, both content-pull test files, and the "Copying content between environments" section of `docs/operations.md` in full. Whole-change scope was checked against `origin/main...HEAD`. The reviewer took no part in any earlier round. The review was read-only, apart from two temporary mutations of `scripts/content-pull.ts`. Each was restored with `git checkout`, and `git status --short` was empty afterwards. The review subagent could not write this file, so the orchestrator committed its text unchanged.

### Summary

H3, L12 and L13 are closed. Checked against the code, the rule holds:

- Production's token reaches only the production export.
- The preview's token reaches only the preview analyze and import steps, with no fallback.
- A non-reset preview run without `EMDASH_PREVIEW_TOKEN` stops before any child, the export included.
- No Wrangler child and no local import receives either token, and no token is ever passed as an argument.

Both mutations turned runner tests red on an assertion. The help text, the printed next steps, the dry runs and the doc describe one flow, and none of their sentences is false.

Counts: CRITICAL 0, HIGH 0, LOW 3.

### Round 2 findings

| Finding | Status | Evidence |
|---|---|---|
| H3 | Closed | `content-pull.ts:150` sets the preview steps' `EMDASH_TOKEN` from `EMDASH_PREVIEW_TOKEN` only. The pre-flight stop at `:121-126` comes before the log file, the confirmation prompt and the export. The next steps at `:247-249` name `EMDASH_PREVIEW_TOKEN` and the `--package` command. See the mutations below. |
| L12 | Closed | The reset dry run reads "steps to empty the preview" or "empty the local site"; a non-reset dry run still reads "copy production content". Tested at `content-pull-runner.test.ts:222-232`. |
| L13 | Closed | `lib/content-pull.ts:46-51` and `operations.md:195-201` match `previewAlias` (`src/lib/site-origin.ts:37-54`): lowercase letters, digits and dashes; `br-` when the alias would not start with a letter; capped at 63 minus the suffix. Only an 8-hex alias starting a–f is ambiguous, and it is refused. |

### Mutations

- **A. The old fallback and the `--package` exemption from the pre-flight stop, put back.** 1 test failed: "with --package and only EMDASH_TOKEN set, stops before any child call and names EMDASH_PREVIEW_TOKEN".
- **B. The pre-flight stop replaced with `if (false)`.** 2 tests failed: the same test and "without --package and without EMDASH_PREVIEW_TOKEN, stops before the export".

### Token routing as traced

Each child is spawned with a copy of `process.env`, with `EMDASH_PREVIEW_TOKEN` always deleted.

- **The production export** gets `EMDASH_TOKEN` (production's) and `EMDASH_HEADERS`.
- **The preview analyze and confirm steps** get the preview's token in `EMDASH_TOKEN`, plus `EMDASH_HEADERS`.
- **The local analyze and confirm steps, and every Wrangler step** (clear-seed, bookmark, list, drop) get no token and no headers.
- **A preview run without `--reset` and without `EMDASH_PREVIEW_TOKEN`**, with or without `--package`, starts no child.
- **A dry run** starts no child and prints only "set" or "not set".

### Checks

1. **Tests.** The six named files pass: 257 tests, runner 37. `RUN_EXIT=0`, peak memory 1,506 MB.
2. **Commands.** Run with a made-up alias, `https://feature-x-dcc-web.example-sub.workers.dev`:
   - `--help` exits 0.
   - A bare call exits 1 with usage.
   - The preview dry run lists 4 steps.
   - The preview `--reset` dry run lists 4 steps, plus the typed-confirmation note.
   - The preview `--package` dry run lists 3 steps.
   - The local dry run lists 4 steps.
   - The local `--reset` dry run lists 2 steps.
   - With sentinel values in both variables, the output shows "set" and never the values.
   - No dry run wrote a file.
3. **Scope.** The commit touches only those 4 files, for H3, L12 and L13. The removed test "does not send the production token to the preview when no preview token is set" was replaced by a stronger one: the run now stops with no call at all. H1 (the 8-hex refusal, unit and runner tests) and H2 (the three stops before the drop) are intact. The whole diff leaves `src/`, `.github/` and `.claude/` untouched.
4. **Privacy.** No secret, real email address or real bookmark is in the diff.

### Findings

#### LOW

- **L14.** In the help text's Environment block, a "--to local" pseudo-entry carries the sentence about the preview after a reset (`lib/content-pull.ts:89-91`). The `--reset` text's "create a new Admin token afterwards" also applies to local, which needs no token. The doc doesn't say which sites get `EMDASH_HEADERS`: the export and the preview steps, never local.
- **L15.** Redaction runs chunk by chunk, on exact strings only (`content-pull.ts:158-167`). A token split across two chunks, or a URL-encoded one, would not be redacted. EmDash's CLI never prints the token, so this is theoretical.
- **L16.** A preview dry run without `EMDASH_PREVIEW_TOKEN` exits 0 and says "not set", but not that a real run would stop.

### Follow-ups for the PR body

- L1: a listing-based media completeness check.
- L3: full bookmarks printed (on purpose, for the undo command).
- L6: an unconfirmed seed-relation delete on an empty preview (accepted).
- L8: W3 not re-run in review.
- L14, L15 and L16.
- `.emdash/schema.json` with slice 8.
- A scheduled offsite export, and a copy outside the account.
- A setup-check item for `dcc-web-media-backup`.
- Orphaned objects in `dcc-web-media-preview`.
- Roadmap content moves to the doc in slice 13.
- `[PREVIEW-CHECK]` `content:pull --to local`.
- `[PREVIEW-CHECK]` preview reset and pull.
