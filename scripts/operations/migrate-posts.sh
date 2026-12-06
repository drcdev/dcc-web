#!/usr/bin/env bash
# Moves the four real posts from the post files on `main` into EmDash as drafts: first the preview
# site, then (after Don has read each draft) production.
#
# Don runs this himself, from the repository root, in a real terminal (it pauses for typed answers,
# which the `!` prefix cannot give):
#   EMDASH_PREVIEW_URL=https://<alias>-dcc-web.<subdomain>.workers.dev bash scripts/operations/migrate-posts.sh
#   bash scripts/operations/migrate-posts.sh <commit>      (a later re-run; see below)
# Agents never run it against a deployed site and hold no token. It is tested only against a stub CLI
# (tests/unit/scripts/migrate-posts-round.test.ts). Procedure: docs/operations.md.
#
# Where the posts come from (spec 054 FR-023, "Migration source"): the post files as they stand on
# `main` in git, never this working tree (the branch that switches the site deletes them). The script
# fetches origin/main, resolves it to ONE commit, prints that commit, unpacks src/content/posts from it
# into a temporary folder with `git archive`, and gives the CLI that folder's src/content as its content
# root, for both rounds. The temporary folder is removed on exit, on failure and on interrupt.
# After the switch merges, `main` holds no post files, so the script then refuses; name a commit that
# does (the merge's first parent) as the one argument.
#
# What it does, with a pause for Don before each round:
#   Round 1: the preview site (EMDASH_PREVIEW_URL, token EMDASH_PREVIEW_TOKEN).
#   Pause:   Don reads each draft on this branch's preview.
#   Round 2: production (https://www.doncoleman.ca, token EMDASH_TOKEN).
# Each round prints the CLI's summary line (drafts created, skipped, pictures uploaded, categories
# created) and an error count; a round that fails or reports an error stops the script.
#
# What it guarantees:
#   - Drafts only: the CLI is called with --collection posts and --content-root, nothing else, and the
#     CLI never publishes, updates or deletes. Publishing is Don's, in the admin.
#   - Each token goes only into the environment of the one CLI process that needs it (never onto a
#     command line a process list would show), and is redacted from anything printed. The CLI reads
#     EMDASH_TOKEN, so round 1 maps EMDASH_PREVIEW_TOKEN onto it for that process alone. Tokens come
#     from Don's shell only: no .env file is read or printed, so a repository .env token can never
#     stand in for the one he intends.
#   - Cloudflare Access: every preview address, and /_emdash on production, sits behind Access, so
#     each round needs headers that open its own site. They are two Access applications and a
#     sign-in for one does not open the other, so each round gets its own variable and never the
#     other's: EMDASH_PREVIEW_HEADERS for round 1, EMDASH_HEADERS for round 2 (the CLI reads
#     EMDASH_HEADERS, so round 1 maps the preview's onto it for that process alone). The form is one
#     "Name: Value" per line. With Don's own sign-in (the route that worked on the preview,
#     2026-12-05; https://developers.cloudflare.com/cloudflare-one/tutorials/cli/):
#       cloudflared access login <site address>
#       export EMDASH_PREVIEW_HEADERS="cf-access-token: $(cloudflared access token -app=<site address>)"
#     and the same with EMDASH_HEADERS and production's admin address for round 2. Header values are
#     redacted from anything printed, like the tokens. A round sent without the headers its site
#     needs fails at the sign-in page and creates nothing.
#   - The preview address must be a branch preview alias, never a version address (<8 hex>-dcc-web),
#     which runs with production's bindings (docs/operations.md, "Copying content between environments").
# The CLI is safe to run again: a post whose slug already exists is skipped.
set -eEuo pipefail

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
named_commit="${1:-}"
mr_name="post"
mr_title="Post"
# shellcheck source=lib/migrate-round.sh
. "$here/lib/migrate-round.sh"

# ---- Guards: nothing below this block runs unless every one passes ----------------------------

mr_guards

# ---- The source: one commit of main, unpacked into a temporary folder -------------------------

mr_source "$named_commit" "migrate-posts.sh" "posts"

# ---- Rounds -----------------------------------------------------------------------------------

say ""
say "Round 1 will create the posts as DRAFTS on the preview site $preview_url, using EMDASH_PREVIEW_TOKEN."
say "Nothing is published. A post that already exists there is left alone."
say "Cloudflare Access headers for the preview (EMDASH_PREVIEW_HEADERS): $(headers_state "${EMDASH_PREVIEW_HEADERS:-}")."
pause "Run round 1 (preview)?"
mr_round "Preview" "$preview_url" "$EMDASH_PREVIEW_TOKEN" "${EMDASH_PREVIEW_HEADERS:-}" posts

say ""
say "Now read each draft on this branch's preview: $preview_url/_emdash/admin (Content, Posts)."
say "Check the title, the pictures, the tables, the categories and the dropped components named in the report."
say "Cloudflare Access headers for production (EMDASH_HEADERS): $(headers_state "${EMDASH_HEADERS:-}")."
pause "Production comes next, using EMDASH_TOKEN, and creates the same drafts on $MR_PROD_URL. Have you read each draft and want to run round 2?"
mr_round "Production" "$MR_PROD_URL" "$EMDASH_TOKEN" "${EMDASH_HEADERS:-}" posts

say ""
say "Done. The drafts exist on the preview and on production; none is published."
say "Next: read the production drafts, then publish each one in the admin (docs/operations.md)."
