#!/usr/bin/env bash
# Moves the site's pages and its two menus from the page files on `main` into EmDash, with the one
# model change they need (spec 055, FR-015, FR-020, FR-020a): first on the preview site, then (after
# Don has read the pages there and typed yes) on production, in the same run.
#
# Don runs this himself, from the repository root, in a REAL TERMINAL. It pauses for typed answers
# (two: one before each round), which the `!` prefix of a coding session cannot give:
#   EMDASH_PREVIEW_URL=https://<alias>-dcc-web.<subdomain>.workers.dev bash scripts/operations/migrate-pages.sh
#   bash scripts/operations/migrate-pages.sh <commit>      (a later re-run; see below)
# Environment, by name (values come from his shell, never from a .env file, and are never printed):
#   EMDASH_PREVIEW_URL, EMDASH_PREVIEW_TOKEN, EMDASH_PREVIEW_HEADERS   round 1, the preview site
#   EMDASH_TOKEN, EMDASH_HEADERS                                       round 2, production
# Agents never run it against a deployed site and hold no token. It is tested only against a stub
# CLI and a stub model step (tests/unit/scripts/migrate-pages-round.test.ts). Procedure:
# docs/operations.md, "Writing and publishing a page", and specs/055-pages-from-emdash/quickstart.md.
#
# Where the pages come from (spec 055, FR-020 and FR-020a): the page files as they stand on `main`
# in git, never this working tree (the branch that switches the site deletes them). The script
# fetches origin/main, resolves it to ONE commit, prints that commit, and unpacks src/content/pages
# (the eight pages and the two landing files the menus come from) and src/assets/don-coleman.jpg (the
# home photo, which lives outside the pages folder) from it into a temporary folder with
# `git archive`. The CLI gets that folder's src/content as its content root, for both rounds. The
# temporary folder is removed on exit, on failure and on interrupt. After the switch merges, `main`
# holds no page files, so the script then refuses; name a commit that does (the merge's first parent)
# as the one argument.
#
# What a round does, in this order, and prints a line for each (prefixed "Preview round:" or
# "Production round:"):
#   1. The model step (scripts/operations/page-model.ts): the pages collection's path rule becomes
#      the new one (it also refuses interactive, 500 and pages). The stored rule must be one of the
#      two earlier committed rules or already the new one, or the step stops; the new rule is read
#      back. Line: "Path rule: ...".
#   2. The migration CLI (scripts/migrate-content/cli.ts): the eight pages as drafts, then the
#      header and footer menus. Lines: "Created N, skipped N, uploaded N, terms created N. Errors: N."
#      and "Menus: created N, skipped N.", then each page's counts of paragraphs, headings, list
#      items, links and pictures in the file and in the entry, with every difference named. An
#      unexplained difference, or a picture that was not uploaded, stops the script.
#   3. What is left for Don's hands in the admin, from the CLI's report.
# Round 1 is the preview site; a pause follows for Don to read the pages there and publish every page
# except Work with me; round 2 is production (https://www.doncoleman.ca). Production runs only in the
# same run, after a preview round that finished with no error and a typed yes, and from the commit
# already read, so it cannot read another. If the run stops at the pause or the preview round fails,
# nothing touches production, and the next run starts again with the preview round, which skips what
# it already wrote.
#
# Everything printed is also written to .cache/operations/migrate-pages-<UTC time>.log, with every
# token, every Access header value and the preview address removed, so Don records nothing by hand
# and nothing is pasted anywhere.
#
# What it guarantees:
#   - Drafts only: the CLI is called with --collection pages and --content-root, nothing else, and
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
# It is safe to run again: a rule that is already the new one, a page whose slug exists and a menu
# item whose label and target exist are each left alone and reported as such. It stops at the first
# failure with a plain message saying what failed and what state things are in.
set -eEuo pipefail

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
mr_name="page"
mr_title="Page"
# A page already created is skipped on a re-run, so after a picture that did not upload or an
# unexplained count difference Don deletes that draft and its menu link first (FR-020a).
mr_retry_advice="if the report names a page whose picture did not upload or whose counts differ without a reason, delete that draft (and its menu link) in the admin first, because this script skips a page that exists, then run this script again; otherwise run this script again."
# shellcheck source=lib/migrate-round.sh
. "$here/lib/migrate-round.sh"

