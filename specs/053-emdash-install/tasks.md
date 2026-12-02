# Tasks: EmDash installed, with its content model, admin and resources

**Input**: design documents in `specs/053-emdash-install/` (spec.md, plan.md, research.md,
data-model.md, quickstart.md, contracts/, checklists/)
**Branch**: `053-emdash-install` | **Issue**: #218 (roadmap slice 5)

**Tests are mandatory.** The constitution (Principle I, test-first) overrides the template's
"optional" wording. Every test task below is ordered before the implementation it covers, names
its one primary layer (layer names from `docs/testing.md` "Where a test goes"; per-behaviour
choices from research R12), and gives the reason for any second layer. **Each test task ends with:
run the test and see it fail for the stated reason before starting the implementation task it
covers.** Record the failure in the task notes.

**Format**: `- [ ] T### [P?] [Story?] Description with file path`. `[P]` means a different file
and no dependency on an unfinished task.

**Story map** (spec.md): US1 = Don signs in to the admin on production (P1). US2 = visitors see
no change (P1). US3 = Don signs in on a preview (P2). US4 = new resources through the setup
walkthrough (P2). US5 = the content model is written down and reviewable (P3).

**Conventions for every task**

- Toolchain rules are in `CLAUDE.md`: run `node -v` first, and
  `source ~/.nvm/nvm.sh && nvm use` in the same command if it is not the `.nvmrc` version. Bound
  long runs with `perl -e 'alarm N; exec @ARGV' <cmd...>`.
- **Visual baselines:** the plan says nothing a visitor sees changes. No task updates a baseline,
  a snapshot or a budget threshold. If a visual, budget or CSP test fails, that is a finding to
  fix in the code, never in the test (R14).
- **Nothing is pushed before Phase 7 is complete.** No preview of this branch may exist before the
  Access applications and the resources do (FR-022). Commits are local only until Phase 8 ends.
- **`[PREVIEW-CHECK]`** items follow `.claude/skills/_shared/preview-check.md`: subagents leave
  them unticked and list them in their summary; the orchestrator puts them in the PR body.
- **Test-first red state.** Before the hand-off, the changed-paths gate is green except one test:
  W6 ("real IDs") in `tests/unit/site/config-files.test.ts`. Phases 2 to 6 end with that one known
  red test and nothing else.

## Phase 1: Setup and install

**Purpose**: the dependencies, gated on time. The gate at the end of this phase is the existing
suites still passing; nothing new is red because no test has been added yet.

- [ ] T001 Time gate. Run `date -u`. pnpm's release-age rule admits `emdash` 1.7.0 and
  `@emdash-cms/cloudflare` 1.7.0 only from **2026-12-02 19:42 UTC**. If the time is earlier, stop
  and report that Phase 1 is waiting for the window; do not continue and do not work around it.
  **No release-age exclusion (`minimumReleaseAgeExclude`) may be added** to `pnpm-workspace.yaml`,
  `package.json` or anywhere else.
- [ ] T002 After T001 passes, install with exact pins in `package.json` and `pnpm-lock.yaml`:
  `pnpm add -E emdash@1.7.0 @emdash-cms/cloudflare@1.7.0 @astrojs/react@7.1.9 react@19.3.1 react-dom@19.3.1`
  and `pnpm add -DE @types/react@19.3.3 @types/react-dom@19.3.0` (quickstart step 1). Expected: no
  release-age refusal. Confirm `git diff` on the pnpm config shows no exclusion. Record any peer
  warning in the task notes. `@astrojs/cloudflare` and Wrangler stay unchanged (R1).
- [ ] T003 [P] Add `.emdash/migrations.json` to `/.gitignore` (F1).
- [ ] T004 Run `pnpm install --frozen-lockfile` and the cheapest existing check (`pnpm run lint` and
  the `unit` project) to confirm the install broke nothing before any configuration changes. Commit
  locally.

**Checkpoint**: dependencies present, no config changed, existing suites green.

## Phase 2: Configuration, Worker entry and headers (US2, US1, US3)

**Purpose**: EmDash is wired in with placeholder IDs, and nothing public reads the CMS. This phase
ends with exactly one known red test: W6.

**Independent test**: the unit tests for W1 to W12, A1 to A5, E1, M1 to M3, N1, D1, F1, F2 pass
except W6; the E2E specs `admin`, `no-content-reads` and `header-contract` pass.

