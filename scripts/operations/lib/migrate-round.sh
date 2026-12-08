#!/usr/bin/env bash
# Shared by scripts/operations/migrate-posts.sh and migrate-projects.sh (spec 056, T043). It is
# sourced, never run: it holds the guards, the read of one commit of `main` into a temporary
# folder, the pause, the redaction and the round that calls the migration CLI, so the two scripts do
# not copy each other. Each script keeps its own header (what it moves, how Don runs it).
#
# The caller sets `here` (its own folder) and `root` (the repository root) before it calls anything,
# and `mr_name` and `mr_title` (the collection's name for messages, lower and capitalised: "post", "Post").
#
# Portable on purpose: Don runs bash 3.2 on macOS and CI runs bash 5 on Linux, so there are no
# associative arrays, no ${var,,}, no `sed -i`, no `date -d`, no `readlink -f`, no `timeout`.

readonly MR_PROD_URL="https://www.doncoleman.ca"
readonly MR_PREVIEW_PATTERN='^https://[a-z0-9-]+-dcc-web\.[a-z0-9-]+\.workers\.dev/?$'
readonly MR_VERSION_PATTERN='^https://[0-9a-f]{8}-dcc-web\.'

# Values that must never be printed or logged, one per line (tokens and Access header values).
MR_SECRETS=""
# The log file of this run, when the caller opened one with mr_open_log (empty: no log).
MR_LOG=""
# What the log hides in addition to the secrets: the preview address.
MR_LOG_HIDE=""

mr_register_secret() {
  [ -n "$1" ] || return 0
  MR_SECRETS="${MR_SECRETS}${MR_SECRETS:+
}$1"
}

# mr_register_headers <headers>: registers every header value (the part after the first colon).
mr_register_headers() {
  local line value
  while IFS= read -r line; do
    case "$line" in *:*) ;; *) continue ;; esac
    value="${line#*:}"
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"
    mr_register_secret "$value"
  done <<< "$1"
}

# mr_redact <text>: prints the text with every registered secret replaced.
mr_redact() {
  local text="$1" secret
  while IFS= read -r secret; do
    [ -z "$secret" ] || text="${text//"$secret"/[redacted]}"
  done <<< "$MR_SECRETS"
  printf '%s' "$text"
}

# mr_log_line <text>: appends the text to the log, with secrets and the preview address hidden.
mr_log_line() {
  [ -n "$MR_LOG" ] || return 0
  local text
  text="$(mr_redact "$1")"
  [ -z "$MR_LOG_HIDE" ] || text="${text//"$MR_LOG_HIDE"/[preview address]}"
  printf '%s\n' "$text" >> "$MR_LOG"
}

# mr_open_log <name>: creates .cache/operations/<name>-<UTC time>.log and says where it is.
mr_open_log() {
  mkdir -p "$root/.cache/operations"
  MR_LOG="$root/.cache/operations/$1-$(date -u +%Y%m%dT%H%M%SZ).log"
  : > "$MR_LOG"
  say "This run is logged to ${MR_LOG#"$root"/} (no token, header value or preview address is written to it)."
}

say() {
  printf '%s\n' "$*"
  mr_log_line "$*"
}

refuse() {
  printf '\nStopped: %s\n' "$*" >&2
  mr_log_line "Stopped: $*"
  exit 1
}

