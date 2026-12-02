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
