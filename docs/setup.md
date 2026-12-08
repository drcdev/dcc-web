# Setup runbook

This is the plain-language record of every account-side setup item this repository depends on:
what each item is for, where Don does it, how it is confirmed, which constitution principle it
serves, and the names (never values) of any secrets involved. It is the no-agent fallback for
the `/setup-walkthrough` Claude Code skill, and the two must never disagree — both read the same
24-item registry in `scripts/setup-check/items.ts`, confirmed by `pnpm setup:check`.

Run `pnpm setup:check` at any time to see which of the 24 items below are complete. Each item's
step number and anchor match the registry in `scripts/setup-check/items.ts`; items 16 and 17 are the
"Contact form" part, item 18 is the "Main address" part and items 19 to 24 are the "Content
management" part. The edge protections Don set up in the Cloudflare dashboard are recorded
in the Edge protections part at the end; they are not setup items.

A term used below: a **ruleset** is GitHub's mechanism for protecting a branch (blocking force-pushes, requiring
checks, requiring review) — `setup/github-ruleset.json` is the one this repository imports.

## 1. Local tools {#local-tools}

**What it is for**
Everything else in this setup depends on Node 24 and pnpm being installed correctly, and on
Don's own GitHub sign-in, so the setup check and the site's tooling can run at all.

**Where to do it**
On Don's own machine, in a terminal: `nvm install 24 && nvm use 24` (or your Node version
manager's equivalent), then `gh auth login` if not already signed in.

**How it will be confirmed**
`pnpm setup:check --item local-tools` reports complete when Node is 24 or later, the installed
pnpm version matches the `packageManager` field in `package.json`, and `gh auth status` shows Don
signed in.

**Constitution principle**
II (Automated Release Gate) — the whole `verify` gate depends on the right tool versions being
installed locally.

**Secrets**
None.

## 2. Local credentials {#local-credentials}

**What it is for**
The setup check reads Cloudflare state with a token that only Don holds; that token and the
account/zone IDs live in a local file the check reads, never in the repository.

