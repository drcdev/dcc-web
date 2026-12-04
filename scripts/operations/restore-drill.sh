#!/usr/bin/env bash
# Restore drill: proves the offsite dump, D1 Time Travel and the media backup bucket really restore,
# using scratch resources only.
#
# Don runs this himself, from the repository root:
#   ! bash scripts/operations/restore-drill.sh
# Agents never run it against a deployed site. It is tested only against a stub `pnpm`
# (tests/unit/scripts/restore-drill.test.ts). Procedure and the drill record: docs/operations.md.
#
# Modes:
#   (none)              take a fresh backup (scripts/operations/backup-content.sh --yes), then drill.
#   --from <dir>        drill with an existing complete backup directory instead of taking one.
#   --resume-media      resume at the media comparison (after the Super Slurper copy), for when the
#                       dashboard copy outlasted a run. Needs the scratch resources from that run.
#   --cleanup           delete whichever scratch resources a stopped run left behind, nothing else.
#
# What it does:
#   1. Backup (or --from), then creates the scratch database dcc-web-content-drill and imports the
#      four files in EmDash's restore order (schema, folders, data, indexes; guide:
#      https://docs.emdashcms.com/guides/backups/) with `d1 execute --remote --file`.
#   2. Compares row counts table by table between dcc-web-content (read only) and the scratch
#      database. The search index tables (_emdash_fts_*) are left out: a restore has no search index.
#   3. D1 Time Travel on the scratch database: bookmark, a marker table, restore to the bookmark,
#      marker gone, counts still equal.
#   4. Creates the scratch bucket dcc-web-media-drill, then stops: Super Slurper is dashboard-only,
#      so the steps are printed and the script waits for Enter. Then, for every row of production's
#      media table, fetches the object from dcc-web-media, dcc-web-media-backup and dcc-web-media-drill
#      (`r2 object get --remote --file`, a read) and compares size and SHA-256. `r2 bucket info`
#      figures are printed for information only: they lag a finished migration.
#   5. Deletes both scratch resources. The scratch bucket must be emptied first in the dashboard.
#
# What it guarantees:
#   - Production and the preview are only read. Every call that creates, deletes, restores or writes
#     goes through drill_write, which refuses any name except the two scratch names
#     (dcc-web-content-drill for database verbs, dcc-web-media-drill for bucket verbs). The guard can
#     be tried without any Cloudflare call: --check-target <verb> <name>.
#   - It stops before any Cloudflare call unless it is in this repository, on the .nvmrc Node major,
#     `jq` is installed, and Wrangler is signed in with the dashboard (OAuth) login.
#   - A failed step or mismatch deletes nothing: it prints what is left in the account and the
#     command that removes it (--cleanup). A new run refuses while scratch resources exist.
#   - It never prints or logs a secret or a row. The log in .cache/operations/ holds steps,
#     durations, names and counts. Every Wrangler call carries `--env-file /dev/null`, so the
#     read-only token in the repository .env cannot override the dashboard login.
#   - It never uses `wrangler versions secret put` or `wrangler versions deploy`.
set -eEuo pipefail

readonly D1_PROD="dcc-web-content"
readonly R2_PROD="dcc-web-media"
readonly R2_BACKUP="dcc-web-media-backup"
readonly D1_DRILL="dcc-web-content-drill"
readonly R2_DRILL="dcc-web-media-drill"
readonly SELF="scripts/operations/restore-drill.sh"

# ---- The write guard: the only place a scratch name is accepted --------------------------------

# guard_target <verb> <name>: succeeds only for a database verb on D1_DRILL or a bucket verb on R2_DRILL.
guard_target() {
  local verb="${1:-}" name="${2:-}" want
  case "$verb" in
    d1-create | d1-delete | d1-import | d1-sql | d1-restore) want="$D1_DRILL" ;;
    r2-create | r2-delete) want="$R2_DRILL" ;;
    *)
      printf 'Refused: "%s" is not a verb this script may run.\n' "$verb" >&2
      return 1
      ;;
  esac
  if [ "$name" != "$want" ]; then
    printf 'Refused: %s on "%s". This script may only write to the scratch name "%s".\n' "$verb" "$name" "$want" >&2
    return 1
  fi
  return 0
}

