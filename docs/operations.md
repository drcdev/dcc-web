# Operations

How to back up the content database and the media bucket, how to restore them, the record of the
one real restore drill, how to copy production content to local development and the preview, and
the two routines that touch production: an EmDash upgrade and a content-model change.

Everything here is run by Don, on his own machine, when he chooses. Agents never run a backup,
a restore, a `content:pull` or any command that writes to the Cloudflare account, a remote
database or an R2 bucket (roadmap decision 14). Cloudflare and EmDash steps below come from their
current docs, cited where they appear. Where a docs page does not say something, this page says
so instead of guessing.

The two production resources are the content database `dcc-web-content` (Cloudflare D1) and the
media bucket `dcc-web-media` (Cloudflare R2). The shared preview uses `dcc-web-content-preview`.
Production content is filling slice by slice; slices 8 to 11 of `docs/emdash-roadmap.md` move the real
content in, and slice 8 could not start until the drill below passed.

## Backups

What exists:

- **D1 Time Travel on `dcc-web-content`.** Always on, no cost, restores to any minute inside the
  retention window: **7 days on Workers Free** (the plan this site is on) and 30 on Workers Paid.
  It covers the database only. Docs: https://developers.cloudflare.com/d1/reference/time-travel/.
- **An offsite SQL dump** in EmDash's four-file form, written to Don's machine by
  `scripts/operations/backup-content.sh`. A plain `wrangler d1 export` fails once search is on,
  because of the full-text (FTS5) tables, so EmDash documents four files that leave the search
  index out: schema, media folders, data, and indexes and triggers. The script follows that
  procedure and is the source of the exact commands. Docs: https://docs.emdashcms.com/guides/backups/.
  The dump goes to `$HOME/Backups/dcc-web/<UTC time>/` (or `BACKUP_DIR`) and never inside the
  repository. It holds site content and user rows, so keep it private and never commit it. A
  `time-travel-bookmark.txt` and a `COMPLETE` marker sit beside the four files. The script also
  warns if any line reaches 100,000 bytes: D1 rejects such a statement on import, and Time Travel
  is then the way to recover the database.
- **A copy of the media bucket** in `dcc-web-media-backup`, a separate R2 bucket in the same
  account, filled by R2's own Super Slurper (a dashboard tool). The script creates the bucket the
  first time and prints the dashboard steps and the access-key steps each time; those printed steps
  are the source of truth. Docs: https://developers.cloudflare.com/r2/data-migration/super-slurper/
  and https://developers.cloudflare.com/r2/api/tokens/. The copy is in the same account as
  production, so it protects against a mistake, not against losing the account. A copy outside the
  account is a follow-up.

EmDash's own daily JSON backup (Settings, Backups) is not used. EmDash says it cannot restore
that format, so it is not a recovery point.

When to take a backup: before every EmDash upgrade, before every content-model change, before
`pnpm content:pull --to preview --reset`, before each content slice's switch-over, and at least
monthly. Nothing runs on a schedule; a scheduled offsite export is a follow-up.

To take one, from the repository root: `bash scripts/operations/backup-content.sh`. Its log, with
file names, sizes and counts only, goes to `.cache/operations/`.

## Restoring

This section describes what a restore involves. The drill below proved parts of it on scratch
resources. A restore of production itself is a different act and has not been done.

**Time Travel, in place.** Restoring overwrites the database where it stands, cancels queries in
flight, and cannot be done into a second database. Record a bookmark first
(`wrangler d1 time-travel info dcc-web-content`), stop writes, then
`wrangler d1 time-travel restore dcc-web-content --bookmark <bookmark>`. The restore prints the
previous bookmark, and restoring to that bookmark undoes the restore, so keep it. A bookmark
older than the retention window cannot be used. Docs: the Time Travel page above and the EmDash
backups guide.

**From the offsite dump.** Never run the dump against production. Create an empty recovery
database, import the four files in this order with `wrangler d1 execute <database> --remote
--file=<file>`: schema, folders, data, indexes. `scripts/operations/restore-drill.sh` does exactly
this into a scratch database and is the source of the commands. Checking the site against the
recovered database is not drilled, and the pages cited here do not give the steps: Unknown how a
non-production binding is pointed at it. Making the recovered database the live one is a change to
the `CONTENT_DB` binding in `wrangler.jsonc`, made by pull request.

**What a restore does not bring back.**

- Media files. Time Travel and the dump cover the database only. The drill copied
  `dcc-web-media-backup` to a new scratch bucket with Super Slurper and compared the objects. Doing
  that into the real media bucket is not drilled, and the pages cited here do not say what
  happens to a bucket that is not empty: Unknown. Do not guess; read the Super Slurper page again
  at that time.
- `EMDASH_ENCRYPTION_KEY`. It is a Cloudflare secret and is in no database backup. EmDash says to
  keep the full list of keys in a separate secret store. Setting it back is Don's step.
- The search index. A restored database has none; EmDash rebuilds it the first time
  `/_emdash/api/search` is called. To do that at once, request `/_emdash/api/search?q=a` once.

Pair each recovery point with the application version, the media copy and the key it belongs to.

Unknown: this page has not been written from a real production restore, so the order of steps
under a live outage (who stops writes, how long the site would read an empty database) is not
tested. The first time it happens, write down what was done.