**Where to do it**
Create a read-only Cloudflare API token first (Cloudflare dashboard → My Profile → API Tokens →
Create Token), scoped to Don's account and the `doncoleman.ca` zone only (item 17 adds `drc.dev`),
with permissions Zone → Zone: Read, Zone → DNS: Read, Account → Workers Scripts: Read, Account → Account Settings: Read
(the permission Cloudflare's API requires to list Web Analytics sites; there is no "Web
Analytics" token permission), and, for the contact form (item 16), Account → D1: Read,
Account → Workers Builds Configuration: Read and Account → Turnstile Sites: Read, and, for the
contact email (item 17), Account → Email Routing Addresses: Read, plus the `drc.dev` zone with
Zone → Zone: Read and Zone → Zone Settings: Read, and, for content management (items 19 to
24), Account → **Workers R2 Storage Read**, Account → **Workers KV Storage Read** and Account →
**Access: Apps and Policies Read**. If you made the token before the contact form or the CMS,
edit it and add those. (Permission names are as Cloudflare's API token permissions page lists
them, read 2026-12-02: <https://developers.cloudflare.com/fundamentals/api/reference/permissions/>.) Then copy `.env.example` to `.env` in the repository root and fill in the values in your own
editor.

**How it will be confirmed**
`pnpm setup:check --item local-credentials` reports complete when `.env` has a non-empty value
for every required name and Cloudflare's token-verify endpoint reports the token active.

**Constitution principle**
VII (Private Data: Minimal and Protected) — secrets live only in a gitignored local file,
never committed.

**Secrets**
`CLOUDFLARE_API_TOKEN` (secret, read-only), `CLOUDFLARE_ACCOUNT_ID` (variable),
`CLOUDFLARE_ZONE_ID` (variable).

## 3. Cloudflare zone {#cloudflare-zone}

**What it is for**
The site's DNS and hosting live in a Cloudflare zone for `doncoleman.ca`; nothing else in this
setup can happen until the zone exists.

**Where to do it**
Cloudflare dashboard → Add a site → `doncoleman.ca` → choose the Free plan. DNSSEC is on: the zone
is signed and the registry holds its DS record.

**How it will be confirmed**
`pnpm setup:check --item cloudflare-zone` reports complete when zone `doncoleman.ca` exists on the
Free plan and its ID equals `CLOUDFLARE_ZONE_ID` in `.env`.

**Constitution principle**
IX (Cost Ceiling) — the Free plan keeps this item at $0/month.

**Secrets**
None beyond the `CLOUDFLARE_ZONE_ID` variable recorded under "Local credentials" above.

## 4. DNS records parity {#dns-records-parity}

**What it is for**
Every DNS record the site and its email depend on (mail, verification, DMARC and CAA records) must
exist in the Cloudflare zone with identical values, and the zone must hold nothing else off the
apex and `www`.

**Where to do it**
`setup/dns-baseline.json` is the list of records that must exist: `type`, `name`, `content`,
`priority` and `ttl` for each. Keep each of them in the Cloudflare zone as DNS only (grey cloud), except the bare-domain placeholder `AAAA doncoleman.ca 100::`, which is
**proxied** (orange cloud) so the redirect rule in item 18 can answer for the bare domain.
Leave each record's TTL on Cloudflare's "Auto" preset: the Cloudflare dashboard offers only TTL
presets, not a custom value, so an exact TTL match isn't possible. The baseline records the TTL
Cloudflare's API reports (`1` when the record is on Auto), and the check reports a difference
between it and Cloudflare's TTL as an informational detail only, never a mismatch. To add or
change a record, edit the baseline in the same reviewed change as the Cloudflare dashboard change.

**How it will be confirmed**
`pnpm setup:check --item dns-records-parity` reports complete only when every record in the
baseline matches the Cloudflare zone (type, name, content, and priority for MX/SRV, proxy off) and
the zone holds no other record on a name besides the apex and `www`. A TTL difference is shown as
an informational detail and does not block completion. The records Cloudflare adds on the apex and
`www` for the Worker's Custom Domain stay informational. Any other added, removed or changed record
reports `missing` with a summary starting "Problem:". It stays `missing` while the baseline has no
records, so parity can never pass vacuously.

**Constitution principle**
VI (Content in the CMS, Code in Git) and X (Accessible, Fast and Private) — the baseline is a committed,
reviewed file, not a one-time manual comparison.

**Secrets**
None — DNS records are public data, not secrets.

## 5. Mail records unchanged {#mail-records}

**What it is for**
The domain's mail keeps working: every mail record recorded in `setup/dns-baseline.json` still answers
unchanged.

**Where to do it**
Cloudflare dashboard → the zone → DNS. Restore any MX, TXT or DKIM CNAME record the details list, exactly as
recorded in the baseline.

**How it will be confirmed**
`pnpm setup:check --item mail-records` asks both public resolvers (1.1.1.1 and 8.8.8.8) and reports complete
when each returns the baseline MX, TXT and DKIM CNAME records for every mail group (order and TTL
ignored). It is `pending` when only one resolver matches (wait for DNS to finish updating, then run it
again), and a `Problem:` otherwise.

The `_dmarc` record is at `p=none`, with reports through Cloudflare DMARC Management
(developers.cloudflare.com/dmarc-management/). Tightening it to `quarantine` and then `reject` is
tracked in #136. When the policy changes, update the `_dmarc` record in `setup/dns-baseline.json` in
the same reviewed change, or `dns-records-parity` reports the difference.

**Constitution principle**
VII (Private Data: Minimal and Protected).

**Secrets**
None.

## 6. Cloudflare Worker {#cloudflare-worker}

**What it is for**
The site is one Cloudflare Worker, `dcc-web`. It draws pages on request from the content in the
CMS and serves the built static files (styles, scripts, fonts, pictures) directly from its assets. A request that
matches no static file runs the Worker. Production is served only on the Custom Domain
`www.doncoleman.ca`, so `workers.dev` stays off for `dcc-web`. Previews are the same Worker: each
non-`main` branch is a Worker Preview at `<alias>-dcc-web.<subdomain>.workers.dev`, set in
`wrangler.jsonc` (`preview_urls`), behind "Previews only" Access (item 14). The older `dcc-web-preview` Worker still exists
until slice 3 (#216) deletes it; it is no longer the preview. `wrangler.jsonc` declares the Custom Domain in `routes` and each
production deploy applies it, so do not add or remove it in the dashboard.

**Where to do it**
Cloudflare dashboard → Workers & Pages → Create → Import a repository → `drcdev/dcc-web` (this
creates the Worker and connects Workers Builds in one step). Authorise Cloudflare's GitHub app
for the `drcdev/dcc-web` repository only, not all repositories. Then leave `workers.dev` off for
`dcc-web` and Preview URLs on: `wrangler.jsonc` sets `workers_dev` to `false` and `preview_urls` to
`true`, and Wrangler applies them on each deploy. The account's `workers.dev` subdomain must be on,
because previews use it.

**How it will be confirmed**
`pnpm setup:check --item cloudflare-worker` reports complete when Worker `dcc-web` exists and
the account's `workers.dev` subdomain is on (used by previews).

**Constitution principle**
VIII (Secure by Default) — production runs on the zone's Custom Domain, not `workers.dev`.

**Secrets**
None — no Cloudflare deploy token is stored in GitHub; Workers Builds deploys directly.

## 7. GitHub machine account {#github-machine-account}

**What it is for**
Agents open pull requests as a dedicated machine account, separate from Don's own account, so
Don's review always counts as an independent approval.

**Where to do it**
Create a GitHub account named `drc-agents` (the name recorded in `setup/config.json`), add it as a
`drcdev/dcc-web` collaborator with write permission (not admin), and sign it into the local `gh`
keyring (`gh auth login`). Switch the active `gh` account back to Don afterwards (`gh auth
switch`) — the check reads as Don.

Don is the sole maintainer, so his approval does not count as an independent review on a pull
request he authored himself — GitHub does not let an author approve their own pull request, and
this setup does not try to work around that. If an agent ever opens a pull request under Don's
own account by mistake, it must be closed and reopened from `drc-agents` before Don can approve it;
a pull request authored by Don cannot be merged through the normal review gate.

**How it will be confirmed**
`pnpm setup:check --item github-machine-account` reports complete when the machine account's
collaborator permission is write or maintain, and not admin.

**Constitution principle**
III (Human Review of Every Change) and VII (Private Data) — the machine account's credential
lives only in the agent's sign-in store.

**Secrets**
`DCC_BOT_GITHUB_CREDENTIAL` (kept only in the agent's `gh` keyring; never stored in the
repository).

## 8. GitHub secret scanning and Dependabot {#github-secret-scanning}

**What it is for**
GitHub's own secret scanning and push protection are a first-party, always-on backstop against
ever committing a secret, alongside the local `secretlint` gate. Dependabot security updates
open a fix PR when an advisory hits a dependency.

**Where to do it**
Repository Settings → Code security → turn on Secret scanning, Push protection and Dependabot
security updates (Dependabot alerts must be on first).

**How it will be confirmed**
`pnpm setup:check --item github-secret-scanning` reports complete when
`security_and_analysis.secret_scanning`, `…secret_scanning_push_protection` and
`…dependabot_security_updates` are all enabled.

**Constitution principle**
VII (Private Data: Minimal and Protected).

**Secrets**
None.

## 9. Workers Builds {#workers-builds}

**What it is for**
Confirms that Workers Builds is actually building and deploying this repository. The `dcc-web` Worker builds production from `main`, and builds a preview for
every other branch with **Worker Previews** (Cloudflare's per-branch deployments under one Worker).
A preview build needs to know its own served address (for its canonical link, `og:url` and
`robots.txt`), so the preview command works the address out from the branch name. Previews use the
preview database and the preview Turnstile secret, never production's (see step 16), and sit behind
Access (step 14).

**Where to do it**
Workers & Pages → `dcc-web` → Settings → Builds. The **build command stays `pnpm run build`,
unchanged**, and the production deploy command is `pnpm run deploy:production` (confirmed by step
16, Contact bindings). Preview builds are on, and the **preview command** is
`pnpm run deploy:preview`.

Do the one-time switch in this order, after step 14 and after the Previews Base secret in step 16:

1. In **Settings** → **Builds**, find the **Set up Worker Previews** banner and select **Set up**.
   The switch cannot be reversed. Review the preview settings, but add no bindings or variables in
   the dashboard: `wrangler.jsonc` declares them in its `previews` block.
2. Change the **Preview command** from `npx wrangler preview` to `pnpm run deploy:preview`, then
   select **Switch to Worker Previews**.
3. Under **Branch control**, tick **Enable Preview Builds**. Leave the build command and the
   production deploy command as they are.
4. Under **Build variables and secrets**, add `PUBLIC_TURNSTILE_SITE_KEY` for previews (see step 16).
5. Open Workers & Pages → `dcc-web-preview` → Settings → Builds and select **Disconnect**. The
   `dcc-web-preview` Worker is kept with its builds disconnected until slice 3 (#216) deletes it.

No secret or token is involved in the deploy command. `pnpm run deploy:preview` runs
`scripts/deploy/preview.ts`, which derives a stable alias from the branch name (the same function
`astro.config.mjs` uses to resolve the build's own address), applies the preview database migrations,
then runs `wrangler preview --name <alias>`. It refuses to run on `main`. The preview address is
`https://<alias>-dcc-web.<subdomain>.workers.dev`. No pull request comment is posted, so work the
address out from the branch name or read it in the build log.

**How it will be confirmed**
`pnpm setup:check --item workers-builds` reports complete when the latest commit on `main` has a
successful Workers Builds run, and the latest open pull request (if any) has one with a preview
URL. It matches check runs by the "Workers Builds" prefix. It reports
`pending` while a build is queued or running.

**Constitution principle**
II (Automated Release Gate) — production only ever deploys code that passed the required checks
on `main`.

**Secrets**
None.

## 10. GitHub CI workflow {#github-ci-workflow}

**What it is for**
Confirms the automated `verify` gate is actually running in GitHub Actions on every pull request
and on `main`, not just locally. The workflow runs `changes`, `static`, `build-tests` and `e2e`
in parallel, and a final `verify` job reports the result that branch protection requires.

**Where to do it**
Nothing new to do here; `.github/workflows/ci.yml` is part of this slice's pull request. This
item confirms it exists on `main` and that the latest run succeeded, after the merge.
Linux visual baselines are regenerated locally with `pnpm run test:visual:update:linux`, which runs in the
Playwright image matching `@playwright/test`, in Apple's `container` when it is running, else Docker Desktop.
A pull request that changes only skip-safe paths (`CLAUDE.md`, `VOICE.md`, and any file under
`.claude/` or `.specify/` that is not code and not a skill file, as defined in
`scripts/ci/changed-paths.ts`) runs secretlint in the `static` job and skips `build-tests` and
`e2e`; the `verify` job still reports success. A pull request that changes only `.md` files under
`docs/` or non-code files under `.claude/skills/` (plus skip-safe files) runs the docs tier:
secretlint and the unit and component tests, skipping lint, type-check, worker tests,
`build-tests` and `e2e`; `verify` still reports. Pushes to `main` are sorted by the same rules,
from the commit before the push to the pushed commit, and runs on `main` are never cancelled.
Before opening a pull request, the agent pipelines run `node scripts/ci/changed-paths.ts --base
origin/main` and run only that tier's checks locally; CI recomputes the tier and remains the gate.

**How it will be confirmed**
`pnpm setup:check --item github-ci-workflow` reports complete when `ci.yml` exists on
`main` and the latest `verify` run on `main` succeeded.

**Constitution principle**
II (Automated Release Gate).

**Secrets**
None — the workflow uses only the automatic per-run `GITHUB_TOKEN`.

## 11. GitHub CODEOWNERS {#github-codeowners}

**What it is for**
Confirms GitHub recognises `.github/CODEOWNERS` correctly, so the one required approval on every
pull request is always Don's.

**Where to do it**
Nothing new to do here; `.github/CODEOWNERS` is part of this slice's pull request. This item
confirms it on `main` after the merge.

**How it will be confirmed**
`pnpm setup:check --item github-codeowners` reports complete when the CODEOWNERS file on `main`
has the catch-all line `* @drcdev` and GitHub reports no errors in it.

**Constitution principle**
III (Human Review of Every Change).

**Secrets**
None.

## 12. GitHub main branch protection {#github-main-protection}

**What it is for**
This is what actually stops an unreviewed or failing change from reaching `main`: required pull
requests, one approving review on every pull request, required code-owner review, a required
passing `verify` check, and no bypass.

**Where to do it**
Import `setup/github-ruleset.json` as a repository ruleset on `main`:
`gh api -X POST repos/drcdev/dcc-web/rulesets --input setup/github-ruleset.json`.
To update the existing ruleset instead, run
`gh api -X PUT repos/drcdev/dcc-web/rulesets/<id> --input setup/github-ruleset.json`. This is
safe because the file holds every writable field of the live ruleset (#149).

**How it will be confirmed**
`pnpm setup:check --item github-main-protection` reports complete when the active ruleset on
`main` matches `setup/github-ruleset.json` — pull request required with one approving review,
code-owner review required, stale approvals dismissed on new commits, required check `verify`,
no force-push, no deletion, no bypass actors — with each missing or weaker rule named
individually if it does not.

**Constitution principle**
II (Automated Release Gate) and III (Human Review of Every Change).

**Secrets**
None.

## 13. Pipeline secrets {#pipeline-secrets}

**What it is for**
Confirms the pipeline has exactly the secrets and variables this slice documents — none more,
none fewer — so nothing is silently missing or left over.

**Where to do it**
Add two secrets, `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`, under Repository Settings →
Secrets and variables → Actions, and the same two (same values) under Dependabot, because a
Dependabot pull request reads only the Dependabot copies. They are the Access service token the
CI crawl sends to read a preview. Remove any other name from either store.

**How it will be confirmed**
`pnpm setup:check --item pipeline-secrets` reports complete when the GitHub Actions secret and
variable names equal the documented list, and the Dependabot secret names equal the documented
secrets, with none missing and none extra.

**Constitution principle**
VII (Private Data) and the minimum-scope-credentials rule (FR-021).

**Secrets**
`CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` (Actions and Dependabot).

## 14. Preview sign-in {#preview-access}

**What it is for**
Preview and version addresses of `dcc-web` on `workers.dev` answer only to Don and the CI service
token (Cloudflare Access, "Previews only"), so only `www.doncoleman.ca` is ever public and appears in
search results.

**Where to do it**
Cloudflare dashboard > Workers & Pages > `dcc-web` > Access > Protect this Worker behind Access >
Previews only. As a second layer, every response the Worker draws outside production carries
`X-Robots-Tag: noindex` (`src/lib/header-middleware.ts`, from the preview's `SITE_ENVIRONMENT`), and
`public/_headers` sends it for static files on a `workers.dev` host (production is not on `workers.dev`).
The CI crawl, which signs in with the service token, asserts that header on every page of the preview.

Never block crawling with `robots.txt` (a `Disallow` rule in `public/robots.txt`) as a substitute
for this — a crawl block can hide the no-index header's problem instead of fixing it, and search
engines that already indexed a page can still show it in results even when it is disallowed. If a
preview address was ever indexed before this protection was in place, ask for those pages to be
removed directly: submit the URL through Google Search Console's Removals tool (and the
equivalent tool for any other search engine that indexed it), rather than waiting for the
crawler to notice the `noindex` header on its own. This is a manual step outside `pnpm
setup:check`'s reach — the check can only confirm the address is protected, not that a page
already in a search index has been removed from it.

**How it will be confirmed**
`pnpm setup:check --item preview-access` finds the newest deployed version of `dcc-web` (Cloudflare
API, read-only) and requests `https://<first 8 characters of the version id>-dcc-web.<subdomain>.workers.dev/`
anonymously, without following redirects. When a pull request is open it does the same for that
branch's preview address. It reports complete when each answers a redirect to a
`*.cloudflareaccess.com` sign-in page; with no open pull request it says it checked the version
address only. When an address answers anything else, the details list it and its status. The check
never reads the service token, which stays in GitHub only.

**Constitution principle**
X (Accessible, Fast and Private).

**Secrets**
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (local `.env`, read-only).

## 15. Web Analytics {#web-analytics}

**What it is for**
Gives Don basic, privacy-focused visitor statistics for the site with no cookies and no personal
data collected.

**Where to do it**
Cloudflare dashboard → Analytics & Logs → Web Analytics → Add a site → select `doncoleman.ca`
→ Enable (automatic setup). The dashboard offers the zone, not an individual hostname, and
records the site against the zone. Automatic setup injects the beacon only into responses
Cloudflare proxies for the zone. The site is served from `www.doncoleman.ca`, so that is where the beacon is
read (item 18 made `www` the main address). Branch previews live on `dcc-web`'s `workers.dev` preview addresses, outside the zone, and
never get the beacon. Injection starts up to half an hour after enabling, and only for requests
that accept HTML (as every browser's page request does).

**How it will be confirmed**
`pnpm setup:check --item web-analytics` reports complete when a Web Analytics site with
automatic setup on exists for the `doncoleman.ca` zone, and the served page references the
Cloudflare beacon. The item does not depend on any other item.

**Constitution principle**
X (Accessible, Fast and Private) — Cloudflare Web Analytics is the constitution's named
privacy-focused analytics option.

**Secrets**
None.

# Contact form

Item 16 covers the contact form's storage, spam protection, secrets and deployment. Its parts are
done in the order shown. Two rules apply throughout:

- **You never paste a secret into the chat or into a repository file.** Type or pipe secrets straight
  into `wrangler secret put`, or paste them into a Cloudflare dashboard field yourself. The setup
  check only ever confirms a secret by name; it cannot read a value.
- **Every step can be repeated safely.** The check names what is still missing, per database, per
  Worker or per trigger, so a half-done step shows exactly what is left. A check that cannot reach
  Cloudflare, or whose token lacks a permission, says "could not check" with the permission to add;
  it is never shown as complete.

## 16. Contact bindings present {#contact-bindings}

**What it is for**
The contact form needs five Cloudflare pieces in place: the two D1 databases (which serve the
critical thinking questions; contact messages are not stored), the Turnstile widget, one Worker
secret, the site key build variable and a production deploy that applies the database migrations.
One check reads all five and names every gap in a single run. The email side of the form is
[Contact email](#contact-email).

**Where to do it**
Work through the parts in this order.

### Databases

The site's Worker keeps its data in Cloudflare D1: the cached critical thinking questions and their
usage bucket. Production (`dcc-web`) and preview (`dcc-web-preview`, which the `previews` block and, until #216, `env.preview` in `wrangler.jsonc` both bind) are separate databases so
preview testing never touches the real one.

Read this first. Both databases are created in Western North America (`wnam`). D1 cannot keep
data only in Canada, and the location **cannot be changed** after the databases are created. If you
do not confirm this, stop here: nothing is created until you do, and a different region needs a
reviewed change to the spec, plan and privacy policy first.

Then, in a terminal in the repository, run these yourself (Wrangler asks you to sign in first if
needed):

```sh
pnpm exec wrangler login
pnpm exec wrangler d1 create dcc-web --location wnam --env-file /dev/null
pnpm exec wrangler d1 create dcc-web-preview --location wnam --env-file /dev/null
```

Choose **no** if Wrangler offers to add the binding to the config. The database IDs are not secret;
once you confirm, the agent runs `pnpm exec wrangler d1 list --json`, copies the two IDs into
`wrangler.jsonc` (`dcc-web` at the top level, `dcc-web-preview` under both `previews` and `env.preview`), commits and
pushes. The preview database is the one every branch preview shares; it stays after #216 because D1 has no rename. If a database was created with the wrong name or location and is still empty, remove it and
create it again:

```sh
pnpm exec wrangler d1 delete dcc-web --env-file /dev/null
```

### Turnstile widget

A Cloudflare Turnstile widget keeps bots from filling the contact form, without a visible puzzle for
real visitors. In the Cloudflare dashboard go to Turnstile → Add widget. Name it `dcc-web contact`;
hostnames `doncoleman.ca`, `www.doncoleman.ca` and `drc-dev.workers.dev` (this covers preview
addresses); mode
**Managed**; no pre-clearance. Keep the page open, because the next two parts need the secret key
and the site key. If the dashboard refuses `drc-dev.workers.dev`, use Turnstile's always-pass test
keys for **preview only** (research R6 in `specs/007-contact-form/research.md`).

### Worker secrets

The contact form's Worker needs one secret of its own, stored as a Worker secret and never in the
repository: the Turnstile secret key. The CMS's two secrets are item 22. Previews use the preview Turnstile secret, never production's.

In a terminal in the repository, run these yourself and type or paste the value at the prompt.
Never paste a value into the chat. The repository's `.env` holds the read-only token from step 2,
and Wrangler would use it instead of your dashboard login, so every command passes
`--env-file /dev/null`.

Production (`dcc-web`, `--env ""` selects the top-level environment):

```sh
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --env "" --env-file /dev/null
```

Previews. The secret goes in the **Previews Base configuration** of `dcc-web`, which Cloudflare
copies to every new preview. Type the preview Turnstile secret (or Turnstile's test secret under the
preview fallback) at the prompt, then list the names to confirm:

```sh
pnpm exec wrangler preview base-config secret put TURNSTILE_SECRET_KEY --worker-name dcc-web --env-file /dev/null
pnpm exec wrangler preview base-config secret list --worker-name dcc-web --env-file /dev/null
```

"No access to the specified resource" means the read-only token was used: check that
`--env-file /dev/null` is on the command.

**The dashboard's Previews Base shows no bindings and no runtime variables, and that is correct.**
They are declared in the `previews` block of `wrangler.jsonc`, and `wrangler preview` treats the
configuration file on the branch as the source of truth (Cloudflare's Worker Previews configuration
page). Nobody adds bindings or variables in the dashboard. Only the secret lives in the Previews
Base configuration, because a secret cannot be stored in the Wrangler file: Wrangler 4.169.1 rejects
`secrets` under `previews`.

**Replacing a secret.** If the Turnstile secret leaks, run the same `put` command again with a new
value. On `dcc-web` it takes effect on the next request with no redeploy. For previews, run the same
`wrangler preview base-config secret put` command; existing previews keep the old value until they
are rebuilt, so push a commit or retry the build on each branch that matters.

### Site key build variable

The page needs the widget's public site key at build time. It is public, but it is set in the build
settings rather than committed, so preview and production can differ under the Turnstile preview
fallback. On `dcc-web`, in Settings → Builds → Build variables and secrets, add a **build** variable
named `PUBLIC_TURNSTILE_SITE_KEY` (plain text) with the widget's site key, once for production and
once for previews. If the section offers a Production or Previews choice, pick each in turn and
confirm both hold the variable.

### Deploy commands

`dcc-web`'s production deploy command is `pnpm run deploy:production`, which applies the database
migrations on every build of `main`. The Worker has no Cron Trigger any more: the deploy removes the
old daily clean-up schedule, and the check reports one still registered as a problem. If the command
is wrong: `dcc-web` → Settings → Build → production deploy command →
`pnpm run deploy:production`, then Retry the latest `main` build.

`dcc-web` builds branch previews with the preview command `pnpm run deploy:preview` (see
[Workers Builds](#workers-builds)); the preview database migrations come from that deploy, and
the CI preview check fails the pull request if the preview deploy fails. The Workers Builds API token
may need the **Workers AI** permission for the preview build to deploy the `AI` binding.

**How it will be confirmed**
`pnpm setup:check --item contact-bindings` reports complete when all five parts pass. Any failing
line is prefixed with its part (Databases, Turnstile widget, Worker secrets, Site key, Production
deploy), and the next action is the fix for the first failing part.

- **Databases:** both exist by name, their IDs equal the `database_id` values in `wrangler.jsonc`,
  and each reports region `WNAM`. If Cloudflare does not report a region, the check says "region
  could not be confirmed" and stays missing.
- **Turnstile widget:** a widget named `dcc-web contact` exists in managed mode and its domains
  include `doncoleman.ca`, plus either `drc-dev.workers.dev` or the preview fallback.
- **Worker secrets:** `TURNSTILE_SECRET_KEY` exists on `dcc-web` and in `dcc-web`'s Previews Base
  config. Only the secret **name** is read.
- **Site key:** the name `PUBLIC_TURNSTILE_SITE_KEY` exists in `dcc-web`'s production and previews
  build variables.
- **Deploy commands:** `dcc-web`'s production deploy command is `pnpm run deploy:production`,
  preview builds are on with the preview command `pnpm run deploy:preview`, its database has
  applied every file in `migrations/`, and no Cron Trigger is registered on it. `dcc-web-preview` is
  no longer checked here.

It needs the D1: Read, Turnstile Sites: Read, Workers Builds Configuration: Read and Workers Scripts:
Read permissions (step 2), and never reads a key or a secret value.

**Constitution principle**
VII (Private Data: Minimal and Protected), VIII (Secure by Default) and IX (Free-Tier First).

**Secrets**
`TURNSTILE_SECRET_KEY` (a Worker secret on `dcc-web`, and in its Previews Base config), and `PUBLIC_TURNSTILE_SITE_KEY` (a public
build variable, not a secret).

## 17. Contact email {#contact-email}

**What it is for**
The contact form emails each accepted message to `contact@doncoleman.ca` through the Worker's
`send_email` binding. It sends from `contact-form@drc.dev`, on Don's separate domain `drc.dev`,
which already uses Cloudflare Email Routing. Email Routing must be on for `drc.dev`, and the
destination address must be verified, before the first deploy that carries the binding. This step
is done before the pull request's first push. There is no DNS change on doncoleman.ca: its iCloud
mail records stay as they are.

**Where to do it**
1. Cloudflare dashboard → Email Routing → Destination addresses: add `contact@doncoleman.ca` if it
   is not there yet, then open the verification link sent to that mailbox.
2. Cloudflare dashboard → `drc.dev` → Email → Email Routing: confirm routing is enabled and the page
   shows no DNS warnings.
3. Edit the read-only API token from step 2: add Account → **Email Routing Addresses: Read**, add the
   `drc.dev` zone to its zone resources, and give it Zone → Zone: Read and Zone →
   **Zone Settings: Read**.
4. Run `pnpm setup:check --item contact-email`; it should report complete.

After the release, within 7 days (hygiene, not a security deadline), delete the two retired Worker
secrets from both Workers. `--env-file /dev/null` keeps Wrangler on your dashboard login instead of
the read-only token in `.env`:

```sh
pnpm exec wrangler secret delete CONTACT_READ_TOKEN --env "" --env-file /dev/null
pnpm exec wrangler secret delete IP_HASH_SALT --env "" --env-file /dev/null
pnpm exec wrangler secret delete CONTACT_READ_TOKEN --env preview --env-file /dev/null
pnpm exec wrangler secret delete IP_HASH_SALT --env preview --env-file /dev/null
```

Also retire or reconfigure any scheduled assistant that called the old retrieval endpoint.

**How it will be confirmed**
`pnpm setup:check --item contact-email` reports complete when both parts pass. Any failing line is
prefixed with its part.

- **Destination address:** `contact@doncoleman.ca` (the `destination_address` in `wrangler.jsonc`)
  is in the account's Email Routing destination addresses with a verification time. "Not added" and
  "waiting for the verification link" are reported separately.
- **Sending domain:** the token can read the `drc.dev` zone, and Cloudflare reports Email Routing
  enabled and ready on it.
- doncoleman.ca's own mail records are not checked here: item 5 (`mail-records`) does that.

It needs the Email Routing Addresses: Read and Zone Settings: Read permissions on the token,
and never reads a secret value.

**Constitution principle**
VII (Private Data: Minimal and Protected), VIII (Cloudflare Best Practices) and IX (Cost Ceiling).

**Secrets**
None are set in this step. The check uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from
`.env` (names only). The retired Worker secrets `CONTACT_READ_TOKEN` and `IP_HASH_SALT` are
deleted as above.

# Main address

The site's main address is `www.doncoleman.ca`. Item 18 moves the live site there from the bare
domain. It is done by Don in the Cloudflare dashboard, in one sitting, after the pull request that
makes `www` the site origin has merged and deployed. This part is the only place that describes the
swap, and it replaces the earlier cutover notes.

## 18. Live hosts {#live-hosts}

**What it is for**
The site's main address is `www.doncoleman.ca`. The `www` host serves the site, and the bare domain
and plain `http` requests redirect to it permanently, keeping the path and query.

**Where to do it**
Cloudflare dashboard, in one sitting after the pull request merges and its production deploy has
finished. Each step states what must be true before it, the signal that it is done, and how long it
takes. Do the steps in order.

Since #156, `wrangler.jsonc` declares the `www` Custom Domain, so every production deploy applies
what step 3 attached by hand (done 2026-10-10). The steps below stay as the record of the swap and
as the rollback reference. The bare domain stays out of the config.

### Zone HSTS

Don set HTTP Strict Transport Security on the zone under SSL/TLS → Edge Certificates → **HTTP
Strict Transport Security (HSTS)**, with Cloudflare's defaults: Max Age 6 months, **Apply HSTS
policy to subdomains** on, Preload off, and No-Sniff left as it was.

Cloudflare then adds the header to every HTTPS response on both hosts, including the 301 from the
bare domain, and, as observed on 2026-10-11, the zone value replaces the header the site sends. Plain HTTP responses carry none,
as Cloudflare documents. Two fallbacks cover the case where the zone setting is off: `public/_headers`
for site responses and `worker/src/http.ts` for Worker responses. Both send `max-age=31536000;
includeSubDomains`, and the two values must stay identical.

Preload is a separate decision. Once a domain is on the browser preload list it is hard to take
off, and the list covers every subdomain, so it waits until every subdomain is known to serve HTTPS.

To roll back, turn the setting off. The fallbacks stay in force on site and Worker responses, but
the bare-domain redirect then carries no HSTS, and the setup check reports this item as a problem.

### Live swap

0. Confirm SSL/TLS → Edge Certificates → **Always Use HTTPS** is on. It is on today, so this is a
   check, not a change. Precondition: the merge has deployed. Done when: the setting shows on. About
   1 minute.
1. Turnstile → widget "dcc-web contact" → add the hostname `www.doncoleman.ca`. Precondition: step 0.
   Done when: the widget lists `www.doncoleman.ca`. About 2 minutes.
2. Rules → Redirect Rules: delete the `www` to bare rule. DNS: delete `AAAA www 100::` and any other
   record on `www`, because Cloudflare will not attach a Custom Domain to a name that has one.
   Precondition: step 1. Done when: no rule matches `www` and no record is on `www`. About 3 minutes.
   The `www` host only redirected before, and from here it does not answer until step 3.
3. Workers & Pages → dcc-web → Settings → Domains & Routes → add the Custom Domain
   `www.doncoleman.ca`. Precondition: no record on `www`. Done when: `https://www.doncoleman.ca/`
   loads the site. About 2 minutes plus up to 10 minutes for the certificate. If `www` does not serve
   within 10 minutes, stop and follow the rollback for "After step 3".
4. Same page: remove the Custom Domain `doncoleman.ca`. Precondition: step 3 is done. Done when: the
   bare domain is no longer listed under the Worker's domains. About 2 minutes. The bare domain does
   not answer from here until step 5.
5. DNS: add `AAAA doncoleman.ca 100::` with **Proxied** on. Rules → Redirect Rules → create a rule
   with the custom filter `http.host eq "doncoleman.ca"`, type Dynamic, expression
   `concat("https://www.doncoleman.ca", http.request.uri.path)`, status 301, and
   Preserve query string on. Precondition: step 4. Done when: the record shows proxied and the rule is enabled.
   About 5 minutes.
6. Run `pnpm setup:check`. Precondition: step 5. Done when: items 1 to 18 are complete. Item 18 may
   show `pending` for a few minutes while the `www` certificate issues; run it again. About 3
   minutes, including one rerun.
7. Search Console → the domain property → Sitemaps → submit
   `https://www.doncoleman.ca/sitemap.xml`. Precondition: step 6 is complete. Done when: the
   sitemap shows as submitted. About 2 minutes, and it is not part of the downtime or sitting budget. Since the
   pages move to EmDash (slice 9) the site's one sitemap is `/sitemap.xml`, and the three old sitemap addresses
   forward to it with a 301, so a property that still holds the old address is submitted again once, after that merge.

Expected downtime: `www` between steps 2 and 3, at most 15 minutes; the bare domain between steps 4
and 5, at most 5 minutes.

Deadline: do the swap on the same day as the merge. If it is not complete 24 hours after the
merge's production deploy, roll back as needed and open a revert pull request of the change.

### Rollback

Undo only what was done, from the last completed step back. Every step can be reversed, and there is
no point of no return.

- **After step 1**: nothing to undo. The `www` widget hostname is harmless and can stay.
- **After step 2**: add `AAAA www.doncoleman.ca 100::` back (proxied), and add the `www` to bare rule
  back: filter `http.host eq "www.doncoleman.ca"`, expression
  `concat("https://doncoleman.ca", http.request.uri.path)`, status 301, Preserve query string on.
- **After step 3**: remove the Custom Domain `www.doncoleman.ca`, then do what "After step 2" says.
  Revert the `routes` entry in `wrangler.jsonc` in a reviewed pull request too, or the next
  production deploy attaches `www` again.
- **After step 4**: add the Custom Domain `doncoleman.ca` again (no record exists on it yet) and wait
  until it serves, then do what "After step 3" says.
- **After step 5**: delete the bare to `www` rule and `AAAA doncoleman.ca 100::` first, because
  Cloudflare will not attach a Custom Domain to a name that has a record, then do what "After
  step 4" says.

Then retry the swap within 24 hours. If it still cannot be done, open a revert pull request of the
change so the build names the bare domain again. The Search Console resubmission is not undone.

**How it will be confirmed**
`pnpm setup:check --item live-hosts` reports complete when `https://www.doncoleman.ca` serves `/`
and `/writing/?page=2` directly, and `http://www.doncoleman.ca`, `https://doncoleman.ca` and
`http://doncoleman.ca` redirect there with 301s within the hop limits, keeping the path and query.
It also checks that the old Ghost address
`/drift/2025/self-contained-development-for-ghost-themes/` reaches its new page on `www` from both
hosts. It reports `pending` while the `www` certificate is still issuing.
The check also requires every HTTPS response it fetches from both hosts (the `www` pages and the HTTPS
redirects) to carry HSTS with `includeSubDomains` and a positive max-age. Plain HTTP responses are not
required to.

**Constitution principle**
VIII (Cloudflare Best Practices) and X (Accessible, Fast and Private).

**Secrets**
None.

# Content management

Items 19 to 24 cover the content management system (EmDash) that slice 5 installs. Items 19 to 23 are
done before the pull request's first push; item 24 is done after it, once the preview and then
production have served their content databases. The admin is at `/_emdash/admin`. Nothing here
changes what visitors see.

**The order matters.** Each step comes where it does for a reason:

1. **The two production Access applications (item 23).** The admin must be protected before anything
   can serve it.
2. **The six resources (items 19, 20 and 21).** Their IDs have to exist before they can be committed.
3. **The secrets (item 22).** A production deploy fails while a required secret is missing.
4. **The IDs committed**, and items 19 to 23 complete. The configuration now names real resources, and
   Access is confirmed before any database is first served.
5. **The first push.** The preview builds and first serves the preview database. Don completes its
   setup.
6. **Don's approval and the merge.** Production deploys and first serves the production database.
7. **Production setup (item 24), straight after,** on the same day.

Rules that apply throughout:

- **You never paste a secret into the chat or into a repository file.** The guarded script
  `scripts/setup/cms-resources.sh` asks for each value without echoing it. The setup check only ever
  confirms a secret by name.
- **The two audience tags must differ, and the two encryption keys must differ.** Production and
  previews each get their own, so a leak in one place cannot open the other. The setup check sees
  names only, so it cannot compare values; this page is where that rule lives. The production
  encryption key is generated by the script. The production audience tag is the AUD tag of the
  `dcc-web admin` application (item 23). The previews audience tag is the AUD tag of the Worker's
  "Previews only" application from item 14.
- **Back the key up before anything is encrypted with it.** Nothing is encrypted yet, so
  today a lost or exposed key is replaced by running the script again, which sets a new one. Once
  the CMS has stored anything encrypted, losing the key loses that data, so save the production key in
  Don's password manager the first time anything is stored. The script never prints it, so generate
  and store a copy yourself when that day comes.
- **To replace a lost or exposed encryption key:** run the guarded script again (it generates and puts
  a new key for each environment and skips the resources that already exist). If anything encrypted
  with the old key exists by then, it cannot be read with the new one.
- **Never use `wrangler versions secret put` or `wrangler versions deploy` on `dcc-web`.** They have
  wiped every secret on the Worker before. The script uses `wrangler secret put` and `wrangler preview
  base-config secret put` only.
- **`dcc-web-preview` stays exposed until slice 3 (#216).** The old preview Worker is still reachable
  on its `workers.dev` address and serves no admin. It does not get the CMS secrets or bindings, so it
  cannot serve content management. Slice 3 removes it.
- **Every step can be repeated safely.** The check names what is still missing, so a half-done step
  shows exactly what is left. A check that cannot reach Cloudflare, or whose token lacks a permission,
  says "could not check" with the permission to add; it is never shown as complete.

The Cloudflare dashboard steps below were written from these pages, each read on 2026-12-02 (the
page's own modified date is in brackets):

- Applications: <https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/> (2026-04-17)
- Application paths: <https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/> (2026-04-17)
- Policy actions and the Everyone selector: <https://developers.cloudflare.com/cloudflare-one/access-controls/policies/> (2026-11-17)
- Audience (AUD) tag: <https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/> (2026-11-17)
- API token permission names: <https://developers.cloudflare.com/fundamentals/api/reference/permissions/> (read 2026-12-02)

If the dashboard no longer matches a step, check the page again before guessing. One naming note: the
policies page calls the refusing action **Block**, while Cloudflare's API (and the setup check) call
it `deny`. The setup check only needs **Allow** and **Bypass**.

## 19. Content database {#content-database}

**What it is for**
The CMS keeps the site's content in its own D1 database, apart from the questions database. There is
one for production (`dcc-web-content`) and one for previews (`dcc-web-content-preview`), so a preview
can never touch live content. Both are created in Western North America (`wnam`), like the other
databases; the location cannot be changed after creation.

**Where to do it**
After the Access applications (item 23) exist, Don runs the guarded script himself from the
repository root:

```sh
bash scripts/setup/cms-resources.sh
```

It first shows which Cloudflare account Wrangler is signed in as and waits for you to type `yes`
(sign in with `pnpm exec wrangler login --env-file /dev/null` first if it says you are not; an API
token is refused, because the script needs your dashboard login). It then creates each database that
does not exist yet, then writes the two IDs (not secret) to
`.cache/setup/cms-resources.json`. Copy them into `wrangler.jsonc`: `dcc-web-content` as the
`CONTENT_DB` `database_id` at the top level, and `dcc-web-content-preview` as the `CONTENT_DB`
`database_id` under `previews`.

**How it will be confirmed**
`pnpm setup:check --item content-database` reports complete when D1 lists both databases, both report
region WNAM, their IDs equal `wrangler.jsonc` (a placeholder ID counts as missing) and the two differ.
It needs the D1 Read permission on the token.

**Constitution principle**
VI (Content in the CMS, Code in Git), VIII (Cloudflare Best Practices) and IX (Cost Ceiling).

**Secrets**
None are set here. The check uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from `.env`
(names only).

## 20. Media bucket {#media-bucket}

**What it is for**
Uploaded images and files are kept in an R2 bucket: `dcc-web-media` for production and
`dcc-web-media-preview` for previews.

**Where to do it**
The same guarded script creates both buckets in `wnam` when they do not exist (see
[Content database](#content-database)). The bucket names are fixed in `wrangler.jsonc`, so no ID is
copied back.

**How it will be confirmed**
`pnpm setup:check --item media-bucket` reports complete when R2 lists both buckets and
`wrangler.jsonc` names them for `MEDIA` at the top level and under `previews`. It needs **Workers R2
Storage Read** on the token.

**Constitution principle**
VI (Content in the CMS, Code in Git), VIII (Cloudflare Best Practices) and IX (Cost Ceiling).

**Secrets**
None. The check uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from `.env` (names only).

## 21. Session store {#session-store}

**What it is for**
The CMS keeps sign-in sessions in a Workers KV namespace: `dcc-web-session` for production and
`dcc-web-session-preview` for previews.

**Where to do it**
The same guarded script creates both namespaces when they do not exist. Copy the two IDs from
`.cache/setup/cms-resources.json` into `wrangler.jsonc`: `dcc-web-session` as the `SESSION` `id` at
the top level, and `dcc-web-session-preview` as the `SESSION` `id` under `previews`.

**How it will be confirmed**
`pnpm setup:check --item session-store` reports complete when KV lists both namespaces, their IDs
equal `wrangler.jsonc` and the two differ. It needs **Workers KV Storage Read** on the token.

**Constitution principle**
VII (Private Data: Minimal and Protected) and VIII (Cloudflare Best Practices).

**Secrets**
None. The check uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from `.env` (names only).

## 22. CMS secrets {#emdash-secrets}

**What it is for**
The CMS needs two secrets: an encryption key (`EMDASH_ENCRYPTION_KEY`) and the audience tag of the
Access application in front of the admin (`CF_ACCESS_AUDIENCE`, which EmDash checks on every admin
request). Each is set on `dcc-web` and, with a different value, in its Previews Base configuration.

**Where to do it**
The same guarded script puts them. It generates the two encryption keys itself and never shows them.
It asks for the two audience tags with hidden input, so you paste each into the terminal and nothing
is echoed. Get them first, from the Cloudflare dashboard (page and date in the part introduction):

1. Zero Trust → Access controls → Applications → select **Edit** for `dcc-web admin` → Additional
   settings → copy the **Application Audience (AUD) Tag**. That is the production tag.
2. Do the same for the Worker's "Previews only" application (item 14). That is the previews tag.

Never paste either into the chat or a file. The script refuses an empty value and refuses two
identical values. Never use `wrangler versions secret put` or `wrangler versions deploy`.

**How it will be confirmed**
`pnpm setup:check --item emdash-secrets` reports complete when both names exist on `dcc-web` and in
its Previews Base configuration. It reads names only and cannot compare values; the rule that the two
tags and the two keys must differ is in the part introduction.

**Constitution principle**
VII (Private Data: Minimal and Protected) and VIII (Cloudflare Best Practices).

**Secrets**
`EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE` (both secrets, set in Cloudflare only).

## 23. Admin sign-in rules {#admin-access}

**What it is for**
Cloudflare Access puts a sign-in in front of the admin at `www.doncoleman.ca/_emdash`, so nothing can
reach it before Don signs in. A second application leaves the media path open, so public pages can
show uploaded images.

**Where to do it**
This is done first, before any resource exists (step 1 of the order). In the Cloudflare dashboard
(pages and date in the part introduction):

1. Zero Trust → Access controls → Applications → **Create new application** → **Self-hosted and
   private** → **Add public hostname**.
2. Domain `www.doncoleman.ca`, **Path** `_emdash`. Name it `dcc-web admin`.
3. Access policy: create one with action **Allow**, Include rule type **Emails**, with Don's address.
   Choose the identity provider already used for previews. Select **Create**.
4. Create a second application the same way: Path `_emdash/api/media/file`, name `dcc-web media`.
   Its policy has action **Bypass** and Include **Everyone** (Bypass cannot use an email rule).
   Select **Create**.

Then run `pnpm setup:check --item admin-access`. Keep the AUD tag of `dcc-web admin` to hand for
item 22, and check yourself that the Allow policy lists only your one address: the setup check does
not read it.

**How it will be confirmed**
`pnpm setup:check --item admin-access` reports complete when Access lists a self-hosted application on
`www.doncoleman.ca/_emdash` with only Allow policies, one on `www.doncoleman.ca/_emdash/api/media/file`
with a Bypass policy that includes Everyone, and an anonymous request for `/_emdash/admin` (without
following the redirect) is sent to `cloudflareaccess.com`. It never reads the Allow policy's emails.
It needs **Access: Apps and Policies Read** on the token.

**Constitution principle**
VIII (Cloudflare Best Practices).

**Secrets**
None. The check uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from `.env` (names only).

## 24. Admin set up {#admin-sign-in}

**What it is for**
EmDash finishes its own setup the first time Don opens the admin on a host, and the first identity
Access admits becomes its one Admin. Setup is done on the preview database after the first push (so
before the merge), and on production straight after the merge, on the same day. Choose "include
sample content" **off** on both.

The admin has one account: Don's, the Admin. Agents have no account in it, never sign in to the
admin and never publish; an agent drafts text for Don to put in (see `docs/writing.md`). A person
Access admits who has no account gets the lowest role (Subscriber, `defaultRole` in
`src/lib/emdash-options.ts`). If agents ever need one, it would be a Contributor machine account:
it can draft new entries only, cannot publish or edit a published entry, and would have its own
Access service-token policy. No such account or token exists now, and `mcp` is off in
`src/lib/emdash-options.ts`.

**Where to do it**
Open `/_emdash/admin` on the preview address, then (after the merge) on `www.doncoleman.ca`, and
sign in through Access as yourself. Do production the same day as the merge, and approve the pull
request only when you can. Before you open the production admin, confirm that an anonymous request
is still sent to Access (`pnpm setup:check --item admin-access`).

If setup was completed by someone else, or left half-done, recover like this. A wrong or half-done setup is
cheapest before any content is written; once the database holds content, emptying it loses that
content unless it is restored from the backups in `docs/operations.md` first:

- **Wrong identity (the user is not Don, or there is more than one).** First find out why Access
  admitted them and fix the policy. Then empty the database: delete it and create it again under the
  same name, commit the new ID, clear the matching session store, generate a new encryption key for
  that environment (run the guarded script again), and complete setup again.
- **Setup marked complete but no user.** Sign in. As the first identity Access admits, you become the
  Admin.
- **Setup failed partway, so the admin does not list the whole model.** Empty the database as above and
  run setup again.
- **Access found missing or wrong after the production deploy.** Correct the application in the
  dashboard at once; it takes effect without a deploy. If you cannot, revert the merge so production
  serves no admin. Either way run `pnpm setup:check --item admin-sign-in`, and apply the
  wrong-identity steps if anyone else completed setup.

**How it will be confirmed**
`pnpm setup:check --item admin-sign-in` reports complete when each content database reports setup
complete and exactly one user, with the Admin role, and an anonymous request for a media file on
production is not sent to Access sign-in. It runs two fixed read-only queries per database, reading
a flag, a count and the lowest role, and never an email address, so it cannot tell whether the one
Admin is you: confirm that in the admin. A database that has no EmDash tables yet has not been
served, and the check says "could not check". It needs the D1 Read permission on the token.

**Constitution principle**
III (Human Review of Every Change), VII (Private Data: Minimal and Protected) and VIII (Cloudflare Best
Practices).

**Secrets**
None. The check uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from `.env` (names only).

# Edge protections

These are dashboard settings Don made by hand on 2026-10-09, for
issue #91. They are recorded here for reference. They are not setup items, they are not in the
24-item registry, and `pnpm setup:check` does not check them.

### API rate-limiting rule

**What it is for**
Stops one address from hammering the public API. Without a per-sender limit in the Worker, this rule and
the contact form's Turnstile check are the limits on contact abuse; this rule keeps abusive traffic from reaching the Worker at all.

**Where it is**
Cloudflare dashboard → the zone → Security → WAF → Rate limiting rules. There is one rule, which is
all the Free plan allows. It matches "URI Path starts with `/api/`" (the Free plan matches on path
only, not on host and path together), counts requests per IP over a 10-second period, and blocks the
address for 10 seconds once it is past the limit. The request threshold is Don's choice, set in the
dashboard, and is deliberately not published here.

**How it was confirmed**
On 2026-10-09 a burst of requests to an `/api/` path returned 429 once it went past the threshold.

**Why it covers the whole API**
It is a rule on the zone, so it only sees requests that arrive through the zone. Every public
address of `dcc-web` is in the zone, because its `workers.dev` address is off and its preview and
version addresses on `workers.dev` answer only to Don and the service token (Access, item 14). The
old `dcc-web-preview` Worker keeps its public `workers.dev` address, outside the rule as before,
until slice 3 deletes it. Turning `workers_dev` on, or removing Access, would put traffic outside
the rule.

**Constitution principle**
VIII (Cloudflare Best Practices) and the Security Baseline. A zone rule is not Worker
configuration, which is why it is set in the dashboard rather than in `wrangler.jsonc`.

### HTTP DDoS attack alert

**What it is for**
Emails Don when Cloudflare mitigates an HTTP DDoS attack on the zone.

**Where it is**
Cloudflare dashboard → the account's Notifications (`dash.cloudflare.com/<account-id>/notifications`).
The HTTP DDoS Attack Alert was saved there on 2026-10-09.

**Constitution principle**
VIII (Cloudflare Best Practices).

### Plan tier

**What it is**
The account is on Workers Free. That was Don's decision on 2026-10-04.

**Where it is**
Only Don changes the tier, and billing would tell him if it changed, so there is no `setup:check`
item for it.

**Constitution principle**
VIII (the free-plan limits apply) and IX (Cost Ceiling: Workers Free costs nothing).
