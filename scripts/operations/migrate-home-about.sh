#!/usr/bin/env bash
# Moves the career steps, the reading paths and the Now entry from the files on `main` into EmDash
# as drafts (spec 057, FR-018 to FR-020): first on the preview site, then (after Don has read the
# drafts there and typed yes) on production, in the same run. This is slice 11's one script.
#
# Don runs this himself, from the repository root, in a REAL TERMINAL. It pauses for typed answers
# (two: one before each round), which the `!` prefix of a coding session cannot give:
#   EMDASH_PREVIEW_URL=https://<alias>-dcc-web.<subdomain>.workers.dev bash scripts/operations/migrate-home-about.sh
#   bash scripts/operations/migrate-home-about.sh <commit>               (a later re-run; see below)
#   bash scripts/operations/migrate-home-about.sh --production-only      (production again, after the preview round)
# Environment, by name (values come from his shell, never from a .env file, and are never printed):
#   EMDASH_PREVIEW_URL, EMDASH_PREVIEW_TOKEN, EMDASH_PREVIEW_HEADERS   round 1, the preview site
#   EMDASH_TOKEN, EMDASH_HEADERS                                       round 2, production
# Agents never run it against a deployed site and hold no token. It is tested only against a stub
# CLI (tests/unit/scripts/migrate-home-about-round.test.ts). Procedure: docs/operations.md,
# "Editing Now, a reading path or a career step".
#
# Where the files come from: the three folders (src/content/career, src/content/reading-paths and
# src/content/now) as they stand on `main` in git, never this working tree. The script fetches
# origin/main, resolves it to ONE commit, prints that commit, unpacks the three folders from it into a
# temporary folder with `git archive`, and gives the CLI that folder's src/content as its content
# root, for both rounds. The temporary folder is removed on exit, on failure and on interrupt. After
# the switch merges, `main` holds none of them, so the script then refuses; name a commit that does
# (the merge's first parent, <merge>^1) as the one argument.
#
# What a round does: one call of the migration CLI (scripts/migrate-content/cli.ts) with
# --collection career_steps, --collection reading_paths and --collection now, then prints one line
# ("Preview round: Created N, skipped N, uploaded N, terms created N. Errors: N.") and the report lines
# Don acts on: a reading path item or a related post that is missing on the target (path-item,
# relation), an award link that is not https (award-link) and a Now body that did not split (now-link).
# There is no model step in this round. Round 1 is the preview site; a pause follows for Don to read
# each draft there; round 2 is production (https://www.doncoleman.ca). Production is refused unless the
# preview round completed on the same commit (the record is
# .cache/operations/migrate-home-about-preview.done, written by this script).
#
# Everything printed is also written to .cache/operations/migrate-home-about-<UTC time>.log, with
# every token, every Access header value and the preview address removed. That log is the only
# record: Don writes none and pastes nothing anywhere.
#
# What it guarantees:
#   - Drafts only: the CLI is called with the three --collection flags and --content-root, nothing
#     else, and the CLI never publishes, updates or deletes. Publishing is Don's, in the admin.
#   - Safe to run again: an entry whose slug exists is left alone, so a second run creates nothing.
#     A run that stops part way exits non-zero with a plain message; run it again after the cause is fixed.
#   - Each token goes only into the environment of the one process that needs it, and is redacted
#     from anything printed or logged. Round 1 maps EMDASH_PREVIEW_TOKEN onto EMDASH_TOKEN for that
#     process alone.
#   - Cloudflare Access: the preview address and /_emdash on production are two Access applications,
#     so each round gets its own headers and never the other's: EMDASH_PREVIEW_HEADERS for round 1,
#     EMDASH_HEADERS for round 2, one "Name: Value" per line. With Don's own sign-in:
#       cloudflared access login <site address>
#       export EMDASH_PREVIEW_HEADERS="cf-access-token: $(cloudflared access token -app=<site address>)"
#     and the same with EMDASH_HEADERS and production's admin address for round 2.
#   - The preview address must be a branch preview alias, never a version address (<8 hex>-dcc-web),
#     which runs with production's bindings.
set -eEuo pipefail

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
mr_name="career step, reading path and Now"
mr_title="Career, reading path and Now"
# shellcheck source=lib/migrate-round.sh
. "$here/lib/migrate-round.sh"

