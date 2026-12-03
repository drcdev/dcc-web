# Contract: the hand-off to Don

There is one pause in the build. Everything before it is built and tested locally with
placeholder IDs. Everything after it uses the real IDs. Nothing is pushed before the pause ends,
so no preview of this branch can exist before Access, the resources and the secrets do
(FR-022, research R7).

## Before the pause (agent, locally)

The tasks complete everything in plan.md phases A and B: packages, configuration with
placeholder IDs, seed, description, generated baseline, middleware, Worker entry, setup-check
items, docs, walkthrough, scripts and tests.

**Expected state at the pause.** The local gate (changed-paths tier) is green except for one
named test: W6 ("real IDs") in `config-files.test.ts`, which is red because the IDs are
placeholders. The task list records that this is expected.

## The pause: what Don does

The agent hands Don one message. Its question text carries the steps (memory: AskUserQuestion
hides preceding text).

### Step 1: dashboard (from the current Cloudflare One docs, research R7)

1. **Zero Trust > Access controls > Applications > Create new application > Self-hosted and
   private > Add public hostname.**
   - Domain: `www.doncoleman.ca`. Path: `_emdash`.
   - Name it `dcc-web admin`.
   - Policy: Allow, Include, Emails, with Don's address.
   - Select the identity provider already used for previews.
   - Create.
2. **Create a second application the same way.**
   - Path: `_emdash/api/media/file`. Name it `dcc-web media`.
   - Policy: action **Bypass**, Include **Everyone**.
   - Create.
3. **Open `dcc-web admin`** and go to **Edit > Additional settings**. Keep the **Application
   Audience (AUD) Tag** to hand for step 2. Do not paste it into chat.
4. **Open the Worker's "Previews only" Access application** (made in slice 2) and copy its AUD
   tag the same way.
5. **Confirm the team domain** shown in a sign-in address (`<team>.cloudflareaccess.com`).

### Step 2: one guarded script, run with `!`

```sh
! bash scripts/setup/cms-resources.sh
```

`scripts/setup/cms-resources.sh` is written in phase B and tested through
`tests/unit/setup/cms-resources.test.ts`. The test runs the script with stubbed `pnpm` and
`wrangler` on `PATH`, and checks the order of calls and that no value is echoed.

**Guards.** The script stops with a plain message, before changing anything, when:

- it is not run from the repository root, or the repository is not `dcc-web` (`setup/config.json`
  must name the Worker `dcc-web`);
- the branch is not `053-emdash-install`;
- Node is not the `.nvmrc` major;
- `pnpm exec wrangler whoami --json --env-file /dev/null` is not signed in, or is signed in with
  an API token instead of the dashboard (OAuth) login. `setup/config.json` names no Cloudflare
  account, so the script prints the signed-in email and account name and Don types `yes` to
  confirm it is the right account;
- an audience tag is empty or the two tags are identical (the tags are asked for before any
  change is made, so a bad value costs nothing).

**What it does, each step idempotent:**

- **Resources.** It creates each of the six resources unless it already exists:
  - D1 `dcc-web-content` and `dcc-web-content-preview`, with `--location wnam`
  - R2 `dcc-web-media` and `dcc-web-media-preview`, with `--location wnam`
  - KV `dcc-web-session` and `dcc-web-session-preview`

  Existence is checked first with `d1 list --json`, `r2 bucket list` and `kv namespace list`.
  Every wrangler call carries `--env-file /dev/null`, because the repository `.env` holds a
  read-only token. `kv namespace list` has no `--json` flag: it prints JSON by default. `r2 bucket
  list` prints `name:` lines. The create commands run with stdin from `/dev/null`, because in a
  terminal Wrangler 4.169.1 offers to edit `wrangler.jsonc` itself; the IDs are read back from a
  second list instead. Creation uses `--location wnam` for D1 and R2 only (KV has no location
  hint).