### Tests first (all fail before T017)

- [ ] T005 [P] [US2] Rewrite `tests/unit/site/config-files.test.ts` to state contract rows W1 to
  W12, F1 and F2 plus A1 (sessions on, so the existing "no sessions" assertion is rewritten), as
  rules and not copies (docs/testing.md "Invariants, not mirrors"). Keep every old assertion for
  shared keys. W6 asserts real UUID and 32-hex IDs, all distinct, and is **expected to stay red
  until Phase 8**; mark it in the test title or comment with "red until the hand-off". Also assert
  the generated E2E config keeps `CONTENT_DB`, `MEDIA` and `SESSION` (W12). **Layer: unit** (file
  contents need no runtime). Run; see W1 to W5, W7 to W11, F1 and F2 fail because the config does
  not exist yet, and W6 fail on the placeholders later.
- [ ] T006 [P] [US2] Add `tests/unit/site/astro-config.test.ts` rows A2 to A5: integrations include
  `@astrojs/react` and `emdash`; the EmDash options match A3 (D1 on `CONTENT_DB`, R2 on `MEDIA`,
  Access with `CF_ACCESS_AUDIENCE` and `defaultRole: 10`, `mcp`, `coEditing`, `registry`,
  `toolbar`, `fonts` and `imagePlaceholders` all false, `admin.locales: ["en"]`, no plugins, no
  sandbox, `middleware.outer` set); `image.remotePatterns` per A4; the `prerender`-only
  `cloudflare:workers` stub plugin per A5. **Layer: unit.** If EmDash keeps its options private,
  read them from `src/lib/emdash-options.ts` as R12 allows. Run; see it fail.
- [ ] T007 [P] [US2] Rewrite `tests/unit/site/middleware.test.ts` for the outer header middleware
  (M1 to M3): a prerendered response and any `/_emdash/` response pass unchanged; any other
  server-rendered response gets the `public/_headers` contract with `Server-Timing` removed;
  `src/middleware.ts` does not exist. **Layer: unit.** Second layer is T010 (E2E): only the built
  Worker runs EmDash's real pipeline around the probe page. Run; see it fail.
- [ ] T008 [P] [US2] Extend `tests/unit/site/worker-entry.test.ts` for E1: `/api/*` goes to the API
  router, everything else to `@emdash-cms/cloudflare/worker`'s `fetch`, and no `scheduled`
  handler, `PluginBridge`, `EmDashRoom` or `EmDashRoomSite` export. **Layer: unit.** Run; see it
  fail.
- [ ] T009 [P] [US2] Add `tests/unit/site/no-content-reads.test.ts` (N1): scan `src/pages/**`,
  `src/components/**`, `src/layouts/**`, `src/lib/**` and `worker/src/**`; none imports `emdash` or
  `emdash/*`, calls `getLiveCollection` or `getLiveEntry`, or names `CONTENT_DB` or `MEDIA`. The
  allowed exceptions are `src/live.config.ts`, `src/worker.ts`, the header middleware (which must
  import no EmDash runtime) and the prerender stub. **Layer: unit.** It passes today for the
  absence of reads, so first prove it can fail: temporarily add a banned import in a scratch copy
  or fixture in the same test, see it fail, then keep the guard. Also extend
  `tests/unit/site/deploy-preview.test.ts` (D1: `previewDeploySteps` ends with
  `["preview","--name",alias,"--var","EMDASH_SITE_URL:<previewOrigin(alias)>"]`, migrations still
  target `DB` only) and confirm `deploy-production.test.ts` states D2 (unchanged). **Layer:
  unit.** Run; see the D1 assertion fail.
