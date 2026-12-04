# Plan: content backups, a restore drill and copying content between environments

Chore slug `content-backups-restore-drill`, branch `chore/content-backups-restore-drill`.
Issue: [#220](https://github.com/drcdev/dcc-web/issues/220), slice 7 of `docs/emdash-roadmap.md`.
Plan written 2026-12-03 against `main` 18db6c78, EmDash 1.7.0, Wrangler 4.169.1, Node 24.

## Goal

Before any public page reads the content database, the content must have backups that have been
proven by a real restore (constitution Principle VI and the Transition section's "Backups first"
rule; slice 8 cannot start until this is done). This chore writes the backup and restore procedure
for the content database (`dcc-web-content`) and the media bucket (`dcc-web-media`): D1 Time
Travel, an offsite SQL dump in EmDash's documented four-file form, and a copy of the bucket made
with R2's own Super Slurper. It adds two guarded scripts that Don runs (a backup and a restore
drill) and `pnpm content:pull`, a thin wrapper over EmDash's `emdash site export` and
`emdash site import` that copies production content to local development or to the shared preview
database. Don runs `content:pull` when he chooses, never on a schedule, because a refresh wipes
whatever is being tested on the previews (roadmap decision 9). A new `docs/operations.md` holds the
procedures, the drill record, the EmDash upgrade routine and the routine for changing the content
model on production while keeping the committed baseline in step. No agent runs a pull, a restore,
a remote write or an R2 write (roadmap decision 14; Don runs Cloudflare account changes himself).
Nothing a visitor sees changes.

## Decisions

- [x] **1. When the real restore drill runs. Decided by Don on 2026-12-03: "During the pipeline
  (Recommended)", option A.** The roadmap and the issue say a drill is done in this slice, but not
  whether the pull request may merge before it. Both options are kept below as the record.
  - **(A, chosen)** **During the pipeline, before the gate.** After W5 the orchestrator stops
    and hands Don `! bash scripts/operations/restore-drill.sh` (one round, log teed to `.cache/`).
    An agent reads the log and writes the drill record (W6). Any defect the real run finds in the
    scripts is fixed test-first in the same pull request. The PR says `Closes #220` truthfully,
    and slice 8 can start as soon as it merges. Cost: the pipeline pauses for one Don round of
    about 15 minutes.
  - **(B)** **After the PR opens, as a `[PREVIEW-CHECK]`.** The PR merges with the scripts and an
    empty drill record; Don runs the drill when he chooses and the record lands in a docs-only
    follow-up PR. The PR says `Part of #220`, and #220 and slice 8 stay blocked until the
    follow-up merges. Cost: a script defect found by the drill needs a third PR.
