#!/usr/bin/env bash
# Takes an offsite backup of the production content database and prepares the media bucket copy.
#
# Don runs this himself, from the repository root:
#   ! bash scripts/operations/backup-content.sh
# Agents never run it against a deployed site. It is tested only against a stub `pnpm`
# (tests/unit/scripts/backup-content.test.ts). Procedure: docs/operations.md.
#
# What it does:
#   1. Records the D1 Time Travel bookmark for dcc-web-content (read-only).
#   2. Writes EmDash's four-file dump ("Create an offsite D1 dump",
#      https://docs.emdashcms.com/guides/backups/) into ${BACKUP_DIR:-$HOME/Backups/dcc-web}/<UTC>/:
#      backup-schema.sql, backup-folders.sql, backup-data.sql, backup-indexes.sql. The search
#      index tables (_emdash_fts_*) and the sqlite_* and _cf_* tables are left out, as the guide does.
#   3. Checks for a line of 100,000 bytes or more (D1 refuses to import one) and says so.
#   4. Creates the dcc-web-media-backup bucket if it is missing (the only write to Cloudflare),
#      shows both buckets' object counts and prints the Super Slurper steps that refresh it.
#
# What it guarantees:
#   - It stops before any Cloudflare call unless it is in this repository, on the .nvmrc Node major,
#     `jq` is installed, and Wrangler is signed in with the dashboard (OAuth) login.
#   - It reads only dcc-web-content (the name comes from wrangler.jsonc and must be exactly that),
#     with exports, Time Travel info and SELECT queries. It never runs --file, d1 create/delete/import.
#   - The dump goes outside the repository: a BACKUP_DIR inside the working tree (a symlink into it
#     included) is refused, so no dump can be committed.
#   - It never prints or logs a secret or a row. The log in .cache/operations/ holds file names,
#     sizes and counts only. The dump holds site content and user rows: keep it private (mode 700/600).
#   - It never uses `wrangler versions secret put` or `wrangler versions deploy`. Every Wrangler call
#     carries `--env-file /dev/null`, so the read-only token in the repository .env cannot override
#     the dashboard login.
# Pass --yes to skip the account confirmation (the restore drill does).
set -eEuo pipefail

readonly D1_PROD="dcc-web-content"
readonly R2_PROD="dcc-web-media"
readonly R2_BACKUP="dcc-web-media-backup"

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
assume_yes=""
[ "${1:-}" = "--yes" ] && assume_yes=1

say() { printf '%s\n' "$*"; }
refuse() {
  printf '\nStopped before changing anything: %s\n' "$*" >&2
  exit 1
}

# ---- Guards: nothing below this block runs unless every one passes ----------------------------

[ "$(pwd -P)" = "$root" ] || refuse "run this from the repository root ($root), not from $(pwd -P)."
grep -q '"name": *"dcc-web"' "$root/package.json" 2>/dev/null || refuse "this is not the dcc-web repository."

want_node="$(tr -d '[:space:]' < "$root/.nvmrc")"
have_node="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
[ "$have_node" = "$want_node" ] || refuse "Node $want_node is required (.nvmrc) and this shell has Node ${have_node:-none}. Run: source ~/.nvm/nvm.sh && nvm use"

command -v jq > /dev/null 2>&1 || refuse "jq is required (the EmDash backup guide uses it). Install it with: brew install jq"

# The database name is read from wrangler.jsonc (top level = production) and must be the production one.
db="$(node --input-type=module -e '
import { readFileSync } from "node:fs";
import { stripJsonc } from "./scripts/lib/jsonc.ts";
const c = JSON.parse(stripJsonc(readFileSync("wrangler.jsonc", "utf8")));
const d = (c.d1_databases || []).find((x) => x.binding === "CONTENT_DB");
if (d) console.log(d.database_name);
' 2>/dev/null || true)"
[ "$db" = "$D1_PROD" ] || refuse "wrangler.jsonc names the top-level CONTENT_DB \"${db:-nothing}\", and this script only backs up \"$D1_PROD\"."

