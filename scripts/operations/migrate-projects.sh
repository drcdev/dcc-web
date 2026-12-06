#!/usr/bin/env bash
# Moves the six project stories from the project files on `main` into EmDash as drafts, with the
# two model changes they need (spec 056, FR-016, FR-021, FR-024): first on the preview site, then
# (after Don has read each draft there) on production.
#
# Don runs this himself, from the repository root, in a REAL TERMINAL. It pauses for typed answers
# (two: one before each round), which the `!` prefix of a coding session cannot give:
#   EMDASH_PREVIEW_URL=https://<alias>-dcc-web.<subdomain>.workers.dev bash scripts/operations/migrate-projects.sh
#   bash scripts/operations/migrate-projects.sh <commit>               (a later re-run; see below)
#   bash scripts/operations/migrate-projects.sh --production-only      (production again, after the preview round)
# Environment, by name (values come from his shell, never from a .env file, and are never printed):
#   EMDASH_PREVIEW_URL, EMDASH_PREVIEW_TOKEN, EMDASH_PREVIEW_HEADERS   round 1, the preview site
#   EMDASH_TOKEN, EMDASH_HEADERS                                       round 2, production
# Agents never run it against a deployed site and hold no token. It is tested only against a stub
# CLI and a stub model step (tests/unit/scripts/migrate-projects-round.test.ts). Procedure:
# docs/operations.md, "Writing and publishing a project story".
#
# Where the stories come from (spec 056, FR-021, "Migration source"): the project files as they
# stand on `main` in git, never this working tree. The script fetches origin/main, resolves it to ONE
# commit, prints that commit, unpacks the project files folder from it into a temporary folder with
# `git archive`, and gives the CLI that folder's src/content as its content root, for both rounds.
# The temporary folder is removed on exit, on failure and on interrupt. After the switch merges,
# `main` holds no project files, so the script then refuses; name a commit that does (the merge's
# first parent) as the one argument.
#
# What a round does, in this order, and prints one line for each (prefixed "Preview round:" or
# "Production round:"):
#   1. The model step (scripts/operations/project-model.ts): the Problem field's label states the
#      rule, the stored rule is sent back unchanged and read again (the update could silently erase
#      it); the project-story section is created only if absent. Line: "Label: ..." and "Section: ...".
#   2. The migration CLI (scripts/migrate-content/cli.ts): the six stories as drafts, each photo after
#      its part's heading. Line: "Created N, skipped N, uploaded N, terms created N. Errors: N."
#   3. What is left for Don's hands in the admin, from the CLI's report: each diagram to upload
#      through the story's diagram field, and any picture that was not placed.
# Round 1 is the preview site; a pause follows for Don to read each draft there; round 2 is production
# (https://www.doncoleman.ca). Production is refused unless the preview round completed on the same
# commit (the record is .cache/operations/migrate-projects-preview.done).
#
# Everything printed is also written to .cache/operations/migrate-projects-<UTC time>.log, with every
# token, every Access header value and the preview address removed, so Don records nothing by hand
# and nothing is pasted anywhere.
#
# What it guarantees:
#   - Drafts only: the CLI is called with --collection projects and --content-root, nothing else, and
#     the CLI never publishes, updates or deletes. Publishing is Don's, in the admin.
#   - Each token goes only into the environment of the one process that needs it (never onto a
#     command line a process list would show), and is redacted from anything printed or logged. The
#     tools read EMDASH_TOKEN, so round 1 maps EMDASH_PREVIEW_TOKEN onto it for that process alone.
#   - Cloudflare Access: the preview address and /_emdash on production are two Access applications
#     and a sign-in for one does not open the other, so each round gets its own headers and never the
#     other's: EMDASH_PREVIEW_HEADERS for round 1, EMDASH_HEADERS for round 2, one "Name: Value" per
#     line. With Don's own sign-in (https://developers.cloudflare.com/cloudflare-one/tutorials/cli/):
#       cloudflared access login <site address>
#       export EMDASH_PREVIEW_HEADERS="cf-access-token: $(cloudflared access token -app=<site address>)"
#     and the same with EMDASH_HEADERS and production's admin address for round 2.
#   - The preview address must be a branch preview alias, never a version address (<8 hex>-dcc-web),
#     which runs with production's bindings (docs/operations.md, "Copying content between environments").
# It is safe to run again: a label that is already the new one, a section that exists and a story
# whose slug exists are each left alone and reported as such. It stops at the first failure with a
# plain message saying what failed and what state things are in.
set -eEuo pipefail

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
mr_name="project"
mr_title="Project"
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