# mr_guards: nothing after this runs unless every guard passes. Sets preview_url.
mr_guards() {
  [ "$(pwd -P)" = "$root" ] || refuse "run this from the repository root ($root), not from $(pwd -P)."
  grep -q '"name": *"dcc-web"' "$root/package.json" 2>/dev/null || refuse "this is not the dcc-web repository."

  local want_node have_node
  want_node="$(tr -d '[:space:]' < "$root/.nvmrc")"
  have_node="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
  [ "$have_node" = "$want_node" ] || refuse "Node $want_node is required (.nvmrc) and this shell has Node ${have_node:-none}. Run: source ~/.nvm/nvm.sh && nvm use"

  [ -n "${EMDASH_PREVIEW_TOKEN:-}" ] || refuse "EMDASH_PREVIEW_TOKEN is not set in this shell. It is the preview site's Admin token (docs/operations.md). Nothing was called."
  [ -n "${EMDASH_TOKEN:-}" ] || refuse "EMDASH_TOKEN is not set in this shell. It is production's Admin token (docs/operations.md). Nothing was called."
  preview_url="${EMDASH_PREVIEW_URL:-}"
  preview_url="${preview_url%/}"
  [ -n "$preview_url" ] || refuse "EMDASH_PREVIEW_URL is not set. Use this branch's preview address, https://<alias>-dcc-web.<subdomain>.workers.dev."
  if printf '%s' "$preview_url" | grep -Eq "$MR_VERSION_PATTERN"; then
    refuse "EMDASH_PREVIEW_URL ($preview_url) is a production version address (<8 hex>-dcc-web), which runs with production's bindings. Use a branch preview alias."
  fi
  printf '%s' "$preview_url" | grep -Eq "$MR_PREVIEW_PATTERN" || refuse "EMDASH_PREVIEW_URL must be a preview alias like https://<alias>-dcc-web.<subdomain>.workers.dev."

  mr_register_secret "$EMDASH_PREVIEW_TOKEN"
  mr_register_secret "$EMDASH_TOKEN"
  mr_register_headers "${EMDASH_PREVIEW_HEADERS:-}"
  mr_register_headers "${EMDASH_HEADERS:-}"
  MR_LOG_HIDE="$preview_url"
}

mr_tmp=""
mr_cleanup() { [ -z "$mr_tmp" ] || rm -rf "$mr_tmp"; }

# mr_source <named commit or empty> <script file name> <group> [extra path...]: resolves ONE commit of
# main (or the named one), unpacks src/content/<group> from it, and any extra paths named after the
# group (a file outside the content folder that a page names, such as the home photo in src/assets),
# with `git archive` into a temporary folder that is removed on exit, on failure and on interrupt, and
# sets `commit` and `content_root`.
mr_source() {
  local named_commit="$1" script_name="$2" group="$3"
  shift 3
  trap mr_cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  git fetch --quiet origin "+refs/heads/main:refs/remotes/origin/main" || refuse "could not fetch origin main."
  if [ -n "$named_commit" ]; then
    commit="$(git rev-parse --verify --quiet "$named_commit^{commit}")" || refuse "\"$named_commit\" is not a commit this repository knows."
  else
    commit="$(git rev-parse --verify --quiet "origin/main^{commit}")" || refuse "origin/main did not resolve to a commit."
  fi
  if [ -z "$(git ls-tree --name-only "$commit" -- "src/content/$group")" ]; then
    refuse "commit $commit holds no src/content/$group, so there are no $mr_name files to move. After the switch merges, main holds none: name a commit that does (the merge's first parent) as the argument, for example: bash scripts/operations/$script_name <merge>^1"
  fi

  mr_tmp="$(mktemp -d "${TMPDIR:-/tmp}/migrate-$group.XXXXXX")"
  git archive "$commit" "src/content/$group" "$@" | tar -x -C "$mr_tmp"
  content_root="$mr_tmp/src/content"

  say "${mr_title} files read from commit: $commit"
  say "(unpacked into a temporary folder that is removed when this script ends; both rounds read that one copy)"
}

# pause <question>: asks for a typed "yes". The script must run in a real terminal for this.
pause() {
  printf '%s Type yes to continue: ' "$1" >&2
  local answer=""
  read -r answer || answer=""
  mr_log_line "Asked: $1 Answer: ${answer:-(nothing)}"
  [ "$answer" = "yes" ] || refuse "you did not type yes."
}

# headers_state <headers>: says whether a headers variable holds anything, never what it holds.
headers_state() {
  if [ -n "$1" ]; then printf 'set'; else printf 'not set (the round fails at the sign-in page if the site is behind Access)'; fi
}