if [ "${1:-}" = "--check-target" ]; then
  guard_target "${2:-}" "${3:-}"
  exit $?
fi

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"

mode="run"
from=""
while [ $# -gt 0 ]; do
  case "$1" in
    --from) from="${2:-}"; [ -n "$from" ] || { echo "--from needs a directory" >&2; exit 1; }; shift 2 ;;
    --resume-media) mode="resume"; shift ;;
    --cleanup) mode="cleanup"; shift ;;
    *) echo "Unknown argument: $1 (see the header of $SELF)" >&2; exit 1 ;;
  esac
done

log_file=""
say() {
  printf '%s\n' "$*"
  [ -z "$log_file" ] || printf '%s\n' "$*" >> "$log_file"
}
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

command -v jq > /dev/null 2>&1 || refuse "jq is required. Install it with: brew install jq"

db="$(node --input-type=module -e '
import { readFileSync } from "node:fs";
import { stripJsonc } from "./scripts/lib/jsonc.ts";
const c = JSON.parse(stripJsonc(readFileSync("wrangler.jsonc", "utf8")));
const d = (c.d1_databases || []).find((x) => x.binding === "CONTENT_DB");
if (d) console.log(d.database_name);
' 2>/dev/null || true)"
[ "$db" = "$D1_PROD" ] || refuse "wrangler.jsonc names the top-level CONTENT_DB \"${db:-nothing}\", and this drill only reads \"$D1_PROD\"."

dump_dir=""
if [ "$mode" = "run" ] && [ -n "$from" ]; then
  [ -d "$from" ] || refuse "--from $from is not a directory."
  dump_dir="$(cd "$from" && pwd -P)"
  for f in backup-schema.sql backup-folders.sql backup-data.sql backup-indexes.sql COMPLETE; do
    [ -e "$dump_dir/$f" ] || refuse "$dump_dir has no $f. Use a directory that backup-content.sh finished (it writes the COMPLETE marker)."
  done
fi

unset CLOUDFLARE_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL

# Every Wrangler call: dashboard login only (--env-file /dev/null), and never reads this script's input.
wr() { pnpm exec wrangler "$@" --env-file /dev/null < /dev/null; }

whoami_json="$(wr whoami --json 2>/dev/null)" || refuse "Wrangler is not signed in. Run: pnpm exec wrangler login --env-file /dev/null   then run this script again."
auth_type="$(printf '%s' "$whoami_json" | jq -r 'if .loggedIn then .authType else "none" end')" || auth_type="none"
[ "$auth_type" = "OAuth Token" ] || refuse "Wrangler is signed in with \"$auth_type\", not the dashboard login. Run: pnpm exec wrangler login --env-file /dev/null"
who="$(printf '%s' "$whoami_json" | jq -r '"\(.email) / \([.accounts[]?.name] | join(", "))"')"

# Scratch resources present now? (read only)
d1_exists() { wr d1 list --json | jq -e --arg n "$D1_DRILL" 'any(.[]; .name == $n)' > /dev/null; }
r2_exists() { wr r2 bucket list | sed -n -E 's/^name:[[:space:]]+(.*[^[:space:]])[[:space:]]*$/\1/p' | grep -Fxq "$R2_DRILL"; }

d1_have=""
r2_have=""
d1_exists && d1_have=1
r2_exists && r2_have=1

if [ "$mode" = "run" ]; then
  if [ -n "$d1_have" ] || [ -n "$r2_have" ]; then
    left=""
    [ -z "$d1_have" ] || left="$left $D1_DRILL (database)"
    [ -z "$r2_have" ] || left="$left $R2_DRILL (bucket)"
    refuse "scratch resources from an earlier run still exist:$left. Remove them with: bash $SELF --cleanup   (the scratch bucket must be emptied first: dashboard > R2 object storage > Overview > $R2_DRILL > Settings > Empty Bucket)."
  fi
elif [ "$mode" = "resume" ]; then
  [ -n "$d1_have" ] && [ -n "$r2_have" ] || refuse "nothing to resume: --resume-media needs both $D1_DRILL and $R2_DRILL from the earlier run, and one is missing. Run the whole drill again (bash $SELF), after bash $SELF --cleanup if one is left."
