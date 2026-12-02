# Review: worker-previews-dcc-web, pull request 1 (W1 to W3)

Fresh-eyes review of `chore/worker-previews-dcc-web` at 2092e6cc against `main`. It covers
**pull request 1 only**: W1 (Wrangler 4.169.1), W2 (`preview_urls: true` and the `previews`
block) and W3 (setup item 6 and the "API rate-limiting rule" note). W4 to W9 belong to pull
request 2 and are not reviewed here. The review subagent could not write this file, so the
orchestrator committed its text.

## Verdict

No CRITICAL and no HIGH findings. Four LOW findings. PR 1 is safe to merge on its own
**provided Don's round 1 ("Previews only" Access on `dcc-web`) is done before it merges**, as the
plan's sequence says.

## What was checked

- **Scope.** The diff touches exactly the files W1 to W3 name, plus `plan.md`: `package.json`,
  `pnpm-lock.yaml`, `worker/worker-configuration.d.ts`, `wrangler.jsonc`,
  `scripts/lib/e2e-wrangler-config.ts`, `tests/unit/site/config-files.test.ts`,
  `scripts/setup-check/items.ts` (item 6 only), `scripts/setup-check/checks/cloudflare-worker.ts`,
  `tests/unit/setup-check/checks/cloudflare-worker.test.ts` and `docs/setup.md` (section 6 and the
  rate-limit note). No deploy script, crawl, site origin, workflow, skill or other setup item
  changed.
- **Lockfile.** The only importer change is the root `wrangler` specifier, 4.164.0 to 4.169.1.
  Every added package is in Wrangler 4.169.1's tree. Nothing was removed, and no
  `minimumReleaseAgeExclude` was added.
- **Generated types.** `pnpm run typecheck` passes and reports the types file up to date. The
  `Env` block and its config hash are unchanged; the diff is the workerd runtime types moving from
  1.20261117.1 to 1.20261127.1.
- **Tests run, all green.** Seven targeted Vitest files, 148 tests: `config-files`,
  `cloudflare-worker`, `drift`, `docs-structure`, `items`, `deploy-preview` and
  `deploy-production`. `pnpm run test:worker`: 241 tests in 16 files, both Worker projects.
  `pnpm run lint` clean. The full gate is the orchestrator's step.
- **Tests the plan names, at the unit layer.** All present in `config-files.test.ts`: the
  `previews` block equals `env.preview` for `vars`, `ai`, `send_email` and `d1_databases`, with an
  exact key list (which also pins "no `secrets`, `routes` or `triggers`"); `unstable_readConfig`
  reads the file and returns the block; the e2e config has no `previews` key; `workers_dev` is
  false and `preview_urls` is true; the `database_name` count is three. The item 6 exact-message
  test is updated.
- **No check weakened.** The only assertion inverted is `preview_urls` false to true, which is the
  change itself. "Requires only the Turnstile secret" was not extended to `previews`, because
  Wrangler 4.169.1 rejects `secrets` under `previews`; the exact key list pins that, and the plan
  records the deviation under W2. Nothing is skipped or disabled.

## Coverage mapping: "production `preview_urls` is false"

The removed guarantee was "no production version is reachable on `workers.dev`". After PR 1,
Access carries it, and no repository test can see Access.

- **Between PR 1 and PR 2:** Don's round 1 setup, and the PR 1 `[PREVIEW-CHECK]` (criterion 7):
  an anonymous `curl -sI` to the current version address redirects to
  `<team>.cloudflareaccess.com`. No test and no setup item checks it in this window.
- **From PR 2:** setup item `preview-access` (W7) checks it on every `pnpm setup:check`, and
  criterion 16 checks it once on PR 2.

The plan states exactly this, so the mapping is true.

## Safety of merging PR 1 on its own

- **Constitution, "Transition to the CMS", Previews bullet.** Access goes on before preview
  addresses. The plan's sequence does this: round 1 comes before PR 1's merge, and the merge is
  the CI deploy that turns `preview_urls` on.
- **Production's own behaviour.** Top-level `name`, `main`, `assets`, `ai`, `workers_dev`,
  `routes`, `observability`, `triggers`, `secrets.required`, `send_email` and `d1_databases` are
  unchanged, and production has no `vars`. A `wrangler deploy --dry-run` with 4.169.1 lists
  `DB (dcc-web)`, `CONTACT_EMAIL`, `AI` and `ASSETS`, the same bindings as before.
