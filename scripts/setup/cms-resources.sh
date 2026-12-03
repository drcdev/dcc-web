#!/usr/bin/env bash
# Creates the six Cloudflare resources the CMS needs and sets its four secrets.
#
# Don runs this himself, once, from the repository root, on the branch 053-emdash-install:
#   ! bash scripts/setup/cms-resources.sh
# No agent runs it. It is tested only against stub `pnpm` commands
# (tests/unit/setup/cms-resources.test.ts). Contract: specs/053-emdash-install/contracts/handoff.md.
#
# What it guarantees:
#   - It stops before changing anything unless it is in this repository, on the expected branch,
#     on the .nvmrc Node major, and Wrangler is signed in with the dashboard (OAuth) login.
#   - It only ever creates the six fixed resource names below, and only when they are missing.
#     It never deletes, renames or overwrites a resource, so it is safe to run again.
#   - It never prints a secret. The two encryption keys are generated and piped straight into
#     Wrangler. The two audience tags are read with hidden input and piped the same way.
#   - The log in .cache/setup/ holds command names and resource IDs only.
#   - It never uses `wrangler versions secret put` or `wrangler versions deploy` (on this Worker
#     they once wiped every secret). Every Wrangler call carries `--env-file /dev/null`, so the
#     read-only token in the repository .env cannot override the dashboard login.
set -eEuo pipefail

readonly WORKER="dcc-web"
readonly BRANCH="053-emdash-install"
readonly D1_PROD="dcc-web-content"
readonly D1_PREVIEW="dcc-web-content-preview"
readonly R2_PROD="dcc-web-media"
readonly R2_PREVIEW="dcc-web-media-preview"
readonly KV_PROD="dcc-web-session"
readonly KV_PREVIEW="dcc-web-session-preview"

here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
out_dir="$root/.cache/setup"
state_file="$out_dir/cms-resources.json"
log_file="$out_dir/cms-resources.log"

say() { printf '%s\n' "$*"; }
refuse() {
  printf '\nStopped before changing anything: %s\n' "$*" >&2
  exit 1
}

# ---- Guards: nothing below this block runs unless every one passes ----------------------------

[ "$(pwd -P)" = "$root" ] || refuse "run this from the repository root ($root), not from $(pwd -P)."
grep -q '"name": *"dcc-web"' "$root/package.json" 2>/dev/null || refuse "this is not the dcc-web repository."
grep -q "\"workerName\": *\"$WORKER\"" "$root/setup/config.json" 2>/dev/null \
  || refuse "setup/config.json does not name the Worker \"$WORKER\"."

branch="$(git -C "$root" branch --show-current 2>/dev/null || true)"
[ "$branch" = "$BRANCH" ] || refuse "this script runs on the branch $BRANCH, and you are on \"${branch:-no branch}\"."

want_node="$(tr -d '[:space:]' < "$root/.nvmrc")"
have_node="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
[ "$have_node" = "$want_node" ] || refuse "Node $want_node is required (.nvmrc) and this shell has Node ${have_node:-none}. Run: source ~/.nvm/nvm.sh && nvm use"

# The repository .env holds a read-only token. Wrangler must use the dashboard login instead.
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL

wr() { pnpm exec wrangler "$@" --env-file /dev/null; }

whoami_json="$(wr whoami --json 2>/dev/null)" || refuse "Wrangler is not signed in. Run: pnpm exec wrangler login --env-file /dev/null   then run this script again."

# Read a field from the JSON on stdin. Arguments are a JavaScript expression over `j`.
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);const r=eval(process.argv[1]);if(r!==undefined)console.log(r)})' "$1"; }

auth_type="$(printf '%s' "$whoami_json" | json 'j.loggedIn ? j.authType : "none"')" || auth_type="none"
[ "$auth_type" = "OAuth Token" ] || refuse "Wrangler is signed in with \"$auth_type\", not the dashboard login. Run: pnpm exec wrangler login --env-file /dev/null"
who="$(printf '%s' "$whoami_json" | json '`${j.email} / ${(j.accounts||[]).map(a=>a.name).join(", ")}`')"

say "This script creates the CMS's Cloudflare resources and secrets for the Worker \"$WORKER\"."
say "Wrangler is signed in as: $who"
printf 'Is that the right Cloudflare account? Type yes to continue: ' >&2
read -r answer || answer=""
[ "$answer" = "yes" ] || refuse "you did not type yes."