preview_record="$root/.cache/operations/migrate-projects-preview.done"

# ---- Guards: nothing below this block runs unless every one passes ----------------------------

mr_guards
mr_open_log "migrate-projects"

# ---- The source: one commit of main, unpacked into a temporary folder -------------------------

mr_source "$named_commit" "migrate-projects.sh" "projects"

# ---- Rounds -----------------------------------------------------------------------------------

# The model step runs first in every round (mr_round calls this before the CLI).
mr_before_cli() {
  local label="$1" url="$2" token="$3" headers="$4" line found=0
  say "$label round: model step (the Problem label and the project-story section)."
  mr_exec "$label" "$url" "$token" "$headers" node scripts/operations/project-model.ts
  [ "$mr_rc" -eq 0 ] || refuse "the model step failed in the $label round (exit $mr_rc); the message above says what. The migration did not start, so no story was created. A label already changed stays changed; run this script again once the cause is fixed."
  while IFS= read -r line; do
    case "$line" in
      Label:*|Section:*) say "$label round: $line"; found=$((found + 1)) ;;
    esac
  done <<< "$mr_out"
  [ "$found" -ge 2 ] || refuse "the model step in the $label round did not report both the label and the section, so it is not known what it did. Do not continue."
}

# say_by_hand <label>: what the CLI's report leaves for Don's hands in the admin.
say_by_hand() {
  local label="$1" lines line
  lines="$(report_lines "diagram,visual-unplaced,image-alt,image-size")"
  if [ -z "$lines" ]; then
    say "$label round: nothing is left to do by hand."
    return 0
  fi
  say "$label round: to do by hand in the admin (each diagram is uploaded through the story's diagram field):"
  while IFS= read -r line; do say "  - $line"; done <<< "$lines"
}

run_preview() {
  say ""
  say "Round 1 will create the project stories as DRAFTS on the preview site $preview_url, using EMDASH_PREVIEW_TOKEN."
  say "It changes the Problem field's label and adds the project-story section there first. Nothing is published."
  say "A story that already exists there is left alone."
  say "Cloudflare Access headers for the preview (EMDASH_PREVIEW_HEADERS): $(headers_state "${EMDASH_PREVIEW_HEADERS:-}")."
  pause "Run round 1 (preview)?"
  rm -f "$preview_record"
  mr_round "Preview" "$preview_url" "$EMDASH_PREVIEW_TOKEN" "${EMDASH_PREVIEW_HEADERS:-}" projects
  say_by_hand "Preview"
  printf '%s\n' "$commit" > "$preview_record"
  say "Preview round: complete on commit $commit (recorded)."
}

run_production() {
  [ -f "$preview_record" ] || refuse "the preview round has not completed, so production is not touched. Run this script without --production-only first."
  [ "$(cat "$preview_record")" = "$commit" ] || refuse "the preview round completed on a different commit ($(cat "$preview_record")) than the one read now ($commit). Run the preview round again on this commit, or name that commit as the argument."
  say ""
  say "Cloudflare Access headers for production (EMDASH_HEADERS): $(headers_state "${EMDASH_HEADERS:-}")."
  pause "Production comes next, using EMDASH_TOKEN: the same label, section and drafts on $MR_PROD_URL. Have you read each draft on the preview and want to run round 2?"
  mr_round "Production" "$MR_PROD_URL" "$EMDASH_TOKEN" "${EMDASH_HEADERS:-}" projects
  say_by_hand "Production"
}

if [ "$production_only" -eq 0 ]; then
  run_preview
  say ""
  say "Now read each draft on this branch's preview: $preview_url/_emdash/admin (Content, Projects)."
  say "Upload each diagram, correct theme labels and read each story, then publish them there (docs/operations.md)."
fi
run_production

say ""
say "Done. The label, the section and the six drafts are in place on the preview and on production; none is published by this script."
say "Next: upload the diagrams listed above on production, read each draft, then publish each one in the admin (docs/operations.md)."
