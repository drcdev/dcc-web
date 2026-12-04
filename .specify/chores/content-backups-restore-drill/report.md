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