- [ ] T010 [P] [US1] Add `tests/e2e/admin.spec.ts` and `tests/e2e/no-content-reads.spec.ts`, and add
  the `Server-Timing` assertion to `tests/e2e/header-contract.spec.ts`. Each new spec must be in
  exactly one Playwright project (the existing invariant: assign `admin` and `no-content-reads` to
  the e2e project, not the visual or a11y projects). `admin` covers L1 to L3: with no
  `Cf-Access-Jwt-Assertion`, `/_emdash/admin`, `/_emdash/api/manifest` and
  `/_emdash/api/content/posts` give no admin page or data (4xx), `/_emdash/api/mcp` is 404, and a
  `/_emdash/` response carries EmDash's admin CSP with no `'unsafe-inline'` on any public
  response. `no-content-reads` covers N2: every sitemap page, `/robots.txt`, `/sitemap.xml`,
  `/sitemap-posts.xml` and one unknown path answer with no `Server-Timing`, and `/sitemap.xml`
  answers the static 404 page. Add `tests/fixtures/worker/e2e.env` values per F2 (test-only
  `EMDASH_ENCRYPTION_KEY` of `emdash_enc_v1_` plus 43 `A`s, and a dummy `CF_ACCESS_AUDIENCE`) and
  make sure `config-files.test.ts` lists both in its "public test values only" test. **Layer:
  E2E.** Reason: only the running Worker shows which path a request takes and what the real
  pipeline sends. Run; see `admin` and `no-content-reads` fail because `/_emdash/admin` is the 404
  page. Run the `Server-Timing` assertion now: it passes before EmDash is configured, and
  **T015 must show it going red** before T016 moves the middleware.

### Implementation

