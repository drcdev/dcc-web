# Chore plan: worker-previews-dcc-web (issue #82)

Branch: `chore/worker-previews-dcc-web`, from `main` at ee4b2251 (after #229, constitution 5.0.0).
Issue: https://github.com/drcdev/dcc-web/issues/82. The slice lands as two pull requests (Don's
decision of 2026-12-01, see "Rollout order"). **PR 1** carries W1 to W3 from this branch and says
`Part of #82`. **PR 2** carries W4 to W9 from a new branch off `main`, cut after PR 1 has merged
and Don has done round 2, and says `Closes #82`. This is slice 2 of `docs/emdash-roadmap.md`. Where the issue and the roadmap differ,
the roadmap governs (it moved Access for previews into this slice after the spike).

Terms used below:

- **Worker Previews:** Cloudflare's per-branch deployments under one Worker. `wrangler preview`
  creates or updates one. Each gets a **preview address**,
  `<preview-name>-<worker>.<subdomain>.workers.dev`.
- **`previews` block:** the part of `wrangler.jsonc` that declares what previews get. Previews
  inherit nothing from the top level (production).
- **Previews Base config:** settings Cloudflare stores for new previews, here only the Turnstile
  secret. Set with `wrangler preview base-config secret put`.
- **Version address:** with `preview_urls: true`, every production version of a Worker also
  answers at `<8-hex version prefix>-<worker>.<subdomain>.workers.dev`, with production's bindings
  and secrets (spike question 14).
- **Access:** Cloudflare Access, which asks for sign-in before a request reaches the Worker.
  "Previews only" Access on a Worker covers its preview, deployment and version addresses.
- **Service token:** an Access credential for a program: a Client ID and a Client Secret sent as
  the `CF-Access-Client-Id` and `CF-Access-Client-Secret` request headers.
- **Preview command:** the Workers Builds command that runs for a branch that is not `main`.
- **Crawl:** the CI step "Check the preview's sitemap and links" (`scripts/site-check/preview.ts`).

## Goal