fi

case "$mode" in
  run) say "This script reads production ($D1_PROD, $R2_PROD) and writes only to the scratch resources $D1_DRILL and $R2_DRILL." ;;
  resume) say "Resuming at the media comparison. Only $D1_DRILL and $R2_DRILL are written." ;;
  cleanup) say "Deleting leftover scratch resources ($D1_DRILL, $R2_DRILL) only." ;;
esac
# The identity (an email address) goes to the terminal only, never to the log (the log is names, sizes and counts).
printf 'Wrangler is signed in as: %s\n' "$who"
printf 'Is that the right Cloudflare account? Type yes to continue: ' >&2
read -r answer || answer=""
[ "$answer" = "yes" ] || refuse "you did not type yes."

# ---- Logging ----------------------------------------------------------------------------------

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
log_dir="$root/.cache/operations"
mkdir -p "$log_dir"
log_file="$log_dir/restore-drill-$stamp.log"
: > "$log_file"
t0=$SECONDS
step_start=$SECONDS
current_step="start"
log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >> "$log_file"; }
step() {
  log "done: $current_step ($((SECONDS - step_start))s)"
  current_step="$1"
  step_start=$SECONDS
  log "run: $1"
  printf -- '- %s\n' "$1"
}
log "start: mode $mode, guards passed"

# ---- The one place that writes -----------------------------------------------------------------

d1_made=""
r2_made=""
[ -z "$d1_have" ] || d1_made=1
[ -z "$r2_have" ] || r2_made=1

# drill_write <verb> <name> [sql-or-file-or-bookmark]: refuses any name but the scratch ones.
drill_write() {
  local verb="$1" name="$2"
  shift 2
  guard_target "$verb" "$name" || exit 1
  case "$verb" in
    d1-create) wr d1 create "$name" ;;
    d1-delete) wr d1 delete "$name" --skip-confirmation ;;
    d1-import) wr d1 execute "$name" --remote --yes --file="$1" ;;
    d1-sql) wr d1 execute "$name" --remote --yes --json --command "$1" ;;
    d1-restore) printf 'y\n' | pnpm exec wrangler d1 time-travel restore "$name" --bookmark "$1" --json --env-file /dev/null ;;
    r2-create) wr r2 bucket create "$name" --location wnam ;;
    r2-delete) wr r2 bucket delete "$name" ;;
  esac
}

# ---- Failure reporting: say what is left, delete nothing ----------------------------------------

report_left() {
  printf '\nScratch resources that may still exist in your Cloudflare account:\n' >&2
  [ -z "$d1_made" ] || printf '  database %s\n' "$D1_DRILL" >&2
  [ -z "$r2_made" ] || printf '  bucket   %s\n' "$R2_DRILL" >&2
  if [ -z "$d1_made$r2_made" ]; then printf '  (none were created)\n' >&2; return; fi
  printf 'Remove them with: bash %s --cleanup\n' "$SELF" >&2
  printf 'The bucket must be emptied first (dashboard > R2 object storage > Overview > %s > Settings > Empty Bucket); --cleanup explains.\n' "$R2_DRILL" >&2
  printf 'Production and the preview were not changed.\n' >&2
  log "left: ${d1_made:+$D1_DRILL }${r2_made:+$R2_DRILL}"
}
fail_step() {
  local code=$?
  trap - ERR INT
  printf '\nStep failed: %s (exit %s).\n' "$current_step" "$code" >&2
  log "FAILED: $current_step (exit $code)"
  report_left
  exit "$code"
}
fail_run() {
  trap - ERR INT
  printf '\nDrill FAILED: %s\n' "$*" >&2
  log "FAILED: $*"
  report_left
  exit 1
}
on_int() {
  trap - ERR INT
  printf '\nInterrupted during: %s\n' "$current_step" >&2
  log "interrupted: $current_step"
  report_left
  exit 130
}
tmp_dir=""
cleanup_tmp() { [ -z "$tmp_dir" ] || rm -rf -- "$tmp_dir"; }
trap cleanup_tmp EXIT
trap fail_step ERR
trap on_int INT

