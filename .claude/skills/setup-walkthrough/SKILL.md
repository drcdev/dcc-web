---
name: setup-walkthrough
description: Guide Don through every setup item for dcc-web (Cloudflare, GitHub, DNS) in a safe order, confirming each step with the setup check. Use when Don runs /setup-walkthrough, or asks to continue or resume the dcc-web setup.
---

# `/setup-walkthrough`

This skill walks Don through every setup item for `dcc-web`, in the safe order fixed by
`scripts/setup-check/items.ts` and documented in `docs/setup.md`. It never re-implements
confirmation logic (FR-010): every "is this step done?" question is answered by running
`pnpm setup:check`, never by the skill's own judgement.

## Behaviour

1. Run `pnpm setup:check --json`.
2. Show the full ordered step list: each step's number, title and current status only (no
   what/where/how detail yet).
3. Walk the steps in order. For each step:
   - If it is already `complete`, print one line — "Step N — already done, skipping" — and move
     on (FR-011).
   - If its prerequisites (`dependsOn`) are not all `complete`, show it as **blocked**, name the
     prerequisite step, and do not ask Don to act on it or run its confirmation.
   - Otherwise, show **What it is for**, **Where to do it**, **How it will be confirmed** — each
     starting on its own line, from the registry and the matching `docs/setup.md` section — then
     pause with **AskUserQuestion**, offering exactly three answers:
     - `Done — check it`
     - `Skip for now`
     - `Stop here`
   - On `Done — check it`: run `pnpm setup:check --json --item <id>`.
     - `complete` → continue to the next step.
     - `pending` → explain what is being waited on and the expected wait, say no action is
       needed now, and offer to continue with steps that do not depend on it.
     - `missing` or `could-not-check` → show the `summary`, `details` and `nextAction`; stay on
       this step and pause again with the same three answers. There is no retry limit.
   - At every pause (every `AskUserQuestion`, FR-009): the skill runs no further confirmations,
     shows no later step's instructions, and prepares nothing for later steps until Don answers.
     Nothing happens beyond the step being shown until his answer comes back.
   - On `Skip for now`: move to the next step; steps that depend on this one are shown as
     blocked until it is done.
   - On `Stop here`: print how to resume (`/setup-walkthrough`) and end. Nothing is stored —
     state is recomputed from a fresh check run next time (FR-011).
4. Before any step whose `phase` is `after-merge`, tell Don the pull request that carries the work must be
   merged first, and give the PR link.
5. End with the full report (`pnpm setup:check`) and its summary line ("`N` of `T` complete",
   where `T` is the registry length: the number of items `setup:check` reports, never a fixed number).

## Secret handling (FR-012, FR-024)

- Never ask Don to type, paste or reveal a secret value in the chat.
- Never run a command whose output can contain a secret value — this includes `cat .env`,
  `printenv`, `gh auth token`, `wrangler secret` reads, and any provider tool's verbose or debug
  mode.
- For a secret step, say: "Open `.env` in your editor and paste the token after
  `CLOUDFLARE_API_TOKEN=`" or "Paste it into the Cloudflare/GitHub screen", then "Choose Done".
- If Don pastes something that looks like a secret into the chat, do not repeat it: tell him to
  revoke and recreate it immediately.
- The skill never signs in, never creates accounts, never changes DNS and never handles or asks for
  a credential. Don alone acts in the Cloudflare dashboard, the DNS zone, an account or an export.
  The skill only runs the read-only commands listed under "Allowed commands".

## Allowed commands

The skill runs only these read-only commands:

- `pnpm setup:check` (with `--json`, `--item <id>`, or `--no-network`)
- `gh auth status`
- `node --version`
- `pnpm --version`
- `git status`
- `pnpm exec wrangler d1 list --json`, only after Don confirms the Databases part of `contact-bindings` (see "Contact bindings (item 16)")

Never run: `cat .env`, `printenv`, `gh auth token`, or any command with a `--verbose` or
`--debug` flag.

Commands that change a provider's settings are **shown for Don to run himself** — the skill never
runs them. Each example below is shown for Don to run himself when he reaches the matching step:

Shown for Don to run himself at the `github-main-protection` step:

```sh
gh api -X POST repos/drcdev/dcc-web/rulesets --input setup/github-ruleset.json
gh api -X PUT repos/drcdev/dcc-web/rulesets/<id> --input setup/github-ruleset.json
```