# Where the dump goes: outside the working tree, always.
backup_base="${BACKUP_DIR:-$HOME/Backups/dcc-web}"
resolved="$(node -e '
const fs = require("node:fs"), path = require("node:path");
let p = path.resolve(process.argv[1]); const rest = [];
while (!fs.existsSync(p)) { rest.unshift(path.basename(p)); p = path.dirname(p); }
console.log(path.join(fs.realpathSync(p), ...rest));
' "$backup_base")"
case "$resolved/" in
  "$root"/*) refuse "BACKUP_DIR ($resolved) is inside the working tree ($root). A dump must never sit where it could be committed; choose a directory outside the repository." ;;
esac

# The repository .env holds a read-only token. Wrangler must use the dashboard login instead.
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL

wr() { pnpm exec wrangler "$@" --env-file /dev/null; }

whoami_json="$(wr whoami --json 2>/dev/null)" || refuse "Wrangler is not signed in. Run: pnpm exec wrangler login --env-file /dev/null   then run this script again."
auth_type="$(printf '%s' "$whoami_json" | jq -r 'if .loggedIn then .authType else "none" end')" || auth_type="none"
[ "$auth_type" = "OAuth Token" ] || refuse "Wrangler is signed in with \"$auth_type\", not the dashboard login. Run: pnpm exec wrangler login --env-file /dev/null"
who="$(printf '%s' "$whoami_json" | jq -r '"\(.email) / \([.accounts[]?.name] | join(", "))"')"

say "This script reads the production content database \"$D1_PROD\" and writes a backup under $resolved."
if [ -z "$assume_yes" ]; then
  # Terminal only: the identity is an email address. Under --yes the caller (the restore drill) has
  # already shown it and tees this script's output into its log, so it is not printed again.
  say "Wrangler is signed in as: $who"
  printf 'Is that the right Cloudflare account? Type yes to continue: ' >&2
  read -r answer || answer=""
  [ "$answer" = "yes" ] || refuse "you did not type yes."
fi

# ---- Logging: names, sizes and counts only ----------------------------------------------------

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
log_dir="$root/.cache/operations"
log_file="$log_dir/backup-$stamp.log"
mkdir -p "$log_dir"
log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >> "$log_file"; }

dump_dir="$resolved/$stamp"
umask 077
mkdir -p "$resolved"
mkdir "$dump_dir" || refuse "$dump_dir already exists."
log "start: guards passed, dump directory $dump_dir"

current_step="start"
fail_step() {
  local code=$?
  trap - ERR
  printf '\nStep failed: %s (exit %s).\n' "$current_step" "$code" >&2
  printf 'The backup in %s is incomplete (it has no COMPLETE marker); do not rely on it. Nothing was deleted. Fix the cause shown above and run this script again.\n' "$dump_dir" >&2
  log "FAILED: $current_step (exit $code)"
  exit "$code"
}
trap fail_step ERR
step() { current_step="$1"; log "run: $1"; say "- $1"; }

# ---- Time Travel bookmark ---------------------------------------------------------------------

say ""
say "Database ($D1_PROD)"
step "d1 time-travel info $D1_PROD"
tt_json="$(wr d1 time-travel info "$D1_PROD" --json)"
bookmark="$(printf '%s' "$tt_json" | jq -r '.bookmark // empty')"
[ -n "$bookmark" ] || { current_step="read the Time Travel bookmark"; false; }
{
  printf 'D1 Time Travel bookmark for %s taken just before this dump (%s):\n%s\n\n' "$D1_PROD" "$stamp" "$bookmark"
  printf 'Restore the database in place with:\n  pnpm exec wrangler d1 time-travel restore %s --bookmark %s --env-file /dev/null\n' "$D1_PROD" "$bookmark"
} > "$dump_dir/time-travel-bookmark.txt"
say "  bookmark recorded in time-travel-bookmark.txt"
log "bookmark recorded (time-travel-bookmark.txt)"

# ---- The four-file dump -----------------------------------------------------------------------

# User tables, search index tables left out; media_folders is exported on its own so folders
# import before the media rows that reference them.
step "d1 execute (read-only) list the user tables"
table_sql="SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB '_emdash_fts_*' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name <> 'media_folders' ORDER BY name"
tables_json="$(wr d1 execute "$D1_PROD" --remote --json --command "$table_sql")"
tables=()
while IFS= read -r name; do tables+=("$name"); done < <(printf '%s' "$tables_json" | jq -r '.[0].results[] | .name')
[ "${#tables[@]}" -gt 0 ] || { current_step="the table list was empty"; false; }
table_flags=()
for name in "${tables[@]}"; do
  printf '%s' "$name" | grep -Eq '^[A-Za-z0-9_]+$' || { current_step="a table name has unexpected characters"; false; }
  table_flags+=("--table=$name")
done
log "${#tables[@]} tables to export (plus media_folders)"
say "  ${#tables[@]} tables, plus media_folders"

step "d1 export schema -> backup-schema.sql"
wr d1 export "$D1_PROD" --remote --no-data --output="$dump_dir/backup-schema.sql" --table=media_folders "${table_flags[@]}" > /dev/null
step "d1 export media_folders rows -> backup-folders.sql"
wr d1 export "$D1_PROD" --remote --no-schema --output="$dump_dir/backup-folders.sql" --table=media_folders > /dev/null
step "d1 export data -> backup-data.sql"
wr d1 export "$D1_PROD" --remote --no-schema --output="$dump_dir/backup-data.sql" "${table_flags[@]}" > /dev/null

step "d1 execute (read-only) indexes and triggers -> backup-indexes.sql"
index_sql="SELECT sql FROM sqlite_master WHERE type IN ('index','trigger') AND sql IS NOT NULL AND name NOT GLOB '_emdash_fts_*' AND name NOT GLOB '_cf_*' AND tbl_name NOT GLOB '_emdash_fts_*' AND tbl_name NOT GLOB '_cf_*' ORDER BY name"
wr d1 execute "$D1_PROD" --remote --json --command "$index_sql" | jq -r '.[0].results[] | .sql + ";"' > "$dump_dir/backup-indexes.sql"

say ""
say "Files in $dump_dir"
for f in backup-schema.sql backup-folders.sql backup-data.sql backup-indexes.sql time-travel-bookmark.txt; do
  bytes="$(wc -c < "$dump_dir/$f" | tr -d ' ')"
  rows="$(grep -c '^INSERT' "$dump_dir/$f" || true)"
  say "  $f: $bytes bytes, $rows INSERT statements"
  log "file $f: $bytes bytes, $rows INSERT statements"
done

# D1 rejects a statement of 100,000 bytes or more, and every exported row is one line.
long_lines="$(cd "$dump_dir" && LC_ALL=C awk 'length($0) >= 100000 { print FILENAME ":" FNR }' backup-*.sql)"
if [ -n "$long_lines" ]; then
  say ""
  say "WARNING: these lines are 100,000 bytes or more, so importing that file into D1 fails (SQLITE_TOOBIG):"
  printf '%s\n' "$long_lines" | sed 's/^/  /'
  say "The files are still a usable offsite copy for sqlite3; D1 recovery uses Time Travel."
  log "long lines found: $(printf '%s' "$long_lines" | tr '\n' ' ')"
else
  say "  no line reaches 100,000 bytes"
  log "no line reaches 100,000 bytes"
fi
touch "$dump_dir/COMPLETE"

# ---- Media bucket copy ------------------------------------------------------------------------

say ""
say "Media buckets (R2)"
step "r2 bucket list"
r2_list="$(wr r2 bucket list)"
if printf '%s\n' "$r2_list" | sed -n -E 's/^name:[[:space:]]+(.*[^[:space:]])[[:space:]]*$/\1/p' | grep -Fxq "$R2_BACKUP"; then
  say "  $R2_BACKUP already exists"
else
  step "r2 bucket create $R2_BACKUP --location wnam"
  wr r2 bucket create "$R2_BACKUP" --location wnam < /dev/null > /dev/null
  say "  $R2_BACKUP created (first run)"
fi
for b in "$R2_PROD" "$R2_BACKUP"; do
  step "r2 bucket info $b"
  info="$(wr r2 bucket info "$b" --json)"
  count="$(printf '%s' "$info" | jq -r '.object_count // "unknown"')"
  size="$(printf '%s' "$info" | jq -r '.bucket_size // "unknown"')"
  say "  $b: $count objects, $size"
  log "bucket $b: $count objects, $size"
done
trap - ERR

say ""
say "Refresh the media copy with Super Slurper (dashboard only; no token goes into this script):"
say "  1. Cloudflare dashboard > R2 data migration > Migrate files."
say "  2. Source provider: Cloudflare R2. Bucket: $R2_PROD, with the Access Key ID and Secret Access Key of Token A (below)."
say "  3. Destination bucket: $R2_BACKUP, with the Access Key ID and Secret Access Key of Token B (below)."
say "  4. Leave \"Overwrite files?\" at Overwrite (the default) so changed objects refresh; Skip would leave stale copies."
say "  5. Review, then Migrate files. Super Slurper never deletes from the source."
say "  6. When the job shows complete, the restore drill's per-object comparison (bash scripts/operations/restore-drill.sh) is the exact check."
say "     The bucket figures above are information only: Wrangler's r2 bucket info lagged a finished migration by more than 20 minutes."
say ""
say "R2 access keys (steps from https://developers.cloudflare.com/r2/api/tokens/); two tokens keep production read-only:"
say "  Token A: permission Object Read only, specific bucket $R2_PROD only (the source)."
say "  Token B: permission Object Read & Write, specific bucket $R2_BACKUP (the destination)."
say "           (The restore drill later copies $R2_BACKUP into a scratch bucket and prints the token it needs then.)"
say "  To create a token: R2 object storage > Overview > Account Details > Manage next to API Tokens > Create Account API token"
say "  (or Create User API token) > Permissions > choose the permission > scope it to the named bucket > Create Account API token."
say "  The page then shows an Access Key ID and a Secret Access Key, which are what Super Slurper asks for."
say "  \"You will not be able to access your Secret Access Key again after this step\", so copy both before leaving."
say "  The docs page does not say where Super Slurper shows its credential fields. Delete those tokens when the copy is done."
say ""

log "done"
say ""
say "Done. Offsite dump: $dump_dir"
say "Keep it private: it holds site content and user rows. Log: .cache/operations/backup-$stamp.log"
