# Chore plan: delete-migration-tooling (complexity review D1)

Branch: `chore/delete-migration-tooling`, from `origin/main` at 226bc466 (after #281). There is no issue for
D1. The source is row D1 of `docs/complexity-review.md` and Decision 5 in that file's Decisions table, which
Don settled on 8 December 2026. The last sentence of row C3 says D1 also retires `docs/setup.md`. On
9 December 2026 Don also settled how far the setup check is cut: it keeps the four checks Decision 5 names, plus
the four that confirm the account resources that constitution Principle IV, bullet 7, names. The constitution is
not amended (see "Decisions made in this plan", 1).

## Goal

This chore removes the tooling the move to EmDash left behind and cuts the setup check down to a small live
check. It deletes the address comparison (`scripts/site-check/reference.ts` and `cli.ts`, with their three test
files) and the run-once `scripts/setup/cms-resources.sh` with its test. It cuts the setup check
(`pnpm setup:check`) from 24 items to eight:

- the four Decision 5 names: the hosts answer (`live-hosts`), Access is in front of the previews
  (`preview-access`) and the admin (`admin-access`), and contact email is routed (`contact-email`);
- the four that keep Principle IV, bullet 7, true: `contact-bindings` (the contact databases, Turnstile widget,
  secrets and deploy commands), `content-database`, `media-bucket` and `session-store`.

It drops the provider code, types, schemas, data and tests that only the removed items used. The test that holds
`setup/github-ruleset.json` in step with CI stays. `docs/setup.md` is retired. Facts in it that are still true
move into a short section of `docs/operations.md`, and the D1 row records what was done with measured figures.
Nothing a visitor sees changes.

## Acceptance

**Before state (226bc466, measured 2026-12-09):**

| Measure | Before | Source command |
|---|---|---|
| Address comparison | code 412 lines (`reference.ts` 294, `cli.ts` 118); tests 638 (`capture` 238, `compare` 209, `cli` 191) | `wc -l scripts/site-check/{reference,cli}.ts tests/unit/site-check/{capture,compare,cli}.test.ts` |
| Run-once CMS script | 243 lines, test 390 | `wc -l scripts/setup/cms-resources.sh tests/scripts/cms-resources.test.ts` |
| Setup check code | 41 files, 5,155 lines | `find scripts/setup-check -name '*.ts' \| xargs cat \| wc -l` |
| Setup check tests | 41 files, 6,129 lines (`tests/unit/setup-check/` 5,393, `tests/unit/setup/` 736); 399 `it(` calls | `find tests/unit/setup-check tests/unit/setup -name '*.ts' \| xargs cat \| wc -l` |
| Registry items | 24 | `grep -c '^    id: "' scripts/setup-check/items.ts` |
| Cloudflare reader methods | 21 | `grep -c '^    async [a-zA-Z]*(' scripts/setup-check/providers/cloudflare.ts` |
| Checks naming the CMS script | 5 files: `cms-shared.ts` (the `SCRIPT` constant) and `content-database`, `media-bucket`, `session-store` and `emdash-secrets`. The first three are kept; `emdash-secrets` is deleted. | `git grep -l 'SCRIPT\b' scripts/setup-check/checks` |
| `docs/setup.md` | 1,022 lines | `wc -l docs/setup.md` |
| `setup/dns-baseline.json` | 131 lines | `wc -l setup/dns-baseline.json` |
| Files that name a removed path | 66 | `git grep -l -e 'docs/setup\.md' -e 'scripts/setup/' -e 'cms-resources' -e 'site-check/cli' -e 'site-check/reference' -e 'dns-baseline' -- ':!specs' ':!.specify/chores' ':!.specify/bugs' ':!docs/complexity-review.md' \| wc -l` |

**Mechanical criteria (the review phase checks each one):**

1. **Gone.** None of these exist: `scripts/site-check/reference.ts`, `scripts/site-check/cli.ts`,
   `tests/unit/site-check/{capture,compare,cli}.test.ts`, `scripts/setup/` (the whole directory),
   `tests/scripts/cms-resources.test.ts`, `docs/setup.md`, `setup/dns-baseline.json`,
   `tests/unit/setup/dns-baseline-schema.test.ts`, `scripts/setup-check/providers/dns.ts`, and the 16 check files
   (and their tests) that W2 lists.
2. **Kept.** These still exist and their tests pass: `scripts/site-check/crawl.ts` and `preview.ts`,
   `tests/unit/site-check/{crawl,preview}.test.ts`, `tests/fixtures/site-check/*` (all six are still read by
   `crawl.test.ts` or the e2e crawl), `setup/config.json`, `setup/github-ruleset.json`, and these checks:
   `scripts/setup-check/checks/{preview-access,contact-bindings,contact-email,live-hosts,content-database,media-bucket,session-store,admin-access}.ts`.
3. **Eight items.** `grep -c '^    id: "' scripts/setup-check/items.ts` prints `8`. The ids are, in order 1 to 8:
   `preview-access`, `contact-bindings`, `contact-email`, `live-hosts`, `content-database`, `media-bucket`,
   `session-store` and `admin-access`.
4. **Cloudflare reader cut down.** The `grep -c` above prints `15`. The 15 kept readers are:
   - zones and email: `listZones`, `listEmailRoutingAddresses`, `getEmailRoutingSettings`;
   - the Worker: `getWorkerScript`, `getLatestVersionId`, `listWorkerSecretNames`, `listWorkerCrons`,
     `listPreviewBaseSecretNames`, `getBuildSettings`;
   - storage: `listD1Databases`, `listD1AppliedMigrations`, `listR2Buckets`, `listKvNamespaces`;
   - Turnstile and Access: `listTurnstileWidgets`, `listAccessApplications`.

   The six removed are `verifyToken`, `getZone`, `listDnsRecords`, `getWorkersSubdomain`, `listWebAnalyticsSites`
   and `readEmdashSetupState`.
5. **Ruleset test kept.** `tests/unit/setup/drift.test.ts` still holds the two describe blocks "ruleset contexts
   <-> CI job names" and "committed ruleset is a complete PUT body", with their four tests unchanged.
6. **No dangling names.** The "Files that name a removed path" command prints `0`. That includes the next
   actions of `content-database`, `media-bucket` and `session-store`, which name the script today. Old records
   (`specs/`, `.specify/chores/`, `.specify/bugs/`) and `docs/complexity-review.md` are left out of the command on
   purpose.
7. **Smaller.** The setup check code is at most 3,200 lines and its tests at most 3,600 (same commands). These are
   ceilings; the kept files come to 3,592 lines of code and 3,350 of tests before trimming. W9 records the real
   figures.
8. **Secrets still redacted.** These tests pass unchanged apart from item ids and numbers:
   - the report redaction tests, including "redacts a Worker secret value that leaked into any text field of a
     contact item";
   - the `cli.test.ts` test "never prints a CLOUDFLARE_API_TOKEN value";
   - the `redact()` and provider error-redaction tests in `providers/behaviour.test.ts`;
   - the read-only provider tests, including the fixed SELECT test, cut to the one query left.
9. **Green.** `pnpm run verify:quick` passes after every work item. The gate tier is `full` (because of the
   `scripts/` and `tests/` changes), so the full `pnpm run verify` needs Don's go-ahead locally, or CI runs it.
10. **Live run.** `pnpm setup:check` lists 8 items and exits 0 against the real account. The orchestrator runs
    it read-only if the worktree has the `.env` token. Otherwise it goes to Don as a preview check (W9).

## Scope

**In:**
- The deletions above.
- Cutting the setup check: registry, checks, shared helpers, providers, types, schemas, secrets manifest, CLI
  flags, and the tests of each.
- Rewording the next actions of the three CMS resource checks so they no longer name the deleted script.
- Moving the facts from `docs/setup.md` that are still true.
- Fixing every comment, message, doc and test that names a removed path.
- Updating row D1.

**Out:**
- No new check. A service-token check is not in Don's answer, so none is added (see Principles touched, IV).
- No constitution amendment (Don, 9 December 2026).
- `scripts/site-check/crawl.ts` exports that only `reference.ts` used. If lint or typecheck does not flag them,
  they stay. Dead code is D2's job.
- Narrowing the read-only Cloudflare token's permissions. That is a dashboard change, and it goes in the PR body
  as a follow-up for Don.
- `.env.example` and the names in it.
- The `setup:check` script name in `package.json`.
- `docs/complexity-review.md` beyond row D1.
- Any change to the old records.

**Follow-ups (PR body):**
- Don may drop DNS Read and Account Settings Read from the read-only token. No kept check uses them.
- The live checks this removes no longer guard anything. Decision 5 accepts that loss. They are:
  - DNS and mail-record parity;
  - the live branch ruleset and CODEOWNERS;
  - secret scanning;
  - Workers Builds;
  - pipeline secrets;
  - Web Analytics;
  - the CMS secrets;
  - the admin's first setup;
  - the local tools and credentials.
- The service token named in Principle IV, bullet 7, is not confirmed by any kept check (see Principles
  touched, IV).

## Principles touched

- **I (Tests and the Release Gate).** No behaviour of the site changes. One output text changes: the next action
  of three kept checks. That change is test-first (W5): the assertions change first and are seen to fail. The
  deleted tests cover only code that is deleted. Removing those checks is Don's Decision 5; it is not a check
  weakened to get a change through, and no test layer goes away (they are unit tests throughout). Each kept
  behaviour keeps its test; the mapping is in each work item. `verify:quick` passes after each item, and CI runs
  the full gate.
- **II (Human Review).** `setup/github-ruleset.json` and the test that holds it equal to the CI `verify` job stay
  unchanged.
- **IV (Architecture).** Bullet 7 exempts "one-time account setup by Don that the setup check confirms (creating
  a database, bucket or namespace, the Turnstile widget, Access applications, policies and service tokens, Email
  Routing)". The eight kept checks confirm each named thing but one:

  | Named in the clause | Confirmed by |
  |---|---|
  | Databases | `contact-bindings` (the contact D1 pair) and `content-database` |
  | Bucket | `media-bucket` |
  | Namespace | `session-store`, the KV pair |
  | Turnstile widget | `contact-bindings` |
  | Access applications and policies | `admin-access` (it reads the Allow and Bypass policies) and `preview-access` (the anonymous redirect) |
  | Email Routing | `contact-email` |
  | **Service tokens** | **Nothing.** `preview-access` says it never reads the service token, and `pipeline-secrets`, which checked its GitHub copies, is not kept. |

  The gap on service tokens is stated in the PR body. No check is added for it, because Don's answer names
  four checks only.