# ---- Cleanup ------------------------------------------------------------------------------------

empty_bucket_steps() {
  say "The scratch bucket $R2_DRILL still holds the copied objects, and R2 will not delete a bucket that is not empty."
  say "Empty it in the dashboard (steps from https://developers.cloudflare.com/r2/buckets/delete-buckets/):"
  say "  1. R2 object storage > Overview, select $R2_DRILL."
  say "  2. Open the Settings tab, scroll to Empty Bucket, select Empty and confirm."
}

# cleanup_scratch: deletes whichever scratch resources exist; returns non-zero if one is left.
cleanup_scratch() {
  local left=0
  step "delete the scratch database $D1_DRILL"
  if d1_exists; then
    if drill_write d1-delete "$D1_DRILL"; then d1_made=""; else left=1; fi
  else
    say "  $D1_DRILL is not there"
    d1_made=""
  fi
  step "delete the scratch bucket $R2_DRILL"
  if r2_exists; then
    if drill_write r2-delete "$R2_DRILL"; then
      r2_made=""
    else
      empty_bucket_steps
      printf 'Press Enter once the bucket is empty (or Ctrl-D to stop and run --cleanup later): ' >&2
      if read -r _; then
        if drill_write r2-delete "$R2_DRILL"; then r2_made=""; else left=1; fi
      else
        left=1
      fi
    fi
  else
    say "  $R2_DRILL is not there"
    r2_made=""
  fi
  return "$left"
}

if [ "$mode" = "cleanup" ]; then
  if cleanup_scratch; then
    say "Done: no scratch resources remain. Log: .cache/operations/restore-drill-$stamp.log"
    exit 0
  fi
  fail_run "a scratch resource could not be deleted"
fi

# ---- Comparison helpers (read only) -------------------------------------------------------------

count_of() { # <database> <table>
  wr d1 execute "$1" --remote --json --command "SELECT count(*) AS n FROM \"$2\"" | jq -r '.[0].results[0].n'
}

tables=()
compare_counts() { # <label>
  local t p d bad=""
  say ""
  say "Row counts ($1)"
  printf '  %-30s %10s %10s\n' "table" "production" "scratch" | tee -a "$log_file"
  for t in "${tables[@]}"; do
    p="$(count_of "$D1_PROD" "$t")"
    d="$(count_of "$D1_DRILL" "$t")"
    if [ "$p" = "$d" ]; then
      printf '  %-30s %10s %10s\n' "$t" "$p" "$d" | tee -a "$log_file"
    else
      printf '  %-30s %10s %10s  MISMATCH\n' "$t" "$p" "$d" | tee -a "$log_file"
      bad="$bad $t"
    fi
  done
  [ -z "$bad" ] || fail_run "row count mismatch in:$bad. The scratch database differs from production, so a restore from this dump would lose data."
  say "  all ${#tables[@]} tables match (search index tables _emdash_fts_* are left out: a restore has no search index; EmDash rebuilds it on the first search request)"
}

# ---- Database part --------------------------------------------------------------------------------