# The error lines of the CLI's report: pictures that could not be uploaded.
errors_in_report() {
  node -e 'const fs=require("node:fs");const f=".cache/migrate-content/report.json";const r=fs.existsSync(f)?(JSON.parse(fs.readFileSync(f,"utf8")).report||[]):[];console.log(r.filter((x)=>x.kind==="image-missing").length)'
}

# report_lines <kind,kind,...>: the report's lines of those kinds, one per line, for Don to act on.
report_lines() {
  node -e 'const fs=require("node:fs");const f=".cache/migrate-content/report.json";const kinds=process.argv[1].split(",");const r=fs.existsSync(f)?(JSON.parse(fs.readFileSync(f,"utf8")).report||[]):[];for(const x of r)if(kinds.includes(x.kind))console.log((x.slug?x.slug+": ":"")+x.message)' "$1"
}

# mr_exec <label> <url> <token> <headers> <command...>: runs a node command with the site's token and
# headers in its environment alone (never as an argument), the other site's removed. Prints its output
# indented, redacted. Sets mr_rc and mr_out.
mr_exec() {
  local url="$2" token="$3" headers="$4"
  shift 4
  mr_rc=0
  mr_out="$( (
    unset EMDASH_PREVIEW_TOKEN EMDASH_PREVIEW_HEADERS EMDASH_HEADERS
    export EMDASH_URL="$url" EMDASH_TOKEN="$token"
    [ -z "$headers" ] || export EMDASH_HEADERS="$headers"
    exec "$@"
  ) 2>&1 )" || mr_rc=$?
  mr_out="$(mr_redact "$mr_out")"
  # On success the CLI's own "Created ..." line is not echoed: mr_round prints it once, with the error count.
  # A failed round never reaches that summary, so its "Created ..." lines (what it made before it stopped,
  # FR-019a) are shown and logged here.
  local shown="$mr_out"
  if [ "$mr_rc" -eq 0 ]; then
    shown="$(printf '%s\n' "$mr_out" | grep -v '^Created ' || true)"
  fi
  printf '%s\n' "$shown" | sed 's/^/  /'
  if [ -n "$MR_LOG" ]; then
    local line
    while IFS= read -r line; do mr_log_line "  $line"; done <<< "$shown"
  fi
}

# mr_retry_advice: what to do before running again after a failed round. A caller may set it before
# calling mr_round; the default is for rounds where re-running alone is enough.
: "${mr_retry_advice:=}"
mr_advice() { if [ -n "$mr_retry_advice" ]; then printf '%s' "$mr_retry_advice"; else printf 'run this script again: %ss already created are skipped.' "$mr_name"; fi; }

# mr_round <label> <url> <token> <headers> <collection...>: runs the CLI for one site, once with
# --collection for each collection named (one or several; the home and About round names three). If the caller
# defined mr_before_cli, it runs first with the same four arguments (the projects' model step); it
# returns non-zero to stop. Prints the summary line and the error count; stops on any failure.
mr_round() {
  local label="$1" url="$2" token="$3" headers="$4" summary errors flags=() name
  shift 4
  for name in "$@"; do flags+=(--collection "$name"); done
  rm -f "$root/.cache/migrate-content/report.json"
  if declare -F mr_before_cli >/dev/null; then
    mr_before_cli "$label" "$url" "$token" "$headers" || return 1
  fi
  mr_exec "$label" "$url" "$token" "$headers" node scripts/migrate-content/cli.ts "${flags[@]}" --content-root "$content_root"
  [ "$mr_rc" -eq 0 ] || refuse "the $label round failed (exit $mr_rc). Nothing was published. Fix the cause shown above, then $(mr_advice)"
  summary="$(printf '%s\n' "$mr_out" | grep '^Created ' | tail -n 1 || true)"
  [ -n "$summary" ] || refuse "the $label round printed no summary line, so it is not known what it did. Do not continue."
  errors="$(errors_in_report)"
  say "$label round: $summary Errors: $errors."
  [ "$errors" = "0" ] || refuse "the $label round reported $errors error(s) (a picture that could not be uploaded). Read .cache/migrate-content/report.json, fix the cause, then $(mr_advice)"
}