- **VI (Privacy and Secrets).** The output is still redacted. The manifest keeps the names the kept checks read
  or list, so redaction still covers the API token and the Turnstile secret. No secret value is printed or
  committed.
- **VII (Access and Security).** The two Access checks (admin and previews) stay.
- III, V, VIII and IX are not touched: there is no Astro choice, no content change and no new cost.

## Decisions made in this plan

1. **What is kept.** Eight items: Decision 5's four plus `contact-bindings`, `content-database`, `media-bucket`
   and `session-store` (Don, 9 December 2026, so that Principle IV, bullet 7, stays true without an amendment).
   With them stay:
   - the shared helpers they import: `checks/shared.ts`, and `cms-shared.ts` and `contact-shared.ts` cut to the
     exports the eight use;
   - the providers `cloudflare` (15 readers), `github` (for the open pull request in `preview-access`), `http`,
     `env` and `fs`;
   - `report.ts`, `redact.ts`, `schemas.ts` (config, ruleset and report schemas) and `cli.ts`.

   `admin-sign-in` and `emdash-secrets` are not kept. One confirms EmDash's first setup, which is done once; the
   other confirms secrets, which the clause does not name.
2. **Renumber 1 to 8,** keeping the old relative order: `preview-access` 1, `contact-bindings` 2,
   `contact-email` 3, `live-hosts` 4, `content-database` 5, `media-bucket` 6, `session-store` 7, `admin-access` 8.
   Gaps would point to a runbook that no longer exists.