if [ "$mode" = "run" ]; then
  if [ -z "$dump_dir" ]; then
    say ""
    say "Backup"
    step "take the offsite backup (backup-content.sh --yes)"
    bash "$here/backup-content.sh" --yes < /dev/null 2>&1 | tee -a "$log_file"
    backup_base="${BACKUP_DIR:-$HOME/Backups/dcc-web}"
    newest="$(ls -1 "$backup_base" 2> /dev/null | sort | tail -n 1)"
    [ -n "$newest" ] && [ -e "$backup_base/$newest/COMPLETE" ] || { current_step="find the backup the script just wrote"; false; }
    dump_dir="$backup_base/$newest"
  fi
  say ""
  say "Restoring from $dump_dir"

  step "d1 create $D1_DRILL (scratch database)"
  drill_write d1-create "$D1_DRILL" > /dev/null
  d1_made=1

  # EmDash's restore order; indexes and triggers last so they do not fire during import.
  for f in backup-schema.sql backup-folders.sql backup-data.sql backup-indexes.sql; do
    step "d1 execute $D1_DRILL --remote --file $f"
    drill_write d1-import "$D1_DRILL" "$dump_dir/$f" > /dev/null
  done

  step "list the user tables in $D1_PROD (read only)"
  table_sql="SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB '_emdash_fts_*' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name <> 'media_folders' ORDER BY name"
  tables_json="$(wr d1 execute "$D1_PROD" --remote --json --command "$table_sql")"
  while IFS= read -r name; do tables+=("$name"); done < <(printf '%s' "$tables_json" | jq -r '.[0].results[] | .name')
  [ "${#tables[@]}" -gt 0 ] || { current_step="the table list was empty"; false; }
  tables+=("media_folders")
  for name in "${tables[@]}"; do
    printf '%s' "$name" | grep -Eq '^[A-Za-z0-9_]+$' || { current_step="a table name has unexpected characters"; false; }
  done

  step "compare row counts, production against $D1_DRILL"
  compare_counts "after import"

  say ""
  say "Time Travel on $D1_DRILL"
  step "d1 time-travel info $D1_DRILL (bookmark before the marker)"
  bookmark="$(wr d1 time-travel info "$D1_DRILL" --json | jq -r '.bookmark // empty')"
  [ -n "$bookmark" ] || { current_step="read the Time Travel bookmark"; false; }
  say "  bookmark recorded: $bookmark"
  step "create the marker table drill_marker in $D1_DRILL"
  drill_write d1-sql "$D1_DRILL" "CREATE TABLE drill_marker (id INTEGER)" > /dev/null
  marker_sql="SELECT count(*) AS n FROM sqlite_master WHERE name = 'drill_marker'"
  seen="$(wr d1 execute "$D1_DRILL" --remote --json --command "$marker_sql" | jq -r '.[0].results[0].n')"
  [ "$seen" = "1" ] || fail_run "the marker table was not created, so the restore check would prove nothing."
  say "  marker table present before the restore"
  step "d1 time-travel restore $D1_DRILL --bookmark (destructive, scratch database only)"
  drill_write d1-restore "$D1_DRILL" "$bookmark" > /dev/null
  step "check the marker is gone and the counts still match"
  gone="$(wr d1 execute "$D1_DRILL" --remote --json --command "$marker_sql" | jq -r '.[0].results[0].n')"
  [ "$gone" = "0" ] || fail_run "the marker table survived the Time Travel restore."
  say "  marker table gone after the restore: Time Travel restore works"
  compare_counts "after the Time Travel restore"
fi

# ---- Media part ------------------------------------------------------------------------------------