# Ask for the two audience tags now, with hidden input, so a bad value stops the script before
# anything changes. They live only in these two shell variables and are never printed or logged.
read_hidden() {
  local value
  printf '%s' "$1" >&2
  IFS= read -rs value || value=""
  printf '\n' >&2
  printf -v "$2" '%s' "$value"
}
read_hidden "Paste the Application Audience (AUD) tag of the \"dcc-web admin\" Access application (nothing will show), then press Enter: " aud_prod
read_hidden "Paste the AUD tag of the Worker's \"Previews only\" Access application (nothing will show), then press Enter: " aud_preview
[ -n "$aud_prod" ] && [ -n "$aud_preview" ] || refuse "an audience tag was empty."
[ "$aud_prod" != "$aud_preview" ] || refuse "the two audience tags are identical. They are two different applications, so the tags must differ."

# ---- Logging: command names and outcomes only -------------------------------------------------

mkdir -p "$out_dir"
log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >> "$log_file"; }
log "start: guards passed on branch $BRANCH"

current_step="start"
fail_step() {
  local code=$?
  trap - ERR
  printf '\nStep failed: %s (exit %s).\n' "$current_step" "$code" >&2
  printf 'Nothing was deleted. Fix the cause shown above, then run this script again: it skips what already exists and completes only what is missing.\n' >&2
  log "FAILED: $current_step (exit $code)"
  exit "$code"
}
trap fail_step ERR

step() { current_step="$1"; log "run: $1"; say "- $1"; }

# ---- Resources: look first, create only what is missing ---------------------------------------