3. **Drop the registry fields that belonged to the setup walkthrough:** `phase`, `requirements` (old spec FR ids)
   and `dependsOn`. No kept check calls another item's check, so nothing reads `dependsOn`. The kept checks gate
   on credentials themselves, through `requireCloudflareAccess` and `requireCms`. `principles`, `needsDon`,
   `purpose`, `where`, `confirmedBy` and `secrets` stay.
4. **Drop `--no-network`.** It skipped every item except `local-tools` and `local-credentials`. All eight kept
   items need the network, so the flag would skip everything. `--json` and `--item` stay.
5. **Drop the `waiting` status.** `types.ts:36` already says "no check currently produces this status", and no
   kept check produces it.
6. **Trim the secrets manifest** to the names the kept items list or read: `CLOUDFLARE_API_TOKEN`,
   `CLOUDFLARE_ACCOUNT_ID`, `TURNSTILE_SECRET_KEY` and `PUBLIC_TURNSTILE_SITE_KEY`. Delete the manifest drift
   tests: workflows, `.env.example`, `wrangler.jsonc` `secrets.required` and the gh keyring, each against the
   manifest. They held a setup inventory that Decision 5 drops, and the source files still say which names exist.
   Redaction keeps reading the manifest.
7. **Delete `setup/dns-baseline.json`,** its schema and its tests. Only the `dns-records-parity` check read them.
   - `setup/config.json` stays. `astro.config.mjs`, `scripts/deploy/preview.ts`, `scripts/site-check/preview.ts`
     and the kept checks read it.
   - `setup/github-ruleset.json` stays (Principle II and Decision 5).