The `POST` creates the ruleset; the `PUT` updates an existing one. The file holds every writable
field of the live ruleset, so the `PUT` is safe (#149).

Workers Builds deploys `main` automatically and builds a Worker Preview of `dcc-web` for every other
branch, so the skill never shows or runs a deploy command as part of the normal walkthrough. If Don ever needs
to trigger a manual deploy himself (for example, to recover from a stuck Workers Builds run),
shown for Don to run himself:

```sh
pnpm exec wrangler deploy
```

## Contact bindings (item 16)

`contact-bindings` is one step. Walk its parts in this order, using the matching sections of
`docs/setup.md#contact-bindings`: Databases, Turnstile widget, Worker secrets, Site key, Production
deploy. If the check says the token lacks D1 Read, Workers Builds Configuration Read or Turnstile
Sites Read, send Don back to `local-credentials` (item 2) to add them to his read-only token. The
whole `contact-bindings` item is `phase: after-merge`, so the after-merge rule in step 4 of Behaviour
applies: give the PR link and wait for the merge.

### Databases part: region confirmation (FR-027a, FR-027b)

The `AskUserQuestion` for the Databases part carries this text inside the question itself
(Don cannot see prose written before the tool call), together with the three standard answers:

> Both databases will be created in Western North America (`wnam`). D1 cannot keep data only in
> Canada, and the location cannot be changed after the databases are created. Do you confirm this
> region?

If Don does not confirm the region, stop the walkthrough before any store is created: do not show
the `wrangler d1 create` commands, do not run anything for later steps, and tell him a different
region needs a reviewed change to the spec, plan and privacy policy first.

Once he confirms, the commands below are shown for Don to run himself (the skill never runs them).
Shown for Don to run himself at the Databases part, choosing **no** if Wrangler offers
to add the binding to the config:

```sh
pnpm exec wrangler login
pnpm exec wrangler d1 create dcc-web --location wnam --env-file /dev/null
pnpm exec wrangler d1 create dcc-web-preview --location wnam --env-file /dev/null
```

If a database was created with the wrong name or location and is still empty, remove it with this
command, shown for Don to run himself, then create it again:

```sh
pnpm exec wrangler d1 delete dcc-web --env-file /dev/null
```

After Don says Done, the skill may run one non-check command for this item:
`pnpm exec wrangler d1 list --json`. Its output contains no secrets. Copy the two database IDs
into `wrangler.jsonc` (`dcc-web` at the top level, `dcc-web-preview` under both `previews` and `env.preview`), then
commit and push. This is the only non-check command the skill runs during the walkthrough. Then run
`pnpm setup:check --json --item contact-bindings`.

### Worker secrets part: secrets by name only

Don never pastes a secret into the chat. The check confirms these by name only and the skill
never asks for a value. Shown for Don to run himself at the Worker secrets part, typing or
pasting the value at Wrangler's prompt. `--env-file /dev/null` keeps Wrangler from using the
read-only token in the repository's `.env` instead of Don's dashboard login. Production first:

```sh
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --env "" --env-file /dev/null
```

Then the previews secret, which lives in the Previews Base configuration of `dcc-web`, and the
list that confirms its name:

```sh
pnpm exec wrangler preview base-config secret put TURNSTILE_SECRET_KEY --worker-name dcc-web --env-file /dev/null
pnpm exec wrangler preview base-config secret list --worker-name dcc-web --env-file /dev/null
```

If Don asks why the dashboard's Previews Base shows no bindings or variables, tell him that is
correct: they are declared in the `previews` block of `wrangler.jsonc`, `wrangler preview` uses the
configuration file on the branch as the source of truth, and he adds nothing in the dashboard. Only
the secret lives in Previews Base, because a secret cannot be stored in the Wrangler file.

To replace a leaked secret on `dcc-web`, Don runs the same `wrangler secret put` command again with
a new value; no redeploy is needed. For previews he runs the same `base-config secret put` command;
existing previews keep the old value until the agent pushes a commit (or Don retries the build) to
rebuild them. Never show `wrangler versions secret put` or `wrangler versions deploy` for `dcc-web`.

## Contact email (item 17)

`contact-email` is `phase: before-merge`: it must be complete before the branch's first push, because
the first deploy carrying the email binding needs a verified destination. Use `docs/setup.md#contact-email`.
The form sends from `contact-form@drc.dev`, Don's separate domain that already uses Email Routing, so
there is no DNS change on doncoleman.ca and its iCloud mail (guarded by item 5) is never involved.

1. Destination. Don adds `contact@doncoleman.ca` under Email Routing, Destination addresses (if it is
   not already there) and opens the verification link in that mailbox.
2. Sending domain. Don opens `drc.dev`, Email, Email Routing in the dashboard and confirms routing is
   enabled with no DNS warnings. If it is off, he turns it on for `drc.dev` only.
3. Token. Don edits his read-only token: Account, Email Routing Addresses: Read; and the `drc.dev` zone
   added to its zone resources with Zone: Read and Zone Settings: Read. If the check says it
   could not read either part, send Don back to `local-credentials` (item 2) for these permissions.
4. Check. `pnpm setup:check --json --item contact-email` runs, followed by a full run to see item 17
   complete.
5. Retired secrets. Within 7 days of release Don deletes `CONTACT_READ_TOKEN` and `IP_HASH_SALT` from
   both Workers. `--env-file /dev/null` keeps Wrangler on his dashboard login.
   Shown for Don to run himself:

```sh
pnpm exec wrangler secret delete CONTACT_READ_TOKEN --env "" --env-file /dev/null
pnpm exec wrangler secret delete IP_HASH_SALT --env "" --env-file /dev/null
pnpm exec wrangler secret delete CONTACT_READ_TOKEN --env preview --env-file /dev/null
pnpm exec wrangler secret delete IP_HASH_SALT --env preview --env-file /dev/null
```

## Content management (items 19 to 24)

Items 19 to 23 are `phase: before-merge`: they are done before a branch's first push, so no preview
can exist before Access, the resources and the secrets do. Item 24 is `phase:
after-merge`. Use `docs/setup.md#content-database` (and the sections after it) for every step. The
dashboard steps there were written from Cloudflare's current documentation; each names its page and
the date it was read (2026-12-02), so the skill shows those pages and does not write click paths of
its own. If the check says the token lacks Workers R2 Storage Read, Workers KV Storage Read or Access:
Apps and Policies Read, send Don back to `local-credentials` (item 2) to add them.

Walk the steps in this order (the seven-step order of the spec), pausing with the usual three answers
after each:

1. Access applications (item 23). Don creates `dcc-web admin` (Allow, his one address) and `dcc-web
   media` (Bypass, Everyone) in the dashboard himself, then the skill runs `pnpm setup:check --json
   --item admin-access`. Don checks by eye that the Allow policy lists only his address; the check
   does not read it.
2. Resources and secrets (items 19, 20, 21 and 22). One guarded script creates the six resources
   and sets the four secrets. The skill never runs it. Shown for Don to run himself, from the
   repository root:

```sh
bash scripts/setup/cms-resources.sh
```

   Before he runs it, tell him to have both audience tags ready (the AUD tag of `dcc-web admin` and
   the AUD tag of the Worker's "Previews only" application), and that the two must differ, as must the
   two encryption keys the script generates. The script first shows the Cloudflare account it is signed in as and he types yes if it is the right one; it then asks for the tags with hidden input; he never
   pastes a value into the chat, and the skill never asks for one. Afterwards the skill reads the four
   non-secret IDs from `.cache/setup/cms-resources.json` and copies them into `wrangler.jsonc`, then runs
   `pnpm setup:check --json --item content-database`, and the same for `media-bucket`, `session-store`
   and `emdash-secrets`. If the script stops partway, Don fixes the cause and runs it again: it skips
   what exists.
3. First push, then the merge. After the push the preview serves the preview database and Don
   completes its setup in the admin; after the merge production serves its database and he completes
   setup straight after, on the same day, with "include sample content" off. The admin has one
   account, Don's; agents have none (`docs/setup.md#admin-sign-in`).
4. Item 24. `pnpm setup:check --json --item admin-sign-in`. For a wrong or half-done setup, point Don
   to the recovery steps in `docs/setup.md#admin-sign-in`.

Never show or run `wrangler versions secret put` or `wrangler versions deploy` for `dcc-web`: they
have wiped every secret on the Worker. Tell Don that `dcc-web-preview` stays reachable on its
`workers.dev` address, serving no admin, until slice 3 (#216) removes it. The skill never signs in,
never changes the Access applications and never runs a Wrangler command for these items.

## Live hosts (item 18)

`live-hosts` is `phase: after-merge`: it is done in one sitting after the pull request merges and its
production deploy has finished. Use `docs/setup.md#live-hosts` for the ordered live swap steps and the
rollback. These are dashboard actions shown for Don to do himself; the skill never signs in, never
changes DNS or Cloudflare rules and never runs a Wrangler command for this item.

1. Show the steps. Read the Live swap steps 0 to 7 from `docs/setup.md#live-hosts` one at a time, with
   each step's precondition, done signal and time bound. Pause with the usual three answers after
   each step. If `www` does not serve within 10 minutes of step 3, point Don to the Rollback for
   "After step 3".
2. Check. After step 6, run `pnpm setup:check --json --item live-hosts`. `pending` means the `www`
   certificate is still issuing: say so and rerun after a few minutes. Any other result shows its
   `summary` and `nextAction` and stays on this item.
3. Deadline. If the swap is not complete 24 hours after the production deploy, point Don to the
   Rollback and the revert pull request in `docs/setup.md#live-hosts`.