if [ "$mode" = "run" ]; then
  say ""
  say "Media copy (Super Slurper)"
  step "r2 bucket create $R2_DRILL (scratch bucket)"
  drill_write r2-create "$R2_DRILL" > /dev/null
  r2_made=1
  # Read-only look at the two source buckets, so the steps say which copies are needed.
  pre_prod="$(wr r2 bucket info "$R2_PROD" --json)"
  pre_back="$(wr r2 bucket info "$R2_BACKUP" --json)"
  pp_count="$(printf '%s' "$pre_prod" | jq -r '.object_count // "unknown"')"
  pp_size="$(printf '%s' "$pre_prod" | jq -r '.bucket_size // "unknown"')"
  pb_count="$(printf '%s' "$pre_back" | jq -r '.object_count // "unknown"')"
  pb_size="$(printf '%s' "$pre_back" | jq -r '.bucket_size // "unknown"')"
  say ""
  say "Before the copy: $R2_PROD: $pp_count objects, $pp_size. $R2_BACKUP: $pb_count objects, $pb_size."
  say "(Wrangler's bucket figures can lag a finished migration by 20 minutes or more; if you already completed migration 1, skip it.)"
  two_migrations=""
  if [ "$pb_count" = "0" ] || [ "$pb_count" = "unknown" ] || [ "$pp_count" != "$pb_count" ] || [ "$pp_size" != "$pb_size" ]; then two_migrations=1; fi
  say ""
  say "Super Slurper is dashboard only, so this step is yours. Steps follow the docs page"
  say "https://developers.cloudflare.com/r2/data-migration/super-slurper/ :"
  say "  Open R2 object storage > Data migration (the docs name the \"R2 Data migration\" page) and choose Migrate files."
  say "  For each migration: source provider Cloudflare R2 with the source bucket name and its Access Key ID and"
  say "  Secret Access Key; then the destination bucket and its keys; leave \"Overwrite files?\" at Overwrite (the default),"
  say "  Bucket sub path empty; review the details and start the migration. Progress shows on the Data Migration page."
  say "  Super Slurper never deletes from the source."
  say ""
  if [ -n "$two_migrations" ]; then
    say "The standing backup bucket $R2_BACKUP is empty or does not match $R2_PROD, so there are two migrations, in this order:"
    say "  Migration 1: $R2_PROD -> $R2_BACKUP  (refreshes the standing backup). Wait until it shows complete."
    say "  Migration 2: $R2_BACKUP -> $R2_DRILL  (the restore copy this drill checks). Start it only after migration 1 is complete."
  else
    say "$R2_BACKUP already matches $R2_PROD, so one migration: $R2_BACKUP -> $R2_DRILL."
  fi
  say ""
  say "R2 access keys (steps from https://developers.cloudflare.com/r2/api/tokens/):"
  if [ -n "$two_migrations" ]; then
    say "  Create two tokens:"
    say "    Token A: permission Object Read only, specific bucket $R2_PROD only. Source of migration 1. Production stays read-only."
    say "    Token B: permission Object Read & Write, specific buckets $R2_BACKUP and $R2_DRILL. Destination of migration 1;"
    say "             source and destination of migration 2."
  else
    say "  Create one token:"
    say "    Token B: permission Object Read & Write, specific buckets $R2_BACKUP and $R2_DRILL (source and destination)."
  fi
  say "  To create a token: R2 object storage > Overview > Account Details > Manage next to API Tokens > Create Account API token"
  say "  (or Create User API token; an account token stays valid until revoked) > Permissions > choose the permission >"
  say "  scope it to the named bucket(s) > Create Account API token. The page then shows an Access Key ID and a Secret Access Key;"
  say "  those two values are what Super Slurper asks for. \"You will not be able to access your Secret Access Key again after this"
  say "  step\", so copy both before leaving. The docs page does not say where Super Slurper shows its credential fields."
  say "  Delete those tokens when the drill is done (the same page, in the token list)."
  say ""
  say "If the copy outlasts this session, press Ctrl-D or Ctrl-C now and, when the migration shows complete, run:"
  say "  bash $SELF --resume-media"
  step "wait for the Super Slurper copy"
  printf 'Press Enter when the migration has finished: ' >&2
  if ! read -r _; then
    trap - ERR INT
    printf '\nNo Enter received. Stopping here; the scratch resources are left for the copy.\n' >&2
    log "stopped at the Super Slurper wait"
    report_left
    printf 'When the migration has finished, run: bash %s --resume-media\n' "$SELF" >&2
    exit 1
  fi
fi

step "r2 bucket info, production, backup and scratch buckets (information only)"
say ""
say "Bucket figures (information only, not part of the check)"
for b in "$R2_PROD" "$R2_BACKUP" "$R2_DRILL"; do
  info="$(wr r2 bucket info "$b" --json)"
  say "  $b: $(printf '%s' "$info" | jq -r '.object_count // "unknown"') objects, $(printf '%s' "$info" | jq -r '.bucket_size // "unknown"')"
done
say "  These Wrangler figures lagged a finished migration by more than 20 minutes on 2026-12-04, so they are not part of the check and never fail the run."