8. **Keep the ruleset test in `tests/unit/setup/drift.test.ts`** rather than move it to a new file. It is less
   churn, and the coverage stays where `docs/testing.md` already points.
9. **Where the still-true facts from `docs/setup.md` go.** One new `docs/operations.md` section, `## Live check`,
   of no more than about 120 lines. It says what `pnpm setup:check` confirms and what the read-only token needs.
   Under one short `###` heading per area, it records the dashboard settings still in force:
   - Workers Builds: the build, deploy and preview commands, and Worker Previews on.
   - Pipeline secrets: `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` in Actions and in Dependabot.
   - Preview Access: "Previews only", `X-Robots-Tag` as the second layer, and never a robots `Disallow`.
   - The contact pieces: the D1 pair in WNAM, the Turnstile widget and its hostnames, the secret and site-key
     names.
   - Zone HSTS: the values, and that the two fallbacks stay identical.
   - The bare-domain redirect rule and the proxied `AAAA 100::` placeholder.
   - Email Routing on drc.dev, with the verified destination.
   - The CMS resource names: D1, R2 and KV, each for production and preview.
   - The two Access applications: the admin, and media with Bypass.
   - The Web Analytics site.

   The walkthrough steps, the one-time switches, the live swap, the rollback and the CMS resource creation script
   are history and are not moved. Git keeps them.
10. **Docs links from the check.** `docsLink()` returns `docs/operations.md#live-check` for every item, so there is
    one anchor rather than eight. `scripts/site-check/preview.ts` points its two messages at
    `docs/operations.md#pipeline-secrets`, the `###` heading in that section.
11. **`CLAUDE.md` line 36,** "(the setup check reads as Don)". With eight items, the only GitHub read is still
    `preview-access` listing open pull requests, which any signed-in account can do. The four added checks read
    Cloudflare only. The parenthetical is no longer the reason to switch back, so W7 removes it and keeps the
    instruction itself.
12. **The D1 row has no PR number.** W9 writes "Done: …". After `gh pr create` and before arming auto-merge, the
    orchestrator may change it to "Done in #<PR>: …" in one more commit to match C2 and C3. The PR body notes
    this either way.
13. **`docs/testing.md`.** No test layer moves. Two facts change: the unit file count on line 15, and the
    always-run note at lines 210 to 212, which names the setup-check tests and says they hold `.github/`,
    `setup/` and CODEOWNERS in step. After the cut they hold the ruleset and `setup/config.json` only. W7
    corrects both.
14. **New next action for the three CMS resource checks** (replacing "run `scripts/setup/cms-resources.sh`"):
    create the missing resource by its fixed name in the Cloudflare dashboard (D1 in WNAM, R2 or KV, each for
    production and preview). For D1 and KV, also copy its ID into `wrangler.jsonc`. It starts with an imperative
    verb, as `next-action.test.ts` requires, and names no script.

## Work items

Each item ends with `bash scripts/run-guarded.sh 600 pnpm run verify:quick` green, plus the targeted Vitest
files named in it, run under the guard.

### W1: Delete the address comparison

- [x] Delete `scripts/site-check/reference.ts`, `scripts/site-check/cli.ts`, `tests/unit/site-check/capture.test.ts`,
  `compare.test.ts` and `cli.test.ts`.
- Files: those five. Check three things first:
  - Nothing else imports them: `git grep -n "site-check/reference\|site-check/cli"` outside the old records and
    `docs/complexity-review.md` must list only these files.
  - No `package.json` script or workflow runs them.
  - `tests/fixtures/site-check/*` is still read by `crawl.test.ts` or the e2e crawl. Keep every fixture that is
    read.
- Test: `no behaviour: n/a (deletes code that nothing runs, with the tests of that code only)`. Coverage mapping:
  - `capture`, `compare` and `cli.test.ts` assert only `reference.ts` and `cli.ts`. They cover nothing in
    `crawl.ts`; `crawl.test.ts` covers it.
  - `cli.test.ts:165` reads `src/config/redirects.ts` to feed the comparison. The redirects themselves are covered
    by `tests/unit/site/redirects.test.ts`, which is unchanged.

  Run `tests/unit/site-check/` after the deletion.

### W2: Cut the setup registry to the eight kept checks

- [x] Cut `scripts/setup-check/items.ts` to the eight items of decision 1, numbered 1 to 8 (decision 2). Delete the
  other 16 checks and their tests. Remove `--no-network` (decision 4).