Serve branch previews from the production Worker `dcc-web` with Worker Previews, instead of the
separate `dcc-web-preview` Worker ([#82](https://github.com/drcdev/dcc-web/issues/82)). A push to
`main` then builds once, and a fresh setup has one Worker to connect. The `previews` block repeats
the preview database, variables, `ai`, `send_email` and the secret name, pointed at the existing
`dcc-web-preview` database. Because `preview_urls: true` also publishes every production version
on `workers.dev`, "Previews only" Access goes on `dcc-web` first, and the crawl reads the preview
with a service token held as two GitHub secrets. Previews stop being public. `dcc-web-preview` is
kept with its builds switched off; deleting it is slice 3 (#216). This is a chore: no page, style
or copy changes on production, and the one visitor-facing difference (previews need sign-in) is
already allowed by Principle II ("A preview may require sign-in") and required by Principle VIII.

The work uses first-party tools only: Wrangler's `previews` block and `wrangler preview`, Workers
Builds' preview command, the Worker's own Access tab, and GitHub Actions and Dependabot secrets
(Principle IV). The only custom code is the existing deploy and crawl scripts, changed to call
those tools, and the setup check reading documented Cloudflare and GitHub APIs.

## Acceptance

**Before state (ee4b2251).**

- Two Workers. `dcc-web` serves production from `main` on `www.doncoleman.ca`, with
  `workers_dev: false` and `preview_urls: false` (`wrangler.jsonc` lines 13 and 14), and its
  Workers Builds has non-production builds off. `dcc-web-preview` (`env.preview`) builds every
  branch with `pnpm run deploy:preview`.
- Preview address: `https://<alias>-dcc-web-preview.drc-dev.workers.dev`, public, no sign-in.
- Crawl waits for the check run `Workers Builds: dcc-web-preview` and fetches with no headers.
- Alias limit 47 characters (`63 - "-dcc-web-preview".length`, `src/lib/site-origin.ts`).
- Wrangler pinned at 4.164.0. Latest on npm is 4.170.0 (published 2026-12-01 11:57 UTC).
- No GitHub Actions secrets; setup item 13 expects none.
- No open pull requests (`gh pr list` on 2026-12-01).

**Criteria.** Each names its pull request and says how it is checked: by a test, by the CI run
on that pull request, or as a `[PREVIEW-CHECK]` that Don walks.

**PR 1 (W1 to W3, `Part of #82`)**

1. New and changed assertions in W2 and W3 are run red before their implementation, and each
   implement summary records the red run. (test)
2. `wrangler.jsonc` has `workers_dev: false`, `preview_urls: true`, and a `previews` block whose
   `vars`, `ai`, `send_email` and `d1_databases` equal those of `env.preview`,
   with no `routes` or `triggers`. `env.preview` is unchanged. (test:
   `tests/unit/site/config-files.test.ts`)
3. The generated e2e Wrangler config has no `previews` block, `ai`, `routes` or `$schema`. (test)
4. `pnpm run typecheck` passes with `worker/worker-configuration.d.ts` regenerated, and both
   Worker Vitest projects pass. (test)
5. Setup item 6, its `docs/setup.md` section and the "API rate-limiting rule" note describe
   preview addresses on `dcc-web` behind Access; the setup-check, drift and docs-structure tests
   pass. (test)
6. W1 to W3 leave the whole suite green on their own: no deploy script, crawl, site-origin or
   other setup item changes, so the crawl on PR 1 still waits for
   `Workers Builds: dcc-web-preview` and passes against `dcc-web-preview` as today. `pnpm run
   verify` is green: the local changed-paths tier, then the full gate in CI. (CI on PR 1)
7. - [x] (Checked 2026-12-02 after #230 merged: version `f4baefbc` answered 302 to the team's
      `cloudflareaccess.com` address, `www.doncoleman.ca` answered 200.)
      After PR 1 merges and its `main` build deploys: an anonymous `curl -sI` to the current
      production version address `https://<8 characters>-dcc-web.drc-dev.workers.dev/` answers
      with a redirect to `<team>.cloudflareaccess.com`, and `https://www.doncoleman.ca/` serves as
      before. [PREVIEW-CHECK]

**PR 2 (W4 to W9, `Closes #82`)**

8. New and changed assertions in W4 to W9 are run red before their implementation, and each
   implement summary records the red run. (test)
9. A branch build's `site` and the crawl both use `https://<alias>-dcc-web.drc-dev.workers.dev`,
   with the alias cut to 55 characters. (test: `site-origin.test.ts`, `site-check/preview.test.ts`)
10. `pnpm run deploy:preview` applies the migrations to the preview database, then runs
    `wrangler preview --name <alias>`; it refuses `main` and any Worker other than `dcc-web`.
    (test: `deploy-preview.test.ts`)
11. The crawl waits for `Workers Builds: dcc-web`, sends the two Access headers to the preview
    origin only, fails at once with a plain message when either secret is missing, and fails with
    a plain message when Access refuses the token. (test: `site-check/preview.test.ts`)
12. Setup items 9, 13, 14 and 16, their `docs/setup.md` sections and the `setup-walkthrough` skill
    describe the one-Worker shape; the drift, docs-structure and setup-check tests pass. (test)
13. `pnpm run verify` is green: the local changed-paths tier, then the full gate in CI. (CI on
    PR 2)
14. PR 2's preview is served from `dcc-web` and the crawl passes against it with the service
    token. (CI on PR 2)
15. - [ ] Signed in through Access, Don opens PR 2's preview at
      `https://<alias>-dcc-web.drc-dev.workers.dev/` and it loads. [PREVIEW-CHECK]
16. - [ ] An anonymous `curl -sI` to PR 2's preview address and to a production version address
      answers with a redirect to `<team>.cloudflareaccess.com`. After merge,
      `pnpm setup:check --item preview-access` reports complete. [PREVIEW-CHECK]
17. - [ ] A contact form submission on PR 2's preview arrives at Don's inbox with the `[Preview]`
      subject. [PREVIEW-CHECK]
18. - [ ] Production is untouched: after PR 2 merges, `https://www.doncoleman.ca/` serves as
      before, and `pnpm setup:check` reports `live-hosts`, `contact-bindings` and
      `workers-builds` complete. [PREVIEW-CHECK]

## Scope

**In:** the Wrangler update; `wrangler.jsonc` (`preview_urls`, `previews`); the e2e config
transform; `worker/worker-configuration.d.ts`; `scripts/deploy/preview.ts`;
`src/lib/site-origin.ts`; `scripts/site-check/preview.ts`; `.github/workflows/ci.yml` (two env
lines); `scripts/setup-check/` (items 6, 9, 13, 14, 16, the secret manifest, two reader methods);
`docs/setup.md` sections 6, 9, 13, 14, 15, 16 and the "API rate-limiting rule" note;
`.claude/skills/setup-walkthrough/SKILL.md`; the tests that pin the two-Worker shape; the slice 2
row of `docs/emdash-roadmap.md`.

Split between the two pull requests: **PR 1** holds the Wrangler update, `wrangler.jsonc`, the e2e
config transform, the regenerated Worker types, setup item 6 and its section, and the "API
rate-limiting rule" note (W1 to W3). **PR 2** holds everything else (W4 to W9).

**Out, with follow-ups for the pull request body:**

- Deleting `dcc-web-preview`, `env.preview`, `previewWorkerName`, the Worker `preview` Vitest
  project, and moving preview migrations to the documented `wrangler.preview-migrations.jsonc`
  file: slice 3, #216. Until then `env.preview` is the migrations target, and its database is the
  same one the `previews` block binds (W2 tests that they match).
- `SESSION` KV under `previews` and workers-sdk#16775: slice 4 (#217), when the adapter arrives.
- The Access audience tag in the Previews Base config: slice 5 (#218).
- A clean-up job for closed pull requests: not planned. The 100-preview eviction removes the
  least recently deployed preview, and the repository holds no Cloudflare token in GitHub.
- A custom preview domain: not planned (decision 8).
- `specs/` and `.specify/` history that names `dcc-web-preview`: left as written.
- The `[Preview]` email subject, the Turnstile test flag and the questions API: unchanged code.

## Constitution Check

- **I. Test-First:** every changed behaviour has a unit test written and run red first (W2 to W8).
  Dashboard state is checked by the setup check, not by tests.
- **II. Automated Release Gate:** `verify` stays required; the crawl keeps failing closed, now
  also on a missing or refused service token. Previews may require sign-in (Principle II text).
- **III. Human Review:** Don approves each pull request and runs every account-changing step.
- **IV. First-Party Before Custom:** Worker Previews, `wrangler preview`, Workers Builds' preview
  command, Worker-level Access and GitHub secrets are all first-party. The considered custom
  option, a GitHub Actions job that runs `wrangler preview` with a stored Cloudflare token, is
  rejected: it needs a token in GitHub. Docs citations are listed below.
- **V. Cached by Default:** no change. Previews are never edge-cached (spike question 13).
- **VI. Content in the CMS, Code in Git:** no content change.
- **VII. Private Data:** two new secrets, held only as GitHub Actions and Dependabot secrets,
  named in the manifest, never printed. No personal data.
- **VIII. Cloudflare Best Practices:** configuration is committed and applied by a CI deploy;
  Access, its policies and the service token are Don's one-time account setup, which VIII lists as
  allowed. Every preview and version address sits behind Access with a policy admitting Don and
  one service token. Previews bind only the preview database. `preview_urls` is turned on by PR 1's
  CI deploy, never by hand in the dashboard (see "Rollout order").
- **IX. Cost Ceiling:** USD 0 added. Access on the Free Zero Trust plan, Worker Previews on
  Workers Free (100 previews), no new resources.
- **X. Accessible, Fast and Private:** previews keep `X-Robots-Tag: noindex` (Cloudflare adds it
  on `workers.dev` preview addresses, and `public/_headers` sends it too); the crawl asserts it.
- **XI. Spec Kit Workflow:** run as `/chore`; no user-visible behaviour on production changes.
- **Transition to the CMS, Previews bullet:** "Cloudflare Access for previews is turned on before
  preview addresses are turned on for the production Worker." The rollout below does exactly
  that: Access in Don's round 1, then PR 1's deploy, which turns `preview_urls` on.

## Rollout order

Facts the order has to satisfy:

- (a) Access first, then `preview_urls` on (constitution).
- (b) A preview gets an address only once `preview_urls: true` is applied by a `wrangler deploy`
  (the docs also offer a dashboard toggle, which Principle VIII rules out here). `wrangler
  preview` does not apply it. A merge to `main` is what deploys
  production, and any later production deploy from a branch that still says `false` turns it off
  again ("If `preview_urls` is omitted, Wrangler does not change an existing Preview URL setting";
  ours is set explicitly).
- (c) The Workers Builds switch on `dcc-web` cannot be reversed. After it, a branch carrying the
  old `scripts/deploy/preview.ts` fails its preview build (it asserts `dcc-web-preview`), and
  once `dcc-web-preview` builds are off, a branch carrying the old crawl waits 20 minutes for
  `Workers Builds: dcc-web-preview` and fails CI. Preview builds on `dcc-web` can still be turned
  off after the switch (**Enable Preview Builds**), which is the rollback.
- (d) The crawl on the pull request that carries the new scripts runs against `dcc-web`, so by
  the time that branch is pushed: Access and the token are on, the GitHub secrets exist,
  `preview_urls` is on, the Previews Base secret is set, and Workers Builds on `dcc-web` builds
  previews with `pnpm run deploy:preview`.
- (e) No other pull request is open today. Any branch cut from `main` before the new scripts land
  must merge `main` before its next push once Don has switched builds.
- Principle VIII: "Worker configuration ... applied through CI, never by hand in the dashboard."

**Decision (Don, 2026-12-01): two pull requests.** PR 1 carries W1 to W3: the Wrangler update, the
`wrangler.jsonc` change (`preview_urls: true` and the `previews` block) and the item 6 and
rate-limit wording, and says `Part of #82`. Its crawl still runs on `dcc-web-preview`, which is
unchanged, so it passes. Its merge is the CI deploy that turns `preview_urls` on, after Access
(fact a), with no hand change to Worker configuration (VIII). Then Don switches Workers Builds,
and PR 2 carries W4 to W9 on a new branch from `main` and says `Closes #82`. PR 1 is a small,
low-risk production change that Don checks with one `curl` before anything else moves.

**Sequence.** Rounds are Don's steps (details in "Don's steps").

1. Agent: W1 to W3 on this branch; local changed-paths gate green. Do not push yet.
2. Don, round 1: two reusable Access policies, the service token, both values into GitHub Actions
   and Dependabot secrets at once, then "Previews only" Access on `dcc-web`. Nothing public
   changes.
3. Agent: push and open PR 1 (`drc-agents`, body says `Part of #82`), arm auto-merge. CI and the crawl run on
   `dcc-web-preview` as today. Don approves; it merges; the production deploy applies
   `preview_urls: true`.
4. Don, round 1 check: anonymous `curl -sI` to the new production version address answers with an
   Access redirect. If it answers 200, he turns **Preview** off on the Domains tab at once and
   reports back (emergency stop; the follow-up is a revert of PR 1).
5. Don, round 2: Previews Base secret; the one-time Workers Builds switch on `dcc-web` with preview
   command `pnpm run deploy:preview` and the site-key build variable for previews; then
   **Disconnect** builds on `dcc-web-preview`. Don holds other branch pushes until step 7 merges.
6. Agent: new branch from `main` (for example `chore/worker-previews-dcc-web-2`), W4 to W9, local
   gate green, push, open PR 2 (`drc-agents`, body says `Closes #82`), arm auto-merge. The
   `dcc-web` preview build runs; the crawl waits for `Workers Builds: dcc-web` and crawls with the
   token.
7. Don, round 3: the `[PREVIEW-CHECK]` items on PR 2's preview, approve; merge. Then
   `pnpm setup:check` for items 6, 9, 13, 14 (`preview-access`) and 16.

**Rollback** (until slice 3): turn off **Enable Preview Builds** on `dcc-web`, reconnect builds
on `dcc-web-preview` (repository, build command `pnpm run build`, deploy command
`pnpm run deploy:preview`, the site-key variable), and revert PR 2. PR 1 can stay: version
addresses remain behind Access.

## Work items

Each item is done by one fresh subagent, in order, and leaves the suite green. W1 to W3 are PR 1
and must leave the suite green on their own, with the crawl still running against
`dcc-web-preview` (no change to the deploy script, crawl, site origin or any setup item but 6).
W4 to W9 are PR 2. Layers follow "Where a test goes" in `docs/testing.md`:
every new test here is a unit test, the cheapest layer that can read a config file or call a pure
function; no second layer is added.

### W1 Update Wrangler to the newest release that is at least one day old

- [x] Done
- Files: `package.json` (`wrangler`), `pnpm-lock.yaml`, `worker/worker-configuration.d.ts` (only
  if `pnpm run types:worker` output changes), and `worker/package.json`
  (`@cloudflare/vitest-plugin`) only if pnpm reports a peer conflict.
- Take the newest `wrangler` whose publish time (`pnpm view wrangler time --json`) is more than one
  day old: 4.170.0 from 2026-12-02 12:00 UTC, otherwise 4.169.1. pnpm's `minimumReleaseAge` then
  installs it with no `minimumReleaseAgeExclude` entry; do not add one. The same rule applies to
  the Vitest plugin if it must move. Minimum for Worker Previews is 4.135.0.
- Test: existing tests must keep passing: `pnpm run typecheck` (includes `wrangler types --check`),
  `pnpm run test:worker`, `tests/unit/site/config-files.test.ts`. Record
  `pnpm exec wrangler --version` and `pnpm exec wrangler preview --help` (confirm `--name` and
  `preview base-config secret put|list` still exist) in the summary.

### W2 `wrangler.jsonc`: Preview URLs on and a `previews` block

- [x] Done
- Deviation: the plan asked for `previews.secrets.required`; Wrangler 4.169.1 does not accept `secrets` under `previews` (warning on every command), so it is omitted and the Turnstile secret lives only in the Previews Base config (checked by W8's setup item 16). A test pins the block's keys.
- Files: `wrangler.jsonc`, `scripts/lib/e2e-wrangler-config.ts`, `worker/worker-configuration.d.ts`
  (regenerated with `pnpm run types:worker`), `tests/unit/site/config-files.test.ts`,
  `tests/unit/setup/drift.test.ts` (Worker secrets block only).
- Config: top level keeps `workers_dev: false` and sets `preview_urls: true`. Add `previews` with
  `vars` `{ ALLOW_TURNSTILE_TESTING: "true", SITE_ENVIRONMENT: "preview" }`, `ai`
  `{ binding: "AI" }`, the same `send_email` entry,
  and `d1_databases` with `DB` pointed at `dcc-web-preview` (same id and `migrations_dir` as
  `env.preview`). No `routes`, `triggers` or crons under `previews` (the docs say they do not
  target previews). Keep `env.preview` unchanged. A comment above `previews` says it must match
  `env.preview` until slice 3 removes `env.preview`.
- E2E transform: drop the whole `previews` key, because local `wrangler dev` never runs a preview
  and its `ai` would need the remote proxy. Update the file's header comment.
- Tests, written first and run red:
  - New, unit (`config-files.test.ts`): "the previews block repeats `env.preview`'s runtime
    bindings": `previews.vars`, `ai`, `send_email` and `d1_databases` equal
    `env.preview`'s; `previews` has no `routes` and no `triggers`; `previews.ai` has no `remote`.
    This ties the Worker `preview` Vitest project, which loads `env.preview`, to what previews get.
  - New, unit: `unstable_readConfig` from `wrangler` reads the file without error and its result
    carries the `previews` block (if the resolved object does not expose it, assert only that
    reading succeeds and say so in the summary).
  - New, unit: the e2e config has no `previews` key.
  - Changed: "keeps production off workers.dev and version URLs (#89)" becomes "keeps the
    production `workers.dev` address off and turns preview addresses on (#82)":
    `workers_dev === false`, `preview_urls === true`. **Coverage mapping:** the removed guarantee
    "no production version is reachable on `workers.dev`" cannot be seen by a config test once
    Access carries it. It now lives in setup item `preview-access` (W7: an anonymous request to a
    production version address and to a preview address is sent to sign-in), in Don's round 1
    `curl` check (criterion 7, PR 1), and in criterion 16 (PR 2).
  - Changed: the "exactly two `database_name`" count becomes three, with a comment that the third
    is `previews` and equals `env.preview` (guarded by the new test above).
  - Changed: "never makes the AI binding remote", "send_email", "requires only the Turnstile
    secret", "holds no secret-looking vars" and "marks only the preview environment with
    SITE_ENVIRONMENT" also cover `previews`. The "e2e config toMatchObject" test excludes
    `previews` from the kept keys.
  - `drift.test.ts` "every secrets.required name in both environments": unchanged (no `previews`
    secrets, see the deviation line below).
  - `pnpm run typecheck` and both Worker Vitest projects stay green.

### W3 Setup item 6 and the rate-limit note for preview addresses on `dcc-web`

- [x] Done
- Files: `scripts/setup-check/items.ts` (item 6 `where` and `confirmedBy`),
  `scripts/setup-check/checks/cloudflare-worker.ts` (header comment and messages),
  `tests/unit/setup-check/checks/cloudflare-worker.test.ts`, `docs/setup.md` sections 6 and
  "API rate-limiting rule".
- Item 6 now says: `workers.dev` stays off for `dcc-web`; Preview URLs are on from slice 2, set in
  `wrangler.jsonc`, and sit behind "Previews only" Access (see item 14); the account
  `workers.dev` subdomain must be on because previews use it. The check logic is unchanged (Worker
  exists, subdomain on); only its wording changes from "used by the preview Worker" to "used by
  previews".
- Rate-limit note ("Why it covers the whole API"): the zone rule sees only requests through the
  zone. Every public address of `dcc-web` is in the zone, because its `workers.dev` address is off
  and its preview and version addresses on `workers.dev` answer only to Don and the service token
  (Access, item 14). The old `dcc-web-preview` Worker keeps its public `workers.dev` address,
  outside the rule as before, until slice 3 deletes it. Turning `workers_dev` on, or removing
  Access, would put traffic outside the rule.
- Test: `cloudflare-worker.test.ts` exact-message assertions updated first, run red, then the
  code. Existing `drift.test.ts` and `docs-structure.test.ts` keep passing.

### W4 Preview address on `dcc-web` and the 55-character alias

- [x] Done
- Files: `src/lib/site-origin.ts`, `tests/unit/site/site-origin.test.ts`.
- `resolveSiteOrigin` builds `https://<alias>-<workerName>.<workersSubdomain>.workers.dev` for a
  branch build. `SiteOriginConfig` drops `previewWorkerName` (no caller needs it).
  `MAX_ALIAS_LENGTH` becomes `63 - "-dcc-web".length` = 55, with the constant renamed to say it is
  the Worker that serves previews. Export one helper, for example `previewOrigin(branch, config)`,
  that W6 reuses so the build's `site` and the crawl cannot drift. `setup/config.json` keeps
  `previewWorkerName` (and its optional schema field) until slice 3, unused by code from now on;
  say so in a comment in `scripts/setup-check/schemas.ts`.
- Test, written first: `site-origin.test.ts` expects `https://br-002-site-foundation-dcc-web.…`,
  falls back when `workerName` (not `previewWorkerName`) is missing, and the alias-length cases use
  55. **Coverage mapping:** the "falls back when previewWorkerName is missing" case becomes the
  `workerName` case, the field the address now depends on. `pnpm run build` locally (no
  `WORKERS_CI`) still resolves `https://www.doncoleman.ca`.

### W5 `pnpm run deploy:preview` runs `wrangler preview` on `dcc-web`

- [x] Done
- Files: `scripts/deploy/preview.ts` (header comment too), `tests/unit/site/deploy-preview.test.ts`
  (the `previewDeploySteps` and child-process blocks only; the docs block changes in W9).
- Steps: assert `WRANGLER_CI_OVERRIDE_NAME` is `dcc-web` (or unset); refuse `main` with a plain
  message (on `dcc-web`, `main` runs the production deploy command); derive the alias with
  `previewAlias`; then `["d1", "migrations", "apply", "DB", "--remote", "--env", "preview"]` and
  `["preview", "--name", alias]`. The migrations step keeps `--env preview`: `env.preview` binds the
  same database as `previews` (W2 tests that), and it is the route this repository already runs.
  The documented route for Worker Previews is a separate `wrangler.preview-migrations.jsonc`;
  slice 3 adopts it when `env.preview` goes. Do not run `wrangler preview` against the account.
- Test, written first: the branch case expects the two steps above; `main` throws; an override of
  `dcc-web-preview` throws and `dcc-web` is accepted; "names no database, only the DB binding"
  stays; "never deploys" checks that no step is `deploy` or `versions`. The child-process test
  (no value printed) stays. `deploy-production.test.ts` and the config-files "applies migrations
  by the DB binding" test keep passing unchanged. **Coverage mapping:** "on main, deploys the
  preview Worker" is removed because `main` no longer runs this script; "refuses on main" replaces
  it.

### W6 Crawl reads the `dcc-web` preview through Access; secrets and item 13

- [x] Done
- Files: `scripts/site-check/preview.ts`, `tests/unit/site-check/preview.test.ts`,
  `.github/workflows/ci.yml`, `scripts/setup-check/secrets.ts`, `scripts/setup-check/items.ts`
  (item 13), `scripts/setup-check/checks/pipeline-secrets.ts`,
  `tests/unit/setup-check/checks/pipeline-secrets.test.ts`, `docs/setup.md` section 13.
- Crawl: the check-run name is `Workers Builds: ${config.workerName}` (spike question 5 saw
  `Workers Builds: <worker>`); the origin comes from W4's helper. Before waiting, it reads
  `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` from the environment; if either is missing it
  fails at once: "The Access service token is not available to this run. A fork pull request gets
  no secrets; a Dependabot pull request reads the Dependabot copies (docs/setup.md#pipeline-secrets)."
  The fetcher adds the two headers only when the URL's origin is the preview origin, never to
  another host, and never prints them. A first request to `/` that is redirected to a
  `*.cloudflareaccess.com` address, or answers 401 or 403, fails with "Access did not accept the
  service token" before the crawl starts. Fails closed as before.
- `ci.yml`: the crawl step gains `CF_ACCESS_CLIENT_ID: ${{ secrets.CF_ACCESS_CLIENT_ID }}` and
  `CF_ACCESS_CLIENT_SECRET: ${{ secrets.CF_ACCESS_CLIENT_SECRET }}`. Nothing else changes.
- Manifest: two entries, `kind: "secret"`, `store: "github-actions"`, purpose "Access service token
  the CI crawl sends to read a preview on dcc-web", `usedBy: ["pipeline-secrets"]`, and the same
  values also stored as Dependabot secrets.
- Item 13: `where` says to add the two secrets under Actions and the same two under Dependabot;
  `confirmedBy` says Actions secret and variable names equal the manifest's GitHub entries, and
  Dependabot secret names equal its GitHub secret entries. The check also reads
  `repos/{owner}/{repo}/dependabot/secrets` (GitHub REST) and reports a missing or extra
  Dependabot name the same way. The item's `secrets` lists both names.
- Tests, written first: `preview.test.ts` covers the new check-run name message, the new origin,
  the missing-secret failure (no wait happens), headers sent to the preview origin and not to
  another origin, the Access-refusal message, and that no header value appears in any message.
  `pipeline-secrets.test.ts` covers the two expected names in both stores, missing and extra.
  `drift.test.ts` (workflow secrets exist in the manifest; every github-actions entry is used by a
  workflow) passes unchanged. **Coverage mapping:** the "currently none" expectation is replaced by
  the two named secrets.

### W7 Setup item 14 becomes "Preview sign-in" (`preview-access`)

- [x] Done
- Files: `scripts/setup-check/checks/preview-noindex.ts` renamed to `preview-access.ts`,
  `scripts/setup-check/items.ts` (item 14 id, title, purpose, where, confirmedBy, and the check
  registry at the top of the file),
  `scripts/setup-check/types.ts` and `providers/cloudflare.ts` (one reader method),
  `scripts/setup-check/secrets.ts` (`usedBy` of `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`),
  `docs/setup.md` section 14 (heading and anchor `{#preview-access}`), and the tests that name the
  id: `tests/unit/setup-check/checks/preview-noindex.test.ts` (renamed), `next-action.test.ts`,
  `tests/unit/setup/items.test.ts`, `tests/unit/setup/docs-structure.test.ts`, the comment in
  `tests/unit/site/headers.test.ts`.
- Why rename: an anonymous request can no longer see the no-index header, because Access answers
  first. What the item can still see from outside, and what the constitution requires, is that
  every preview and version address sends an anonymous visitor to sign-in.
- New check: needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (could-not-check otherwise).
  New reader method `getLatestVersionId(accountId, scriptName)` over the documented List Worker
  Deployments endpoint (`GET /accounts/{account_id}/workers/scripts/{script_name}/deployments`,
  Workers Scripts: Read, already on the token); it returns the version id only. The check requests
  `https://<first 8 characters>-dcc-web.<subdomain>.workers.dev/` with `redirect: "manual"`, and,
  when a pull request is open (GitHub API, newest first), its preview address from W4's helper.
  Complete when each answers 3xx with a `Location` on a `*.cloudflareaccess.com` host. Missing when
  any answers otherwise, listing the address and status, with the next action "Turn on Access for
  dcc-web: Workers & Pages > dcc-web > Access > Protect this Worker behind Access > Previews only".
  The no-index header is now asserted by the crawl (`expectNoindex`) with the token. The check does
  not read the service token locally: it stays in GitHub only.
- Docs section 14 keeps the "never block crawling with robots.txt" and removal-tool guidance
  (still true: preview responses carry `noindex`), and adds what the check now confirms.
- Tests, written first: the renamed check test covers complete (both addresses redirect to
  Access), missing (a 200 on the version address), no open pull request (version address only),
  and could-not-check without credentials. **Coverage mapping:** "the preview `workers.dev` host
  sends `X-Robots-Tag: noindex` on `/` and `/projects/`" moves to the crawl, which checks
  `noindex` on every page of the actual preview (`site-check/preview.ts`, `expectNoindex: true`),
  plus `tests/unit/site/headers.test.ts` and `tests/e2e/headers.spec.ts` for the `_headers` rule,
  both unchanged.

### W8 Setup item 16 reads `dcc-web`'s previews settings

- [x] Done
- Files: `scripts/setup-check/checks/contact-bindings.ts`, `contact-shared.ts`,
  `scripts/setup-check/types.ts`, `providers/cloudflare.ts`, `scripts/setup-check/items.ts`
  (item 16 text), `docs/setup.md` section 16, `tests/unit/setup-check/checks/contact-bindings.test.ts`,
  `contact-helpers.ts`, `tests/unit/setup-check/providers/contact-readers.test.ts`.
- Parts after the change:
  - Databases: unchanged (production and `env.preview`'s database).
  - Turnstile widget: the preview fallback is recognised by `PUBLIC_TURNSTILE_SITE_KEY` among
    `dcc-web`'s previews build variables.
  - Worker secrets: `TURNSTILE_SECRET_KEY` on `dcc-web` (as today) and in `dcc-web`'s Previews
    Base config. New reader `listPreviewBaseSecretNames(accountId, worker)` over the documented
    Workers API `GET /accounts/{account_id}/workers/workers/{worker_id}`, returning only the names
    of `previews_base_config` entries of type `secret_text` (the same call
    `wrangler preview base-config secret list` makes). Values are never read.
  - Site key: `PUBLIC_TURNSTILE_SITE_KEY` among `dcc-web`'s production and previews build
    variables.
  - Deploy commands (renamed from "Production deploy"): production deploy command
    `pnpm run deploy:production`, previews enabled with preview command `pnpm run deploy:preview`,
    every migration applied to production, no Cron Trigger.
  - Build settings come from one new reader, `getBuildSettings(accountId, worker)`, over the
    documented Builds API `GET /accounts/{account_id}/builds/workers/{worker_tag}`. It returns the
    production and previews deploy commands, `previews_enabled`, and the build variable **names**
    only (the API returns plain values, which the reader drops). It replaces `listBuildTriggers`
    and `listBuildVariableNames` in this item; remove them if nothing else uses them.
  - `dcc-web-preview` is no longer checked here (its builds are off and it is deleted in slice 3).
    `workerNames()` loses its `preview` field if nothing else reads it.
- Tests, written first: the contact tests cover each part's complete and missing case with the new
  readers, and the readers' tests assert that values are dropped (a fake response with a value and
  a secret is reduced to names). **Coverage mapping:** "secret exists on `dcc-web-preview`" moves
  to "secret exists in `dcc-web`'s Previews Base config"; "site key on every trigger of both
  Workers" moves to "site key in `dcc-web`'s production and previews build variables"; the
  production deploy assertions are kept and the preview command is added.
- If the Builds API response for a Worker already switched to Worker Previews differs from the
  docs, the implementer cannot see it locally: write the reader to the documented shape and add a
  `[PREVIEW-CHECK]` line "`pnpm setup:check --item contact-bindings` reports complete after the
  switch".

### W9 Workers Builds docs, item 9 wording, walkthrough skill and the roadmap row

- [x] Done
- Files: `scripts/setup-check/items.ts` (item 9 `where`, `confirmedBy`),
  `scripts/setup-check/checks/workers-builds.ts` (header comment only), `docs/setup.md` sections 9
  and 15, `.claude/skills/setup-walkthrough/SKILL.md`, `tests/unit/site/deploy-preview.test.ts`
  (docs block), `tests/unit/setup/items.test.ts`, `tests/unit/setup/docs-structure.test.ts`,
  `tests/unit/setup/skill-behaviour.test.ts` if it pins a changed line, `docs/emdash-roadmap.md`.
- Section 9: `dcc-web` builds production from `main` (`pnpm run build`, unchanged, then
  `pnpm run deploy:production`) and a preview for every other branch with Worker Previews (preview
  command `pnpm run deploy:preview`, which applies preview migrations then runs
  `wrangler preview --name <alias>`). The one-time switch cannot be reversed; `dcc-web-preview` is
  kept with builds disconnected until slice 3. No pull request comment is posted; the address is
  worked out from the branch name. The check still matches the "Workers Builds" prefix.
- Section 15: previews live on `dcc-web`'s `workers.dev` preview addresses, outside the zone.
- Section 16 Worker secrets and Site key parts (if W8 left them): the preview secret is set with
  `pnpm exec wrangler preview base-config secret put TURNSTILE_SECRET_KEY --worker-name dcc-web
  --env-file /dev/null`; the `versions secret put` and `versions deploy` lines for
  `dcc-web-preview` go, and nothing tells anyone to run those commands against `dcc-web`. To
  replace the preview secret: the same `base-config secret put`; existing previews keep the old
  value until rebuilt.
- Skill: the Worker secrets part shows the base-config command for previews; the Databases part
  keeps `d1 create dcc-web-preview --location wnam` (the database stays); it says `previews` and
  `env.preview` both carry the preview database id.
- Roadmap: slice 2's row and heading gain "**Done YYYY-MM-DD**" with the date the closing pull
  request is opened, as slice 1 did in d1c0afc7, and the status paragraph at the top says slice 2
  is done.
- Tests, written first where an assertion changes: the deploy-preview docs block expects
  `pnpm run deploy:preview` as `dcc-web`'s preview command, "build command ... unchanged",
  `pnpm run deploy:production`, and a statement that `dcc-web-preview` builds are disconnected.
  `items.test.ts` expects item 9 `where` to name `pnpm run deploy:preview` and Worker Previews.
  `docs-structure.test.ts` keeps the `d1 create dcc-web-preview --location wnam` string and
  checks section 9 describes previews on `dcc-web`. **Coverage mapping:** "names
  `dcc-web-preview` as the preview Worker" and "says `dcc-web` no longer builds non-production
  branches" are replaced by "names the preview command on `dcc-web`" and "says `dcc-web-preview`
  builds are disconnected".

## Don's steps

Written from the Cloudflare docs read on 2026-12-01 (pages cited below). Every terminal command
is for Don to run himself in a terminal in the repository. The repository `.env` holds the
read-only Cloudflare token, which Wrangler would use in place of Don's login, so every Wrangler
command passes `--env-file /dev/null`. Never run `wrangler versions secret put` or
`wrangler versions deploy` against `dcc-web`. Don sends back only "done" or the exact error text,
never a value.

**Round 1: Access and the service token** (before PR 1 is pushed).

1. Policy for Don. Zero Trust > **Access controls** > **Policies** > **Add a policy**. Name
   `dcc-web previews: Don`, action **Allow**, rule Include > **Emails** > Don's sign-in address.
   Save. (Policies are reusable and made before the application.)
2. Service token. Zero Trust > **Access controls** > **Service credentials** > **Service Tokens** >
   **Create Service Token**. Name `dcc-web CI crawl`, a **Service Token Duration** of Don's choice
   (one year suggested; note the expiry date), **Generate token**. Cloudflare shows the Client
   Secret once only.
3. Straight away, in the terminal (each `gh secret set` prompts for the value; paste it there):

   ```sh
   gh secret set CF_ACCESS_CLIENT_ID --repo drcdev/dcc-web
   gh secret set CF_ACCESS_CLIENT_SECRET --repo drcdev/dcc-web
   gh secret set CF_ACCESS_CLIENT_ID --app dependabot --repo drcdev/dcc-web
   gh secret set CF_ACCESS_CLIENT_SECRET --app dependabot --repo drcdev/dcc-web
   ```

   Check: `gh secret list --repo drcdev/dcc-web` and
   `gh secret list --app dependabot --repo drcdev/dcc-web` each show both names.
4. Policy for the token. **Policies** > **Add a policy**. Name `dcc-web previews: CI token`,
   action **Service Auth**, rule Include > **Service Token** > `dcc-web CI crawl`. Save.
5. Access on the Worker. Workers & Pages > `dcc-web` > **Access** > **Protect this Worker behind
   Access** > **Previews only**. Under **Authentication policy**, select the existing policy
   `dcc-web previews: Don`, and `dcc-web previews: CI token` if the list offers it. **Apply
   Access**. The docs do not say whether this dialog lists Service Auth policies; they say
   service tokens are added by editing the application in Zero Trust afterwards. If the token
   policy is not offered: Zero Trust > **Access controls** > **Applications**, open the
   application this created for `dcc-web`, add the policy `dcc-web previews: CI token`, save.
   Check: the Worker's Access tab shows Previews only, and the application lists both policies.
   Nothing can be fetched yet, because preview addresses are still off.

**Round 1 check** (PR 1's `[PREVIEW-CHECK]`, criterion 7: right after PR 1 merges and its `main`
build has deployed).

```sh
pnpm exec wrangler deployments status --env-file /dev/null
```

Take the first 8 characters of the current version id, then:

```sh
curl -sI https://<8 characters>-dcc-web.drc-dev.workers.dev/ | head -5
```

Expected: a `302` whose `location` is on `<team>.cloudflareaccess.com`. If it is `200`, turn
**Preview** off on the Domains tab straight away and report it. Send back "redirects to Access"
or the status line.

**Round 2: previews on `dcc-web`** (after PR 1 has merged and the round 1 check passed, before
PR 2's branch is cut and pushed).

6. Previews Base secret, typing the preview Turnstile secret (the value `dcc-web-preview` uses
   today, or the test secret under the Turnstile preview fallback) at the prompt:

   ```sh
   pnpm exec wrangler preview base-config secret put TURNSTILE_SECRET_KEY --worker-name dcc-web --env-file /dev/null
   pnpm exec wrangler preview base-config secret list --worker-name dcc-web --env-file /dev/null
   ```

   The list shows `TURNSTILE_SECRET_KEY`. (Flags checked with `--help` on 4.164.0; W1 rechecks
   them.)
7. The one-time switch, which cannot be reversed. Workers & Pages > `dcc-web` > **Settings** >
   **Builds**. In the **Set up Worker Previews** banner, select **Set up**. Review the preview
   settings (`wrangler.jsonc` already declares the bindings; add none in the dashboard). Change the
   **Preview command** from `npx wrangler preview` to `pnpm run deploy:preview` (the docs say a
   custom command must invoke `wrangler preview`; this one does, inside the script). Select
   **Switch to Worker Previews**. If the dialog refuses the custom command, stop and report the
   message.
8. In the same **Settings** > **Build**: under **Branch control**, tick **Enable Preview Builds**;
   leave the build command `pnpm run build` and the production deploy command
   `pnpm run deploy:production` as they are. Under **Build variables and secrets**, add
   `PUBLIC_TURNSTILE_SITE_KEY` (plain text, the widget's site key) for previews. The Builds API
   keeps production and preview build variables apart (`production_settings` and
   `previews_base_config`); the docs do not name the dashboard control that picks the preview set,
   so if the section shows a Production / Previews choice, pick Previews, and confirm the
   production set still has the variable.
9. Workers & Pages > `dcc-web-preview` > **Settings** > **Builds** > **Disconnect**. Keep the
   Worker. From here until PR 2 merges, push no other branch.
   Check for steps 6 to 9: send back "done"; the agent's push then produces a
   `Workers Builds: dcc-web` check run on the pull request.

**Round 3** (on PR 2, then after its merge): walk PR 2's `[PREVIEW-CHECK]` items
(criteria 15 to 18), approve, and after merge run
`pnpm setup:check --item cloudflare-worker --item workers-builds --item pipeline-secrets --item preview-access --item contact-bindings`
(or the plain `pnpm setup:check`). Send back the summary lines.

## Docs citations (Principle IV)

- Worker Previews overview, limits, URLs and access: https://developers.cloudflare.com/workers/previews/
- Get started (Wrangler 4.135.0 minimum, `--name`): https://developers.cloudflare.com/workers/previews/get-started/
- `previews` block and Base config secrets: https://developers.cloudflare.com/workers/previews/configuration/
- Resources, isolation and D1 migrations for previews: https://developers.cloudflare.com/workers/previews/resources/#d1-migrations
- `preview_urls` and protecting preview content: https://developers.cloudflare.com/workers/previews/custom-domains/
- Wrangler `preview` commands: https://developers.cloudflare.com/workers/wrangler/commands/workers/
- Wrangler configuration: https://developers.cloudflare.com/workers/wrangler/configuration/
- D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- Workers Builds configuration (preview command, build variables, `WORKERS_CI_BRANCH`): https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- Workers Builds branches and the one-time switch: https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/
- Disconnecting builds: https://developers.cloudflare.com/workers/ci-cd/builds/#disconnecting-builds
- Builds API (`production_settings`, `previews_base_config`): https://developers.cloudflare.com/workers/ci-cd/builds/api-reference/
- Workers API, Get Worker (`previews_base_config`): https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/methods/get/
- List Worker Deployments: https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/list/
- Version URLs: https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/
- Access for Workers ("Protect this Worker behind Access", "Previews only"): https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- Access policies (Service Auth, reusable policies): https://developers.cloudflare.com/cloudflare-one/access-controls/policies/
- Service tokens and their headers: https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/
- GitHub Actions secrets in workflows: https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets
- Dependabot and secrets: https://docs.github.com/en/code-security/reference/supply-chain-security/troubleshoot-dependabot/dependabot-on-actions
- GitHub REST, Actions and Dependabot secrets: https://docs.github.com/en/rest/actions/secrets and https://docs.github.com/en/rest/dependabot/secrets

## Risks

- **Open beta.** Every `wrangler preview` command is labelled open beta (the docs pages carry no
  label). A change can break preview builds, and the crawl gates every merge. Mitigation: Wrangler
  stays pinned and is updated deliberately; `dcc-web-preview` stays until slice 3, so the rollback
  above works.
- **The switch cannot be reversed.** After step 7, `dcc-web` cannot go back to the old preview
  model. Preview builds can still be turned off, and `dcc-web-preview` reconnected.
- **Migrations target.** `wrangler d1 migrations apply DB --env preview` targets
  `dcc-web-preview` because `env.preview` binds it. `--help` does not say whether `apply` reads a
  database declared only under `previews`, and the docs do not use that route; they use a
  separate migrations config file. Keeping `--env preview` is the reliable route until slice 3, and
  W2's test keeps the two declarations equal. The `dcc-web` build token must be able to edit D1;
  it already applies production migrations, but if the first preview build fails on this step,
  check that token's D1 permission.
- **Custom preview command.** The docs say a custom preview command "must invoke
  `npx wrangler preview`". Ours invokes it through `pnpm exec` inside the script. If the dashboard
  or the build rejects it, the fallback is to stop and decide with Don; nothing in production is
  affected.
- **Forks and Dependabot.** A fork pull request gets no secrets, and Workers Builds does not build
  a fork's branch either, so its crawl fails closed with the plain message (the repository takes
  no outside contributions). Dependabot pull requests read Dependabot secrets, so the two values
  are stored there too (step 3) and item 13 checks both stores. When the token expires, every
  crawl fails with "Access did not accept the service token"; Don rotates it and resets the four
  secrets. Put the expiry date in a calendar.
- **Other branches during the transition.** From step 7 until PR 2 merges, any
  branch without the new scripts fails its build and crawl. No pull request is open today; Don
  holds other pushes in that window, and any branch cut earlier merges `main` first. Between PR 1's
  merge and step 7 nothing changes for other branches: their builds and crawl still use
  `dcc-web-preview`.
- **100-preview eviction.** On Workers Free, the 101st preview evicts the least recently deployed
  one. With one author and short-lived branches this is far off; an evicted preview comes back on
  the next push to its branch.
- **Workers Builds posts no pull request comment** (spike question 5). The address is worked out
  from the branch name, and a branch whose alias is cut to 55 characters still matches, because
  the build, the deploy script and the crawl share one function.
- **`dcc-web-preview` stays public** on its own `workers.dev` address, with its last build, until
  slice 3. Same exposure as today; its builds are disconnected, so it no longer changes.
- **Pipeline-secrets shows two "extra" names** between step 3 and the merge of PR 2 (W6). Expected.
- **Access and the API rate-limit rule.** Preview and version addresses are outside the zone rule
  but behind Access, so only Don and the token reach them (W3 rewords the note).