named_commit=""
for arg in "$@"; do
  case "$arg" in
    -*) printf 'Stopped: unknown option %s. The only argument is an optional commit.\n' "$arg" >&2; exit 1 ;;
    *) named_commit="$arg" ;;
  esac
done

# ---- Guards: nothing below this block runs unless every one passes ----------------------------

mr_guards
mr_open_log "migrate-pages"

# ---- The source: one commit of main, unpacked into a temporary folder -------------------------

mr_source "$named_commit" "migrate-pages.sh" "pages" "src/assets/don-coleman.jpg"

# ---- Rounds -----------------------------------------------------------------------------------

# The model step runs first in every round (mr_round calls this before the CLI).
mr_before_cli() {
  local label="$1" url="$2" token="$3" headers="$4" line found=0
  say "$label round: model step (the pages' path rule)."
  mr_exec "$label" "$url" "$token" "$headers" node scripts/operations/page-model.ts
  [ "$mr_rc" -eq 0 ] || refuse "the model step failed in the $label round (exit $mr_rc); the message above says what. The migration did not start, so no page was created. A rule already changed stays changed; run this script again once the cause is fixed."
  while IFS= read -r line; do
    case "$line" in
      "Path rule:"*) say "$label round: $line"; found=$((found + 1)) ;;
    esac
  done <<< "$mr_out"
  [ "$found" -ge 1 ] || refuse "the model step in the $label round did not report the path rule, so it is not known what it did. Do not continue."
}

# after_cli <label>: the menu line of the CLI's output, and what its report leaves for Don's hands.
# The per-page counts and their differences are already printed and logged with the CLI's output.
after_cli() {
  local label="$1" line lines
  while IFS= read -r line; do
    case "$line" in
      "Menus:"*) say "$label round: $line" ;;
    esac
  done <<< "$mr_out"
  lines="$(report_lines "image-alt,image-size,visual-unplaced,page-missing,unmapped,component")"
  if [ -z "$lines" ]; then
    say "$label round: nothing is left to do by hand."
    return 0
  fi
  say "$label round: to look at by hand in the admin:"
  while IFS= read -r line; do say "  - $line"; done <<< "$lines"
}

say ""
say "Round 1 will create the pages as DRAFTS on the preview site $preview_url, using EMDASH_PREVIEW_TOKEN."
say "It changes the pages' path rule there first, then writes the header and footer menus. Nothing is published."
say "A page that already exists there is left alone, and so is a menu item that already exists."
say "Cloudflare Access headers for the preview (EMDASH_PREVIEW_HEADERS): $(headers_state "${EMDASH_PREVIEW_HEADERS:-}")."
pause "Run round 1 (preview)?"
mr_round "Preview" "$preview_url" "$EMDASH_PREVIEW_TOKEN" "${EMDASH_PREVIEW_HEADERS:-}" pages
after_cli "Preview"

say ""
say "Now read each page on this branch's preview: $preview_url/_emdash/admin (Content, Pages), against the counts above."
say "Publish every page there except Work with me, then ask the agent to re-run verify (its crawl must include the seven page addresses)."
say "Cloudflare Access headers for production (EMDASH_HEADERS): $(headers_state "${EMDASH_HEADERS:-}")."
pause "Production comes next, using EMDASH_TOKEN: the same rule, pages and menus on $MR_PROD_URL, from this same commit. Have you read each page on the preview and want to run round 2?"
mr_round "Production" "$MR_PROD_URL" "$EMDASH_TOKEN" "${EMDASH_HEADERS:-}" pages
after_cli "Production"

say ""
say "Done. The path rule, the eight page drafts and the two menus are in place on the preview and on production; none of the pages is published by this script."
say "Page and menu edits are frozen from here until the comparison after the merge passes."
say "Next: read each production draft against its live page and publish it, Work with me excepted (docs/operations.md)."