- **The `previews` block** binds `DB` to `dcc-web-preview` and never to `dcc-web`. Tests assert
  it equals `env.preview` and that `env.preview`'s database id differs from production's.
- **What `wrangler deploy` does with `previews`.** In 4.169.1 only the Worker Previews code reads
  `config.previews`. The deploy and versions-upload paths do not.
- **`scripts/deploy/production.ts` and `scripts/deploy/preview.ts`** are unchanged. Dry runs of
  `versions upload --env preview --preview-alias br-test` and `deploy --env preview` list
  `DB (dcc-web-preview)`, the two preview vars and no new warning.
- **E2E config.** `toE2eWranglerConfig` drops `previews`. No local test needs a Cloudflare login.
- **Only visible on the real build:** that the production deploy applies `preview_urls: true`
  and nothing else; that Access answers the version address (criterion 7); that the
  `dcc-web-preview` build and the crawl on PR 1 pass as before (criterion 6).

## Findings

### CRITICAL

None.

### HIGH

None.

### LOW

- **L1. "item 14" names a check that does not exist until PR 2.** `docs/setup.md` lines 155 and
  759, and `scripts/setup-check/items.ts` line 146 (item 6 `where`). Between PR 1 and PR 2, item
  14 is still "Preview no-index" and checks no Access. Resolution: accepted for the short window
  between the two pull requests, and stated in the PR 1 body. The references become true when
  W7 lands in PR 2.
- **L2. The PR 1 acceptance criteria do not state the Access precondition** (`plan.md` lines 65
  to 86). Resolution: the PR 1 body carries a "Before approving" line above the
  `[PREVIEW-CHECK]` heading.
- **L3. Stale header comment** in `scripts/e2e-wrangler-config.ts` lines 1 to 2: it does not
  say the `previews` block is dropped too. Resolution: fixed in PR 2.
- **L4. Two Wrangler versions in the lockfile.** `@cloudflare/vitest-plugin@1.8.4` depends on
  Wrangler 4.164.0, so the Worker Vitest projects read `wrangler.jsonc` with 4.164.0 while the CLI
  uses 4.169.1. Harmless today (4.164.0 reads the new config without a warning, and both Worker
  projects pass). Follow-up: move the plugin once a release at least one day old pins Wrangler
  4.169 or later.

## Before and after (this chore so far)

| | Before (`main`) | After (2092e6cc) |
| --- | --- | --- |
| Wrangler | 4.164.0 | 4.169.1; the Vitest plugin still carries 4.164.0 |
| `preview_urls` (top level) | `false` | `true` |
| `workers_dev` (top level) | `false` | `false` |
| `previews` block | none | `vars`, `ai`, `send_email`, `d1_databases` only; `DB` = `dcc-web-preview` |
| Production bindings (deploy dry run) | DB `dcc-web`, CONTACT_EMAIL, AI, ASSETS | unchanged |
| `env.preview` bindings (dry run) | DB `dcc-web-preview`, CONTACT_EMAIL, AI, ASSETS, two vars | unchanged |
| `worker/worker-configuration.d.ts` | workerd 1.20261117.1 runtime types | workerd 1.20261127.1; `Env` unchanged |
| Targeted Vitest (7 files) | not run | 148 passed |
| `test:worker` | not run | 241 passed (16 files) |

## Follow-ups for the PR 1 body

- `Part of #82`, plus the Access precondition before approval (L2).
- `[PREVIEW-CHECK]` (criterion 7).
- Deviation: `previews.secrets` is left out because Wrangler 4.169.1 rejects it. The preview
  Turnstile secret goes in the Previews Base config (round 2), and item 16 checks it from PR 2.