- **Encryption keys.**
  - `emdash secrets generate` prints the key alone on stdout (its instructions go to stderr), so
    the script drops stderr and strips the newline.
  - Production: `pnpm exec emdash secrets generate | pnpm exec wrangler secret put
    EMDASH_ENCRYPTION_KEY --name dcc-web --env "" --env-file /dev/null` (`--env ""` is the
    convention in `docs/setup.md`).
  - Previews: the same with `preview base-config secret put … --worker-name dcc-web`, using a
    second, separately generated key.
  - The key never reaches the terminal or the log.
- **Audience tags.** After the account confirmation it asks for the production AUD tag and then the previews AUD tag
  with `read -rs`, so nothing is echoed; it puts them last, after the keys. It refuses empty or identical values, then puts each with
  `wrangler secret put CF_ACCESS_AUDIENCE --name dcc-web --env ""` and `preview base-config secret
  put CF_ACCESS_AUDIENCE --worker-name dcc-web` through `printf '%s' | …`.
- **Never** `versions secret put` and never `versions deploy`. Memory: those wiped all secrets on
  dcc-web.
- **Output.**
  - It writes the non-secret results to `.cache/setup/cms-resources.json`: the two D1 IDs, the
    two KV IDs and the four names with their status.
  - It tees a log of command names and outcomes, never values, to
    `.cache/setup/cms-resources.log`.
  - `.cache/` is gitignored, which a test already checks.
- **When it ends**, it prints a one-line summary and the two file paths.
- **If a step fails** (FR-022b), the script stops at once, names the step, and deletes nothing it
  has made. Don fixes the cause and runs it again; existing resources are skipped and secrets are
  put again, so a second run completes only what is missing. A regenerated encryption key is
  harmless, because nothing is encrypted with it yet. The setup check names anything still
  missing, for example a secret on production but not in the Previews Base config (item 22).
  Nothing is exposed meanwhile, because no committed configuration names the new resources yet.

## After the pause: what comes back and where it goes

| Value from Don | Secret? | Where it goes |
|---|---|---|
| `dcc-web-content` D1 ID | no | `wrangler.jsonc` top-level `d1_databases[CONTENT_DB].database_id` |
| `dcc-web-content-preview` D1 ID | no | `wrangler.jsonc` `previews.d1_databases[CONTENT_DB].database_id` |
| `dcc-web-session` KV ID | no | `wrangler.jsonc` top-level `kv_namespaces[SESSION].id` |
| `dcc-web-session-preview` KV ID | no | `wrangler.jsonc` `previews.kv_namespaces[SESSION].id` |
| R2 bucket names | no | already in `wrangler.jsonc` (fixed names). The script confirms both exist |
| Access team domain | no | `setup/config.json` `accessTeamDomain`, read by `astro.config.mjs` |
| `EMDASH_ENCRYPTION_KEY` (production, previews) | **yes** | Cloudflare only: the Worker secret and the Previews Base config. Never in the repository or chat |
| `CF_ACCESS_AUDIENCE` (production, previews) | **yes**, kept as a secret | Cloudflare only, as above |

The agent reads `.cache/setup/cms-resources.json` and copies the four IDs. It then runs
`pnpm setup:check --item content-database --item media-bucket --item session-store --item
emdash-secrets --item admin-access`, which must report all five complete. It also checks that
W6 is now green, and commits.

**Then the first push.** The pull request is opened from `drc-agents` with auto-merge armed.
Its preview builds with the preview bindings and the Previews Base secrets.

## After the push and the merge (Don, as `[PREVIEW-CHECK]` items)

See `quickstart.md` "Preview checks". Briefly:

- **Before the merge**, on the preview (checks 1 to 5): setup, sign-in, the full model, the
  FR-026 re-tests, the admin's own policy and the CI crawl. Don approves only after these, and
  only when he can set up production the same day (FR-012a, FR-022c).
- **Straight after the merge**, on production (checks 6 to 10): the anonymous Access check and
  media open first, then setup and sign-in, the save and publish measurement, and the public
  pages.
- **Then** `pnpm setup:check --item admin-sign-in`.
- **Then** the agent opens the docs-only follow-up pull request with the results (FR-034).

Recovery if setup is done by the wrong identity or left half-done, or if Access is found missing
after the deploy, is in spec FR-012b. Rollback at each stage is in FR-028.