- Files to delete, as `scripts/setup-check/checks/<id>.ts` and `tests/unit/setup-check/checks/<id>.test.ts`:
  - local: `local-tools`, `local-credentials`;
  - zone and Worker: `cloudflare-zone`, `dns-records-parity`, `mail-records`, `cloudflare-worker`;
  - GitHub: `github-machine-account`, `github-secret-scanning`, `github-ci-workflow`, `github-codeowners`,
    `github-main-protection`;
  - pipeline: `workers-builds`, `pipeline-secrets`;
  - the rest: `web-analytics`, `emdash-secrets`, `admin-sign-in`.
- Files to edit:
  - `items.ts`: eight seeds; keep `principles`, `secrets` and `needsDon`. Leave `phase`, `requirements` and
    `dependsOn` in place for W3 so the types still compile. Drop `dependsOn` entries that name deleted items
    (`local-credentials`, `cloudflare-worker`, `content-database`, `emdash-secrets`).
  - The `ITEM` order constants in the eight kept checks.
  - `checks/cms-shared.ts`: drop `CMS_SECRET_NAMES` and anything else only `emdash-secrets` or `admin-sign-in`
    used. Keep `SCRIPT` until W5.
  - `checks/contact-shared.ts`: keep what the eight import.
  - `tests/unit/setup-check/checks/{cms-helpers,contact-helpers,test-helpers}.ts`: trim to what the kept tests
    use.
  - `tests/unit/setup-check/next-action.test.ts`: keep the scenarios of the eight kept checks.
  - `tests/unit/setup-check/cli.test.ts`: delete the three `--no-network` tests and the `noNetworkContext`
    describe block, and change `parseArgs` "parses --json and --no-network" to `--json` only.
  - `scripts/setup-check/cli.ts`: remove `--no-network`, `LOCAL_ONLY_IDS`, `NO_NETWORK_REASON` and
    `noNetworkContext`.
  - The order and step expectations in the eight kept check tests, and in `report.test.ts` ("Step N of 18"
    becomes the new total).
  - `tests/unit/setup/items.test.ts`: rewrite it to the invariants that still apply:
    - exactly 8 items with these ids;
    - unique ids, and ascending orders from 1;
    - each check is a function;
    - each `secrets` entry is in the manifest;
    - "the contact bindings item's where text restates the region (FR-027a)", kept as is;
    - until W6, every item has a `docs/setup.md` anchor.

    Delete the item-specific tests for removed items, and the tests for the `phase` and `dependsOn` fields.
  - `tests/unit/setup/drift.test.ts`: delete the "registry <-> docs/setup.md one-to-one coverage" block. Its
    reverse direction fails once 16 sections lose their item, and the forward direction stays in `items.test.ts`
    until W6.
- Test: existing tests, kept or trimmed. Coverage mapping:
  - Each deleted `checks/*.test.ts` covers only its deleted check (Decision 5).
  - The eight kept check tests stay, changing only their order and step numbers.
  - The `next-action.test.ts` "imperative verb" rule keeps running over every kept check.
  - The `--no-network` tests go with the flag.
  - The `dependsOn` prerequisite test in `cli.test.ts` (line 142) uses fake items. Delete it in W3 with the
    field, or keep it until then.
  - `tests/unit/site/redirects.test.ts` still imports `GHOST_PROBE` from `live-hosts.ts`. Run it.
- Before deleting, confirm with grep (`check as`) that no kept check calls another item's check. If one does,
  stop and report.
- Run `tests/unit/setup-check/`, `tests/unit/setup/` and `tests/unit/site/redirects.test.ts`.

### W3: Cut the providers and types to what the eight checks read