- [ ] T011 [US1] Edit `wrangler.jsonc`: add `CONTENT_DB` (`dcc-web-content`, no `migrations_dir`),
  `MEDIA` (`dcc-web-media`) and `SESSION` at the top level; the `previews` twins
  (`dcc-web-content-preview`, `dcc-web-media-preview`, `dcc-web-session-preview`); `nodejs_compat`;
  `assets.run_worker_first` exactly `["/api/*", "/_emdash/*"]`; `secrets.required` gains
  `EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE` (previews unchanged); `vars.EMDASH_SITE_URL`.
  Use **clearly fake placeholder IDs** (valid shape, all distinct, with an inline comment "replace
  at the hand-off", for example all-zero style values that W6 rejects). Add `accessTeamDomain` to
  `setup/config.json` as a placeholder the same way. Run the T005 tests; all but W6 turn green.
- [ ] T012 [P] [US2] Create `src/lib/prerender/cloudflare-workers-stub.mjs` (the spike's 12-line
  stub, R5) and `src/live.config.ts` (EmDash's `emdashLoader()` through `defineLiveCollection`;
  the only module besides the Worker entry allowed to name EmDash).
- [ ] T013 [US1] Edit `astro.config.mjs`: add `react()` and `emdash({...})` with the A3 options
  (read `teamDomain` from `setup/config.json`), `image.remotePatterns` (A4), the `prerender`-only
  stub Vite plugin (A5), and remove `session: false` from the adapter (A1). If the options must
  be testable, put them in `src/lib/emdash-options.ts` (T006). Cite the Astro docs page found
  through the Astro Docs MCP in a comment where an Astro choice is made. Run T006 and T005; see
  green.
- [ ] T014 [US1] Edit `src/worker.ts` so the site handler is `@emdash-cms/cloudflare/worker`'s
  fetch, wrapped by the existing `createWorkerEntry` (`/api/*` stays on the site router; no
  `scheduled`, no extra class exports, E1). Run T008; see green.
- [ ] T015 [US2] Run `tests/e2e/header-contract.spec.ts` now that EmDash is configured and the
  old `src/middleware.ts` is still in place. **See the `Server-Timing` assertion go red** and
  record it. This is the order R12 requires.
- [ ] T016 [US2] Create `src/lib/header-middleware.ts` (applies the `public/_headers` contract on
  server-rendered public responses, removes `Server-Timing`, leaves `/_emdash/*` and prerendered
  responses alone, imports no EmDash runtime) and register it as `middleware.outer` in the EmDash
  options. Delete `src/middleware.ts` (M3). Run T007 and T015's spec; see green.
- [ ] T017 [US2] Edit `scripts/deploy/preview.ts` to pass `--var EMDASH_SITE_URL:<previewOrigin(alias)>`
  (D1). Run the T009 deploy test; see green. If `vitest.config.ts` fails because EmDash's Vite
  plugins break the Node runner, widen the plugin filter to names matching `emdash` and state the
  names in the existing "vitest.config.ts" assertion in `config-files.test.ts` (R12 "Vitest
  plugin filter").
- [ ] T018 [US2] Run the full set of Phase 2 tests and the three E2E specs (use
  `ASTRO_PREVIEW_BACKGROUND=1`, the nvm wrapper and a perl alarm per the repo's verify notes; if
  sibling worktrees hold ports 4321 and 4322, report it and leave the E2E to CI). Everything is
  green except W6. Commit locally.

**Checkpoint**: one known red test, W6.

## Phase 3: The content model (US5)

**Purpose**: the seed, its description and the generated baseline, all equal. Known red: W6 only.

**Independent test**: `pnpm exec emdash seed seed/seed.json --validate` says "Seed file is valid"
with no warnings, and the `content-model` unit tests pass.

### Tests first

- [ ] T019 [P] [US5] Add `tests/unit/content-model/seed.test.ts`. Calls `validateSeed()` from
  `emdash/seed` (imported from the package, not through Vite virtual modules) on `seed/seed.json`.
  Asserts valid with no warnings; no `content`, `bylines`, `sections` or taxonomy `terms`;
  `commentsEnabled: false` and `no-scheduling` on every collection; the six collections, two
  relations, two taxonomies and two menus in `data-model.md`; and the table-driven field rules
  (FR-019: problem `maxLength` 140, now topics 200, status `options` equals `projectStatuses`,
  reading path position 1 to 4, and so on), driven from the constants the file schemas export
  (`src/content/collections/*-rules.ts`) through `src/lib/content-model.ts`, not restated as
  literals. **Layer: unit.** Run; see it fail because the seed and `content-model.ts` do not
  exist.
- [ ] T020 [P] [US5] Add `tests/unit/content-model/description.test.ts`. Each collection and field
  slug in the seed appears in `docs/content-model.md` under its collection heading and the
  reverse; each appears in `emdash-env.d.ts`; taxonomies and menus both ways; and every key of
  today's file-collection Zod schemas (through their exported schema functions) appears in the
  "From files" table of `docs/content-model.md`, which names a seed field, an EmDash built-in or
  "stays in code". **Layer: unit.** Run; see it fail.

### Implementation

- [ ] T021 [US5] Create `src/lib/content-model.ts` (shared patterns and limits for the seed and its
  test, imported from the existing rules modules; no EmDash runtime import so N1 holds) and
  `seed/seed.json` from `data-model.md`. Run `pnpm exec emdash seed seed/seed.json --validate`
  (quickstart step 2) and T019; see green. If the self-relation `project_replacement` is refused,
  use the data-model.md fallback (a slug string) and record it in the description (T023).
- [ ] T022 [US5] Generate `emdash-env.d.ts` (quickstart step 3): start `pnpm exec astro dev` on an
  empty local state, `POST http://localhost:4321/_emdash/api/setup` with
  `{"title":"dcc-web","includeContent":false}`, stop the server, and commit the resulting file.
  Re-run once: no diff. Make sure no local state (`.emdash/`, local D1 files) is staged.
- [ ] T023 [US5] Write `docs/content-model.md` in plain language (constitution plain-language rule):
  one heading per collection with its fields, the taxonomies, the menus, the relations, the "From
  files" table, and any recorded fallback. Run T020; see green.
- [ ] T024 [US5] Run the Phase 3 tests and commit locally. Known red: W6 only.

## Phase 4: Public HTML is unchanged (US2)

**Purpose**: the proof that nothing a visitor sees changes (R14). No baseline moves.

- [ ] T025 [US2] Build `origin/main` in a scratch directory under the scratchpad (not in this
  worktree) and this branch with `pnpm run build`; run `diff -r <main>/client <branch>/client` on
  `dist/client` (quickstart step 4). Expected: no HTML difference and the only new files under
  `dist/server/`. Any difference (an EmDash font style hash, a React script) is a finding to remove
  with configuration, not to accept. Record the result in a short note file under `.cache/` for the
  PR body (T049).
- [ ] T026 [US2] Run the budget, CSP, visual and a11y projects through the existing wrapper with no
  threshold, snapshot or baseline edited (ask Don before a full `pnpm run verify`; run only the
  changed-paths tier locally, per memory). Confirm `git status` shows no `*.png`, snapshot or
  budget file changed. Known red: W6 only. Commit locally.

## Phase 5: Setup-check items 19 to 24 (US4)

**Purpose**: the setup check can confirm each new resource. Known red: W6 only.

**Independent test**: each new check has a passing, a failing and a `couldNotCheck` case; the
registry and docs drift tests pass.

### Tests first

- [ ] T027 [P] [US4] Add six test files under `tests/unit/setup-check/checks/`:
  `content-database.test.ts`, `media-bucket.test.ts`, `session-store.test.ts`,
  `emdash-secrets.test.ts`, `admin-access.test.ts`, `admin-sign-in.test.ts`, per
  `contracts/setup-items.md`. Each has a passing case, at least one failing case and a
  `couldNotCheck` case for a missing token, through fake providers. `admin-sign-in` also asserts
  its SQL reads no column other than `value`, `role` and the count (Principle VII), and checks
  both databases plus the anonymous media probe. **Layer: unit** (setup-check unit). Run; see them
  fail because the checks do not exist.
- [ ] T028 [P] [US4] Extend the existing registry and docs drift tests under
  `tests/unit/setup-check/` for items 19 to 24 (unique order, known `dependsOn`, one
  `docs/setup.md` section per item with matching number and anchor, intro count 24), and add a
  crawl test in `scripts/site-check`'s existing tests that the crawl address set has no path under
  `/_emdash/`. **Layer: unit.** Run; see the registry and drift assertions fail.

### Implementation

- [ ] T029 [US4] Add `listR2Buckets`, `listKvNamespaces` and `listAccessApplications` to the reader
  interface in `scripts/setup-check/types.ts` and implement them in
  `scripts/setup-check/providers/cloudflare.ts` (read-only, through the existing
  `CloudflareReader`; reuse the existing name-only secret listers).
- [ ] T030 [US4] Create the six checks in `scripts/setup-check/checks/{content-database,media-bucket,session-store,emdash-secrets,admin-access,admin-sign-in}.ts`
  and register items 19 to 24 in `scripts/setup-check/items.ts` (order and `dependsOn` per
  setup-items.md; messages plain and naming the next action). Run T027 and T028's registry tests;
  see green.
- [ ] T031 [US4] Edit `docs/setup.md`: a "Content management" part with sections for items 19 to
  24 (anchors matching `items.ts`), the intro count, the note that the two audience tags and the
  two encryption keys must differ and where each comes from, and the item 2 token permissions
  (Zone-independent read permissions for D1, R2, KV and Access that the new readers need). Run the
  drift test; see green.
- [ ] T032 [P] [US4] Edit `.claude/skills/setup-walkthrough/SKILL.md`: sections for items 19 to 24
  and the hand-off, matching `docs/setup.md`.
- [ ] T033 [US4] Run the Phase 5 tests and commit locally. Known red: W6 only.

## Phase 6: The guarded setup script (US4)

**Purpose**: the one script Don runs at the hand-off, written and tested now.

### Tests first

- [ ] T034 [US4] Add `tests/unit/setup/cms-resources.test.ts`. Runs `scripts/setup/cms-resources.sh`
  with stubbed `pnpm` and `wrangler` on `PATH` and checks, per `contracts/handoff.md`: each guard
  (wrong directory, wrong branch, not signed in to the configured account, wrong Node major) stops
  before any change; the order of calls (existence checks, six creates with `--location wnam` for
  D1 and R2, production then preview keys, then audience tags); every wrangler call carries
  `--env-file /dev/null`; no `versions secret put` and no `versions deploy` ever appear; secrets
  are piped and never echoed or logged; a re-run skips existing resources; a failing step stops
  at once and deletes nothing; output files go under `.cache/setup/`. **Layer: unit.** Run; see it
  fail because the script does not exist.

### Implementation

- [ ] T035 [US4] Write `scripts/setup/cms-resources.sh` to the handoff contract (guards, idempotent
  creates, two separately generated encryption keys piped from `pnpm exec emdash secrets generate`,
  `read -rs` for the two audience tags with empty and identical values refused, `printf '%s' | …`
  puts, `.cache/setup/cms-resources.json` with IDs and statuses, `.cache/setup/cms-resources.log`
  of command names and outcomes only, one-line summary at the end). Make it executable. Run
  T034; see green. Do **not** run the script itself: it is Don's.
- [ ] T036 [US4] Run the Phase 6 tests, the lint and the changed-paths tier. Known red: W6 only.
  Commit locally. **Do not push.**

## Phase 7: Hand-off to Don (account work, not for a subagent)

**Purpose**: Don creates the Access applications and the Cloudflare resources. **The orchestrator
pauses the pipeline here and hands Don the steps (the question text carries them, per memory).
No subagent runs any task in this phase.** Steps are in `contracts/handoff.md`, "The pause: what
Don does". Nothing is pushed, so no preview exists yet.

- [ ] T037 **[DON]** Step 1, dashboard. In Zero Trust > Access controls > Applications, create
  `dcc-web admin` (self-hosted, `www.doncoleman.ca`, path `_emdash`, policy Allow with Don's
  address only, the identity provider already used for previews) and `dcc-web media` (path
  `_emdash/api/media/file`, policy Bypass for Everyone). Keep each Application Audience (AUD) tag
  for T039 without pasting it into chat. Copy the AUD tag of the "Previews only" application from
  slice 2 the same way. Confirm the team domain (`<team>.cloudflareaccess.com`).
- [ ] T038 **[DON]** Step 2, guarded script. In the repository root on branch `053-emdash-install`,
  with the nvm Node, run `! bash scripts/setup/cms-resources.sh`. It creates the six resources,
  puts the encryption keys, asks for the two AUD tags with hidden input, and writes
  `.cache/setup/cms-resources.json`. If it stops, fix the cause and run it again; a re-run
  completes only what is missing (FR-022b).
- [ ] T039 **[DON]** Tell the orchestrator the script finished and give the Access team domain (not a
  secret). Never paste an AUD tag or key into chat.

## Phase 8: Real IDs

**Purpose**: write the returned values into the configuration, turn W6 green, and push.

**Independent test**: W6 is green and `pnpm setup:check` reports items 19 to 23 complete.

- [ ] T040 [US4] Read `.cache/setup/cms-resources.json` and copy the four non-secret IDs into
  `wrangler.jsonc`: `CONTENT_DB` and `previews.CONTENT_DB` `database_id`, and `SESSION` and
  `previews.SESSION` `id` (handoff.md table). Put the team domain into `setup/config.json`
  `accessTeamDomain`. Remove the placeholder comments. Never write an AUD tag or key anywhere.
- [ ] T041 [US4] Run `tests/unit/site/config-files.test.ts`: **W6 is now green**, and so is every
  other assertion. Then run
  `pnpm setup:check --item content-database --item media-bucket --item session-store --item emdash-secrets --item admin-access`
  (quickstart step 6): all five must report complete. If any is missing, report which and stop for
  the orchestrator. Commit locally.
- [ ] T042 Run the changed-paths tier through the usual wrapper (quickstart step 5): fully green,
  no skipped W6. Ask Don before a full local `pnpm run verify`; otherwise CI runs it.

**Checkpoint**: green gate, real IDs, still nothing pushed.

## Phase 9: Documentation (US5, US1)

**Purpose**: docs that need the real values or the final state.

- [ ] T043 [P] Edit `docs/emdash-roadmap.md`: mark slice 5 built on the branch, point to
  `docs/content-model.md`, and list under slice 5 the results still to be recorded after the
  production checks (the save and publish measurement, the FR-026 re-tests, any admin barrier met
  per FR-033). Plain language. Do not invent figures.
- [ ] T044 [P] Check `docs/setup.md`, `docs/content-model.md` and the walkthrough skill against the
  real final names and anchors; fix any drift. Run the docs drift tests and the docs tier.
  Commit locally.

## Phase 10: Final gate, pull request and preview checks

**Purpose**: the full gate, the first push, the PR, and Don's checks. Principle II: CI `verify`
must be green.

- [ ] T045 Merge `origin/main` into the branch if it has moved, resolve only real conflicts, and rerun
  the changed-paths tier.
- [ ] T046 First push (the hand-off is complete, so Access and the resources exist). Run
  `gh auth switch --user drc-agents`, push, `gh pr create`, then `gh auth switch --user drcdev`
  straight after. The PR body states: the expected added cost ($0 a month; fallback Workers Paid
  at $5 a month inside the $13 ceiling), the HTML comparison result from T025, that no baseline or
  threshold moved, the pnpm release-age note (no exclusion), and every `[PREVIEW-CHECK]` item
  below under its own heading.
- [ ] T047 Arm auto-merge with `gh pr merge --auto --merge` after the final push (a late commit is
  carried in a docs-only follow-up PR). Watch the `verify` run by run id, not with
  `gh pr checks --watch`. CI green is the gate.
- [ ] T048 [P] [PREVIEW-CHECK] On the PR's preview (quickstart check 1, FR-012, FR-012a, FR-012b,
  SC-001): open `https://<alias>-dcc-web.drc-dev.workers.dev/_emdash/admin`; Access asks for
  sign-in; complete setup with "include sample content" unticked; confirm you are the only user,
  your own account, role Admin.
- [ ] T049 [P] [PREVIEW-CHECK] The model (quickstart check 2, FR-003, FR-014a, FR-017, SC-001): six
  collections, two taxonomies and two menus, all empty; no scheduling, comments or plugin page; the
  project `diagram` field accepts an SVG and a body image does not; the uploaded SVG's media
  address downloads and carries a `sandbox` policy; delete the test SVG.
- [ ] T050 [P] [PREVIEW-CHECK] Re-tests (quickstart check 3, FR-011, FR-012a, FR-026): the account
  step offers no passkey sign-up; with only the service token `/_emdash/api/content/posts` answers
  401; a second setup call answers `ALREADY_CONFIGURED`.
- [ ] T051 [P] [PREVIEW-CHECK] The admin's own policy (quickstart check 4, FR-013, FR-014): the
  admin works with no console errors except EmDash's own policy messages; a public page's source
  on the preview has no `'unsafe-inline'` and no `Server-Timing` header.
- [ ] T052 [P] [PREVIEW-CHECK] The CI crawl (quickstart check 5, FR-011): the `verify` crawl of the
  preview passed. Don approves only after checks 1 to 5 and only when he can do checks 6 and 7 the
  same day (FR-012a, FR-022c).
- [ ] T053 [PREVIEW-CHECK] On production, straight after the merge, the anonymous access check before
  anything else (quickstart check 6, FR-010, FR-012a, SC-002): in a private window
  `/_emdash/admin` and `/_emdash/api/manifest` go to Access sign-in; an address under
  `/_emdash/api/media/file/` is not sent to sign-in and answers not found. If the admin is not
  sent to sign-in, do not open it and follow FR-012b.
- [ ] T054 [PREVIEW-CHECK] Production sign-in and setup (quickstart check 7, FR-012, FR-012b, SC-001):
  open `https://www.doncoleman.ca/_emdash/admin`, sign in through Access, complete setup with
  sample content unticked; confirm the one user is you with role Admin.
- [ ] T055 [PREVIEW-CHECK] The save and publish measurement on Workers Free (quickstart check 8,
  FR-025, SC-007, R10): tail `dcc-web` with `--env-file /dev/null` into
  `.cache/measure/tail.json`, create a test post, save, wait a minute, publish, stop the tail; note
  each request's `cpuTime` and `outcome` and the D1 read and write queries; delete the test post;
  record the figures in `docs/emdash-roadmap.md` under slice 5; if either request was refused, move
  to Workers Paid ($5 a month, as Principle VIII allows).
- [ ] T056 [PREVIEW-CHECK] Setup check after setup (quickstart check 9, FR-023, SC-006): run
  `pnpm setup:check --item admin-sign-in`; it reports complete for both databases.
- [ ] T057 [PREVIEW-CHECK] Public pages on production (quickstart check 10, FR-016, SC-003): the home
  page, a post, the contact form with a preview submission and the questions panel look and behave
  as before.
- [ ] T058 After T053 to T057 have results, open the docs-only follow-up PR from `drc-agents` that
  writes the measurement and the re-test results into `docs/emdash-roadmap.md` (FR-025, FR-026,
  FR-034). The slice is not done until each `[PREVIEW-CHECK]` item has a result.

## Dependencies and order

- Phase 1 (T001 time gate) blocks everything. Phase 2 follows Phase 1. Phase 3 needs the install
  (T002) and the Phase 2 config. Phase 4 needs Phases 2 and 3. Phases 5 and 6 need only Phase 2
  and can follow Phase 4 in order; Phase 6 comes after Phase 5 because the script's wording
  matches `docs/setup.md`.
- Phase 7 needs Phases 1 to 6 complete and committed. Phase 8 needs Phase 7. Phases 9 and 10
  need Phase 8. Nothing is pushed before T046.
- Within a phase, a test task precedes the implementation it covers, and the failing run is seen
  before the implementation starts.

## Parallel opportunities

- T003 beside T002's follow-up checks; T005 to T010 (different test files); T012 beside T011;
  T019 and T020; T027 and T028; T032 beside T031; T043 and T044; T048 to T052 are Don's
  independent checks.

## Implementation strategy

Stories US1 and US2 (P1) are delivered by Phases 2 and 4 plus the production checks; US5 by Phase
3; US4 by Phases 5 to 8; US3 by T048 to T052. The MVP is Phases 1 to 4: EmDash installed and
configured with no change to any public page. Everything before Phase 7 is local, so a failure
costs no Cloudflare state.
