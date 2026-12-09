# Chore plan: delete-migration-tooling (complexity review D1)

Branch: `chore/delete-migration-tooling`, from `origin/main` at 226bc466 (after #281). There is no issue for
D1. The source is row D1 of `docs/complexity-review.md` and Decision 5 in that file's Decisions table, which
Don settled on 8 December 2026. The last sentence of row C3 says D1 also retires `docs/setup.md`.

## Goal

This chore removes the tooling the move to EmDash left behind and cuts the setup check down to the live check
Don asked for in Decision 5. It deletes the address comparison (`scripts/site-check/reference.ts` and `cli.ts`,
with their three test files) and the run-once `scripts/setup/cms-resources.sh` with its test. It cuts the setup
check (`pnpm setup:check`) from 24 items to the four Decision 5 names: the hosts answer (`live-hosts`), Access
is in front of the previews (`preview-access`) and the admin (`admin-access`), and contact email is routed
(`contact-email`). It drops the provider code, types, schemas, data and tests that only the removed items used.
The test that holds `setup/github-ruleset.json` in step with CI stays. `docs/setup.md` is retired. Facts in it
that are still true move into a short section of `docs/operations.md`, and the D1 row records what was done with
measured figures. Nothing a visitor sees changes.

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
| `docs/setup.md` | 1,022 lines | `wc -l docs/setup.md` |
| `setup/dns-baseline.json` | 131 lines | `wc -l setup/dns-baseline.json` |
| Files that name a removed path | 64 | `git grep -l -e 'docs/setup\.md' -e 'scripts/setup/' -e 'site-check/cli' -e 'site-check/reference' -e 'dns-baseline' -- ':!specs' ':!.specify/chores' ':!.specify/bugs' ':!docs/complexity-review.md' \| wc -l` |

**Mechanical criteria (the review phase checks each one):**

1. **Gone.** None of these exist: `scripts/site-check/reference.ts`, `scripts/site-check/cli.ts`,
   `tests/unit/site-check/{capture,compare,cli}.test.ts`, `scripts/setup/` (the whole directory),
   `tests/scripts/cms-resources.test.ts`, `docs/setup.md`, `setup/dns-baseline.json`,
   `tests/unit/setup/dns-baseline-schema.test.ts`, `scripts/setup-check/providers/dns.ts`, and the 20 check files
   (and their tests) that W2 lists.
2. **Kept.** These still exist and their tests pass: `scripts/site-check/crawl.ts` and `preview.ts`,
   `tests/unit/site-check/{crawl,preview}.test.ts`, `tests/fixtures/site-check/*` (all six are still read by
   `crawl.test.ts` or the e2e crawl), `setup/config.json`, `setup/github-ruleset.json`, and
   `scripts/setup-check/checks/{live-hosts,preview-access,admin-access,contact-email}.ts`.
3. **Four items.** `grep -c '^    id: "' scripts/setup-check/items.ts` prints `4`, the ids being `preview-access`,
   `contact-email`, `live-hosts` and `admin-access`, with orders 1 to 4 in that order.
4. **Cloudflare reader cut down.** The `grep -c` above prints `5`: `listZones`, `getLatestVersionId`,
   `listAccessApplications`, `listEmailRoutingAddresses` and `getEmailRoutingSettings`.
5. **Ruleset test kept.** `tests/unit/setup/drift.test.ts` still holds the two describe blocks "ruleset contexts
   <-> CI job names" and "committed ruleset is a complete PUT body", with their four tests unchanged.
6. **No dangling names.** The "Files that name a removed path" command prints `0`. Old records
   (`specs/`, `.specify/chores/`, `.specify/bugs/`) and `docs/complexity-review.md` are left out of it on purpose.
7. **Smaller.** The setup check code is at most 2,300 lines and its tests at most 3,000 (same commands). These are
   ceilings. W9 records the real figures.
8. **Secrets still redacted.** These tests pass unchanged apart from item ids and numbers: the report redaction
   tests, the `cli.test.ts` test "never prints a CLOUDFLARE_API_TOKEN value", the `redact()` and provider
   error-redaction tests in `providers/behaviour.test.ts`, and the read-only provider tests for the readers
   that are kept.
9. **Green.** `pnpm run verify:quick` passes after every work item. The gate tier is `full` (because of the
   `scripts/` and `tests/` changes), so the full `pnpm run verify` needs Don's go-ahead locally, or CI runs it.
10. **Live run.** `pnpm setup:check` lists 4 items and exits 0 against the real account. The orchestrator runs
    it read-only if the worktree has the `.env` token. Otherwise it goes to Don as a preview check (W9).

## Scope

**In:** the deletions above; cutting the setup check (registry, checks, shared helpers, providers, types, schemas,
secrets manifest, CLI flags and the tests of each); moving the facts from `docs/setup.md` that are still true;
fixing every comment, message, doc and test that names a removed path; updating row D1.

**Out:**
- `scripts/site-check/crawl.ts` exports that only `reference.ts` used. If lint or typecheck does not flag them,
  they stay. Dead code is D2's job.
- Narrowing the read-only Cloudflare token's permissions to what the four checks need. That is a dashboard
  change, and it goes in the PR body as a follow-up for Don.
- `.env.example` and the names in it.
- The `setup:check` script name in `package.json`.
- `docs/complexity-review.md` beyond row D1.
- Any change to the old records.

**Follow-ups (PR body):**
- Don may narrow the read-only token to Zone Read, Zone Settings Read (drc.dev), Workers Scripts Read, Email
  Routing Addresses Read, and Access: Apps and Policies Read.
- The live checks this removes (DNS and mail-record parity, the live branch ruleset and CODEOWNERS, secret
  scanning, Workers Builds, pipeline secrets, Turnstile and contact bindings, Web Analytics, the CMS resources
  and the admin's first setup) no longer guard anything. Decision 5 accepts that loss.

## Principles touched

- **I (Tests and the Release Gate).** No behaviour of the site changes, so no test is written first. The deleted
  tests cover only code that is deleted. Removing those checks is Don's Decision 5; it is not a check weakened to
  get a change through, and no test layer goes away (they are unit tests throughout). Each kept behaviour keeps
  its test; the mapping is in each work item. `verify:quick` passes after each item, and CI runs the full gate.
- **II (Human Review).** `setup/github-ruleset.json` and the test that holds it equal to the CI `verify` job stay
  unchanged.
- **IV (Architecture).** The one-time account setup clause names "one-time account setup by Don that the setup
  check confirms (creating a database, bucket or namespace, the Turnstile widget, Access applications, policies
  and service tokens, Email Routing)". Once the setup check is cut, it no longer confirms databases, buckets,
  namespaces, the Turnstile widget or service tokens. See the `[NEEDS DECISION]` under W8.
- **VI (Privacy and Secrets).** The output is still redacted. The kept checks read the names
  `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` only, and redaction still reads the token's value from the
  trimmed manifest. No secret value is printed or committed.
- **VII (Access and Security).** The two Access checks (admin and previews) stay.
- III, V, VIII and IX are not touched: there is no Astro choice, no content change and no new cost.

## Decisions made in this plan

1. **What Decision 5 keeps.** Four items: `live-hosts`, `preview-access`, `admin-access` and `contact-email`. That
   means the shared helpers they import (`checks/shared.ts`, and `cms-shared.ts` and `contact-shared.ts` cut down
   to the exports the four use), the providers `cloudflare` (5 readers), `github` (for the open pull request in
   `preview-access`), `http`, `env` and `fs`, and `report.ts`, `redact.ts`, `schemas.ts` (config, ruleset and
   report schemas) and `cli.ts`. `admin-sign-in` is not kept: it confirms EmDash's first setup, which is done
   once, and Decision 5 names Access, not sign-in.
2. **Renumber 1 to 4,** keeping the old relative order: `preview-access` 1, `contact-email` 2, `live-hosts` 3,
   `admin-access` 4. Gaps such as 14, 17, 18 and 23 would point to a runbook that no longer exists.
3. **Drop the registry fields that belonged to the setup walkthrough:** `phase`, `requirements` (old spec FR ids)
   and `dependsOn`. No kept check calls another item's check, so nothing reads `dependsOn`. `principles`,
   `needsDon`, `purpose`, `where`, `confirmedBy` and `secrets` stay.
4. **Drop `--no-network`.** It skipped every item except `local-tools` and `local-credentials`. With those gone,
   every remaining item needs the network, so the flag would skip everything. `--json` and `--item` stay.
5. **Drop the `waiting` status** if no kept check produces one (W3 checks this with grep and the type checker).
   If one does, it stays.
6. **Trim the secrets manifest** to the two local-env entries the kept checks read. Delete the manifest drift
   tests (workflows, `.env.example`, `wrangler.jsonc` `secrets.required` and the gh keyring against the
   manifest). They held a setup inventory that Decision 5 drops, and the source files (workflows,
   `.env.example`, `wrangler.jsonc`) still say which names exist. Redaction keeps reading the manifest.
7. **Delete `setup/dns-baseline.json`,** its schema and its tests. Only the `dns-records-parity` check read them.
   `setup/config.json` stays, because `astro.config.mjs`, `scripts/deploy/preview.ts`, `scripts/site-check/preview.ts`
   and the kept checks read it. `setup/github-ruleset.json` stays (Principle II and Decision 5).
8. **Keep the ruleset test in `tests/unit/setup/drift.test.ts`** rather than move it to a new file. It is less
   churn, and the coverage stays where `docs/testing.md` already points.
9. **Where the still-true facts from `docs/setup.md` go.** One new `docs/operations.md` section, `## Live check`,
   of no more than about 100 lines. It says what `pnpm setup:check` confirms and what the read-only token needs.
   Under one short `###` heading per area, it records the dashboard settings still in force:
   - Workers Builds: the build, deploy and preview commands, and Worker Previews on.
   - Pipeline secrets: `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` in Actions and in Dependabot.
   - Preview Access: "Previews only", `X-Robots-Tag` as the second layer, and never a robots `Disallow`.
   - Zone HSTS: the values, and that the two fallbacks stay identical.
   - The bare-domain redirect rule and the proxied `AAAA 100::` placeholder.
   - Email Routing on drc.dev, with the verified destination.
   - The two Access applications: the admin, and media with Bypass.
   - The Turnstile widget hostnames, the Web Analytics site, and the names of the CMS resources.

   The walkthrough steps, the one-time switches, the live swap, the rollback and the CMS resource creation steps
   are history and are not moved. Git keeps them.
10. **Docs links from the check.** `docsLink()` returns `docs/operations.md#live-check` for every item, so there is
    one anchor rather than four. `scripts/site-check/preview.ts` points its two messages at
    `docs/operations.md#pipeline-secrets`, the `###` heading in that section.
11. **`CLAUDE.md` line 36,** "(the setup check reads as Don)". After the cut, the only GitHub read is
    `preview-access` listing open pull requests, which any signed-in account can do. The parenthetical is then
    no longer the reason to switch back, so W7 removes it and keeps the instruction itself. If W2 finds that a
    kept check needs Don's rights, the line stays.
12. **The D1 row has no PR number.** W9 writes "Done: …". After `gh pr create` and before arming auto-merge, the
    orchestrator may change it to "Done in #<PR>: …" in one more commit to match C2 and C3. The PR body notes
    this either way.
13. **`docs/testing.md`.** No test layer moves. Two facts change: the unit file count on line 15, and the
    always-run note at lines 210 to 212, which names the setup-check tests and says they hold `.github/`,
    `setup/` and CODEOWNERS in step. After the cut they hold the ruleset and `setup/config.json` only. W7
    corrects both.

## Work items

Each item ends with `bash scripts/run-guarded.sh 600 pnpm run verify:quick` green, plus the targeted Vitest
files named in it, run under the guard.

### W1: Delete the address comparison

- [ ] Delete `scripts/site-check/reference.ts`, `scripts/site-check/cli.ts`, `tests/unit/site-check/capture.test.ts`,
  `compare.test.ts` and `cli.test.ts`.
- Files: those five. First confirm that nothing else imports them (`git grep -n "site-check/reference\|site-check/cli"`
  outside the old records and `docs/complexity-review.md` must list only these files), that no `package.json`
  script or workflow runs them, and that `tests/fixtures/site-check/*` is still read by `crawl.test.ts` or the
  e2e crawl. Keep every fixture that is read.
- Test: `no behaviour: n/a (deletes code that nothing runs, with the tests of that code only)`. Coverage mapping:
  `capture`, `compare` and `cli.test.ts` assert only `reference.ts` and `cli.ts`. They cover nothing in
  `crawl.ts`; `crawl.test.ts` covers it. `cli.test.ts:165` reads `src/config/redirects.ts` to feed the
  comparison. The redirects themselves are covered by `tests/unit/site/redirects.test.ts`, which is unchanged.
  Run `tests/unit/site-check/` after the deletion.

### W2: Cut the setup registry to the four live checks

- [ ] Cut `scripts/setup-check/items.ts` to `preview-access`, `contact-email`, `live-hosts` and `admin-access`,
  numbered 1 to 4 (decision 2). Delete the other 20 checks and their tests. Remove `--no-network`
  (decision 4).
- Files to delete, as `scripts/setup-check/checks/<id>.ts` and `tests/unit/setup-check/checks/<id>.test.ts`:
  `local-tools`, `local-credentials`, `cloudflare-zone`, `dns-records-parity`, `mail-records`,
  `cloudflare-worker`, `github-machine-account`, `github-secret-scanning`, `workers-builds`,
  `github-ci-workflow`, `github-codeowners`, `github-main-protection`, `pipeline-secrets`, `web-analytics`,
  `contact-bindings`, `content-database`, `media-bucket`, `session-store`, `emdash-secrets` and
  `admin-sign-in`.
- Files to edit:
  - `items.ts`: four seeds; keep `principles`, `secrets` and `needsDon`. Leave `phase`, `requirements` and
    `dependsOn` in place for W3 so the types still compile.
  - The `ITEM` order constants in the four kept checks.
  - `checks/cms-shared.ts`: keep only `PERMISSION_ACCESS`, `SITE_HOST` and `redirectsToAccess`, and drop
    `SCRIPT` and the CMS resource readers.
  - `checks/contact-shared.ts`: keep only what `contact-email`, `admin-access` and `preview-access` import.
  - `tests/unit/setup-check/checks/{cms-helpers,contact-helpers,test-helpers}.ts`: delete or trim to what the
    kept tests use.
  - `tests/unit/setup-check/next-action.test.ts`: keep the scenarios of the four kept checks.
  - `tests/unit/setup-check/cli.test.ts`: delete the three `--no-network` tests and the `noNetworkContext`
    describe block, and change `parseArgs` "parses --json and --no-network" to `--json` only.
  - `scripts/setup-check/cli.ts`: remove `--no-network`, `LOCAL_ONLY_IDS`, `NO_NETWORK_REASON` and
    `noNetworkContext`.
  - The order and step expectations in the four kept check tests, and in `report.test.ts` ("Step N of 18"
    becomes the new total).
  - `tests/unit/setup/items.test.ts`: rewrite it to the invariants that still apply. Those are exactly 4 items
    with these ids; unique ids; ascending orders from 1; each check is a function; each `secrets` entry is in
    the manifest; and, until W6, every item has a `docs/setup.md` anchor. Delete the item-specific tests for
    removed items, and for the `phase` and `dependsOn` fields.
  - `tests/unit/setup/drift.test.ts`: delete the "registry <-> docs/setup.md one-to-one coverage" block. Its
    reverse direction fails once 20 sections lose their item, and the forward direction stays in `items.test.ts`
    until W6.
- Test: existing tests, kept or trimmed. Coverage mapping:
  - Each deleted `checks/*.test.ts` covers only its deleted check (Decision 5).
  - The kept check tests (`live-hosts` 248 lines, `preview-access` 158, `admin-access` 120, `contact-email` 142)
    stay, changing only their order and step numbers.
  - The `next-action.test.ts` "imperative verb" rule keeps running over every kept check.
  - The `--no-network` tests go with the flag.
  - The `dependsOn` prerequisite test in `cli.test.ts` (line 142) uses fake items. Delete it in W3 with the
    field, or keep it until then.
  - `tests/unit/site/redirects.test.ts` still imports `GHOST_PROBE` from `live-hosts.ts`. Run it.
- Before deleting, confirm with grep that no kept check calls another item's check. If one does, stop and report.
- Run `tests/unit/setup-check/`, `tests/unit/setup/` and `tests/unit/site/redirects.test.ts`.

### W3: Cut the providers and types to what the four checks read

- [ ] Remove every provider reader, type and status that the kept code no longer uses.
- Files:
  - `providers/cloudflare.ts`: keep `listZones`, `getLatestVersionId`, `listAccessApplications`,
    `listEmailRoutingAddresses` and `getEmailRoutingSettings`, and their helpers, including the token-redacting
    error wrapper. Drop the D1 query constants.
  - `types.ts`: `CloudflareReader`, `ProviderContext` without `dns`, `SetupItem` without `phase`, `requirements`
    and `dependsOn` (decision 3), `ItemPhase`, the DNS types, `MajorGateReview` and any other type left
    unreferenced.
  - Delete `providers/dns.ts` and `tests/unit/setup-check/providers/dns.test.ts`.
  - `providers/github.ts`: keep `api` and drop `authStatus` if no kept check uses it.
  - `providers/fs.ts`: fix its `docs/setup.md` comment.
  - `cli.ts` `createDefaultContext`.
  - `items.ts`: the `ItemSeed` fields.
  - The `waiting` status in `types.ts`, `report.ts`, `schemas.ts` and their tests (`report.test.ts` "the
    waiting status" block, `schemas.test.ts` "the waiting status" block, `redact.test.ts` "waiting report
    output"). Remove these only if `git grep -n '"waiting"' scripts/setup-check/checks` finds no kept producer
    (decision 5). If the redaction assertion in `redact.test.ts` "waiting report output" goes with the status,
    move it to a non-waiting result in the same file first.
  - `tests/unit/setup-check/providers/contact-readers.test.ts`: keep the describe blocks for
    `listEmailRoutingAddresses`, `getEmailRoutingSettings`, `getLatestVersionId`, and "new reader failures are
    ProviderAccessError".
  - `tests/unit/setup-check/providers/read-only.test.ts`: change "providers/ contains github, cloudflare, dns,
    http, env, fs" to drop `dns`. Delete "only sends a fixed set of SELECT constants to the D1 query endpoint"
    together with the D1 query reader, since no query is left. Keep every other read-only test.
  - `tests/unit/setup-check/providers/behaviour.test.ts`: keep it, and change only the calls to removed
    readers, if any, to a kept reader.
  - `tests/unit/setup-check/checks/test-helpers.ts` fakes; `cli.test.ts` `fakeItem` and the `dependsOn` test.
  - `tests/unit/setup/items.test.ts`: drop the `phase` and `dependsOn` assertions if W2 left any.
- Test: existing tests, kept or trimmed. Coverage mapping:
  - Read-only guard: the regex tests still run over the whole of `cloudflare.ts`, `github.ts` and `http.ts`, so
    they still guard every reader that is left.
  - The deleted `contact-readers` blocks (D1, secrets, crons, build settings, Turnstile, Previews Base) cover
    only deleted readers.
  - `dns.test.ts` covers only the deleted `dns.ts`.
  - Token redaction in provider errors stays in `behaviour.test.ts` and the "new reader failures" block.
- Run `tests/unit/setup-check/` and `tests/unit/setup/`, then `pnpm run typecheck` (inside `verify:quick`).

### W4: Cut the secrets manifest, schemas and setup data; keep the ruleset test

- [ ] Trim the secrets manifest, delete the DNS baseline, and leave the ruleset test alone.
- Files:
  - `scripts/setup-check/secrets.ts`: cut it to the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
    entries, with `usedBy` set to the kept ids and `permissions` set to the five permissions in the Scope
    follow-up. Cut the `SecretStore` values in `types.ts` to match.
  - `scripts/setup-check/schemas.ts`: drop `dnsBaselineSchema`.
  - `cli.ts` `validateSetupJson`: drop the `setup/dns-baseline.json` entry.
  - Delete `setup/dns-baseline.json` and `tests/unit/setup/dns-baseline-schema.test.ts`.
  - `tests/unit/setup/schemas.test.ts`: delete the `dnsBaselineSchema` describe block. Keep the `configSchema`,
    `githubRulesetSchema` and `checkReportSchema` blocks.
  - `tests/unit/setup/drift.test.ts`: delete the "secret/variable names <-> manifest drift" and "Worker secrets
    <-> manifest drift" blocks, and the imports they alone used. Keep "ruleset contexts <-> CI job names" and
    "committed ruleset is a complete PUT body" unchanged (acceptance 5).
  - `tests/unit/setup-check/report.test.ts`: keep the redaction tests. In "collectSecretValues reads every
    manifest secret's current value" the manifest is now shorter; the assertion stays. In "redacts a Worker
    secret value that leaked into any text field of a contact item", swap the Worker secret for the
    `CLOUDFLARE_API_TOKEN` canary if `TURNSTILE_SECRET_KEY` has left the manifest.
  - `cli.test.ts` "exits 2 when a committed setup/*.json file is invalid": point it at `setup/config.json` or the
    ruleset if it uses the DNS baseline.
- Test: existing tests, kept or trimmed. Coverage mapping:
  - The ruleset-vs-CI and complete-PUT-body tests are unchanged.
  - The config and ruleset schema tests are unchanged.
  - Redaction stays in `report.test.ts` and `cli.test.ts`.
  - The manifest drift tests and the DNS baseline tests go with the inventory and the check they fed
    (decisions 6 and 7).
- Run `tests/unit/setup/` and `tests/unit/setup-check/`.

### W5: Delete the run-once CMS resources script

- [ ] Delete `scripts/setup/cms-resources.sh` (and with it `scripts/setup/`) and `tests/scripts/cms-resources.test.ts`.
- Files:
  - Those two.
  - `tests/unit/ci/changed-paths.test.ts:292`: change the mixed-change example path to another `scripts/` path
    that still exists, such as `scripts/run-guarded.sh`.
  - The `vitest.config.ts:18` comment: drop `scripts/setup` from the list.
  - Confirm that `scripts/setup-check/checks/cms-shared.ts` no longer names the script; W2 should have removed it.
- Check first: the script's guard refuses every branch but `053-emdash-install` (line 50), which merged long ago,
  so the script can no longer run.
- Test: `no behaviour: n/a (deletes a script that cannot run, with its own test)`. Coverage mapping:
  `cms-resources.test.ts` covers only the deleted script. The `changed-paths.test.ts` case keeps asserting that a
  mixed `src/` and `scripts/` change runs the script tests, with a path that still exists.
- Run `tests/unit/ci/changed-paths.test.ts`. `test:scripts` loses one file; run it under the guard
  (`bash scripts/run-guarded.sh 300 pnpm run test:scripts`).

### W6: Move the facts still in force into `docs/operations.md` and point the code at them

- [ ] Add the `## Live check` section to `docs/operations.md` (decision 9) and repoint every code and test link
  that names `docs/setup.md`.
- Files:
  - `docs/operations.md`: the new section. Read `docs/setup.md` in full for the facts, and move only what is still
    true. Do not state a fact twice: point to "Edge protections" rather than repeat it. Lines 45 and 46 say
    "24-item registry" and "`pnpm setup:check` does not check them"; reword them without the count. Line 67
    says "item 14 in `docs/setup.md`"; point it to the new section. Line 334 says "setup item 3"; name the
    zone's Free plan without the item number.
  - `scripts/setup-check/checks/shared.ts` `docsLink()`: return `docs/operations.md#live-check` (decision 10).
  - `items.ts`: the four `where` texts, without `docs/setup.md` anchors.
  - The `DOCS` constants in the kept checks.
  - `scripts/site-check/preview.ts` lines 62 and 117 become `docs/operations.md#pipeline-secrets`, with the
    matching `tests/unit/site-check/preview.test.ts:115` expectation.
  - The `report.test.ts` docs format test.
  - `tests/unit/setup/items.test.ts`: delete the "every item has a matching docs/setup.md anchor" test (W2 kept
    it for now).
  - The comments in `scripts/deploy/preview.ts:3`, `scripts/deploy/production.ts:3`, `src/lib/site-origin.ts:2`
    and `tests/unit/site/headers.test.ts:126`: point them to the new section or drop the citation.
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

- [ ] Delete `docs/setup.md` and remove the last references to it.
- Files:
  - `docs/setup.md` (delete).
  - `tests/unit/site/docs-named-paths.test.ts:29-30`: remove the `being` and `version` exemptions, as their own
    comments say.
  - `tests/unit/ci/changed-paths.test.ts:42`: the `UNSAFE` list holds made-up paths; change `docs/setup.md` to
    another docs path such as `docs/operations.md`.
  - `docs/testing.md`: line 15, the unit file count, counted the way that line counts it. Lines 210 to 212: the
    setup-check tests now hold `setup/github-ruleset.json` against CI and validate `setup/config.json`, and the
    `github-*` tests and the CODEOWNERS claim are gone (decision 13).
  - `CLAUDE.md:36`: remove "(the setup check reads as Don)" if decision 11 holds.
  - Run the acceptance 6 grep and fix any hit that is left.
- Test: `no behaviour: n/a (docs)`. `docs-named-paths.test.ts` must stay green without the two exemptions,
  which shows that no doc still uses those words as a script name.
- Run `tests/unit/site/docs-named-paths.test.ts` and `tests/unit/ci/changed-paths.test.ts`.

### W8: Make the constitution's account setup clause true again [NEEDS DECISION]

- [ ] Depends on Don's answer below.
- Principle IV, bullet 7, exempts "one-time account setup by Don that the setup check confirms (creating a
  database, bucket or namespace, the Turnstile widget, Access applications, policies and service tokens, Email
  Routing)". After W2, the setup check confirms the Access applications and policies and Email Routing only.
  Options:
  1. **(Recommended)** Amend the clause in this PR with the `speckit-constitution` skill: drop "that the setup
     check confirms" and keep the list, so the exemption covers the same one-time setup it does now. The skill
     sets the version; expected 6.1.1 as a wording fix. Files: `.specify/memory/constitution.md`. Test:
     `no behaviour: n/a (constitution wording)`.
  2. Keep four more checks (`content-database`, `media-bucket`, `session-store`, `contact-bindings`) so the
     clause stays true. This goes against Decision 5's "small live check".
  3. Leave the constitution as it is. The PR body records the stale clause as a follow-up for its own
     amendment PR.

### W9: Measure and update row D1

- [ ] Run every acceptance command, and replace the "Removes or saves" cell of row D1 in
  `docs/complexity-review.md`, keeping the text there. Follow it, as C2 and C3 do, with "Done: …" (decision 12),
  covering:
  - What went: the address comparison, `cms-resources.sh`, `docs/setup.md`, `setup/dns-baseline.json`, and 20 of
    the 24 setup items.
  - What stayed: the four live checks and the ruleset test.
  - The measured lines removed: code, tests and docs, each from `git diff --stat origin/main...HEAD` restricted
    to those paths.
  - Where the row was wrong: see "Claims in row D1 checked against the tree" below.
  - The facts moved into `docs/operations.md`, "Live check".
  - The outcome of W8.
- Leave row C3 alone: its "D1 retires it" stays true.
- `pnpm setup:check` live run (acceptance 10): the orchestrator runs it read-only if `.env` is present in the
  worktree. Otherwise it is `[PREVIEW-CHECK]`: Don runs `pnpm setup:check` once after the merge and sees 4
  items, all complete.
- Test: `no behaviour: n/a (docs)`.

## Claims in row D1 checked against the tree

- "The address comparison (`scripts/site-check/reference.ts`, `cli.ts`)": true. Only `cli.ts` imports
  `reference.ts`, and no script or workflow runs `cli.ts`. `crawl.ts` and `preview.ts` are live and stay.
- "`scripts/setup/cms-resources.sh`, which refuses any branch but one that has merged": true. Line 50 refuses
  every branch but `053-emdash-install`.
- "About 2,350 lines of code and 3,000 of tests": not right. The plain deletions are 655 lines of code (412 + 243)
  and 1,028 of tests (638 + 390). The setup-check cut adds about 3,000 more of code and 3,500 of tests (an
  estimate; W9 measures it). The row also leaves out `docs/setup.md` (1,022 lines, which C3 hands to D1) and
  `setup/dns-baseline.json` (131).
- The row does not say that cutting the setup check makes a constitution clause untrue (W8).

## Risks

- **Lost live guards.** Twenty live checks stop guarding the account, among them DNS and mail-record parity, the
  live branch ruleset, CODEOWNERS on GitHub and the CMS resources. Decision 5 accepts this. The committed
  ruleset and its test still catch a drift in the file, but not a change made in GitHub's settings.
- **Facts lost with `docs/setup.md`.** Mitigation: W6 reads the whole runbook before W7 deletes it, and review
  checks that each fact still in force is in `docs/operations.md`.
- **Context size.** W2 and W3 are the largest items, with many deletions and a handful of edits. If a subagent's
  context runs short, it commits what is green and says what is left, as the frame says.
- **Shared files across items.** W2, W3, W4 and W6 all edit `items.ts`, `cli.ts`, `report.test.ts` and
  `items.test.ts`. The items run in sequence on one branch, so they do not conflict.
- **`verify:quick` load.** Sibling worktrees may hold the Playwright ports. That does not affect
  `verify:quick`, but the full gate may need CI (memory: CI verify when local is load-bound).