- [x] Remove every provider reader, type and status that the kept code no longer uses.
- Files:
  - `providers/cloudflare.ts`: keep the 15 readers of acceptance 4 and their helpers, including the
    token-redacting error wrapper. Remove `verifyToken`, `getZone`, `listDnsRecords`, `getWorkersSubdomain`,
    `listWebAnalyticsSites` and `readEmdashSetupState`, and the `EMDASH_SETUP_SQL` and `EMDASH_USERS_SQL`
    constants. `APPLIED_MIGRATIONS_SQL` stays.
  - `types.ts`:
    - `CloudflareReader`, cut to the 15 readers;
    - `ProviderContext` without `dns`;
    - `SetupItem` without `phase`, `requirements` and `dependsOn` (decision 3);
    - remove `ItemPhase`, the DNS types, `MajorGateReview` and any other type left unreferenced.
  - Delete `providers/dns.ts` and `tests/unit/setup-check/providers/dns.test.ts`.
  - `providers/github.ts`: keep `api` and drop `authStatus` if no kept check uses it.
  - `providers/fs.ts`: fix its `docs/setup.md` comment.
  - `cli.ts` `createDefaultContext`.
  - `items.ts`: the `ItemSeed` fields.
  - The `waiting` status (decision 5) in `types.ts`, `report.ts` and `schemas.ts`, and in their tests:
    - `report.test.ts`, the "waiting status" block;
    - `schemas.test.ts`, the "checkReportSchema: the waiting status" block;
    - `redact.test.ts`, "waiting report output". Its redaction assertion moves first to a non-waiting result in
      the same file.
  - `tests/unit/setup-check/providers/contact-readers.test.ts`: keep every block except any that tests a removed
    reader.
  - `tests/unit/setup-check/providers/read-only.test.ts`:
    - change "providers/ contains github, cloudflare, dns, http, env, fs" to drop `dns`;
    - keep "only sends a fixed set of SELECT constants to the D1 query endpoint", with the set cut to
      `APPLIED_MIGRATIONS_SQL`;
    - keep every other read-only test.
  - `tests/unit/setup-check/providers/behaviour.test.ts`: keep it, and change only the calls to removed readers,
    if any, to a kept reader.
  - `tests/unit/setup-check/checks/test-helpers.ts` fakes; `cli.test.ts` `fakeItem` and the `dependsOn` test.
  - `tests/unit/setup/items.test.ts`: drop the `phase` and `dependsOn` assertions if W2 left any.
- Test: existing tests, kept or trimmed. Coverage mapping:
  - Read-only guard: the regex tests still run over the whole of `cloudflare.ts`, `github.ts` and `http.ts`, so
    they still guard every reader that is left. The SELECT test still guards the one D1 query left.
  - `dns.test.ts` covers only the deleted `dns.ts`.
  - The removed readers had tests only through deleted checks, or in blocks that go with them.
  - Token redaction in provider errors stays in `behaviour.test.ts` and "new reader failures are
    ProviderAccessError".
- Run `tests/unit/setup-check/` and `tests/unit/setup/`, then `pnpm run typecheck` (inside `verify:quick`).

### W4: Cut the secrets manifest, schemas and setup data; keep the ruleset test

- [x] Trim the secrets manifest, delete the DNS baseline, and leave the ruleset test alone.
- Files:
  - `scripts/setup-check/secrets.ts`: cut it to the four entries of decision 6, with `usedBy` set to the kept ids.
    Cut the `SecretStore` values in `types.ts` to match.
  - `scripts/setup-check/schemas.ts`: drop `dnsBaselineSchema`.
  - `cli.ts` `validateSetupJson`: drop the `setup/dns-baseline.json` entry.
  - Delete `setup/dns-baseline.json` and `tests/unit/setup/dns-baseline-schema.test.ts`.
  - `tests/unit/setup/schemas.test.ts`: delete the `dnsBaselineSchema` describe block. Keep the `configSchema`,
    `githubRulesetSchema` and `checkReportSchema` blocks.
  - `tests/unit/setup/drift.test.ts`: delete the "secret/variable names <-> manifest drift" and "Worker secrets
    <-> manifest drift" blocks, and the imports they alone used. Keep "ruleset contexts <-> CI job names" and
    "committed ruleset is a complete PUT body" unchanged (acceptance 5).
  - `tests/unit/setup-check/report.test.ts`: keep every redaction test unchanged. `TURNSTILE_SECRET_KEY` stays in
    the manifest, so the Worker secret canary test still holds.
  - `cli.test.ts` "exits 2 when a committed setup/*.json file is invalid": point it at `setup/config.json` or the
    ruleset if it uses the DNS baseline.
- Test: existing tests, kept or trimmed. Coverage mapping:
  - The ruleset-vs-CI and complete-PUT-body tests are unchanged.
  - The config and ruleset schema tests are unchanged.
  - Redaction stays in `report.test.ts` and `cli.test.ts`.
  - `items.test.ts` "every secrets entry exists in the manifest" still holds the kept items to the trimmed
    manifest.
  - The manifest drift tests and the DNS baseline tests go with the inventory and the check they fed
    (decisions 6 and 7).
- Run `tests/unit/setup/` and `tests/unit/setup-check/`.

### W5: Delete the run-once CMS resources script and reword the three next actions

- [x] Reword the next action of `content-database`, `media-bucket` and `session-store` (decision 14), test-first.
  Then delete `scripts/setup/cms-resources.sh` (and with it `scripts/setup/`) and
  `tests/scripts/cms-resources.test.ts`.