## Restore drill record

**Drill of 2026-12-03 and 2026-12-04. Result: pass.** Run by Don with
`scripts/operations/restore-drill.sh`. EmDash 1.7.0, Wrangler 4.169.1, Node 24. The drill read
production (`dcc-web-content`, `dcc-web-media`) and wrote only to scratch resources. It did not
touch production or the preview.

**What was restored into what.**

- The four-file dump of `dcc-web-content`, taken at 2026-12-03 21:33 UTC (schema 34,426 bytes,
  folders 32 bytes, data 60,479 bytes with 211 `INSERT` statements, indexes 71,453 bytes; no line
  near 100,000 bytes), was imported into a new scratch database, `dcc-web-content-drill`.
- D1 Time Travel was exercised on that scratch database.
- The media bucket was copied by Super Slurper: `dcc-web-media` to `dcc-web-media-backup`, then
  `dcc-web-media-backup` to a new scratch bucket, `dcc-web-media-drill`.

**Checks and results.**

| Check | Result |
|---|---|
| Row counts, production against the restored scratch database, table by table | All 81 tables match (80 tables plus `media_folders`). The search index tables are left out by design. Largest: `_emdash_migrations` 98 rows, `_emdash_fields` 68. One post, one project, one media row, one user. |
| Time Travel: bookmark, create a marker table, restore to the bookmark | The marker table was gone after the restore, and all 81 counts still matched. |
| Media: fetch every object named in production's `media` table from all three buckets, compare size and SHA-256 | 1 object, 820,204 bytes, SHA-256 prefix `1d3078a47799` identical in `dcc-web-media`, `dcc-web-media-backup` and `dcc-web-media-drill`. Passing run: 2026-12-04 02:19 UTC. |

**How long each part took** (from the logs): the backup 20 s; creating the scratch database 1 s
and importing the four files 9 s in total (2, 3, 2 and 2 s); comparing 81 tables 182 s; Time
Travel bookmark, marker and restore 6 s (1, 2 and 3 s), and its check 182 s; creating the scratch
bucket 5 s; the Super Slurper wait, which is Don's time in the dashboard, about 3 h 15 min from
21:40 UTC on 2026-12-03 to 00:55 UTC on 2026-12-04; the final media comparison 6 s; deleting the
scratch database 3 s and the scratch bucket 47 s, which includes emptying it in the dashboard.
The passing run (`--resume-media`) took 61 s.

**What was created and deleted.** Created: `dcc-web-media-backup` (the standing backup bucket, kept),
`dcc-web-content-drill` and `dcc-web-media-drill` (scratch). Deleted at the end of the passing run:
both scratch resources. The two R2 access keys made for Super Slurper are deleted by Don after
the copy, in the same dashboard page that made them. The offsite dump stays on Don's machine.

**What the drill found, and how it was fixed in the same change.**

1. **On a first run the standing backup bucket is empty, so two Super Slurper migrations are
   needed, in this order:** `dcc-web-media` to `dcc-web-media-backup`, then `dcc-web-media-backup`
   to `dcc-web-media-drill`. The drill script now checks the standing bucket and, when it is empty or does
   not match, prints both migrations in that order, with the access keys each one needs.
2. **`wrangler r2 bucket info` figures lagged the finished migrations.** The first run's check at 00:55 UTC and three
   `--resume-media` runs at 00:57, 00:58 and 01:14 UTC on 2026-12-04 still showed 0
   objects for both new buckets (that is the logged part). Don saw in the dashboard that both
   migrations had completed more than 20 minutes before the last of those runs; that part is his
   observation, not in the logs. By the passing run at 02:19 UTC, about an hour and a half later,
   the figures were right. The media
   check was changed to fetch every object named in production's `media` table from each bucket
   and compare size and SHA-256. The bucket figures are printed for information only and never
   fail the run.
3. **R2 refuses to delete a non-empty bucket, and Wrangler has no bulk delete.** Cleanup of the
   scratch bucket therefore has a dashboard step, which the script prints: R2 object storage,
   Overview, select the bucket, Settings tab, Empty Bucket, Empty, confirm. Docs:
   https://developers.cloudflare.com/r2/buckets/delete-buckets/. Emptying cannot be undone.

**What the media check does not cover:** an object sitting in a bucket that no `media` row names.
It proves every object production's database knows about copied intact. It does not list the
buckets, because `wrangler r2 object` has no list command. The `backups/` prefix EmDash may write
to the media bucket is in that gap.

**Not proved:** that the restored database works under a running site (a binding pointed at it
and a page loaded), and that restoring production in place behaves as the scratch restore did.
The drill proved the dump restores into a new database and that Time Travel works on a scratch
database, with a near-empty site.

**Local proof of `pnpm content:pull`** (2026-12-03, local only, port 4330). 5 posts and 13 media
items were exported from a local development site (26 files, 5.8 MiB) and imported into the reset
local target in about 7 s, with counts equal (5 and 13) and the import receipt "verified". The drop
file (118 statements, from 461 schema rows) emptied a local `CONTENT_DB`; EmDash re-migrated,
setup ran, and the package imported again. That proof found four defects, fixed test-first before
this page: the local address was fixed at one port (now `--local-url`, loopback only); a freshly
set-up site holds the seed's relation definitions, which EmDash counts as content, so the script
removes those first; the drop file failed when a parent table was dropped before its children, so
tables are ordered children first; and the analyze step's refusal is now printed. The remote runs
(production to preview) are Don's and have not been done.

