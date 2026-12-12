# Operations

How to back up the content database and the media bucket, how to restore them, how to copy
production content to local development and the preview, and
the two routines that touch production: an EmDash upgrade and a content-model change.

Everything here is run by Don, on his own machine, when he chooses. Agents never run a backup,
a restore, a `content:pull` or any command that writes to the Cloudflare account, a remote
database or an R2 bucket (the constitution, Principle V). Cloudflare and EmDash steps below come from their
current docs, cited where they appear. Where a docs page does not say something, this page says
so instead of guessing.

The two production resources are the content database `dcc-web-content` (Cloudflare D1) and the
media bucket `dcc-web-media` (Cloudflare R2). The shared preview uses `dcc-web-content-preview`.
All authored content is in EmDash and none is left in files, so a lost or damaged database is the one way to
lose content. The backups below are the recovery path.

## Known risks

- **EmDash releases often.** A release comes every week or two. The markup and default styles of the built-in code
  and image blocks come from EmDash and can change in a minor release. The fixture seed holds one of each
  built-in block the site uses, so the accessibility and CSP checks show a change at an upgrade. See
  "Upgrading EmDash".
- **A built-in block can fail the strict CSP or the accessibility gate.** If one does, that one block gets a site
  renderer, because those gates outrank the rule that a body uses only built-in blocks.
- **Project stories can drift from the four-part shape.** Nothing checks a story's shape. The shape is written down in
  `docs/writing.md`, and Don reads every story before publishing.
- **The model can differ between databases.** Production, the preview and local databases each hold the model, so
  they can drift. The committed baseline and "Changing the content model on production" are the cover.
- **A bad publish has no gate.** A publish reaches production with no CI run. Templates leave out what they cannot
  use, revisions record changes, and a preview link shows a draft first.