- Order:
  1. In `tests/unit/setup-check/checks/{content-database,media-bucket,session-store}.test.ts`, swap each
     assertion that matches `/cms-resources\.sh/` for one that matches the resource name and "dashboard", and
     add `not.toMatch(/cms-resources/)`. Run them and see them fail.
  2. Change the three checks, and the `SCRIPT` constant in `checks/cms-shared.ts`, which goes.
  3. Change the three `where` texts in `items.ts` so they no longer name the script.
  4. Run the tests and see them pass.
  5. Delete the script and its test.
- Files:
  - Those named above.
  - `tests/unit/ci/changed-paths.test.ts:292`: change the mixed-change example path to another `scripts/` path
    that still exists, such as `scripts/run-guarded.sh`.
  - The `vitest.config.ts:18` comment: drop `scripts/setup` from the list.
- Check first: the script's guard refuses every branch but `053-emdash-install` (line 50), which merged long ago,
  so the script can no longer run.
- Test: new assertions first, at the unit layer, as the primary layer (the next-action text is check output).
  The script deletion itself is `no behaviour: n/a (deletes a script that cannot run, with its own test)`.
  Coverage mapping:
  - `cms-resources.test.ts` covers only the deleted script.
  - The three next-action assertions move from "names the script" to "names the resource and the dashboard", in
    the same files.
  - The `next-action.test.ts` imperative-verb rule still covers them.
  - The `changed-paths.test.ts` case keeps asserting that a mixed `src/` and `scripts/` change runs the script
    tests, with a path that still exists.
- Run the three check tests, `tests/unit/setup-check/next-action.test.ts` and
  `tests/unit/ci/changed-paths.test.ts`. `test:scripts` loses one file; run it under the guard
  (`bash scripts/run-guarded.sh 300 pnpm run test:scripts`).

### W6: Move the facts still in force into `docs/operations.md` and point the code at them

- [x] Add the `## Live check` section to `docs/operations.md` (decision 9) and repoint every code and test link
  that names `docs/setup.md`.
- Files:
  - `docs/operations.md`:
    - The new section. Read `docs/setup.md` in full for the facts, and move only what is still true. Do not
      state a fact twice: point to "Edge protections" rather than repeat it.
    - Lines 45 and 46 say "24-item registry" and "`pnpm setup:check` does not check them". Reword them
      without the count.
    - Line 67 says "item 14 in `docs/setup.md`". Point it to the new section.
    - Line 334 says "setup item 3". Name the zone's Free plan without the item number.
  - `scripts/setup-check/checks/shared.ts` `docsLink()`: return `docs/operations.md#live-check` (decision 10).
  - `items.ts`: the eight `where` texts, without `docs/setup.md` anchors.
  - The `DOCS` constants and inline `docs/setup.md#…` strings in the kept checks. These include
    `content-database`, `media-bucket` and `session-store`, which cite `#local-credentials`.
  - `scripts/site-check/preview.ts` lines 62 and 117 become `docs/operations.md#pipeline-secrets`, with the
    matching `tests/unit/site-check/preview.test.ts:115` expectation.
  - The `report.test.ts` docs format test.
  - `tests/unit/setup/items.test.ts`: delete the "every item has a matching docs/setup.md anchor" test (W2 kept
    it for now).
  - These comments: point them to the new section or drop the citation.
    - `scripts/deploy/preview.ts:3`
    - `scripts/deploy/production.ts:3`
    - `src/lib/site-origin.ts:2`
    - `tests/unit/site/headers.test.ts:126`
  - `schemas.test.ts` fixture strings `docs/setup.md#local-tools` and `#example-item`: use
    `docs/operations.md#live-check`.
- Test: `no behaviour: n/a (docs and link text)` for the docs. The link strings are behaviour of the check's
  output, so they are covered by updating the existing assertions in `report.test.ts` and `preview.test.ts` to the
  new target. Coverage mapping: the anchor test in `items.test.ts` goes with the runbook it checked. The
  replacement is `tests/unit/site/docs-named-paths.test.ts`, which checks every path a doc names. The anchor
  target itself is not tested; C3 removed the doc-wording tests on purpose.
- Run `tests/unit/setup-check/`, `tests/unit/setup/`, `tests/unit/site-check/preview.test.ts` and
  `tests/unit/site/`.

### W7: Retire `docs/setup.md` and clear the remaining references

- [x] Delete `docs/setup.md` and remove the last references to it.
- Files:
  - `docs/setup.md` (delete).
  - `tests/unit/site/docs-named-paths.test.ts:29-30`: remove the `being` and `version` exemptions, as their own
    comments say.
  - `tests/unit/ci/changed-paths.test.ts:42`: the `UNSAFE` list holds made-up paths; change `docs/setup.md` to
    another docs path such as `docs/operations.md`.
  - `docs/testing.md` (decision 13):
    - Line 15: the unit file count, counted the way that line counts it.
    - Lines 210 to 212: the setup-check tests now hold `setup/github-ruleset.json` against CI and validate
      `setup/config.json`, and the `github-*` tests and the CODEOWNERS claim are gone.
  - `CLAUDE.md:36`: remove "(the setup check reads as Don)" (decision 11).
  - Run the acceptance 6 grep and fix any hit that is left.