## Copying content between environments

`pnpm content:pull` copies production content (entries, drafts, revisions and media; not users,
tokens or plugin data) to local development or to the shared preview, using EmDash's own site
export and site import. Run `pnpm content:pull --help` for the options; the script is the source
of the exact steps.

**Don runs it when he chooses and never on a schedule.** A pull into the preview wipes whatever is
being tested on the previews, so it must not happen on a timer or while a test is in progress.
**Agents never run it,** against a deployed site or at all, and never run any restore.

- **Tokens.** EmDash tokens belong to one site, so each variable has one job.
  `EMDASH_TOKEN` is production's Admin token. The script sends it to the production export and
  nowhere else, in every mode. `EMDASH_PREVIEW_TOKEN` is the preview site's Admin token. For
  `--to preview` the analyze and import steps get that one only, with or without `--package`,
  and never fall back to `EMDASH_TOKEN`. A preview run that reaches an import without
  `EMDASH_PREVIEW_TOKEN` stops before calling anything and names the variable. The import into
  `--to local` uses no token, because EmDash's CLI treats a loopback address as trusted
  development, so neither variable is sent to it. No Wrangler call receives either token. If
  Access blocks a call, put the headers in `EMDASH_HEADERS`. Tokens live only in Don's shell and
  are redacted from everything the script prints or logs.
- **The preview address must be a branch preview alias, never a version address.** The address is
  `https://<alias>-dcc-web.<subdomain>.workers.dev`. With preview URLs on, every production version
  also has an address of the form `<8 hex characters>-dcc-web.<subdomain>.workers.dev`, and it runs
  with production's bindings and secrets, so an import aimed there could reach production. The
  script refuses an address whose label before `-dcc-web` is exactly 8 hex characters. A branch
  alias (`previewAlias` in `src/lib/site-origin.ts`) is made of lowercase letters, digits and
  dashes, always starts with a letter (`br-` is added when the branch name would start with
  anything else) and is length-capped, so no fixed prefix can be required. Only an alias of
  exactly 8 hex characters that starts with a to f (a branch named like `deadbeef`) cannot be told
  from a version address, and the script refuses it too. Take the address from the preview deploy
  of the branch.
- A package only goes into an empty site. `--reset` empties the target first. For local it moves
  `.wrangler/state` aside into `.cache/content-pull/`. For the preview it records a Time Travel
  bookmark (the undo), then drops every table after Don types the database name; the preview
  database cannot be deleted and recreated because its id is committed in `wrangler.jsonc`. A
  `--reset` run ends at the reset; run the pull again afterwards (`--dry-run` lists exactly those
  steps).
