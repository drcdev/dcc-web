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

readonly PROD_URL="https://www.doncoleman.ca"
readonly PREVIEW_PATTERN='^https://[a-z0-9-]+-dcc-web\.[a-z0-9-]+\.workers\.dev/?$'
readonly VERSION_PATTERN='^https://[0-9a-f]{8}-dcc-web\.'

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
named_commit="${1:-}"

say() { printf '%s\n' "$*"; }
refuse() {
  printf '\nStopped: %s\n' "$*" >&2
  exit 1
}

# ---- Guards: nothing below this block runs unless every one passes ----------------------------

[ "$(pwd -P)" = "$root" ] || refuse "run this from the repository root ($root), not from $(pwd -P)."
grep -q '"name": *"dcc-web"' "$root/package.json" 2>/dev/null || refuse "this is not the dcc-web repository."

want_node="$(tr -d '[:space:]' < "$root/.nvmrc")"
have_node="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
[ "$have_node" = "$want_node" ] || refuse "Node $want_node is required (.nvmrc) and this shell has Node ${have_node:-none}. Run: source ~/.nvm/nvm.sh && nvm use"

[ -n "${EMDASH_PREVIEW_TOKEN:-}" ] || refuse "EMDASH_PREVIEW_TOKEN is not set in this shell. It is the preview site's Admin token (docs/operations.md). Nothing was called."
[ -n "${EMDASH_TOKEN:-}" ] || refuse "EMDASH_TOKEN is not set in this shell. It is production's Admin token (docs/operations.md). Nothing was called."
preview_url="${EMDASH_PREVIEW_URL:-}"
preview_url="${preview_url%/}"
[ -n "$preview_url" ] || refuse "EMDASH_PREVIEW_URL is not set. Use this branch's preview address, https://<alias>-dcc-web.<subdomain>.workers.dev."
if printf '%s' "$preview_url" | grep -Eq "$VERSION_PATTERN"; then
  refuse "EMDASH_PREVIEW_URL ($preview_url) is a production version address (<8 hex>-dcc-web), which runs with production's bindings. Use a branch preview alias."
fi
printf '%s' "$preview_url" | grep -Eq "$PREVIEW_PATTERN" || refuse "EMDASH_PREVIEW_URL must be a preview alias like https://<alias>-dcc-web.<subdomain>.workers.dev."

# ---- The source: one commit of main, unpacked into a temporary folder -------------------------

tmp=""
cleanup() { [ -z "$tmp" ] || rm -rf "$tmp"; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

git fetch --quiet origin "+refs/heads/main:refs/remotes/origin/main" || refuse "could not fetch origin main."
if [ -n "$named_commit" ]; then
  commit="$(git rev-parse --verify --quiet "$named_commit^{commit}")" || refuse "\"$named_commit\" is not a commit this repository knows."
else
  commit="$(git rev-parse --verify --quiet "origin/main^{commit}")" || refuse "origin/main did not resolve to a commit."
fi
if [ -z "$(git ls-tree --name-only "$commit" -- src/content/posts)" ]; then
  refuse "commit $commit holds no src/content/posts, so there are no post files to move. After the switch merges, main holds none: name a commit that does (the merge's first parent) as the argument, for example: bash scripts/operations/migrate-posts.sh <merge>^1"
fi

tmp="$(mktemp -d "${TMPDIR:-/tmp}/migrate-posts.XXXXXX")"
git archive "$commit" src/content/posts | tar -x -C "$tmp"
content_root="$tmp/src/content"

say "Post files read from commit: $commit"
say "(unpacked into a temporary folder that is removed when this script ends; both rounds read that one copy)"

# ---- Rounds -----------------------------------------------------------------------------------

pause() {
  printf '%s Type yes to continue: ' "$1" >&2
  local answer=""
  read -r answer || answer=""
  [ "$answer" = "yes" ] || refuse "you did not type yes."
}

# Says whether a headers variable holds anything, never what it holds.
headers_state() {
  if [ -n "$1" ]; then printf 'set'; else printf 'not set (the round fails at the sign-in page if the site is behind Access)'; fi
}

errors_in_report() {
  node -e 'const fs=require("node:fs");const f=".cache/migrate-content/report.json";const r=fs.existsSync(f)?(JSON.parse(fs.readFileSync(f,"utf8")).report||[]):[];console.log(r.filter((x)=>x.kind==="image-missing").length)'
}

# redact_headers <text> <headers>: prints the text with every header value replaced.
redact_headers() {
  local text="$1" headers="$2" line value
  while IFS= read -r line; do
    case "$line" in *:*) ;; *) continue ;; esac
    value="${line#*:}"
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"
    [ -z "$value" ] || text="${text//$value/[redacted]}"
  done <<< "$headers"
  printf '%s' "$text"
}

# round <label> <url> <token> <access headers, may be empty>
round() {
  local label="$1" url="$2" token="$3" headers="$4" out rc=0 summary errors
  rm -f "$root/.cache/migrate-content/report.json"
  # The token and the headers are exported inside this subshell only; neither is ever an argument of
  # a command. The other site's token and headers are removed from it first.
  out="$( (
    unset EMDASH_PREVIEW_TOKEN EMDASH_PREVIEW_HEADERS EMDASH_HEADERS
    export EMDASH_URL="$url" EMDASH_TOKEN="$token"
    [ -z "$headers" ] || export EMDASH_HEADERS="$headers"
    exec node scripts/migrate-content/cli.ts --collection posts --content-root "$content_root"
  ) 2>&1 )" || rc=$?
  out="${out//$token/[redacted]}"
  out="$(redact_headers "$out" "$headers")"
  printf '%s\n' "$out" | sed 's/^/  /'
  [ "$rc" -eq 0 ] || refuse "the $label round failed (exit $rc). Nothing was published. Fix the cause shown above and run this script again: posts already created are skipped."
  summary="$(printf '%s\n' "$out" | grep '^Created ' | tail -n 1 || true)"
  [ -n "$summary" ] || refuse "the $label round printed no summary line, so it is not known what it did. Do not continue."
  errors="$(errors_in_report)"
  say "$label round: $summary Errors: $errors."
  [ "$errors" = "0" ] || refuse "the $label round reported $errors error(s) (a picture that could not be uploaded). Read .cache/migrate-content/report.json, fix the cause and run this script again; posts already created are skipped."
}

say ""
say "Round 1 will create the posts as DRAFTS on the preview site $preview_url, using EMDASH_PREVIEW_TOKEN."
say "Nothing is published. A post that already exists there is left alone."
say "Cloudflare Access headers for the preview (EMDASH_PREVIEW_HEADERS): $(headers_state "${EMDASH_PREVIEW_HEADERS:-}")."
pause "Run round 1 (preview)?"
round "Preview" "$preview_url" "$EMDASH_PREVIEW_TOKEN" "${EMDASH_PREVIEW_HEADERS:-}"

say ""
say "Now read each draft on this branch's preview: $preview_url/_emdash/admin (Content, Posts)."
say "Check the title, the pictures, the tables, the categories and the dropped components named in the report."
say "Cloudflare Access headers for production (EMDASH_HEADERS): $(headers_state "${EMDASH_HEADERS:-}")."
pause "Production comes next, using EMDASH_TOKEN, and creates the same drafts on $PROD_URL. Have you read each draft and want to run round 2?"
round "Production" "$PROD_URL" "$EMDASH_TOKEN" "${EMDASH_HEADERS:-}"

say ""
say "Done. The drafts exist on the preview and on production; none is published."
say "Next: read the production drafts, then publish each one in the admin (docs/operations.md)."