- Test: `no behaviour: n/a (docs)`. `docs-named-paths.test.ts` must stay green without the two exemptions,
  which shows that no doc still uses those words as a script name.
- Run `tests/unit/site/docs-named-paths.test.ts` and `tests/unit/ci/changed-paths.test.ts`.

### W8: Check the constitution clause against the kept checks

- [x] Confirm, with no edit to the constitution, that each thing Principle IV, bullet 7, names is still confirmed
  by a kept check, as the table under Principles touched, IV, says.
- For each row of that table, name the kept check file and the line that reads it, and list the service-token
  gap. Put the result in the PR body under "Constitution" so Don sees the one gap.
- If a row other than service tokens turns out not to be confirmed, stop and report; do not add a check.
- Files: none changed.
- Test: `no behaviour: n/a (a read-only check of the tree; nothing changes)`.

### W9: Measure and update row D1

- [x] Run every acceptance command, and replace the "Removes or saves" cell of row D1 in
  `docs/complexity-review.md`, keeping the text there. Follow it, as C2 and C3 do, with "Done: …" (decision 12),
  covering:
  - What went: the address comparison, `cms-resources.sh`, `docs/setup.md`, `setup/dns-baseline.json`, and 16 of
    the 24 setup items.
  - What stayed: the eight live checks (Decision 5's four, plus the four that keep Principle IV, bullet 7, true,
    by Don's choice on 9 December 2026) and the ruleset test.
  - The measured lines removed: code, tests and docs, each from `git diff --stat origin/main...HEAD` restricted
    to those paths.
  - Where the row was wrong: see "Claims in row D1 checked against the tree" below.
  - The facts moved into `docs/operations.md`, "Live check".
  - That no kept check confirms the service token.
- Leave row C3 alone: its "D1 retires it" stays true.
- `pnpm setup:check` live run (acceptance 10): the orchestrator runs it read-only if `.env` is present in the
  worktree. Otherwise it is `[PREVIEW-CHECK]`: Don runs `pnpm setup:check` once after the merge and sees 8
  items, all complete.
- Test: `no behaviour: n/a (docs)`.

## Claims in row D1 checked against the tree

- "The address comparison (`scripts/site-check/reference.ts`, `cli.ts`)": true. Only `cli.ts` imports
  `reference.ts`, and no script or workflow runs `cli.ts`. `crawl.ts` and `preview.ts` are live and stay.
- "`scripts/setup/cms-resources.sh`, which refuses any branch but one that has merged": true. Line 50 refuses
  every branch but `053-emdash-install`.
- "About 2,350 lines of code and 3,000 of tests": not right. The plain deletions are 655 lines of code (412 + 243)
  and 1,028 of tests (638 + 390). The setup-check cut, at eight items, adds about 2,000 more lines of code and
  2,500 of tests (an estimate; W9 measures it). The row also leaves out `docs/setup.md` (1,022 lines, which C3
  hands to D1) and `setup/dns-baseline.json` (131).
- The row does not say that the kept checks must still confirm the account setup that Principle IV, bullet 7,
  names. Don settled that by keeping four more checks.

## Risks

- **Lost live guards.** Sixteen live checks stop guarding the account (see the follow-ups). Decision 5 accepts
  this. The committed ruleset and its test still catch a drift in the file, but not a change made in GitHub's
  settings.
- **Service tokens unconfirmed.** Principle IV, bullet 7, names them, and no kept check reads them. The PR body
  says so; Don decides whether that needs anything.
- **Facts lost with `docs/setup.md`.** Mitigation: W6 reads the whole runbook before W7 deletes it, and review
  checks that each fact still in force is in `docs/operations.md`.
- **Context size.** W2 and W3 are the largest items, with many deletions and a handful of edits. If a subagent's
  context runs short, it commits what is green and says what is left, as the frame says.
- **Shared files across items.** W2 to W6 all edit some of `items.ts`, `cli.ts`, `cms-shared.ts`,
  `report.test.ts` and `items.test.ts`. The items run in sequence on one branch, so they do not conflict.
- **`verify:quick` load.** Sibling worktrees may hold the Playwright ports. That does not affect
  `verify:quick`, but the full gate may need CI (memory: CI verify when local is load-bound).