- **Cloudflare Images has a free allowance.** Pictures are resized on request by Cloudflare Images. The free
  plan includes 5,000 unique transformations a month. Past it, new transformations fail with error 9422, ones
  already cached keep working, and nothing is charged
  (https://developers.cloudflare.com/images/pricing/). The site has few pictures, so watch the allowance.
- **Cloudflare can refuse a save on Workers Free.** If it does, Don cannot save or publish until the plan changes.
- **Previews are not edge-cached.** Branch previews on `workers.dev` show uncached timings, so the performance
  budget is judged on production.
- **Worker Previews are in open beta.** A fault in the feature, or a mistake in the `previews` block of the Worker
  configuration, is closer to production than a separate preview Worker was.

## Edge protections

These are dashboard settings Don made by hand on 2026-10-09, for
issue #91. They are recorded here for reference. `pnpm setup:check` does not check them.

### API rate-limiting rule

**What it is for**
Stops one address from hammering the public API. Without a per-sender limit in the Worker, this rule and
the contact form's Turnstile check are the limits on contact abuse; this rule keeps abusive traffic from reaching the Worker at all.

**Where it is**
Cloudflare dashboard → the zone → Security → WAF → Rate limiting rules. There is one rule, which is
all the Free plan allows. It matches "URI Path starts with `/api/`" (the Free plan matches on path
only, not on host and path together), counts requests per IP over a 10-second period, and blocks the
address for 10 seconds once it is past the limit. The request threshold is Don's choice, set in the
dashboard, and is deliberately not published here.

**How it was confirmed**
On 2026-10-09 a burst of requests to an `/api/` path returned 429 once it went past the threshold.

**Why it covers the whole API**
It is a rule on the zone, so it only sees requests that arrive through the zone. Every public
address of `dcc-web` is in the zone, because its `workers.dev` address is off and its preview and
version addresses on `workers.dev` answer only to Don and the service token (Access, see "Preview Access" under "Live check"). Turning `workers_dev` on, or removing Access, would put traffic outside
the rule.

**Constitution principle**
IV (Architecture) and VII (Access and Security). A zone rule is not Worker
configuration, which is why it is set in the dashboard rather than in `wrangler.jsonc`.

### HTTP DDoS attack alert

**What it is for**
Emails Don when Cloudflare mitigates an HTTP DDoS attack on the zone.

**Where it is**
Cloudflare dashboard → the account's Notifications (`dash.cloudflare.com/<account-id>/notifications`).
The HTTP DDoS Attack Alert was saved there on 2026-10-09.

**Constitution principle**
VII (Access and Security).

### Plan tier

**What it is**
The account is on Workers Free. That was Don's decision on 2026-10-04.

**Where it is**
Only Don changes the tier, and billing would tell him if it changed, so there is no `setup:check`
item for it.

**Constitution principle**
VIII (Cost Ceiling) — the free-plan limits apply, and Workers Free costs nothing.

## Live check

`pnpm setup:check` reads the live account and reports eight items. Each reads state and never changes it.

| Item | What it confirms |
|---|---|
| `live-hosts` | `www.doncoleman.ca` serves the site. The bare domain and plain `http` redirect to it with a 301. Every HTTPS response carries HSTS. |
| `preview-access` | The newest version address and the open pull request's preview answer with a sign-in redirect. |
| `admin-access` | Access guards `/_emdash`, the media path has a Bypass policy, and an anonymous request to the admin goes to Access. |
| `contact-email` | The destination address is verified, and Email Routing is ready on `drc.dev`. |
| `contact-bindings` | The two question databases, the Turnstile widget, the Worker secret names, the site key variable and the deploy commands. |
| `content-database` | The two content databases in WNAM, with the IDs in `wrangler.jsonc`. |
| `media-bucket` | The two R2 buckets, named in `wrangler.jsonc`. |
| `session-store` | The two KV namespaces, with the IDs in `wrangler.jsonc`. |

The check reads secret names only, never a value. A check that cannot reach Cloudflare, or whose token lacks a
permission, says "could not check" and names the permission. It is never shown as complete.

### Local credentials

Copy `.env.example` to `.env` and fill it in. The values stay in that gitignored file. The token is a read-only
Cloudflare API token that only Don holds, scoped to the account and the `doncoleman.ca` and `drc.dev` zones. It
needs these permissions:

- Zone: Read, and Zone Settings: Read on `drc.dev`.
- Account: Workers Scripts Read, Workers Builds Configuration Read, D1 Read, Turnstile Sites Read, Email Routing
  Addresses Read, Workers R2 Storage Read, Workers KV Storage Read, and Access: Apps and Policies Read.

Permission names are as Cloudflare lists them at
<https://developers.cloudflare.com/fundamentals/api/reference/permissions/>. Wrangler would use this token instead
of Don's dashboard login, so every Wrangler command that writes passes `--env-file /dev/null`.

### Workers Builds

The `dcc-web` Worker builds production from `main` and builds every other branch with Worker Previews. In
Settings, Builds, the build command is `pnpm run build`, the production deploy command is
`pnpm run deploy:production`, and the preview command is `pnpm run deploy:preview`. Preview builds are on.
`PUBLIC_TURNSTILE_SITE_KEY` is a build variable, set for production and for previews.

`deploy:preview` derives an alias from the branch name, applies the preview migrations and runs
`wrangler preview`. It refuses to run on `main`. The preview address is
`https://<alias>-dcc-web.<subdomain>.workers.dev`. The Workers Builds API token may need the Workers AI
permission, so the preview build can deploy the `AI` binding.

### Pipeline secrets

`CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` are the Access service token the CI crawl sends to read a
preview. Set both under Actions secrets and under Dependabot secrets, because a Dependabot pull request reads only
the Dependabot copies. A fork pull request gets none.

### Preview Access

Preview and version addresses on `workers.dev` answer only to Don and the service token. In the dashboard that is
Workers and Pages, `dcc-web`, Access, Previews only. The second layer is `X-Robots-Tag: noindex` on every
response outside production (`src/lib/header-middleware.ts`, and `public/_headers` for static files on a
`workers.dev` host). The CI crawl asserts that header on every page.

Never add a `Disallow` rule to `public/robots.txt` in its place. A crawl block hides the header, and a page
already indexed can still show in results. If a preview address was indexed, ask for removal in Google Search
Console. The check cannot see a search index.

### Contact bindings

- **Databases.** `dcc-web` and `dcc-web-preview` are created in Western North America (`wnam`). D1 cannot keep
  data only in Canada, and the location cannot be changed after creation. The preview database is shared by every
  branch preview and keeps its name because D1 has no rename.
- **Turnstile widget.** `dcc-web contact`, mode Managed, hostnames `doncoleman.ca`, `www.doncoleman.ca` and
  `drc-dev.workers.dev`.
- **Worker secret.** `TURNSTILE_SECRET_KEY`, put with `wrangler secret put` on `dcc-web`, and in the Previews
  Base config with `wrangler preview base-config secret put --worker-name dcc-web`. Previews take bindings and
  variables from the `previews` block of `wrangler.jsonc`. Wrangler rejects `secrets` there, which is why this
  one lives in the dashboard config. A replaced secret reaches existing previews only when they are rebuilt.
- **Deploy.** The Worker has no Cron Trigger, and the check reports one as a problem.

### Zone HSTS

The zone sets HSTS under SSL/TLS, Edge Certificates: Max Age 6 months, subdomains on, Preload off. Cloudflare adds
the header to every HTTPS response on both hosts, and the zone value replaces the header the site sends. Plain
HTTP responses carry none. Two fallbacks cover the setting being off: `public/_headers` and `worker/src/http.ts`.
Both send `max-age=31536000; includeSubDomains`, and the two must stay identical. Preload waits until every
subdomain is known to serve HTTPS.

### Bare domain

`wrangler.jsonc` attaches the `www` Custom Domain. The bare domain stays out of the config. It has a proxied
`AAAA doncoleman.ca 100::` placeholder record and a redirect rule with the filter `http.host eq "doncoleman.ca"`,
the expression `concat("https://www.doncoleman.ca", http.request.uri.path)`, status 301 and Preserve query string
on. Cloudflare will not attach a Custom Domain to a name that already has a record, so `www` has none.

### Email Routing

The contact form sends from an address on `drc.dev` to the contact address on `doncoleman.ca` through the
`send_email` binding. `wrangler.jsonc` names both.
Email Routing must be on for `drc.dev` with no DNS warnings, and the destination address must be verified before
a deploy that carries the binding. The mail records of `doncoleman.ca` are not touched.

### CMS resources

| Resource | Production | Preview |
|---|---|---|
| D1 content database | `dcc-web-content` | `dcc-web-content-preview` |
| R2 media bucket | `dcc-web-media` | `dcc-web-media-preview` |
| KV session store | `dcc-web-session` | `dcc-web-session-preview` |

The D1 databases and R2 buckets are created in `wnam`. D1 and KV IDs are in `wrangler.jsonc`, at the top level for production and under `previews`
for preview. The bucket names are fixed there. The two environments must differ, so a preview never touches live
content.

### Access applications

Two self-hosted applications cover `www.doncoleman.ca`:

- `dcc-web admin`, path `_emdash`. The policy is Allow, with Don's address only. The check does not read the
  emails, so confirm there is one.
- `dcc-web media`, path `_emdash/api/media/file`. The policy is Bypass for Everyone, so public pages can show
  uploaded images. Bypass cannot use an email rule.

### Web Analytics

Cloudflare Web Analytics runs for the `doncoleman.ca` zone with automatic setup. It collects no cookies and no
personal data. Injection happens only on responses Cloudflare proxies for the zone, so `www.doncoleman.ca` gets
the beacon and branch previews on `workers.dev` do not. No check covers it.

## Going back

There is no file content to return to. Recovery of content is a restore from backup (see "Restoring"), which rewinds
all content to the chosen point, not one entry. A code change is reverted by pull request. A content-model change is
undone by a further model change, made the way "Changing the content model on production" describes.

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

This section describes what a restore involves. The restore drill (`scripts/operations/restore-drill.sh`) proved parts of it on scratch
resources on 2026-12-04. A restore of production itself is a different act and has not been done.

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

The media check in the drill proves every object named in production's `media` table copied intact. It does
not cover an object in a bucket that no `media` row names, because `wrangler r2 object` has no list command.
The `backups/` prefix EmDash may write to the media bucket is in that gap. The drill also did not prove that
the restored database works under a running site (a binding pointed at it and a page loaded), or that
restoring production in place behaves as the scratch restore did.

Pair each recovery point with the application version, the media copy and the key it belongs to.

Restoring content never rewinds the questions usage bucket, because the questions database is separate from
`dcc-web-content`.

Unknown: this page has not been written from a real production restore, so the order of steps
under a live outage (who stops writes, how long the site would read an empty database) is not
tested. The first time it happens, write down what was done.

## Copying content between environments

`pnpm content:pull` copies production content (entries, drafts, revisions and media; not users,
tokens or plugin data) to local development or to the shared preview, using EmDash's own site
export and site import. Run `pnpm content:pull --help` for the options; the script is the source
of the exact steps. The remote runs (production to preview) have not been done yet.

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
nothing on a live site. Don runs every step below that touches a deployed site, because no agent
holds a token. `scripts/operations/model-change.ts` is the routine; run it from the repository
root. Its header lists the commands and what it guarantees.

1. Take a backup (see Backups). Removing a field deletes its column and values, and a JSON export
   cannot bring them back.
2. Additive changes first (a new collection or an optional field), before the code that uses them.
   Make them in the admin under Content Types, or with `emdash schema add-field <collection> <field>
   --type string --label "..." --url <site>`. Those commands are not idempotent: check with
   `emdash schema list` or `get` first and stop at the first error.
3. Deploy the code that uses the change.
4. Removals last, after the code no longer reads the field. Rehearse on the shared preview, then
   do production, with a backup before each:
   `node scripts/operations/model-change.ts remove-field --to preview --preview-url <alias> <collection> <field>...`
   then
   `node scripts/operations/model-change.ts remove-field --to production <collection> <field>...`.
   The preview uses `EMDASH_PREVIEW_TOKEN` and production uses `EMDASH_TOKEN`, never swapped.
   Production asks for the database name typed and takes its address from `wrangler.jsonc`; the preview path is the one that refuses a version address. The script checks
   that every named field exists before it removes any, and stops at the first error.
5. Take a backup again, then rebuild the baseline from that dump:
   `node scripts/operations/model-change.ts baseline <backup directory>`. It loads the dump into a
   temporary SQLite database outside the repository, runs `emdash export-seed`, drops the content,
   writes `seed/seed.json` and regenerates `emdash-env.d.ts`. It refuses a dump directory inside the
   repository. Its log is `.cache/operations/model-change-<stamp>-<id>.log`.
6. Commit `seed/seed.json`, `emdash-env.d.ts` and the change to the field tables in
   `docs/content-model.md` in one pull request with the code that depends on them. If you edit
   `seed/seed.json` by hand instead, run `node scripts/operations/model-change.ts types` to
   regenerate the types file from it.

Starter sections (the entries in `sections` in `seed/seed.json`, now `project-story` and `comparison`)
are added to a deployed site the same way, by Don, preview first. Seed changes do not reach a live
database by themselves:

1. Take a backup (see Backups).
2. Check the preview, which only reads: put the Access headers in `EMDASH_HEADERS` (one `Name: value`
   per line) and the preview token in `EMDASH_PREVIEW_TOKEN`, then run
   `node scripts/operations/model-change.ts add-sections --to preview --preview-url https://<alias>-dcc-web.drc-dev.workers.dev --check`.
   It prints one line per section (`comparison: missing`) and a `Checked:` summary.
3. Run the same command without `--check`. It creates only what is missing and never updates or deletes,
   so a section Don has edited is left alone and a re-run creates nothing. Lines read `created` or
   `already present`, then a `Done:` summary and a `Next:` line.
4. Take a backup, then do production with `EMDASH_TOKEN`:
   `node scripts/operations/model-change.ts add-sections --to production --check`, then the same without
   `--check`. A real production run asks for the database name, `dcc-web-content`, typed. The address
   comes from `wrangler.jsonc`.
5. Optionally take a backup and run `baseline` on it. The API stores a created section as `source: "user"`
   (it cannot record `theme`), so `baseline` writes `user`. The first run also shows one known line:
   `project-story`'s `source` going from `theme` to `user`. Do not commit that diff in an unrelated
   pull request.

What the routine settled, found in E0 of `docs/complexity-review.md`:

- `emdash export-seed` does not reproduce the old hand-shaped `seed/seed.json` byte for byte. The
  model was the same (6 collections, 68 fields, same field order); only EmDash's format
  conventions differed. The export reproduces itself, so `seed/seed.json` now is the export of a
  database seeded from it, and a test pins that byte for byte.
- An export from a database with content also writes settings, bylines, taxonomy terms, menu items,
  widgets and redirects. The baseline is the model only, so `baseline` drops them. They are
  content, and content stays in the CMS.
- `emdash types --url <site>` writes a different file (and a `schema.json` next to it) from the
  committed `emdash-env.d.ts`, and needs a running site and a token. It is not used. The committed
  types file is EmDash's `generateProjectEnvTypes` output for `seed/seed.json`, which `types`
  writes and a test compares byte for byte.
- The first `baseline` run on a real production dump is a preview check for Don. A diff in
  `seed/seed.json` or `emdash-env.d.ts` from that run is model drift to bring back, not something
  to commit in an unrelated pull request.

## After a publish

Posts are drawn on request and cached at Cloudflare's edge for 7 days, with a further 30 days
during which the stored copy is served at once while a fresh one is drawn in the background (`src/config/cache.ts`). Every
page that shows posts carries the `posts` tag, and a post page and its question source also carry the
entry's own id. When a post is published, edited or unpublished, EmDash purges the `posts` tag and the
entry's id, so the post page, the listings, the home page, About, the feed and the sitemap draw the
change on the next request. Nothing is purged by hand.

Project stories work the same way. Every page that shows projects (a story, the Projects page, a
neighbouring story, the home page's Start here and the sitemap) carries the `projects` tag, and a story
also carries its entry's own id. Publishing, editing or unpublishing a project purges the `projects` tag
and the entry's id, so the change shows on the next request. Nothing is purged by hand.

Pages and menus work the same way (slice 9). Every cached page (a page, post, project story, listing or the assessment page) carries
the `pages` tag and the two menu tags, `emdash:menu:header` and `emdash:menu:footer` (the home page also carries `emdash:menu:home-buttons`), and a page also
carries its entry's own id (the home page also `posts` and `projects`, About also `posts`). Publishing,
editing or unpublishing a page purges `pages` and the entry's id; saving a menu purges its menu tag. So
a new link, a renamed link or a reordered menu shows on every page on the next request, not after a deploy.

Now, the reading paths and the career steps work the same way (slice 11). Publishing, editing or
unpublishing the Now entry purges the `now` tag, a reading path purges `reading_paths` and a career step
purges `career_steps`. The home page carries `now` and `reading_paths`, and About carries `career_steps`, so
the change shows on the next request. Nothing is purged by hand.

- A change that purges nothing still shows: a picture's alt text or caption edited in the media library
  shows after the 7-day lifetime ends, on the request after the background redraw (the first request after it still gets the stored copy and starts the redraw); a purge or a deploy shows it sooner. So does renaming a
  Tag's label in the admin: it purges only EmDash's `emdash:taxonomy:tag` tag, which no page carries, so
  the pills and the Projects filter show the new label only when the 7 days end, or after a deploy. (Assigning a Tag to an entry or
  removing it does purge the `projects` tag.)
- A change in code or files (topic settings, templates)
  arrives with a deploy, and a deploy starts with an empty cache (Cloudflare keys the Worker cache per Worker version, so a copy from an older version is never served), so it shows once the deploy is live.
- Restoring a revision purges nothing, and neither does changing media (see the first item above for alt text).
  Such a page may stay stale until its 7-day cache lifetime ends or the next deploy.
- A purge can be refused for rate. On Cloudflare's Free plan (the zone's plan) Cloudflare allows 5 purge requests a
  minute for the account, with a burst of 25. Workers Paid does not change this; Pro and higher zone plans allow more
  (https://developers.cloudflare.com/cache/how-to/purge-cache/). Cloudflare's page does not say what a refused
  purge returns. The earlier build notes found that EmDash does not retry one and no error shows, so a page can
  stay stale until its cache lifetime ends. Publish several entries in a row slowly, and if a page looks stale,
  publish it again (a missed purge is not self-correcting for up to 7 days: no visit corrects it inside that time).
- A signed preview link (`?_preview=`) is never stored and never reads a visitor's copy.
- Worker Previews are never cached, so on a preview address every change shows on the next request.

To write, preview and publish an entry in the admin, see `docs/writing.md`.