- Until PR 2 merges, nothing automated checks that version addresses are behind Access (L1).
- Two Wrangler versions sit in the lockfile until the Vitest plugin moves (L4).
- Out of scope: W4 to W9 (PR 2); deleting `dcc-web-preview` and `env.preview` (slice 3, #216);
  `SESSION` KV under `previews` (slice 4, #217); the Access audience tag (slice 5, #218).

---

# Review: worker-previews-dcc-web, pull request 2 (W4 to W9)

Fresh-eyes review of `chore/worker-previews-dcc-web-2` at 6943cb43 against `origin/main`
(86f036f1, after #230). It covers commits 4b64a601 (W4), 4d05e3e8 (W5), b18abc88 (W6), e02680f4
(W7), 16de6984 (W8) and 6943cb43 (W9). The review subagent could not write this file, so the
orchestrator committed its text.

## Verdict (round 1)

No CRITICAL findings, one HIGH and six LOW. A fix round follows for H1 and for L1 to L5.

## What was checked

- **Scope.** The 36 changed files match the plan's lists for W4 to W9. Nothing changed in
  `wrangler.jsonc`, `package.json`, the lockfile or the Worker types.
- **Tests run, all green.** `pnpm run test:unit` (197 files, 2,963 tests), `pnpm run test:worker`
  (16 files, 241 tests), `pnpm run typecheck` and `pnpm run lint`.
- **Tests the plan names** are all present at the unit layer. No layer moved, so
  `docs/testing.md` needs no change.
- **No check skipped or disabled.** Two assertions in `workflows.test.ts` were widened (L2).
- **Item ids, anchors and skill agree.** `preview-access` is the same in `items.ts`,
  `docs/setup.md`, and the docs-structure, next-action and items tests.
- **Roadmap limits for slice 3 are kept.** `env.preview`, `previewWorkerName` and the Worker
  `preview` Vitest project stay.
- **PR 1 findings.** L1 is closed (item 14 now checks Access). L3 is closed (the e2e config
  header names the `previews` block). L4 stands as a follow-up.
- **Crawl fetcher (W6).** `crawl.ts` is unchanged and `fetchOnce` used `redirect: "manual"`
  before, so same-origin redirects behave as before. The crawl only calls the fetcher with paths
  on the preview origin and never fetches external links, and `accessFetcher` compares origins on
  every call, so the headers cannot reach another host. The token is read before any request.
  No log line or error text can carry a value.
- **Production database (W5).** The migrations step reads `env.preview`, whose `DB` is
  `dcc-web-preview`. `wrangler preview` reads the `previews` block, whose `DB` is the same.
  Neither step can touch `dcc-web`. The alias is one function (`previewAlias`) for the deploy,
  the build's `site` and the crawl.
- **Readers (W8).** Every removed assertion has a destination. The readers keep names only.
- **Docs (W9).** `docs/setup.md` gives no `versions secret put` or `versions deploy` command.
- **Live, read-only.** `preview-access`, `contact-bindings` and `pipeline-secrets` each report
  complete.

## Coverage mappings

| Removed or moved guarantee | Now lives in | True? |
| --- | --- | --- |
| Old item 14: the preview host sends `X-Robots-Tag: noindex` | Crawl `expectNoindex: true` (`scripts/site-check/preview.ts`), asserted per page in `tests/unit/site-check/crawl.test.ts`. The `public/_headers` rule is pinned by `headers.test.ts` and covers the new address shape. | Yes |
| No production version reachable anonymously on `workers.dev` (PR 1) | `preview-access` item, live complete | Yes |
| `site-origin` "falls back when previewWorkerName is missing" | The `workerName` case | Yes |
| `deploy-preview` "on main, deploys the preview Worker" | "refuses main" | Yes |
| Item 13 "currently none" | Two named secrets in both stores, live complete | Yes |
| Item 16: secret on `dcc-web-preview`, site key on every trigger of both Workers | Previews Base secret name; production and previews variable names; preview command | Yes |
| Item 9 docs: "names dcc-web-preview", "dcc-web builds no non-production branches" | "preview command on dcc-web", "dcc-web-preview builds disconnected" | Yes |
| `site-check/preview.test.ts` `previewOrigin` tests | `site-origin.test.ts`, through the shared helper | Partly (L5) |

## Findings (round 1)

### CRITICAL

None.

### HIGH

- **H1. W7 was never run red, and two faults pass its tests.**
  `tests/unit/setup-check/checks/preview-access.test.ts` against
  `scripts/setup-check/checks/preview-access.ts`. Four of six temporary mutations were caught.
  Two survived: dropping the 3xx status test, so a 200 that carries a `Location` header would
  count as complete; and always using the "no open pull request" summary. Untested but handled
  correctly: a missing `CLOUDFLARE_ACCOUNT_ID` alone, and a look-alike host such as
  `evilcloudflareaccess.com`.

### LOW

- **L1.** The crawl's wiring in `run()` is untested (`scripts/site-check/preview.ts`): removing
  the `verifyAccess` call, or passing `fetchOnce` to `crawl`, leaves the tests green.
- **L2.** The file-wide secret assertion in `tests/unit/ci/workflows.test.ts` would accept the
  Access names in another job. The crawl-step test is exact.
- **L3.** Stale text: the `TURNSTILE_SECRET_KEY` purpose in `scripts/setup-check/secrets.ts`,
  the `previewWorkerName` comment in `scripts/setup-check/types.ts`, and "item 10" for Workers
  Builds in the header of `scripts/deploy/preview.ts` (it is item 9).
- **L4.** Item 16's part is still labelled "Production deploy" in
  `scripts/setup-check/checks/contact-bindings.ts` and `docs/setup.md`. W8 says "Deploy commands".
- **L5.** `run()`'s fatal path for an unusable branch name has no test since the crawl's own
  `previewOrigin` tests were removed.
- **L6** (PR 1's L4). `@cloudflare/vitest-plugin` still pins Wrangler 4.164.0. Follow-up only.

## Before and after (whole chore)

| | Before (ee4b2251) | After (this branch, plus Don's rounds 1 and 2) |
| --- | --- | --- |
| Workers | `dcc-web` (production) and `dcc-web-preview` (previews) | `dcc-web` serves production and Worker Previews. `dcc-web-preview` is kept with builds disconnected until slice 3. |
| Preview address | `https://<alias>-dcc-web-preview.drc-dev.workers.dev`, public | `https://<alias>-dcc-web.drc-dev.workers.dev`, behind "Previews only" Access |
| Crawl | Waits for `Workers Builds: dcc-web-preview`, no headers | Waits for `Workers Builds: dcc-web`, sends the two Access headers to the preview origin only |
| Alias limit | 47 characters | 55 characters |
| Preview deploy | `versions upload --env preview --preview-alias` | Preview migrations, then `wrangler preview --name <alias>` |
| GitHub secrets | None | `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` in Actions and Dependabot |
| Setup item 14 | "Preview no-index" | "Preview sign-in" (`preview-access`) |
| Wrangler | 4.164.0 | 4.169.1 |
| Unit and Worker tests | not run | 2,963 unit and 241 Worker tests passed |

## Follow-ups for the PR 2 body

- The service token's expiry date belongs in a calendar. When it expires, every crawl fails with
  "Access did not accept the service token".
- `dcc-web-preview` stays public on its own `workers.dev` address with its last build until
  slice 3.
- Any older branch must merge `main` before its next push.
- Out of scope: deleting `dcc-web-preview`, `env.preview`, `previewWorkerName` and the Worker
  `preview` project (slice 3, #216); `SESSION` KV under `previews` (slice 4, #217); the Access
  audience tag (slice 5, #218); the Vitest plugin's Wrangler 4.164.0 (L6).

## Round 2 (after fix commit 74c07d16)

Open findings: 0 CRITICAL, 0 HIGH, 1 new LOW. L6 stays a follow-up.

- **H1: closed.** `tests/unit/setup-check/checks/preview-access.test.ts` gained the open-pull-request
  summary assertion, the 200-with-Location case, two look-alike hosts and the missing account id
  case (8 tests to 12). Four mutations of `preview-access.ts` each turn at least one test red:
  drop the 3xx condition (1), always the "no open pull request" summary (1), accept any redirect
  host (3), return complete unconditionally (5). The reviewer re-ran two of them.
- **L1: closed.** Two `run()` tests in `tests/unit/site-check/preview.test.ts`. Removing the
  `verifyAccess` call, or passing the plain fetcher to `crawl`, each turns one red.
- **L2: closed.** `tests/unit/ci/workflows.test.ts` asserts each Access secret is referenced
  exactly once in `ci.yml`, inside the crawl step.
- **L3: closed.** The three stale texts are reworded.
- **L4: closed.** Item 16's part is "Deploy commands" in the check, its test and `docs/setup.md`.
- **L5: closed.** A `run()` test covers an unusable branch name.
- **L7 (new, LOW).** Two tests in `tests/unit/site-check/preview.test.ts` spy on `fetch` without a
  mock implementation. If `run()` regressed and called `fetch`, the test would go red but would
  first send a real request to api.github.com with a fake token. Follow-up: give the spy an
  implementation that throws.

No assertion was deleted, loosened or skipped in the fix commit. `pnpm run test:unit`: 197 files,
2,971 tests. `pnpm run typecheck` and `pnpm run lint` clean.