named_commit=""
production_only=0
for arg in "$@"; do
  case "$arg" in
    --production-only) production_only=1 ;;
    -*) printf 'Stopped: unknown option %s.\n' "$arg" >&2; exit 1 ;;
    *) named_commit="$arg" ;;
  esac
done

preview_record="$root/.cache/operations/migrate-home-about-preview.done"
collections="career_steps reading_paths now"
mr_retry_advice="run this script again: entries already created are skipped, so nothing is made twice."

mr_guards
mr_open_log "migrate-home-about"

mr_source "$named_commit" "migrate-home-about.sh" "career" "src/content/reading-paths" "src/content/now"

# say_to_act_on <label>: the report lines Don acts on, one per line.
say_to_act_on() {
  local label="$1" lines line
  lines="$(report_lines "path-item,relation,award-link,now-link,image-alt")"
  if [ -z "$lines" ]; then
    say "$label round: nothing is left to repair by hand."
    return 0
  fi
  say "$label round: to repair in the admin before publishing:"
  while IFS= read -r line; do say "  - $line"; done <<< "$lines"
}

run_preview() {
  say ""
  say "Round 1 will create the career steps, reading paths and the Now entry as DRAFTS on the preview site $preview_url, using EMDASH_PREVIEW_TOKEN."
  say "Nothing is published, and an entry that already exists there is left alone."
  say "Cloudflare Access headers for the preview (EMDASH_PREVIEW_HEADERS): $(headers_state "${EMDASH_PREVIEW_HEADERS:-}")."
  pause "Run round 1 (preview)?"
  rm -f "$preview_record"
  # shellcheck disable=SC2086
  mr_round "Preview" "$preview_url" "$EMDASH_PREVIEW_TOKEN" "${EMDASH_PREVIEW_HEADERS:-}" $collections
  say_to_act_on "Preview"
  mkdir -p "$root/.cache/operations"
  printf '%s\n' "$commit" > "$preview_record"
  say "Preview round: complete on commit $commit (recorded)."
}

run_production() {
  [ -f "$preview_record" ] || refuse "the preview round has not completed, so production is not touched. Run this script without --production-only first."
  [ "$(cat "$preview_record")" = "$commit" ] || refuse "the preview round completed on a different commit ($(cat "$preview_record")) than the one read now ($commit). Run the preview round again on this commit, or name that commit as the argument."
  say ""
  say "Cloudflare Access headers for production (EMDASH_HEADERS): $(headers_state "${EMDASH_HEADERS:-}")."
  say "Freeze: edits to career steps, reading paths and Now are frozen from this round until the address comparison passes (no edit, publish, unpublish or delete in the production admin, and no change to those files on main, apart from the repairs after this round; docs/operations.md says what to do with an urgent Now edit)."
  pause "Production comes next, using EMDASH_TOKEN: the same drafts on $MR_PROD_URL. Have you read each draft on the preview, published them there and want to run round 2?"
  # shellcheck disable=SC2086
  mr_round "Production" "$MR_PROD_URL" "$EMDASH_TOKEN" "${EMDASH_HEADERS:-}" $collections
  say_to_act_on "Production"
}

if [ "$production_only" -eq 0 ]; then
  run_preview
  say ""
  say "Now read each draft on this branch's preview: $preview_url/_emdash/admin (Content: Career steps, Reading paths, Now)."
  say "Repair what is listed above, fill in the Now entry's open-to link label if it is empty, then publish the drafts there (docs/operations.md)."
fi
run_production

say ""
say "Done. The career steps, reading paths and Now entry are in place as drafts on the preview and on production; none is published by this script."
say "Next: read each draft on production, repair what is listed above, then publish each one in the admin (docs/operations.md)."