# The exact check: every object the production media table names, fetched from all three buckets.
step "compare every media object byte for byte (production media table against all three buckets)"
valid_key() { # <key>: refuse anything that is not a plain object key
  local k="$1" re='[[:space:][:cntrl:]]'
  case "$k" in "" | -* | /* | *..*) return 1 ;; esac
  [[ "$k" =~ $re ]] && return 1
  return 0
}
sha_of() { shasum -a 256 "$1" | cut -c1-64; }
size_of() { wc -c < "$1" | tr -d ' '; }

rows="$(wr d1 execute "$D1_PROD" --remote --json --command "SELECT storage_key, size FROM media ORDER BY storage_key" | jq -r '.[0].results[] | "\(.storage_key | @base64)|\(.size // "")"')"
keys=()
sizes=()
if [ -n "$rows" ]; then
  # "|" keeps an empty key as an empty field (a space would let the size slide into its place).
  while IFS='|' read -r b64 tsize; do
    k="$(printf '%s' "$b64" | base64 -d 2> /dev/null || true; printf x)"
    k="${k%x}"
    valid_key "$k" || fail_run "unsafe media key in the media table (empty, leading - or /, containing .., whitespace or a control character): refusing to use it in a command. Nothing was fetched."
    keys+=("$k")
    sizes+=("$tsize")
  done <<< "$rows"
fi

media_problems=""
if [ "${#keys[@]}" -eq 0 ]; then
  say "  the media table has no rows: nothing to compare"
else
  tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/restore-drill.XXXXXX")"
  tmp_dir="$(cd "$tmp_dir" && pwd -P)"
  case "$tmp_dir/" in "$root"/*) fail_run "the temporary directory $tmp_dir is inside the working tree; set TMPDIR outside the repository." ;; esac
  total_bytes=0
  i=0
  for key in "${keys[@]}"; do
    line="  $key"
    prod_hash=""
    prod_len=""
    row_ok=1
    row_note=""
    for pair in "production:$R2_PROD" "backup:$R2_BACKUP" "scratch:$R2_DRILL"; do
      label="${pair%%:*}"
      bucket="${pair#*:}"
      out="$tmp_dir/$i-$label"
      if ! wr r2 object get "$bucket/$key" --remote --file "$out" > /dev/null 2>&1 || [ ! -f "$out" ]; then
        line="$line  $label MISSING"
        row_ok=""
        row_note="$row_note $label object is missing from $bucket;"
        continue
      fi
      len="$(size_of "$out")"
      h="$(sha_of "$out")"
      if [ "$label" = "production" ]; then
        prod_hash="$h"
        prod_len="$len"
        line="$line  $len bytes"
        if [ -n "${sizes[$i]}" ] && [ "${sizes[$i]}" != "$len" ]; then
          row_ok=""
          row_note="$row_note production object is $len bytes but the media table says ${sizes[$i]};"
        fi
      elif [ "$h" != "$prod_hash" ] || [ "$len" != "$prod_len" ]; then
        row_ok=""
        row_note="$row_note $label copy differs from production ($len bytes);"
      fi
      line="$line  $label ${h:0:12}"
    done
    if [ -n "$row_ok" ]; then
      say "$line  OK"
      total_bytes=$((total_bytes + prod_len))
    else
      say "$line  MISMATCH"
      media_problems="$media_problems $key:$row_note"
    fi
    i=$((i + 1))
  done
  rm -rf -- "$tmp_dir"
  tmp_dir=""
  if [ -z "$media_problems" ]; then
    noun="objects"; [ "${#keys[@]}" -ne 1 ] || noun="object"
    say "  ${#keys[@]} $noun, $total_bytes bytes compared: identical in all three buckets (SHA-256)"
  fi
fi
say "  Not covered: an object sitting in a bucket that no media row names."
if [ -n "$media_problems" ]; then
  say ""
  say "If a migration was still running, wait until it shows complete, then run: bash $SELF --resume-media"
  say "(the scratch resources stay in place and --resume-media can be run as often as needed). If it stays different, $R2_BACKUP may be stale: do migration 1 ($R2_PROD -> $R2_BACKUP) and then migration 2 again."
  fail_run "media mismatch:$media_problems"
fi

# ---- Clean up the scratch resources -------------------------------------------------------------------

say ""
say "Cleanup"
if ! cleanup_scratch; then
  fail_run "the checks passed, but a scratch resource could not be deleted."
fi
step "finished"
trap - ERR INT
log "PASS (total $((SECONDS - t0))s)"
say ""
say "PASS: dump restore, Time Travel and the media copy all verified, and both scratch resources are deleted (total $((SECONDS - t0))s)."
say "Log: .cache/operations/restore-drill-$stamp.log"