- [x] **2. What the drill restores into. Decided by Don on 2026-12-03: "Scratch resources only
  (Recommended)", option A.** The roadmap names the three parts (Time Travel, offsite SQL dump,
  media copy) but not the target. The options are kept below as the record.
  - **(A, chosen)** **Scratch resources only; production and the preview are only read.** The
    drill dumps production's content database (read only), creates a recovery database
    `dcc-web-content-drill`, imports the four files into it (EmDash's guide: "never run the dump
    against the production database"; restore into an empty recovery database), compares row
    counts table by table, then proves Time Travel on that same recovery database (bookmark, a
    marker table, restore to the bookmark, marker gone) and deletes it. Media: Super Slurper copies
    the standing backup bucket into a scratch `dcc-web-media-drill`, object count and size are
    compared, and the scratch bucket is deleted. Five databases at the peak against the Free limit
    of ten. Every restore is real; nothing live is touched.
  - **(B)** As (A), but Time Travel is drilled on the shared preview database
    `dcc-web-content-preview` (marker table, restore in place). Proves the restore on a database a
    deployed Worker is bound to; cancels in-flight preview queries and wipes any preview test made
    since the bookmark.
  - **(C)** As (A), but Time Travel is drilled on production `dcc-web-content` itself. Near-empty
    today, so the most "real" drill is cheapest now; a mistaken bookmark could lose the completed
    setup and Don's admin user, and a restore cancels in-flight production queries.
  - The work items below are written for 2(A), the option Don chose.

Judgment calls made in this plan (no decision needed; listed for the PR body):

1. **`content:pull` wraps EmDash's site package, not SQL.** `emdash site export` and
   `emdash site import <file> --analyze` / `--plan <digest> --confirm` are first-party, carry
   drafts, revisions and media files, and check the target themselves (exit code 2 on blockers).
   A D1 dump copied between databases was considered and rejected: it would carry users, sessions
   and API tokens from production into the preview, and EmDash's guide says a dump is for recovery
   into an empty recovery database.
2. **Emptying a target is a separate, explicit step (`--reset`).** A package only goes into an
   empty site (roadmap slice 0, result 15). The preview database cannot be deleted and recreated,
   because its UUID is committed in `wrangler.jsonc` (`previews` block) and D1 has no rename; so
   `--reset --to preview` drops every table (the roadmap's other route), after recording a Time
   Travel bookmark that undoes it and after Don types the database name. `--reset --to local` moves
   `.wrangler/state` aside into `.cache/content-pull/`. EmDash recreates its tables on the next
   request; the preview then needs setup and a fresh Admin token (users do not travel), which the
   script's output and `docs/operations.md` say.
3. **The drop list is built from `sqlite_master`, not from EmDash's table names**, so it stays right
   when an EmDash release adds or removes tables. It skips `sqlite_*` and `_cf_*` and runs under
   `PRAGMA defer_foreign_keys = on`.
4. **The source is always production; the target is `local` or `preview`, nothing else.** The
   production URL is read from `wrangler.jsonc` (`vars.EMDASH_SITE_URL`); the preview database name
   from the `previews` block, and the script refuses if it equals the production database's name or
   id. `--package <file>` imports an existing package instead of exporting (a re-import, and the
   local proof in W3).
5. **The media copy is a standing backup bucket `dcc-web-media-backup` filled by Super Slurper.**
   Super Slurper is Cloudflare's own, free (only the destination's Class A operations are charged,
   inside the free 1 million) and needs no tool on Don's machine; `wrangler r2 object` has no list
   command, and the `aws s3 sync` route in EmDash's guide needs the AWS CLI (not installed) and a
   stored S3 key. It is dashboard-only, so the scripts print the steps and verify the result with
   the read-only `wrangler r2 bucket info` (object count and size). The copy is held apart from the
   live bucket, as Principle VI asks; an off-account copy is a named follow-up.
6. **The offsite dump goes outside the repository.** Default `$HOME/Backups/dcc-web/<UTC date>/`,
   overridable with `BACKUP_DIR`; never under the working tree (`.cache/` gets cleaned) and never
   committed. The log under `.cache/operations/` holds file names, sizes and row counts only.
7. **No schedule.** Time Travel is continuous (7 days on Workers Free). The doc asks for a backup
   before every EmDash upgrade, model change, `content:pull --reset --to preview` and content slice
   switch-over, and at least monthly. A scheduled offsite export (Cloudflare's suggestion: Workflows
   to R2) is a named follow-up, not this chore.
8. **`.emdash/schema.json` is not committed in this chore.** The roadmap's baseline line promises it;
   `emdash types --url <site>` writes it beside the types. The model routine in `docs/operations.md`
   says to generate and commit it with each model change; the first commit happens with the first
   model change (slice 8), named as a follow-up, because generating it now needs Don's production
   token or would only restate `seed/seed.json`.

## Acceptance

Before state (explore phase, re-checked on 18db6c78): no `docs/operations.md`; no `content:pull` in
`package.json`; no backup or restore text in `docs/`, `scripts/` or `tests/` (the only "restore" is
the DNS note in `docs/setup.md`); no drill has been done; no backup bucket exists
(`wrangler r2 bucket info dcc-web-media`: 1 object, 820 kB; `wrangler d1 list`: 4 databases,
`dcc-web-content` and `dcc-web-content-preview` at 1,945,600 bytes each).

Criteria (mechanical; this chore has no numeric measurement):

1. `tests/unit/scripts/content-pull.test.ts` passes: `--to` is required; any target other than
   `local` or `preview` (including `production`, the production database name and id) is refused
   before any command runs; the preview target's database is read from the `previews` block and
   refused if it is production's; `--reset --to preview` stops before any write unless the typed
   confirmation equals the preview database name, and records a Time Travel bookmark before the
   drop; the drop statements cover every table, view, trigger and virtual table in a given
   `sqlite_master` listing except `sqlite_*` and `_cf_*`, with `PRAGMA defer_foreign_keys = on`
   first; every Wrangler call carries `--env-file /dev/null`; no call is
   `versions secret put`, `versions deploy` or a write to production; the token never appears in
   output or in the log.
2. `pnpm content:pull --help` prints who runs it, both targets, `--reset`, `--package`,
   `--dry-run`, the environment variables, and the warning that a preview pull wipes whatever is
   being tested. `pnpm content:pull --to preview --dry-run` prints the steps with the token
   redacted, needs no network and exits 0. `pnpm content:pull` alone exits non-zero with usage.
3. `tests/unit/scripts/backup-content.test.ts` and `tests/unit/scripts/restore-drill.test.ts`
   pass against a stub `pnpm` (the `cms-resources.test.ts` pattern): the backup writes the four
   files in EmDash's order from production only, outside the working tree, and flags any line of
   100,000 bytes or more; the drill only ever writes to `dcc-web-content-drill` and
   `dcc-web-media-drill`, refuses if either already exists, deletes only those two, and stops on the
   first failed step.
4. The local proof (W3) is recorded: a package exported from a local `astro dev`, the local target
   reset, and the package imported through `pnpm content:pull --to local --package <file>`, with
   entry and media counts equal; and the drop file run on a local `CONTENT_DB` leaves a database
   that EmDash re-migrates, sets up and imports into.
5. `docs/operations.md` exists with the sections in W6, and
   `tests/unit/site/docs-operations-structure.test.ts` holds them: each required heading is
   present; every `pnpm` script and repository path the doc names exists; the copying section says a
   preview pull wipes the test in progress and is never scheduled.
6. The drill record in `docs/operations.md` is filled from Don's drill log: date, EmDash and
   Wrangler versions, each part's result and the time it took, before the gate (decision 1).
7. `pnpm run lint`, `pnpm run typecheck`, `pnpm lint:secrets` and
   `tests/unit/site/config-files.test.ts` pass (`verify` and `verify:quick` are unchanged).

## Scope

**In:**

- `scripts/content-pull.ts` and `scripts/lib/content-pull.ts`; the `content:pull` entry in
  `package.json`.
- `scripts/operations/backup-content.sh` and `scripts/operations/restore-drill.sh` (Don runs them).
- `docs/operations.md`: backups, restore, the drill record, copying content, the EmDash upgrade
  routine, changing the content model on production and keeping the baseline in step.
- Unit tests for all three scripts and the doc's structure.
- `docs/emdash-roadmap.md`: the slice 7 section gains a results line and a pointer to
  `docs/operations.md` (that section only; slice 3 may edit other parts).

**Out (follow-ups for the PR body):**

- Committing `.emdash/schema.json` as part of the baseline: with the first model change (slice 8).
- A scheduled offsite export (Workflows to R2) and an off-account copy of the media bucket.
- A setup-check item for `dcc-web-media-backup` (the setup check reads resources with a read-only
  token; adding an item changes `docs/setup.md`'s one-section-per-item structure).
- Orphaned objects left in `dcc-web-media-preview` after a preview reset (harmless; a cleanup step
  can come later).
- Moving the roadmap's lasting content into `docs/operations.md`: slice 13, as the roadmap says.

## Constitution Check

- **I. Test-First:** every script starts with a failing unit test (pure functions directly, the
  bash scripts and the runner against a stub `pnpm`); the doc has a structure test written first.
- **II. Automated Release Gate:** no check skipped or loosened; `verify` and `verify:quick` are not
  touched; the full tier runs (scripts and `package.json` change).
- **III. Human Review:** one PR from `drc-agents`, Don approves. Agents never run a pull, a
  restore, a remote write or an R2 write; the Admin token lives only in Don's shell environment
  and is never printed or logged.
- **IV. First-Party Before Custom:** EmDash's `site export`/`site import`, its four-file backup
  procedure and `emdash types`; Wrangler's `d1 export`, `d1 execute`, `d1 time-travel`,
  `d1 create`/`delete`; R2 Super Slurper. Custom code is the argument guards, the drop list (no
  first-party "empty this database" exists, and deleting the database would change a committed
  UUID) and the drill's comparisons.
- **V. Cached by Default:** no route changes.
- **VI. Content in the CMS, Code in Git:** this chore delivers the backups and the proven restore
  that Principle VI and the "Backups first" rule require before slice 8; content is not mirrored to
  Git and no dump is committed.
- **VII. Private Data:** the database holds no visitor data; dumps stay on Don's machine outside
  the repository; logs hold names, sizes and counts only, never tokens.
- **VIII. Cloudflare Best Practices:** no binding or production configuration changes; scratch
  resources are created and deleted by Don's script only; every Wrangler call uses
  `--env-file /dev/null`; never `versions secret put` or `versions deploy`.
- **IX. Cost Ceiling:** $0 added (one more R2 bucket inside the free 10 GB; Super Slurper free; a
  scratch D1 inside the Free limit of ten).
- **X. Accessible, Fast and Private:** no page changes.
- **XI. Spec Kit Workflow:** `/chore` pipeline on its own branch; runs alongside slice 3 (#216);
  the only shared file is `docs/emdash-roadmap.md`, and this branch edits its slice 7 section only.
- **Transition to the CMS:** nothing moves; this is the restore the "Backups first" rule waits for.

## Work items

Every test command runs under the guard, foreground, from the worktree root, with the named files
only: `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit <files>`. Whole-suite
runs (`pnpm test`, `verify`, `verify:quick`, a whole Playwright project) belong to the orchestrator.
Each implement subagent records its red run (the new test seen failing on an assertion, not on a
missing module: create the module with stub exports first) in its summary. Any item that writes
Cloudflare steps fetches the cited Cloudflare and EmDash pages first (Docs citations below) and
re-reads `--help` for each command it uses. No subagent runs `content:pull` against a remote site,
`d1 export --remote`, `d1 execute --remote`, `d1 time-travel restore`, `d1 create`/`delete`, or any
R2 write; read-only Wrangler commands carry `--env-file /dev/null`. Never print `.env*` contents.

### W1 Pull options, guards and drop list (pure module)

- [x] W1 done
- **Files:** `scripts/lib/content-pull.ts` (new), `tests/unit/scripts/content-pull.test.ts` (new).
- **What:** `parsePullArgs(argv)` (`node:util` `parseArgs`, strict): `--to local|preview`
  (required), `--reset`, `--package <file>`, `--preview-url <url>` (required for `--to preview`;
  must be an `https://*-dcc-web.<subdomain>.workers.dev` preview alias), `--dry-run`, `--help`.
  `resolveTargets(wranglerConfig)` reads the production URL (`vars.EMDASH_SITE_URL`), the
  production and preview `CONTENT_DB` names and ids, and throws if the preview's equals
  production's. `planSteps(options, targets)` returns the ordered steps as data (tool, args, whether
  it writes, what it touches) for export, analyze, confirm-import and, with `--reset`, the bookmark
  and drop (preview) or state move (local). `dropStatements(sqliteMasterRows)` returns
  `PRAGMA defer_foreign_keys = on` then a `DROP` for every trigger, view and table (virtual tables
  included) except `sqlite_*` and `_cf_*`, triggers and views first. `redact(text, secrets)` for
  everything printed. `helpText` as criterion 2. Parse `wrangler.jsonc` with the parser the repo
  already uses for it (see `tests/unit/site/config-files.test.ts`).
- **Test:** new-first. Primary layer **unit** (pure functions). Inputs are inline config objects
  and an inline `sqlite_master` listing with neutral table names; no real entry is named.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/scripts/content-pull.test.ts`

### W2 The `content:pull` runner and its package entry

- [x] W2 done
- **Files:** `scripts/content-pull.ts` (new), `package.json` (`"content:pull": "node
  scripts/content-pull.ts"`), `tests/unit/scripts/content-pull-runner.test.ts` (new).
- **What:** the entry runs W1's steps with `child_process` through `pnpm exec wrangler ...
  --env-file /dev/null` and `pnpm exec emdash site ...`. The token comes only from `EMDASH_TOKEN`
  (or the CLI's stored `emdash login` credentials) and Access headers only from `EMDASH_HEADERS`,
  as `scripts/migrate-content/cli.ts` does; neither is put on a command line the log records.
  `--to local` uses no token: EmDash's CLI uses dev bypass for a loopback URL with no token
  (`src/cli/client-factory.ts`). The package is written to `.cache/content-pull/<UTC>.emdash`.
  Analyze runs first; exit code 2 prints the blockers and, for a non-empty target, the `--reset`
  instruction, then stops. Confirm-import uses the plan digest analyze printed. A preview reset
  prints what it will wipe, reads the typed database name from stdin, records the bookmark from
  `wrangler d1 time-travel info <db> --json` in the log (the undo command is printed), lists tables
  with a read-only `SELECT type, name FROM sqlite_master`, writes the drop file under `.cache/` and
  runs it with `d1 execute <db> --remote --file`; it then prints the next steps (open the preview
  admin, finish setup, sign in, create an Admin token, run the pull). A refused import prints the
  `site import abandon <operation-id>` command. Output is teed to `.cache/content-pull/<UTC>.log`.
  `--dry-run` prints the steps and touches nothing. The script header says "Don runs it; agents
  never run it against a deployed site" in the house form.
- **Test:** new-first. Primary layer **unit**, with a stub `pnpm` first on `PATH` that records calls
  and plays a fake `wrangler` and `emdash` (pattern: `tests/unit/setup/cms-resources.test.ts`):
  criteria 1 and 2 end to end (refusals before any call; wrong confirmation makes no write; the
  bookmark is read before the drop; exit code 2 from analyze stops before confirm; the token
  appears in no output, log or recorded argument; `--dry-run` makes no call).
  `tests/unit/site/config-files.test.ts` (existing) still passes with the new script entry.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/scripts/content-pull.test.ts tests/unit/scripts/content-pull-runner.test.ts tests/unit/site/config-files.test.ts`

### W3 Local proof of the pull and the reset

- [x] W3 done (2026-12-03, local only, port 4330). Results for W6's record: 5 posts and 13 media
  exported from a local dev site (26 files, 5.8 MiB) and imported into the reset local target in
  about 7 s, counts equal (5 and 13), receipt "verified". The drop file (118 statements, 461
  schema rows) emptied a local `CONTENT_DB`; EmDash re-migrated, setup ran and the package imported
  again. Defects found and fixed test-first in W1/W2: (1) the local URL was fixed at port 4321, now
  `--local-url` (loopback only); (2) a freshly set-up site holds the seed's relation definitions,
  which EmDash counts as content (`TRANSFER_TARGET_NOT_EMPTY`), so a `clear-seed-relations` step
  deletes the seed's own relation slugs, guarded to a site with no entries, before analyze; (3) the
  drop file failed with "no such table: main.users" when a parent table was dropped before its
  children, so tables are now ordered children-first from their `REFERENCES` clauses; (4) analyze's
  JSON refusal (exit 1, on stdout) is now printed. Plan note: the first pull after a reset needs the
  relation step, which the plan did not foresee; the preview and production remote runs remain Don's.
- **Files:** none committed beyond the results paragraph that W6 puts in `docs/operations.md`.
- **What:** check `lsof -iTCP:4330 -sTCP:LISTEN` first; stop if held. Move `.wrangler/state` aside.
  Start `astro dev --port 4330`, POST `/_emdash/api/setup` with `{"title":"dcc-web","includeContent":false}`,
  write content with `node scripts/migrate-content/cli.ts --dev-bypass --collection posts` (local
  only; real content stays local, nothing from it is committed) and export it with
  `pnpm exec emdash site export --url http://localhost:4330 --output .cache/content-pull/proof.emdash`.
  Then: (a) stop the server, `pnpm content:pull --to local --reset`, restart, run setup, and
  `pnpm content:pull --to local --package .cache/content-pull/proof.emdash`; compare entry and
  media counts (`emdash content list`, `emdash media list`). (b) Prove the drop file: run W1's
  statements for the local `CONTENT_DB` with `wrangler d1 execute CONTENT_DB --local --file <drop>`
  against the server's state, restart, and check EmDash re-migrates, setup succeeds and the package
  imports again. Record counts, times and any defect; fix defects test-first in W1 or W2.
- **Test:** `no behaviour: n/a (a one-time local end-to-end check of W1 and W2 against EmDash's real
  transfer API; its result is recorded and the unit tests are the gate)`.
- **Run:** `bash scripts/run-guarded.sh 900 pnpm exec astro dev --port 4330` in the background,
  stopped afterwards; each CLI call under `bash scripts/run-guarded.sh 300`. The review phase re-runs
  (a).

### W4 Offsite backup script

- [x] W4 done (2026-12-03). Docs read first: EmDash backups guide, D1 import/export page, Super Slurper
  page, `wrangler d1 export`/`time-travel info`/`r2 bucket info|create --help`. The script also takes
  `--yes` (skips the account confirmation, for W5) and writes `time-travel-bookmark.txt` and a
  `COMPLETE` marker beside the four files.
- **Files:** `scripts/operations/backup-content.sh` (new), `tests/unit/scripts/backup-content.test.ts`
  (new).
- **What:** fetch EmDash's backups guide ("Create an offsite D1 dump") first and follow its
  commands as written, adapted only for `pnpm exec wrangler ... --env-file /dev/null`. Guards as in
  `scripts/setup/cms-resources.sh` (repository root, `.nvmrc` major, Wrangler OAuth login, `jq`
  present). From `dcc-web-content` (name read from `wrangler.jsonc`, production only) write
  `backup-schema.sql`, `backup-folders.sql`, `backup-data.sql` and `backup-indexes.sql` into
  `${BACKUP_DIR:-$HOME/Backups/dcc-web}/<UTC>/`, refusing a directory inside the working tree;
  leave out `_emdash_fts_*`, `sqlite_*`, `_cf_*` as the guide does; run the guide's 100,000-byte
  line check and report any hit as "use Time Travel for D1 recovery"; record the current Time
  Travel bookmark beside the files; print the Super Slurper steps for refreshing
  `dcc-web-media-backup` (creating the bucket with `wrangler r2 bucket create` on the first run
  only) and verify with `wrangler r2 bucket info` for both buckets. Log names, sizes and counts to
  `.cache/operations/backup-<UTC>.log`. It writes nothing to Cloudflare except the one-time bucket
  create.
- **Test:** new-first. Primary layer **unit** against a stub `pnpm` (and a stub `jq` only if the
  real one cannot run on stub output): the four files in order, only production read, the
  working-tree refusal, the long-line warning, no forbidden command, bucket created only when
  missing.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/scripts/backup-content.test.ts`

### W5 Restore drill script

- [x] W5 done
- **Files:** `scripts/operations/restore-drill.sh` (new), `tests/unit/scripts/restore-drill.test.ts`
  (new).
- **What:** fetch the D1 Time Travel, D1 import/export and Super Slurper pages and EmDash's backups
  guide ("Restore order") first. Per decision 2(A), production and the preview are only read: run
  W4's backup (or take `--from <dir>`);
  refuse if `dcc-web-content-drill` or `dcc-web-media-drill` exists; `wrangler d1 create
  dcc-web-content-drill`; import the four files in the guide's order with `d1 execute ... --remote
  --file`; compare row counts per table between production and the recovery database (read-only
  `SELECT count(*)`), FTS tables excluded; Time Travel: `time-travel info` (bookmark B), create a
  marker table, `time-travel restore --bookmark B`, check the marker is gone and the counts still
  match; print the Super Slurper steps to copy `dcc-web-media-backup` into a new
  `dcc-web-media-drill` and wait for Don's Enter; compare `r2 bucket info` object count and size
  with `dcc-web-media`; delete both scratch resources (their names are constants; nothing else is
  ever deleted). Stop on the first failure and leave the scratch resources for inspection, printing
  how to delete them. Every step and its duration goes to `.cache/operations/restore-drill-<UTC>.log`,
  which W6 reads.
- **Test:** new-first. Primary layer **unit** against a stub `pnpm`: writes go only to the two
  scratch names; refusal when either exists; import order; a count mismatch stops the run before
  any delete; the marker check; the deletes name only the scratch resources; no forbidden command.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/scripts/restore-drill.test.ts`
- **Changes found during the run (2026-12-03):** the media gate became a per-object size and
  SHA-256 comparison (every object named in production's `media` table, fetched from each bucket),
  because `r2 bucket info` figures lagged the finished migrations by more than 20 minutes and the
  count and size check could not pass. Bucket figures are printed for information only. The drill
  also gained `--from`, `--cleanup`, `--resume-media` and `--check-target`, and an Empty Bucket
  step, because R2 refuses to delete a non-empty bucket
  (https://developers.cloudflare.com/r2/buckets/delete-buckets/). Original text above is unchanged.

### W6 `docs/operations.md`, its structure test and the drill record

- [x] W6 done
- **Files:** `docs/operations.md` (new), `tests/unit/site/docs-operations-structure.test.ts` (new),
  `docs/emdash-roadmap.md` (slice 7 section only).
- **What:** sections, in order: **Backups** (what exists: Time Travel 7 days on Workers Free and
  30 on Paid, the offsite four-file dump, `dcc-web-media-backup`; when to take one; why EmDash's
  daily JSON backup is not used); **Restoring** (Time Travel in place with the undo bookmark; a dump
  into an empty recovery database then a binding change by PR; the media bucket from the backup
  bucket; rebuild the search index with `/_emdash/api/search?q=a`; `EMDASH_ENCRYPTION_KEY` is not in
  any backup); **Restore drill record** (filled from the drill log; W3's local results under it);
  **Copying content between environments** (`pnpm content:pull`, both targets, `--reset`, the setup
  and new Admin token after a preview reset, never scheduled, a pull wipes the preview test in
  progress, a model change under test is re-applied after a pull); **Upgrading EmDash** (backup and
  record the bookmark first, `emdash migrate --status` / `--check`, upgrade on a preview first,
  rollback is database plus matching code together); **Changing the content model on production**
  (EmDash's schema-evolution routine: rehearse on the preview, back up, `emdash schema` commands,
  `emdash types` writing the types and `.emdash/schema.json`, `export-seed` from a local SQLite copy
  made from the four-file dump to refresh `seed/seed.json`, commit with the code; additive changes
  before code, removals after). Every Cloudflare and EmDash step cites its docs page. The roadmap's
  slice 7 section gains "Done: see `docs/operations.md`" and the drill date.
- **Test:** new-first. Primary layer **unit** (reads the doc): required headings present; every
  `pnpm <script>` named is in `package.json` and every repository path named exists; the copying
  section contains the never-scheduled and wipes-the-preview rules. It checks invariants, not
  wording. The doc stays in the docs tier: only unit tests read it (`docs/testing.md`).
- **Drill record:** per decision 1(A), W6 starts only after Don's drill run (the pause below) has
  written `.cache/operations/restore-drill-<UTC>.log`, and this item fills the record from that
  log. The log exists before W6 runs; W6 does not leave a placeholder.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/site/docs-operations-structure.test.ts`

Order: W1, W2, W3; W4, W5 (independent of W1 to W3, may run in parallel if no shared file); then
the pause for Don's drill run; then W6; then the orchestrator's gate.

**Where the orchestrator pauses (decision 1(A)).** When W1 to W5 are done and their named tests
pass, and before W6 starts and before the verify gate, the orchestrator stops and hands Don one
command to run himself: `! bash scripts/operations/restore-drill.sh` (it takes W4's backup, then
restores into the scratch resources; output teed to `.cache/operations/restore-drill-<UTC>.log`).
An agent then reads the log. If the run found a defect, it is fixed test-first in W4 or W5, and Don
re-runs the drill before W6. W6 then writes the drill record from the log of the successful run, and
the PR says `Closes #220`.

### Items for Don

- [ ] Don runs the restore drill, `! bash scripts/operations/restore-drill.sh`, at the pause above;
  a pipeline step before W6 and the gate, not a preview check.
- [ ] Don runs `pnpm content:pull --to local` with his Admin token and the Access headers in his
  shell, and the local admin under `astro dev` shows production's entries and media. [PREVIEW-CHECK]
- [ ] When no preview test is in progress, Don runs `pnpm content:pull --to preview --reset
  --preview-url <alias URL>`, finishes setup and creates an Admin token on the preview, then
  `pnpm content:pull --to preview --preview-url <alias URL>`, and the preview admin shows
  production's entries. [PREVIEW-CHECK]

## Docs citations (Principle IV)

Checked on 2026-12-03 (pages fetched; `--help` read for Wrangler 4.169.1 and EmDash 1.7.0):

- D1 Time Travel: https://developers.cloudflare.com/d1/reference/time-travel/ — any minute within 7
  days on Workers Free and 30 on Paid; restore is destructive and in place; it cannot restore into
  another database; each restore returns a bookmark that undoes it; in-flight queries are
  cancelled. `wrangler d1 time-travel info <db> [--timestamp] [--json]`,
  `wrangler d1 time-travel restore <db> --bookmark|--timestamp [--json]`.
- D1 import and export: https://developers.cloudflare.com/d1/best-practices/import-export-data/ —
  export does not support virtual tables (FTS5); a running export blocks other requests; import with
  `d1 execute --remote --file`; statements must be under 100,000 bytes; files up to 5 GiB.
  `wrangler d1 export <name> --remote --output <file> [--table ...] [--no-schema] [--no-data]`.
- D1 foreign keys: https://developers.cloudflare.com/d1/sql-api/foreign-keys/ —
  `PRAGMA defer_foreign_keys = on` within a transaction; `foreign_keys` cannot be turned off.
- Wrangler D1 and R2 commands: https://developers.cloudflare.com/workers/wrangler/commands/
  (`d1 create`, `d1 delete`, `d1 execute`, `r2 bucket create|info|delete`; `wrangler r2 object` has
  get, put and delete only, no list).
- R2 API tokens (the access keys Super Slurper asks for): https://developers.cloudflare.com/r2/api/tokens/
- R2 delete buckets (a bucket must be empty first): https://developers.cloudflare.com/r2/buckets/delete-buckets/
- R2 Super Slurper: https://developers.cloudflare.com/r2/data-migration/super-slurper/ — R2 is a
  supported source; dashboard "Data migration", "Migrate files"; Overwrite (default) or Skip; ETags
  may not match after migration. Pricing: https://developers.cloudflare.com/r2/pricing/ — free,
  charged only for the destination's Class A operations; free tier 10 GB-month and 1 million Class A.
- EmDash backups guide: https://docs.emdashcms.com/guides/backups/ — the four-file dump
  (schema, folders, data, indexes) and its restore order into an empty recovery database; the
  100,000-byte check; search index rebuilt on `/_emdash/api/search?q=a`; Time Travel does not cover
  R2 or `EMDASH_ENCRYPTION_KEY`; back up the media bucket including `backups/`; daily JSON backups
  cannot be restored.
- EmDash schema evolution: https://docs.emdashcms.com/deployment/schema-evolution/; core migrations
  and upgrades: https://docs.emdashcms.com/deployment/core-migrations/ (`emdash migrate --status`,
  `--check`; deploying old code does not reverse a migration); Cloudflare deployment:
  https://docs.emdashcms.com/deployment/cloudflare/ (scheduled backups do not run on previews).
- EmDash 1.7.0 CLI, read locally: `emdash site export -u -t -H --output [--no-comments]`;
  `emdash site import <file> --analyze`, `--plan <digest> --confirm`,
  `status|resume|receipt|cancel|abandon <operation-id>`, exit codes 0/1/2; `emdash types --url
  --output` also writes `schema.json`; `emdash export-seed --database <sqlite> [--with-content]`.
  Source read: `src/cli/client-factory.ts` (token, `EMDASH_TOKEN`, stored credentials, dev bypass
  for a local URL with no token), `src/transfer/domain.ts` and `src/transfer/import/advance.ts`
  (what "empty target" means; users are not part of it).

## Risks

- **Production's Access application may not admit the service token** on `/_emdash` (it was set up
  for Don's sign-in; the service token was added for previews in slice 2). Then the export needs
  `emdash login --url <production> --header ...` or a policy change Don makes. W2's help text and
  the doc say which; the first `--to local` pull (an item for Don) finds out.
- **A preview reset leaves the preview without users**, so Don must finish setup and create a new
  Admin token before the import, and any preview open in another branch sees an empty site in
  between. Documented, confirmed by typing the database name, undoable with the recorded bookmark.
- **An import refused midway leaves a write block** until `site import abandon`; the runner prints
  the command.
- **Dropping tables on D1 under `defer_foreign_keys`** is proven only locally (W3); the remote run
  is Don's first preview reset, with the bookmark as the undo.
- **Super Slurper is dashboard-only**, so the media part of the backup and drill is manual; the
  scripts verify by count and size, not by checksum (ETags may differ after migration).
  *Changed during the run (2026-12-03):* the check became a per-object size and SHA-256
  comparison, because bucket figures lagged; it covers only objects a `media` row names.
- **EmDash's four-file procedure may change** between releases; W4 fetches the guide when it is
  written, and the upgrade routine says to re-read it on each EmDash upgrade.
- **Sibling worktree ports:** W3 uses 4330 and checks it first.