- After a preview reset the preview has no users. Open the preview admin, finish setup, sign in,
  create a new Admin token on the preview and export it as `EMDASH_PREVIEW_TOKEN` (`EMDASH_TOKEN`
  stays production's). Then run the command the reset printed: the same pull without `--reset`
  and with `--package <the package the reset run exported>`. No new export runs, so the package
  from before the reset is what goes in.
- A content-model change being tried on the preview is lost by a reset. Re-apply it afterwards.
- **Posts the repository links to must be published on the preview too.** A pull request's preview
  crawl (the `verify` check's "Check the preview's sitemap and links" step) follows every link on the
  preview, and every pull request's preview reads the one shared preview database. A post that a page
  in the repository links to (a project story, the assessment page, a reading path) must therefore be
  published in the shared preview database as well as on production, or the crawl finds a 404 and
  `verify` stays red. Get it there by publishing it in the preview admin, or by a preview reset and
  pull from production (`pnpm content:pull --reset`, then the pull it prints), which brings
  production's published posts across. Posts in the preview are test copies and may drift from
  production's wording; a reset replaces them with production's.
- Take a backup first (see Backups).
- An import that is refused midway leaves a write block until `site import abandon <operation-id>`;
  the script prints the command.

Unknown: whether production's Access application admits the service token on `/_emdash`. It was
set up for Don's sign-in. If the export is refused, use `emdash login --url <production>` with
the Access headers, or change the Access policy. The first real pull settles it.

## Upgrading EmDash

Docs: https://docs.emdashcms.com/deployment/core-migrations/. Re-read it and the backups guide at
each upgrade; EmDash's procedures can change between releases.

1. Take a backup, and record the Time Travel bookmark and the application version it matches.
2. Upgrade the `emdash` package on a branch. The pull request's preview builds it.
3. Build, then see what is pending: `pnpm emdash migrate --status`. On D1 the command needs the
   target: `--wrangler-config wrangler.jsonc` (and `--wrangler-env <name>` for an environment).
   `--status` only reports.
4. Apply the migrations before deploying: `pnpm emdash migrate`, and confirm the target at the
   prompt. Then deploy the same build.
5. Check: `pnpm emdash migrate --check` exits non-zero if migrations are pending or the database
   has records it does not know.

**Rollback** is the database and the matching code together. Deploying the previous code does not
reverse a migration. If the old code cannot run on the migrated schema, restore the pre-upgrade
database (Time Travel with the recorded bookmark) and the matching code. Never delete rows from
`_emdash_migrations` or run a migration's `down()` function.

Unknown: the docs do not say how to rehearse a migration on the shared preview database, and this
repository has not yet run an upgrade through this routine. Whether production needs
`--wrangler-env` depends on how `wrangler.jsonc` is read; check with `--status` first, which
changes nothing. If a D1 write is ambiguous, do not replay the migration: run `--status` and look.

## Changing the content model on production

Docs: https://docs.emdashcms.com/deployment/schema-evolution/. The schema lives in the database,
not in the code, and the seed file only applies to a fresh database, so editing the seed changes
nothing on a live site.

1. Rehearse on the shared preview first. Apply the change there, where it shows on every open
   preview. Don applies it, by hand or with the slice's script, because no agent holds a token.
2. Take a backup (see Backups). Removing a field deletes its column and values, and a JSON export
   cannot bring them back.
3. Additive changes first (a new collection or an optional field), before the code that uses them.
   Make them in the admin under Content Types, or with `emdash schema` commands, for example
   `emdash schema add-field <collection> <field> --type string --label "..." --url <site>`. Those
   commands are not idempotent: check with `emdash schema list` or `get` first and stop at the
   first error.
4. Deploy the code that uses the change.
5. Removals last, after the code no longer uses the field: `emdash schema remove-field`.
6. Regenerate the types: `emdash types --url <site>`.
7. Keep the committed seed in step: load the four-file dump into a local SQLite database, run
   `emdash export-seed --database <file>` and commit the result with the code that depends on it.
   The committed seed in this repository is `seed/seed.json`.

Unknown: EmDash 1.7.0's `emdash types` also writes a `schema.json` next to the types, and the
roadmap promises a committed baseline of it, but the schema-evolution page does not mention that
file. This repository has not committed one. The first commit happens with the first model change
(slice 8). Until then there is no tested routine for keeping it in step, and the step above is the
one the docs name. Also unknown: whether `export-seed` from a dump reproduces `seed/seed.json`
exactly; the first model change should compare the two.

## After a publish

Posts are drawn on request and cached at Cloudflare's edge for 5 minutes, with a further 1 minute
during which a stale copy may be served while a fresh one is fetched (`src/config/cache.ts`). Every
page that shows posts carries the `posts` tag, and a post page and its question source also carry the
entry's own id. When a post is published, edited or unpublished, EmDash purges the `posts` tag and the
entry's id, so the post page, the listings, the home page, About, the feed and the sitemap draw the
change on the next request. Nothing is purged by hand.

Project stories work the same way. Every page that shows projects (a story, the Projects page, a
neighbouring story, the home page's Start here and the sitemap) carries the `projects` tag, and a story
also carries its entry's own id. Publishing, editing or unpublishing a project purges the `projects` tag
and the entry's id, so the change shows on the next request. Nothing is purged by hand.

Pages and menus work the same way (slice 9). Every cached page (a page, post, project story, listing or the assessment page) carries
the `pages` tag and the two menu tags, `emdash:menu:header` and `emdash:menu:footer`, and a page also
carries its entry's own id (the home page also `posts` and `projects`, About also `posts`). Publishing,
editing or unpublishing a page purges `pages` and the entry's id; saving a menu purges its menu tag. So
a new link, a renamed link or a reordered menu shows on every page on the next request, not after a deploy.

Now, the reading paths and the career steps work the same way (slice 11). Publishing, editing or
unpublishing the Now entry purges the `now` tag, a reading path purges `reading_paths` and a career step
purges `career_steps`. The home page carries `now` and `reading_paths`, and About carries `career_steps`, so
the change shows on the next request. Nothing is purged by hand.

- A change that purges nothing still shows: a picture's alt text or caption edited in the media library
  shows within 6 minutes (the 5-minute lifetime plus the 1-minute stale window). So does renaming a
  Tag's label in the admin: it purges only EmDash's `emdash:taxonomy:tag` tag, which no page carries, so
  the pills and the Projects filter show the new label within 6 minutes. (Assigning a Tag to an entry or
  removing it does purge the `projects` tag.)
- A change in code or files (topic settings, templates)
  arrives with a deploy, and a deploy starts with an empty cache, so it shows once the deploy is live.
- A signed preview link (`?_preview=`) is never stored and never reads a visitor's copy.
- Worker Previews are never cached, so on a preview address every change shows on the next request.

## Writing and publishing a post

Posts are entries in the EmDash admin, not files. There is no pull request, no build and no agent in the
path: Don writes, previews and publishes a post himself, and it is live within a minute of publishing
(see "After a publish"). `docs/content-model.md`, "Posts", says what each field is for.

**Write.** In the admin, add an entry to Posts. Fill in the title, the summary, the date, and the
Categories the post belongs to (they are its topics; a Category named `drift` or `convergence` makes it part
of that series). The address comes from the title, so check it before the first publish: a published
address that changes forwards to the new one, but a draft's does not. Do not use `all`, `drift`,
`convergence`, `topics` or `rss.xml` as an address. The site's listing, series, topic and feed pages
already live there, so the post would be unreachable and nothing warns on save. Add alt text to every
picture in the media library; a feature picture saved without it is drawn as decorative.

**What the body can hold.** Only EmDash's built-in blocks: headings, paragraphs, lists, quotations,
tables, code blocks and pictures with a caption. Start headings at level 2, because the title is the
page's only level-1 heading. A code block can carry a file name, which the site shows above it. A table
scrolls inside its own region.

**What the move to EmDash lost.** Three things: syntax highlighting and the copy button on code blocks,
and heading anchors (the link icon beside a heading). Don decided (roadmap decision 15) to accept this and
revisit custom behaviour later. Nothing in the four migrated posts links to a heading.

**Preview.** Before publishing, open the signed preview link the admin gives for the draft. It shows the
post as the site draws it, with a notice that it is a draft. The link lasts 1 hour unless Don asks for
longer (at most 7 days) and cannot be withdrawn one link at a time; changing EmDash's preview signing
secret withdraws all of them. A preview shows no questions panel and is never stored in a cache, and a
draft's own address answers not-found to everyone else.

**Publish on the preview too.** The preview crawl that gates every pull request follows links to
posts, and every preview reads the shared preview database. A post that a page in the repository links
to (a project story, the assessment page, a reading path) must be published there as well as on
production. For the four migrated posts, the migration's preview round ends with Don publishing them
in the preview admin; they stay published so later pull requests' previews pass. See "Copying content
between environments" for the reset and pull that brings production's posts to the preview.

**Publish.** Publishing purges the cached pages that show posts, so the post page, the listings, the
home page, About, the feed and the sitemap draw the change on the next request.
Unpublishing does the same. Picture captions and alt text edited in the media library show within 6
minutes.

**Where the migrated posts came from.** The four real posts were moved from files by the migration
script `scripts/operations/migrate-posts.sh`. It reads the post files as they stand on `main` in
git, not the files in a branch's working tree, and it prints the one commit it read so the run can be
repeated. The branch that switched the site to EmDash deletes the post files (the posts folder under the content folder), so the script cannot
read them from that branch; main holds them until the switch merges. After the merge `main` no longer
holds them, so a later run must name a commit that does. The last such commit is the merge's first parent.
Post files on `main` are under an edit freeze from the production migration run until the address comparison after the
deploy passes: a change to a post in that time is made in the admin and in the file on `main`, on the
same day, so the two never differ. The reason is simple. The migration copies what the files say at one
moment, and a later edit in only one place would be lost or overwritten.

The script creates drafts only and is safe to run again: it skips a post whose address already exists,
reuses a picture the media library already holds and reuses a category that exists.

**Getting the script through Cloudflare Access.** Every preview address, and `/_emdash` on production,
sits behind Access, so each round needs request headers that open its own site as well as that site's
Admin token. The preview and production are two Access applications, and a sign-in for one does not
open the other. The script therefore reads `EMDASH_PREVIEW_HEADERS` for the preview round and
`EMDASH_HEADERS` for the production round, gives each round only its own, and hides their values in
what it prints. The route that worked on the preview (2026-12-05) is Don's own sign-in through
`cloudflared` (`brew install cloudflared`; Cloudflare's guide:
https://developers.cloudflare.com/cloudflare-one/tutorials/cli/):

```
cloudflared access login <site address>
export EMDASH_PREVIEW_HEADERS="cf-access-token: $(cloudflared access token -app=<site address>)"
```

For production, sign in to the admin address (the Access application covers `/_emdash`, not the public
pages) and export the result as `EMDASH_HEADERS`. A round sent without the headers its site needs fails
at the sign-in page and creates nothing. Run the script in a real terminal: it pauses for typed
answers. EmDash accepts a valid Admin token before it looks at the Access sign-in, so the token decides
what the script may do and the headers only get the request to the site.

## Writing and publishing a project story

Project stories are entries in the EmDash admin, like posts: no pull request, no build and no agent in the
path. Don writes, previews and publishes a story himself, and it is live within a minute of publishing
(see "After a publish"). `docs/content-model.md`, "Projects", says what each field is for.

**Write.** In the admin, add an entry to Projects and fill in the form: the title, the Problem line (its
label states the rule: one sentence, at most 140 characters, ending in a full stop, question mark or
exclamation mark), the description, the status, the date, the themes (they are Tags), the links, the
list picture and its description, and the invitation. The body is the story. Insert the reusable section
**Project story** from the Sections library (the section button in the editor): it gives the four parts
and an empty comparison table to fill in. Then write.

**Writing conventions.** These are conventions, not checks: nothing stops a story that breaks them.
- Four parts at level 2, in this order: Problem, Options, Build, Lessons. The title is the page's only
  level-1 heading.
- In Options, a short paragraph, the comparison table, then a line saying why the chosen option won. In
  the table, use the words Yes, Partly or No in each cell, and set the chosen option's name in bold.
- Every picture has alt text, set in the media library when it is uploaded. A photo goes straight after the
  heading of its part, with no caption.
- A diagram is an SVG uploaded through the entry's `diagram` field, then placed in the Build part with a
  caption that says in words what it shows. A new diagram carries its own fonts, or is a PNG instead,
  because an SVG drawn as a picture cannot use the page's fonts.

**A retired project.** Set the status to retired, then name what replaced it in one of two ways. Pick a
project on the site in the form's Replaced by picker: the note links to that story once it is published. If
the picked project is a draft, missing or the story itself, the note names no replacement at all, and the
name field is not used in its place. Or, for a replacement that is not on the site, type the replacement name
(Replaced by (name)), with an https address if it has one; without an address the name is shown unlinked.
If both are set, the picked project wins. The note reads "Retired. I no longer use or maintain this project.
It was replaced by ..." and, with no replacement, is the first sentence alone. A replacement is ignored
unless the status is retired.

**Preview.** Before publishing, open the signed preview link the admin gives for the draft. It shows the
story as the site draws it, with a notice that it is a draft. The link lasts 1 hour unless Don asks for
longer (at most 7 days). A draft's own address answers not-found to everyone else.

**Publish.** Publishing purges the `projects` tag and the entry's id, so the story, the Projects page,
its neighbours, the home page and the sitemap draw it on the next request. Unpublishing does the same.

**Publish on the preview too.** The preview crawl that gates every pull request follows links to
projects, and every preview reads the shared preview database. A project that a page in the repository
links to must be published there as well as on production. The six migrated stories are published in the
preview admin at the end of the preview round and stay published so later pull requests' previews pass.

**Where the migrated stories came from, and the model change.** The six stories are moved from files by
`scripts/operations/migrate-projects.sh`, which Don runs in a real terminal (it asks for a typed `yes`
before each round). It shares its guards, its read of one commit of `main` and its redaction with
`scripts/operations/migrate-posts.sh`, and works the same way: it prints the one commit it read, creates
drafts only, and is safe to run again. Each round has three steps, and the script prints one line for each
under "Preview round:" or "Production round:" and writes the same lines to a log under `.cache/operations/`
(named `migrate-projects-<time>.log`; no token, header value or preview address is written to it), so
nothing is recorded by hand:

1. The model step, `scripts/operations/project-model.ts`: it changes the Problem field's label to state the
   rule, sending the stored rule back unchanged and reading it again, because EmDash's field update would
   otherwise silently erase the 140-character limit and the one-sentence pattern; it stops if the rule is
   not exactly as before. It then creates the `project-story` section, only if absent. This is the
   record of the model change: the label and the section are applied on each database by this script, not
   by the seed, because the seed only applies to a fresh database. The lines read "Label: changed" or
   "Label: already set", and "Section: created" or "Section: present".
2. The migration: each story as a draft, each photo placed after its part's heading with its alt text and
   size and no caption, themes as Tags, and a retired story linked to its replacement.
3. What is left for Don's hands, listed from the migration's report: each diagram to upload through that
   story's `diagram` field and place in its Build part with its description as the caption (six), and any
   picture that has no part, which is not placed (Focus Pocus's `packing-list.png`).

The order is preview first, then production, and the script refuses production unless the preview round
completed on the same commit (`bash scripts/operations/migrate-projects.sh --production-only` runs
production alone again after that). Run it with the environment variables named in the script's header
(`EMDASH_PREVIEW_URL`, `EMDASH_PREVIEW_TOKEN`, `EMDASH_PREVIEW_HEADERS`, `EMDASH_TOKEN`, `EMDASH_HEADERS`);
"Getting the script through Cloudflare Access", above, says how to get the headers. After the switch merges,
`main` holds no project files, so a later run must name a commit that does (the merge's first parent).
Project files on `main` are under an edit freeze from the production round until the address comparison
after the deploy passes.

**Going back.** After the preview round: delete the preview drafts and run the round again, or roll the
preview database back with Time Travel. After the production round and before the merge: delete the drafts
in the admin, or restore production to backup A (backup B once the six are published) with Time Travel,
and run the round again. After the merge: revert it in a normal pull request. The entries stay in the
content database but nothing reads or serves them while reverted, and Don leaves project entries alone
until the switch is made again. A story changed in the admin since the switch is copied back into a file
by hand in the revert. The label change and the section can stay in both databases after a revert: the old
code does not read them. Once slice 9 has merged, reverting this slice alone is no longer supported.

## Writing and publishing a page

Pages and the two menus (Header and Footer) are entries in the EmDash admin, like posts and project stories:
no pull request, no build and no agent in the path. Don writes, previews and publishes a page himself, and
it is live within a minute of publishing (see "After a publish"). `docs/content-model.md`, "Pages", says
what each field is for.

**Write.** In the admin, add an entry to Pages. Set the title, the description, the path (the address, in
lower-case words with hyphens, starting and ending with a slash, for example `/about/`) and the template.
The path refuses the first words `writing`, `projects`, `interactive`, `api`, `files`, `404`, `500` and
`pages`, because code owns those addresses; the admin tells you when a path is refused.

**Choose the template, and the fields it reads.**
- Default: the title, the description as the lead line, the feature picture if set, and the body.
- Home: the intro card (photo, name, tagline, bio and up to two buttons, each drawn only when its label and
  address are both set), then the body only when it has text, then Now, Start here and recent writing, which
  the template places itself.
- About: the feature picture, the body, the career timeline (placed by the template), then the second body
  field (`content_after`), which draws nothing when empty.
- Contact: the note (one paragraph per blank-line-separated part; markup is shown as text), then the form and
  its privacy sentence, which the template owns. The contact template does not draw the body field.

**Preview.** Before publishing, use the admin's preview button. It signs a link at `/pages/<id>/` that shows
the draft by its template with a notice that it is a draft and a no-index signal. The link lasts 1 hour
unless Don asks for longer. A draft's own address answers not-found to everyone else. The admin's "View
published" link for a page opens `/pages/<slug>`, which answers not-found; open the page at its own address.

**Publish.** Publishing purges the `pages` tag and the entry's id, so the page, the menus and the sitemap draw
it on the next request. Unpublishing does the same and the address answers not-found.

**Add a page to a menu.** Open Menus, choose Header or Footer and add an item: pick the page (a link to a
page follows the page's path if Don changes it) or type an address for a custom link. A link to a draft page
is left out until the page is published. Saving the menu purges its tag, so every page shows it at once.

**Where the migrated pages came from, and the model change.** The eight pages and the two menus are moved
from files by `scripts/operations/migrate-pages.sh`, which Don runs in a real terminal (it asks for a typed
`yes` before each round). It shares its guards, its read of one commit of `main` and its redaction with
`migrate-posts.sh` and `migrate-projects.sh`: it prints the one commit it read, unpacks the page files (the `pages` folder of
the content folder on `main`, which this branch no longer holds)
and the home photo `src/assets/don-coleman.jpg` from it with `git archive`, creates drafts only, and is safe
to run again. Each round has three steps, printed under "Preview round:" or "Production round:" and written
to a log under `.cache/operations/` (named `migrate-pages-<time>.log`; no token, header value or preview
address is written to it), so nothing is recorded by hand:

1. The model step, `scripts/operations/page-model.ts`: it changes the pages' `path` rule to the new one
   (adding `interactive`, `500` and `pages` to the refused words). EmDash's field update stores whatever
   rule it is sent, so the step reads the stored rule and goes on only if it is one of the two earlier
   committed rules (slice 6's, commit aeddbb98, or slice 8's, commit 2f32aa34) or already the new one,
   sends the whole new rule, reads it back and stops the round if the read-back differs. The line reads
   "Path rule: changed" or "Path rule: already set". This is the record of the model change: it is made
   on each database by this script, because the seed only applies to a fresh database.
2. The migration: the eight pages as drafts, then the header menu (Home, Writing, Projects, About, Contact)
   and the footer menu (Privacy policy, Terms of use, Technology). Work with me is in neither menu. The
   report gives each page's counts of paragraphs, headings, list items, links and pictures in the file and
   in the entry; every difference is named with the change that accounts for it, and an unexplained one
   stops the script.
3. What is left for Don's hands, listed from the migration's report (a picture's missing alt text, a
   construct the tool could not map).

The order is the backup first (`bash scripts/operations/backup-content.sh`, backup A), then preview, a pause,
then production, in one run. Production runs only after a preview round with no error and a typed `yes`, from the
commit already read. Run it as
`EMDASH_PREVIEW_URL=<branch preview alias> bash scripts/operations/migrate-pages.sh`, with the environment variables named in the script's header
(`EMDASH_PREVIEW_TOKEN`, `EMDASH_PREVIEW_HEADERS`, `EMDASH_TOKEN`, `EMDASH_HEADERS`); "Getting the script
through Cloudflare Access", above, says how to get the headers. If the run stops at the pause or the preview
round fails, nothing touches production, and the next run starts again with the preview round, which skips
what it already wrote. A page that exists is skipped even if its picture did not upload, so after a picture error or an unexplained
count difference the script says to delete that draft and its menu link in the admin first and then run it again; a menu link whose
page was deleted stops the menu step with `menu-stale` until its link is deleted too. After the switch merges, `main` holds no page files, so a later run names a commit
that does (the merge's first parent). Page and menu edits are frozen from the production round until the
address comparison after the deploy passes. After the pages are published on production, take backup B with
the same backup script, before the merge.

**Going back.** After the preview round: delete the preview drafts and menu items in the preview admin and
run the round again, or roll the preview database back with Time Travel. After the production round and
before the merge: delete the production drafts and menu items in the admin, or restore production to
backup A (backup B once the pages are published) with Time Travel, and run the round again. Restoring is
judged successful when the `pages` collection and both menus read back as they were (no page entries, no
menu items). After the merge: revert the pull request in a normal pull request; it brings back the page
files, the landing files, `public/_redirects` and the sitemap routes, and the entries stay in the database
unread. A revert made after the freeze ended is made the same day as the failure it answers and carries
that day's page or menu changes, copied from the public site into the files by an agent. The `path` rule can
stay as it is after a revert: the old code does not read it. Once this slice has merged, reverting slice 10
alone is no longer supported.

## Editing Now, a reading path or a career step

Since slice 11 these are entries in the EmDash admin, like posts, projects and pages: there is no file to
edit, no pull request, no build and no agent in the path. Don writes, previews and publishes each one
himself, and it is live within a minute of publishing (see "After a publish"). `docs/content-model.md`
says what each field is for. An agent can leave a draft; only Don publishes.

**Now.** In the admin, open Now. The home page shows the newest published entry, so to change Now, add a
new entry (or edit the published one) and publish it. Set `updated` (the date shown), the four one-line
fields (`working_on`, `reading`, `mba_research`, `ai_experiments`) and the "open to" line. The "open to"
line is two fields: `open_to` is the sentence and `open_to_link_label` is the words in it that link to the
contact page. The home page draws the line only when both hold text, so fill in both. The page makes the
link itself, so it cannot break.

**A reading path.** Open Reading paths. Each path has a title, a one-sentence description, a position from
1 to 4 and one to five items. An item is a kind (post or project) and that entry's address (its slug), typed
in reading order. A renamed post or project is followed through EmDash's redirect (at most three steps), as
`docs/content-model.md` says, and the home page leaves out an item it cannot find or that is not published,
so check the path after deleting or unpublishing a post or a project.

**A career step.** Open Career steps. Each step has a role, an organization, a start and end month
(`2021-03`, or `present` for the end), the scope, and optional lists of achievements, leadership items and
awards (an award link must be an https address). Related posts are picked from the posts. The timeline puts
the newest start first, and the newest is the current role.

**Preview, then publish.** Use the admin's preview button before publishing. The preview Worker has its own
copy of the content, so a change made there does not reach the public site; publish on the preview first
when you want to see the page drawn, then make the same change on production. Publishing purges the
collection's tag (see "After a publish").

**Conventions, not checks.** These rules used to fail the build when a file broke them. Nothing checks them
now; they are Don's to keep when he edits:
- Don's job title appears only on the About page, never in other copy; describe what he leads instead.
- There is one current role, the newest step, and it is the only step with no end month.
- There are at most four reading paths, at positions 1 to 4, and each item appears once.
- There is one Now entry that matters: the newest published one is shown, so unpublish the old one if you
  add another.
- `updated` is not in the future.
- A step's end month is not before its start month.

**Where the first entries came from, and the script.** The seven career steps, two reading paths and the
Now entry were moved from files by `scripts/operations/migrate-home-about.sh`, which Don runs in a real
terminal. It asks for a typed `yes` before each round, reads the files from one commit of `main` (it
prints which) with `git archive`, creates drafts only, and is safe to run again: an entry that already
exists is left alone, so a second run creates nothing. A run that stops part way exits with a plain message
saying what failed; run it again once the cause is fixed. Run it as

```
EMDASH_PREVIEW_URL=<branch preview alias> bash scripts/operations/migrate-home-about.sh
```

with the environment variables named in the script's header (`EMDASH_PREVIEW_TOKEN`, `EMDASH_PREVIEW_HEADERS`,
`EMDASH_TOKEN`, `EMDASH_HEADERS`). Both sites sit behind Cloudflare Access ("Getting the script through
Cloudflare Access", above, says why), so sign in to each with `cloudflared` and export its headers. The branch
alias is the one placeholder: the pull request body names it.

```
cloudflared access login https://<alias>-dcc-web.drc-dev.workers.dev
export EMDASH_PREVIEW_HEADERS="cf-access-token: $(cloudflared access token -app=https://<alias>-dcc-web.drc-dev.workers.dev)"
cloudflared access login https://www.doncoleman.ca/_emdash/admin
export EMDASH_HEADERS="cf-access-token: $(cloudflared access token -app=https://www.doncoleman.ca/_emdash/admin)"
```

The order is backup A first (`bash scripts/operations/backup-content.sh`), then the preview round,
a pause for you to read the drafts there and publish them, then production. The script prints, for each
round, one "Created ..." line and the report lines to act on: a reading path item or a related post that is
missing on that site (`path-item`, `relation`), an award link that is not https (`award-link`) and a Now
body that did not split into its sentence and link label (`now-link`; fill in the two fields by hand). It
writes everything printed to `.cache/operations/migrate-home-about-<time>.log`, with every token, header
value and the preview address removed. That log is the record: write nothing down by hand. After the switch
merges, `main` holds no content files, so a later run names a commit that does, the merge's first parent
(`<merge>^1`).

**The freeze.** Career steps, reading paths and Now are frozen from the moment Don starts the production
round until the agent posts a passing address comparison after the deploy. Don keeps the freeze; no tool
enforces it. Frozen means no change to those three collections' files on `main`, and no edit, publish,
unpublish or delete of their entries in the production admin, apart from the repairs listed after the round.
A change that cannot wait (an urgent Now edit) is made before the merge in both places the same day: a
content pull request to the file and the same edit to the entry, which is then read again. After the merge
the file no longer matters, and an urgent edit is made in the admin only.

**Going back.**
- After the preview round: delete the preview drafts in the preview admin and run the round again, or roll
  the preview database back with Time Travel.
- After the production round and before the merge: nothing public reads the three collections from EmDash
  yet. Delete the drafts or entries in the production admin, or restore production to backup A (backup B once
  the ten entries are published) with Time Travel, and run the round again.
- After the merge: revert the pull request through the normal release gate. It brings back the content
  files, the readers and the second test server. Entries edited in the admin after the merge are not in the
  files, so a revert made after the freeze ended is made the same day as the failure and carries that day's
  changes, copied from the public site into the files by an agent. The entries stay in the content database,
  but no page reads them while reverted, and Don does not edit or publish these entries while reverted.