# lookup <json> <id-field> <name-field> <name>: prints the ID of the entry with that name, or nothing.
lookup() { printf '%s' "$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const [idKey,nameKey,name]=process.argv.slice(1);const e=JSON.parse(s).find(x=>x[nameKey]===name);if(e)console.log(e[idKey])})' "$2" "$3" "$4"; }
valid_id() { printf '%s' "$1" | grep -Eq '^[A-Za-z0-9-]+$'; }

d1_prod_status=""; d1_preview_status=""; r2_prod_status=""; r2_preview_status=""; kv_prod_status=""; kv_preview_status=""
d1_prod_id=""; d1_preview_id=""; kv_prod_id=""; kv_preview_id=""

say ""
say "Databases (D1)"
step "d1 list --json"
d1_list="$(wr d1 list --json)"
for name in "$D1_PROD" "$D1_PREVIEW"; do
  if [ -n "$(lookup "$d1_list" uuid name "$name")" ]; then
    status="existing"
  else
    step "d1 create $name --location wnam"
    wr d1 create "$name" --location wnam < /dev/null > /dev/null
    status="created"
  fi
  if [ "$name" = "$D1_PROD" ]; then d1_prod_status="$status"; else d1_preview_status="$status"; fi
done
if [ "$d1_prod_status" = "created" ] || [ "$d1_preview_status" = "created" ]; then
  step "d1 list --json"
  d1_list="$(wr d1 list --json)"
fi
d1_prod_id="$(lookup "$d1_list" uuid name "$D1_PROD")"
d1_preview_id="$(lookup "$d1_list" uuid name "$D1_PREVIEW")"
valid_id "$d1_prod_id" && valid_id "$d1_preview_id" || { current_step="read the D1 database IDs back"; false; }

say ""
say "Media buckets (R2)"
step "r2 bucket list"
r2_list="$(wr r2 bucket list)"
r2_has() { printf '%s\n' "$r2_list" | sed -n -E 's/^name:[[:space:]]+(.*[^[:space:]])[[:space:]]*$/\1/p' | grep -Fxq "$1"; }
for name in "$R2_PROD" "$R2_PREVIEW"; do
  if r2_has "$name"; then
    status="existing"
  else
    step "r2 bucket create $name --location wnam"
    wr r2 bucket create "$name" --location wnam < /dev/null > /dev/null
    status="created"
  fi
  if [ "$name" = "$R2_PROD" ]; then r2_prod_status="$status"; else r2_preview_status="$status"; fi
done

say ""
say "Session stores (KV)"
step "kv namespace list"
kv_list="$(wr kv namespace list)"
for name in "$KV_PROD" "$KV_PREVIEW"; do
  if [ -n "$(lookup "$kv_list" id title "$name")" ]; then
    status="existing"
  else
    step "kv namespace create $name"
    wr kv namespace create "$name" < /dev/null > /dev/null
    status="created"
  fi
  if [ "$name" = "$KV_PROD" ]; then kv_prod_status="$status"; else kv_preview_status="$status"; fi
done
if [ "$kv_prod_status" = "created" ] || [ "$kv_preview_status" = "created" ]; then
  step "kv namespace list"
  kv_list="$(wr kv namespace list)"
fi
kv_prod_id="$(lookup "$kv_list" id title "$KV_PROD")"
kv_preview_id="$(lookup "$kv_list" id title "$KV_PREVIEW")"
valid_id "$kv_prod_id" && valid_id "$kv_preview_id" || { current_step="read the KV namespace IDs back"; false; }

secrets_note="not yet set"
write_state() {
  {
    printf '{\n'
    printf '  "d1": {\n'
    printf '    "production": { "name": "%s", "id": "%s", "status": "%s" },\n' "$D1_PROD" "$d1_prod_id" "$d1_prod_status"
    printf '    "preview": { "name": "%s", "id": "%s", "status": "%s" }\n' "$D1_PREVIEW" "$d1_preview_id" "$d1_preview_status"
    printf '  },\n  "r2": {\n'
    printf '    "production": { "name": "%s", "status": "%s" },\n' "$R2_PROD" "$r2_prod_status"
    printf '    "preview": { "name": "%s", "status": "%s" }\n' "$R2_PREVIEW" "$r2_preview_status"
    printf '  },\n  "kv": {\n'
    printf '    "production": { "name": "%s", "id": "%s", "status": "%s" },\n' "$KV_PROD" "$kv_prod_id" "$kv_prod_status"
    printf '    "preview": { "name": "%s", "id": "%s", "status": "%s" }\n' "$KV_PREVIEW" "$kv_preview_id" "$kv_preview_status"
    printf '  },\n  "secrets": "%s"\n}\n' "$secrets_note"
  } > "$state_file"
}
write_state   # the IDs are safe on disk before any secret is touched

# ---- Secrets: piped straight in, never shown --------------------------------------------------

# Two separately generated keys. The key goes from `emdash secrets generate` (its stdout is the key
# alone; its instructions go to stderr, which is dropped) through `tr` into Wrangler. It is never
# held in a variable, printed or logged.
put_generated_key() {
  pnpm exec emdash secrets generate 2>/dev/null | tr -d '\r\n' | "$@"
}

say ""
say "Secrets (values are never shown)"
step "secret put EMDASH_ENCRYPTION_KEY --name $WORKER --env \"\""
put_generated_key pnpm exec wrangler secret put EMDASH_ENCRYPTION_KEY --name "$WORKER" --env "" --env-file /dev/null > /dev/null
step "preview base-config secret put EMDASH_ENCRYPTION_KEY --worker-name $WORKER"
put_generated_key pnpm exec wrangler preview base-config secret put EMDASH_ENCRYPTION_KEY --worker-name "$WORKER" --env-file /dev/null > /dev/null

step "secret put CF_ACCESS_AUDIENCE --name $WORKER --env \"\""
printf '%s' "$aud_prod" | wr secret put CF_ACCESS_AUDIENCE --name "$WORKER" --env "" > /dev/null
step "preview base-config secret put CF_ACCESS_AUDIENCE --worker-name $WORKER"
printf '%s' "$aud_preview" | wr preview base-config secret put CF_ACCESS_AUDIENCE --worker-name "$WORKER" > /dev/null
unset aud_prod aud_preview

secrets_note="EMDASH_ENCRYPTION_KEY and CF_ACCESS_AUDIENCE put on $WORKER and in its Previews Base config"
write_state
log "done: six resources present, four secrets put"
trap - ERR

# ---- Hand-back --------------------------------------------------------------------------------

say ""
say "Done. Six resources are in place and four secrets are set. No secret was shown or saved."
say ""
say "Give these values back (none is secret):"
say "  $D1_PROD ID           $d1_prod_id"
say "    -> wrangler.jsonc, top-level d1_databases (CONTENT_DB) database_id"
say "  $D1_PREVIEW ID   $d1_preview_id"
say "    -> wrangler.jsonc, previews d1_databases (CONTENT_DB) database_id"
say "  $KV_PROD ID           $kv_prod_id"
say "    -> wrangler.jsonc, top-level kv_namespaces (SESSION) id"
say "  $KV_PREVIEW ID   $kv_preview_id"
say "    -> wrangler.jsonc, previews kv_namespaces (SESSION) id"
say "  Access team domain (<team>.cloudflareaccess.com), from a sign-in address"
say "    -> setup/config.json accessTeamDomain"
say "The two R2 buckets keep fixed names already in wrangler.jsonc, so no ID is needed."
say ""
say "IDs and statuses: .cache/setup/cms-resources.json"
say "Log of commands: .cache/setup/cms-resources.log"
