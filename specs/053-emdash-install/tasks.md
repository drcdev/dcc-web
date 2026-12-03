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

**Purpose**: the dependencies, gated on time, with the install rule (FR-001) stated as a test
first. The gate at the end of this phase is the existing suites still passing and T002's test
green.

- [x] T001 Time gate. Run `date -u`. pnpm's release-age rule admits `emdash` 1.7.0 and
  `@emdash-cms/cloudflare` 1.7.0 only from **2026-12-02 19:42 UTC**. If the time is earlier, stop
  and report that Phase 1 is waiting for the window; do not continue and do not work around it.
  **No release-age exclusion (`minimumReleaseAgeExclude`) may be added** to `pnpm-workspace.yaml`,
  `package.json` or anywhere else.
- [x] T002 Test first (FR-001, P1): add a "package.json" block to
  `tests/unit/site/config-files.test.ts` stating that `emdash` and `@emdash-cms/cloudflare` are
  dependencies; that every dependency and dev dependency in `package.json` is an exact version
  (no `^`, `~`, `*` or range); and that no `minimumReleaseAgeExclude` entry in
  `pnpm-workspace.yaml` or `package.json` names `emdash`, an `@emdash-cms/` package, `react`,
  `react-dom`, `@astrojs/react` or `@types/react*` (F3). **Layer: unit** (file contents need no
  runtime). Run; see the "EmDash is a dependency" assertion fail because nothing is installed.
- [x] T003 After T001 passes, install with exact pins in `package.json` and `pnpm-lock.yaml`:
  `pnpm add -E emdash@1.7.0 @emdash-cms/cloudflare@1.7.0 @astrojs/react@7.1.9 react@19.3.1 react-dom@19.3.1`
  and `pnpm add -DE @types/react@19.3.3 @types/react-dom@19.3.0` (quickstart step 1). Expected: no
  release-age refusal. Run T002; see green. Record any peer warning in the task notes.
  `@astrojs/cloudflare` and Wrangler stay unchanged (R1).
- [x] T004 Run `pnpm install --frozen-lockfile` and the cheapest existing check (`pnpm run lint` and
  the `unit` project) to confirm the install broke nothing before any configuration changes. Commit
  locally.

**Checkpoint**: dependencies present, no other config changed, existing suites and T002 green.

## Phase 2: Configuration, Worker entry and headers (US2, US1, US3)

**Purpose**: EmDash is wired in with placeholder IDs, and nothing public reads the CMS. This phase
ends with exactly one known red test: W6.

**Independent test**: the unit tests for W1 to W12, A1 to A5, E1, M1 to M3, N1, D1, F1, F2 and
S1 pass except W6; the E2E specs `admin`, `no-content-reads` and `header-contract` pass.

### Tests first (all fail before T017)

- [x] T005 [P] [US2] Rewrite `tests/unit/site/config-files.test.ts` to state contract rows W1 to
  W12, F1 and F2 plus A1 (sessions on, so the existing "no sessions" assertion is rewritten), as
  rules and not copies (docs/testing.md "Invariants, not mirrors"). Keep every old assertion for
  shared keys. W6 asserts real UUID and 32-hex IDs, all distinct, and is **expected to stay red
  until Phase 8**; mark it in the test title or comment with "red until the hand-off". Also assert
  the generated E2E config keeps `CONTENT_DB`, `MEDIA` and `SESSION` (W12). In the same task,
  rewrite the one assertion in `tests/unit/setup/drift.test.ts` that W8 contradicts ("both
  require the same names") to S1 in `contracts/configuration.md`: `env.preview` requires exactly
  production's `secrets.required` minus `EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE`, and every
  name in either is a secret in the manifest. Its other assertions are unchanged. S1 holds both
  before and after the change; the red for the new secrets is W8's. **Layer: unit** (file contents
  need no runtime). Run; see W1 to W5, W7 to W11, F1 and F2 fail because the config does not exist
  yet, and W6 fail on the placeholders later.
- [x] T006 [P] [US2] Add `tests/unit/site/astro-config.test.ts` rows A2 to A5: integrations include
  `@astrojs/react` and `emdash`; the EmDash options match A3 (D1 on `CONTENT_DB`, R2 on `MEDIA`,
  Access with `CF_ACCESS_AUDIENCE` and `defaultRole: 10`, `mcp`, `coEditing`, `registry`,
  `toolbar`, `fonts` and `imagePlaceholders` all false, `admin.locales: ["en"]`,
  `updateCheck.minimumReleaseAge: "24h"`, no `plugins`, `sandboxed`, `sandboxRunner` or `siteUrl`,
  `middleware.outer` set); `image.remotePatterns` per A4; the `prerender`-only
  `cloudflare:workers` stub plugin per A5. **Layer: unit.** If EmDash keeps its options private,
  read them from `src/lib/emdash-options.ts` as R12 allows. Run; see it fail.
- [x] T007 [P] [US2] Rewrite `tests/unit/site/middleware.test.ts` for the outer header middleware
  (M1 to M3): a prerendered response and any `/_emdash/` response (the media route included) pass
  unchanged; any other server-rendered response, error responses included (FR-014), gets the
  `public/_headers` contract with `Server-Timing` removed;
  `src/middleware.ts` does not exist. **Layer: unit.** Second layer is T010 (E2E): only the built
  Worker runs EmDash's real pipeline around the probe page. Run; see it fail.
- [x] T008 [P] [US2] Extend `tests/unit/site/worker-entry.test.ts` for E1: `/api/*` goes to the API
  router, everything else to `@emdash-cms/cloudflare/worker`'s `fetch`, and no `scheduled`
  handler, `PluginBridge`, `EmDashRoom` or `EmDashRoomSite` export. **Layer: unit.** Run; see it
  fail.
- [x] T009 [P] [US2] Add `tests/unit/site/no-content-reads.test.ts` (N1): scan `src/pages/**`,
  `src/components/**`, `src/layouts/**`, `src/lib/**` and `worker/src/**`; none imports `emdash`,
  `emdash/*` or an `@emdash-cms/*` package, calls `getLiveCollection` or `getLiveEntry`, or names
  `CONTENT_DB` or `MEDIA`. The allowed exceptions are `src/live.config.ts`, `src/worker.ts`, the
  header middleware (which must import no EmDash runtime), the prerender stub and, only if T013
  creates it, `src/lib/emdash-options.ts` (configuration read by `astro.config.mjs`, imported by
  no route). **Layer: unit.** It passes today for the
  absence of reads, so first prove it can fail: temporarily add a banned import in a scratch copy
  or fixture in the same test, see it fail, then keep the guard. Also extend
  `tests/unit/site/deploy-preview.test.ts` (D1: `previewDeploySteps` ends with
  `["preview","--name",alias,"--var","EMDASH_SITE_URL:<previewOrigin(alias)>"]`, migrations still
  target `DB` only) and confirm `deploy-production.test.ts` states D2 (unchanged). **Layer:
  unit.** Run; see the D1 assertion fail.
- [x] T010 [P] [US1] Add `tests/e2e/admin.spec.ts` and `tests/e2e/no-content-reads.spec.ts`, and add
  the `Server-Timing` assertion to `tests/e2e/header-contract.spec.ts`. Each new spec must be in
  exactly one Playwright project (the existing invariant: assign `admin` and `no-content-reads` to
  the e2e project, not the visual or a11y projects). `admin` covers L1 to L3: with no
  `Cf-Access-Jwt-Assertion`, `/_emdash/admin`, `/_emdash/api/manifest` and
  `/_emdash/api/content/posts` give no admin page or data (4xx), `/_emdash/api/mcp` is 404, and a
  `/_emdash/` response carries EmDash's admin CSP with no `'unsafe-inline'` on any public
  response. `no-content-reads` covers N2: every sitemap page, `/robots.txt`, `/sitemap.xml`,
  `/sitemap-posts.xml`, `/.well-known/oauth-protected-resource` and one unknown path answer with
  no `Server-Timing`, and `/sitemap.xml`, `/sitemap-posts.xml` and
  `/.well-known/oauth-protected-resource` answer the static 404 page (FR-015). Add `tests/fixtures/worker/e2e.env` values per F2 (test-only
  `EMDASH_ENCRYPTION_KEY` of `emdash_enc_v1_` plus 43 `A`s, and a dummy `CF_ACCESS_AUDIENCE`) and
  make sure `config-files.test.ts` lists both in its "public test values only" test. **Layer:
  E2E.** Reason: only the running Worker shows which path a request takes and what the real
  pipeline sends. Run; see `admin` and `no-content-reads` fail because `/_emdash/admin` is the 404
  page. Run the `Server-Timing` assertion now: it passes before EmDash is configured, and
  **T015 must show it going red** before T016 moves the middleware.

### Implementation

- [x] T011 [US1] Edit `wrangler.jsonc`: add `CONTENT_DB` (`dcc-web-content`, no `migrations_dir`),
  `MEDIA` (`dcc-web-media`) and `SESSION` at the top level; the `previews` twins
  (`dcc-web-content-preview`, `dcc-web-media-preview`, `dcc-web-session-preview`); `nodejs_compat`;
  `assets.run_worker_first` exactly `["/api/*", "/_emdash/*"]`; `secrets.required` gains
  `EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE` (previews unchanged); `vars.EMDASH_SITE_URL`.
  Use **clearly fake placeholder IDs** (valid shape, all distinct, with an inline comment "replace
  at the hand-off", for example all-zero style values that W6 rejects). Add `accessTeamDomain` to
  `setup/config.json` as a placeholder the same way. Add `.emdash/migrations.json` to `/.gitignore`
  (F1). Add manifest entries to `scripts/setup-check/secrets.ts` for `EMDASH_ENCRYPTION_KEY` and
  `CF_ACCESS_AUDIENCE` (kind `secret`, store `cloudflare-worker`, purpose naming the Worker secret
  and the Previews Base config) and for `EMDASH_SITE_URL` (kind `variable`, committed in
  `wrangler.jsonc`), names only, so the drift test's manifest assertions hold; their `usedBy` gains
  the new items in T030. Run the T005 tests and `tests/unit/setup/drift.test.ts`; all but W6 turn
  green.
- [x] T012 [P] [US2] Create `src/lib/prerender/cloudflare-workers-stub.mjs` (the spike's 12-line
  stub, R5) and `src/live.config.ts` (EmDash's `emdashLoader()` through `defineLiveCollection`;
  one of the N1 exceptions, read by no public route).
- [x] T013 [US1] Edit `astro.config.mjs`: add `react()` and `emdash({...})` with the A3 options
  (read `teamDomain` from `setup/config.json`), `image.remotePatterns` (A4), the `prerender`-only
  stub Vite plugin (A5), and remove `session: false` from the adapter (A1). If the options must
  be testable, put them in `src/lib/emdash-options.ts` (T006). Cite the Astro docs page found
  through the Astro Docs MCP in a comment where an Astro choice is made. Run T006 and T005; see
  green.
- [x] T014 [US1] Edit `src/worker.ts` so the site handler is `@emdash-cms/cloudflare/worker`'s
  fetch, wrapped by the existing `createWorkerEntry` (`/api/*` stays on the site router; no
  `scheduled`, no extra class exports, E1). Run T008; see green.
- [x] T015 [US2] Run `tests/e2e/header-contract.spec.ts` now that EmDash is configured and the
  old `src/middleware.ts` is still in place. **See the `Server-Timing` assertion go red** and
  record it. This is the order R12 requires.
- [x] T016 [US2] Create `src/lib/header-middleware.ts` (applies the `public/_headers` contract on
  server-rendered public responses, removes `Server-Timing`, leaves `/_emdash/*` and prerendered
  responses alone, imports no EmDash runtime) and register it as `middleware.outer` in the EmDash
  options. Delete `src/middleware.ts` (M3). Run T007 and T015's spec; see green.
- [x] T017 [US2] Edit `scripts/deploy/preview.ts` to pass `--var EMDASH_SITE_URL:<previewOrigin(alias)>`
  (D1). Run the T009 deploy test; see green. If `vitest.config.ts` fails because EmDash's Vite
  plugins break the Node runner, widen the plugin filter to names matching `emdash` and state the
  names in the existing "vitest.config.ts" assertion in `config-files.test.ts` (R12 "Vitest
  plugin filter").
- [x] T018 [US2] Run the full set of Phase 2 tests and the three E2E specs (use
  `ASTRO_PREVIEW_BACKGROUND=1`, the nvm wrapper and a perl alarm per the repo's verify notes; if
  sibling worktrees hold ports 4321 and 4322, report it and leave the E2E to CI). Everything is
  green except W6. Commit locally.

**Checkpoint**: one known red test, W6.

## Phase 3: The content model (US5)

**Purpose**: the seed, its description and the generated baseline, all equal. Known red: W6 only.

**Independent test**: `pnpm exec emdash seed seed/seed.json --validate` says "Seed file is valid"
with no warnings, and the `content-model` unit tests pass.

### Tests first

- [x] T019 [P] [US5] Add `tests/unit/content-model/seed.test.ts`. Calls `validateSeed()` from
  `emdash/seed` (imported from the package, not through Vite virtual modules) on `seed/seed.json`.
  Asserts valid with no warnings; no `content`, `bylines`, `sections` or taxonomy `terms`, and
  no menu `items`; on every collection, checked one by one and not through a default,
  `commentsEnabled: false`, `no-scheduling` in `supports`, no `search` in `supports`, and edit
  locking not turned off (FR-017); the six collections, two relations, two taxonomies and two
  menus in `data-model.md`; `PAGE_RESERVED_SEGMENTS` equal to the top-level entries of `src/pages/`
  and `public/` whose name (without extension) could be a path segment, plus `api`, the Worker's
  own route (spec Key Entities "Page"), and `PAGE_PATH` refusing each of them; and the
  table-driven field rules
  (FR-019: problem `maxLength` 140, now topics 200, status `options` equals `projectStatuses`,
  reading path position 1 to 4, and so on), driven from the constants the file schemas export
  (`src/content/collections/*-rules.ts`) through `src/lib/content-model.ts`, not restated as
  literals. **Layer: unit.** Run; see it fail because the seed and `content-model.ts` do not
  exist.
- [x] T020 [P] [US5] Add `tests/unit/content-model/description.test.ts`. Each collection and field
  slug in the seed appears in `docs/content-model.md` under its collection heading and the
  reverse; each appears in `emdash-env.d.ts`; taxonomies and menus both ways; and every key of
  today's file-collection Zod schemas (through their exported schema functions) appears in the
  "From files" table of `docs/content-model.md`, which names a seed field, an EmDash built-in or
  "stays in code". **Layer: unit.** Run; see it fail.

### Implementation

- [x] T021 [US5] Create `src/lib/content-model.ts` (shared patterns and limits for the seed and its
  test, imported from the existing rules modules; no EmDash runtime import so N1 holds) and
  `seed/seed.json` from `data-model.md`. Run `pnpm exec emdash seed seed/seed.json --validate`
  (quickstart step 2) and T019; see green. If the self-relation `project_replacement` is refused,
  use the data-model.md fallback (a slug string) and record it in the description (T023).
- [x] T022 [US5] Generate `emdash-env.d.ts` (quickstart step 3): start `pnpm exec astro dev` on an
  empty local state, `POST http://localhost:4321/_emdash/api/setup` with
  `{"title":"dcc-web","includeContent":false}`, stop the server, and commit the resulting file.
  Re-run once: no diff. Make sure no local state (`.emdash/`, local D1 files) is staged.
- [x] T023 [US5] Write `docs/content-model.md` in plain language (constitution plain-language rule):
  one heading per collection with its fields, the taxonomies, the menus, the relations, the "From
  files" table, and any recorded fallback. For each field give its purpose, which template reads
  it and where it shows, what happens when it is empty, and the rule it carries or the lost rule
  it had; say how the similar fields differ (a post's summary, a page's or story's description, a
  story's problem line, a career step's scope) (FR-017). Carry the numbered lost-rules list from
  `data-model.md` with each rule's collection, field, roadmap item and what covers it now
  (FR-019, FR-019a). Run T020; see green.
- [x] T024 [US5] Run the Phase 3 tests and commit locally. Known red: W6 only.

## Phase 4: Public HTML is unchanged (US2)

**Purpose**: the proof that nothing a visitor sees changes (R14). No baseline moves.

- [x] T025 [US2] Build `origin/main` in a scratch directory under the scratchpad (not in this
  worktree) and this branch with `pnpm run build`; run `diff -r <main>/client <branch>/client` on
  `dist/client` (quickstart step 4). Expected: the result spec FR-016 states (every HTML file the
  same as `main` except the assessment loader's file name on the one page that renders the
  assessment; every non-`_astro` file the same; new `_astro/` files are admin code, the shared
  preload helper and unlinked image originals only). Any other difference (an EmDash font style
  hash, a React script) is a finding to remove with configuration, not to accept. Record the
  result in a short note file under `.cache/` for the PR body (T046).
  Result after T026a: as expected. All 29 HTML files (the 404 page included) match `main` once the
  loader's name is mapped back; `_headers`, `_redirects`, `.assetsignore`, both sitemap files,
  `robots.txt`, the feed, the five question sources, the PDFs and the share image are byte for byte
  the same; `main`'s 216 files are all present and identical apart from the renamed loader. 79 new
  files: 52 admin scripts, 2 admin stylesheets, the preload helper, the renamed loader and 23 image
  originals.
- [x] T026 [US2] Run the budget, CSP, visual and a11y projects through the existing wrapper with no
  threshold, snapshot or baseline edited (ask Don before a full `pnpm run verify`; run only the
  changed-paths tier locally, per memory). Confirm `git status` shows no `*.png`, snapshot or
  budget file changed. Known red: W6 only. Commit locally.
  Result (note in `.cache/053-dist-client-comparison.md`): no visible HTML difference. e2e 829,
  a11y 650, budget 71 and visual 78 all pass; no baseline moved. The first comparison found more
  than FR-016 allowed, and its notes misread two of the causes; T026a records what was verified.
- [x] T026a [US2] Verify each difference T025 first found, and remove the one FR-016 does not
  allow. **Layer: build** (`local-site.test.ts` "public pages and the CMS admin in one build",
  contract P1, P2), seen red first: P1 on the original configuration, P2 by a temporary import of
  the admin stylesheet in `BaseLayout.astro` (reverted). Both seen green on 2026-12-02 after T026b,
  with P2 in its strict form.
  1. **A style hash, not a script hash.** Every public page's `style-src` (not `script-src`)
     gained `sha256-LjBEvc+R4k5P9fm4EpbBaPGGyoEoBGXwqFGICehcK44=`, the SHA-256 of the admin
     page's 785-byte boot-loader stylesheet (`emdash/src/astro/routes/admin.astro`), which Astro
     inlined and put in its one build-wide hash list. It allowed only that exact CSS (no `url()`,
     no `@import`, no script). `script-src` and every other directive were unchanged, and no page
     had `'unsafe-inline'` or `'unsafe-eval'`. Astro's CSP has no per-route list and its runtime
     API only adds hashes; EmDash has no option. Fixed with `build.inlineStylesheets: "never"`
     (contract A8): no public page had an inlined stylesheet, so public HTML is otherwise unchanged.
  2. **The loader rename** is the one accepted difference (FR-016): the loader now imports the
     shared preload helper, one more file of 1.8 KB (0.9 KB compressed), with no admin code; the
     loader shrinks from 2,333 to 640 bytes, so the page's scripts grow by 68 bytes (180
     compressed) and one request. The assessment's own client chunk is byte for byte `main`'s.
  3. **Admin files under `_astro/`** are referenced by no public page, hold no secret and no
     content, are public on production like every `/_astro/` file (Access covers `/_emdash/*`),
     and get the same `/_astro/*` header rules.
  4. **The 23 image originals** are kept because EmDash's on-demand routes make the build a server
     build, and in a server build Astro keeps every image the Worker bundle imports. There is no
     prune step: Wrangler uploads all of `dist/client` except `.assetsignore` (`wrangler.json`,
     `.dev.vars`), so they are deployed. Each is byte for byte a file already in the public
     repository, so accepted; follow-up in spec "Out of scope".
- [x] T026b [US2] Stop fixture builds scanning EmDash's sources, and cap the build project's
  workers (research R16). **Layers: unit** (`fixture-site-content.test.ts` "the fixture site's
  root": no `node_modules` entry, caches outside the root; `config-files.test.ts` "caps the build
  project's workers"), **build, `sync`** (`fixture-site.test.ts`: the harness's root and its
  cleanup) and **build** (P2, strict). Red: the unit and `sync` tests failed on the old builders
  (a `node_modules` entry in the root, no `fixtureCaches`), the cap test on the uncapped config,
  and P2 failed falsely on the fixture site's stylesheet before its matcher was loosened (now
  restored to strict). Fix: no `node_modules` link in either builder, each site's Astro and Vite
  caches beside it (`fixtureCaches`), removed by `cleanup`; `maxWorkers: 2` and
  `sequence.groupOrder: 1` on the `build` project. Green: all four, and each of the 14 build test
  files alone (peaks 2.9 to 4.2 GB), then the whole `pnpm run test:build` once (291 s, peak
  7.2 GB). One fixture build: about 10 GB and 30 s before, 3.4 GB and 9 s after, with no EmDash
  or Kumo class in the site stylesheet.

## Phase 5: Setup-check items 19 to 24 (US4)

**Purpose**: the setup check can confirm each new resource. Known red: W6 only.

**Independent test**: each new check has a passing, a failing and a `couldNotCheck` case; the
registry and docs drift tests pass.

### Tests first

- [x] T027 [P] [US4] Add six test files under `tests/unit/setup-check/checks/`:
  `content-database.test.ts`, `media-bucket.test.ts`, `session-store.test.ts`,
  `emdash-secrets.test.ts`, `admin-access.test.ts`, `admin-sign-in.test.ts`, per
  `contracts/setup-items.md`. Each has a passing case, at least one failing case and a
  `couldNotCheck` case for a missing token, and those that use a new read permission a
  `couldNotCheck` case for that permission missing, whose message names it (FR-023), all through
  fake providers. `admin-sign-in` also asserts its SQL reads no column other than `value`, `role`
  and the count (Principle VII), and checks both databases plus the anonymous media probe.
  **Layer: unit** (setup-check unit). Run; see them fail because the checks do not exist.
- [x] T028 [P] [US4] Extend the existing registry and docs tests in `tests/unit/setup/`:
  `items.test.ts` (24 items, items 19 to 23 before-merge and 24 after-merge, unique order, known
  `dependsOn`, item 2 and the token's manifest entry naming the three new read permissions),
  `docs-structure.test.ts` (24 item sections in step order, a "Content management" part heading
  before item 19, item 2 listing the R2, KV and Access read permissions) and
  `skill-behaviour.test.ts` (the walkthrough has a content-management step that shows the hand-off
  script only for Don to run himself and never names `versions secret put` or `versions deploy`).
  Rewrite the "only sends the one fixed SELECT" assertion in
  `tests/unit/setup-check/providers/read-only.test.ts` to S2 in `contracts/configuration.md`: the
  D1 query endpoint receives only the fixed set of SELECT constants (today's
  `APPLIED_MIGRATIONS_SQL` plus item 24's two), each a `SELECT`, none naming an email column; the
  other read-only assertions are unchanged. Add a case to
  `tests/unit/setup-check/providers/behaviour.test.ts` that a 401 or 403 from each of the three new
  list reads maps to a `ProviderAccessError` naming the missing permission. Add a test to
  `tests/unit/site-check/crawl.test.ts` that the crawl address set has no path under `/_emdash/`
  (FR-012a). **Layer: unit.** Run; see the registry, docs, skill, read-only and behaviour
  assertions fail.

### Implementation

- [x] T029 [US4] Add `listR2Buckets`, `listKvNamespaces` and `listAccessApplications` to the reader
  interface in `scripts/setup-check/types.ts` and implement them in
  `scripts/setup-check/providers/cloudflare.ts` (read-only, through the existing
  `CloudflareReader`; reuse the existing name-only secret listers), plus one D1 read for item 24
  that sends only its two fixed SELECT constants (S2). The three permission names come from
  research R13, which cites no Cloudflare page for them: check them against Cloudflare's current
  API token permissions documentation before writing them, and record the page and the date read
  in the task notes. Run T028's read-only and behaviour tests; see green.
  *Notes (2026-12-02):* read <https://developers.cloudflare.com/fundamentals/api/reference/permissions/>.
  The names are "Workers R2 Storage Read", "Workers KV Storage Read" and "Access: Apps and Policies
  Read" (account scope), with no colon in the first two. Reader forms, from the installed `cloudflare`
  7.3.0 SDK: `r2.buckets.list`, `kv.namespaces.list`, `zeroTrust.access.applications.list`. EmDash
  1.7.0 tables `options(name, value)` and `users(role)` confirmed; Admin is 50.
- [x] T030 [US4] Create the six checks in `scripts/setup-check/checks/{content-database,media-bucket,session-store,emdash-secrets,admin-access,admin-sign-in}.ts`
  and register items 19 to 24 in `scripts/setup-check/items.ts` (order and `dependsOn` per
  setup-items.md; messages plain and naming the next action). Confirm item 24's table and column
  names (`options`, `users`, `role`, Admin = 50) in the installed `emdash` 1.7.0 source before
  writing the SQL. In `scripts/setup-check/secrets.ts`, add the new items to the `usedBy` of the
  entries they read and the three new read permissions to `CLOUDFLARE_API_TOKEN`'s `permissions`.
  Run T027 and T028's registry tests; see green.
- [x] T031 [US4] Edit `docs/setup.md`: a "Content management" part with sections for items 19 to
  24 (anchors matching `items.ts`), the intro count, and the item 2 token permissions (the three
  read permissions T029 confirmed). It also says (FR-008, FR-022, FR-024, FR-012b):
  - that the two audience tags and the two encryption keys must differ, and where each comes from;
  - how to replace a lost or exposed encryption key, and to back the key up before anything is
    ever encrypted with it;
  - never to use `versions secret put` or `versions deploy`;
  - the order of the seven steps in spec FR-022 and why each comes where it does;
  - for each dashboard step, the Cloudflare documentation page it was written from and the date it
    was read (research R7 gives the pages);
  - the remaining exposure of `dcc-web-preview` until slice 3 (#216);
  - in item 24's section, where the recovery steps for a wrong or half-done setup are (spec
    FR-012b).

  Run the docs and drift tests; see green.
- [x] T032 [P] [US4] Edit `.claude/skills/setup-walkthrough/SKILL.md`: sections for items 19 to 24
  and the hand-off, matching `docs/setup.md`, in the FR-022 order, with the same documentation
  pages and dates, the `dcc-web-preview` exposure note and the ban on `versions secret put` and
  `versions deploy`. Run T028's skill test; see green.
- [x] T033 [US4] Run the Phase 5 tests and commit locally. Known red: W6 only.

## Phase 6: The guarded setup script (US4)

**Purpose**: the one script Don runs at the hand-off, written and tested now.

### Tests first

- [x] T034 [US4] Add `tests/unit/setup/cms-resources.test.ts`. Runs `scripts/setup/cms-resources.sh`
  with stubbed `pnpm` and `wrangler` on `PATH` and checks, per `contracts/handoff.md`: each guard
  (wrong directory, wrong branch, not signed in to the configured account, wrong Node major) stops
  before any change; the order of calls (existence checks, six creates with `--location wnam` for
  D1 and R2, production then preview keys, then audience tags); every wrangler call carries
  `--env-file /dev/null`; no `versions secret put` and no `versions deploy` ever appear; secrets
  are piped and never echoed or logged; a re-run skips existing resources; a failing step stops
  at once and deletes nothing; output files go under `.cache/setup/`. **Layer: unit.** Run; see it
  fail because the script does not exist.

### Implementation

- [x] T035 [US4] Write `scripts/setup/cms-resources.sh` to the handoff contract (guards, idempotent
  creates, two separately generated encryption keys piped from `pnpm exec emdash secrets generate`,
  `read -rs` for the two audience tags with empty and identical values refused, `printf '%s' | …`
  puts, `.cache/setup/cms-resources.json` with IDs and statuses, `.cache/setup/cms-resources.log`
  of command names and outcomes only, one-line summary at the end). Make it executable. The D1 and
  `preview base-config secret put` forms are already used in `docs/setup.md`; research does not
  cite a source for the R2 and KV create and list forms (`r2 bucket create --location`,
  `kv namespace create`, their list commands and `--json` output), so check each against the
  current Wrangler command reference (`wrangler <cmd> --help` on the pinned 4.169.1) and note it
  in the task notes. Run T034; see green. Do **not** run the script itself: it is Don's.
  *Notes (checked against the installed Wrangler 4.169.1 with `--help` and its source):* `d1 list
  --json`, `d1 create --location wnam`, `r2 bucket create --location wnam`, `r2 bucket list`
  (prints `name:` lines, no `--json`), `kv namespace list` (JSON by default, no `--json` flag),
  `kv namespace create <title>` (no `--location`; the title is the name as given), `secret put --name`
  and `preview base-config secret put --worker-name` all exist as planned. Differences: the create
  commands offer to edit `wrangler.jsonc` in a terminal, so they run with stdin from `/dev/null`;
  `emdash secrets generate` prints the key alone on stdout (instructions on stderr); `setup/config.json`
  names no account, so the script shows the signed-in account and asks for `yes`, and refuses an API
  token login; the audience tags are asked for before any change. Contract and docs updated.
- [x] T036 [US4] Run the Phase 6 tests, the lint and the changed-paths tier. Known red: W6 only.
  Commit locally. **Do not push.**

## Phase 7: Hand-off to Don (account work, not for a subagent)

**Purpose**: Don creates the Access applications and the Cloudflare resources. **The orchestrator
pauses the pipeline here and hands Don the steps (the question text carries them, per memory).
No subagent runs any task in this phase.** Steps are in `contracts/handoff.md`, "The pause: what
Don does". Nothing is pushed, so no preview exists yet.

- [x] T037 **[DON]** Step 1, dashboard. In Zero Trust > Access controls > Applications, create
  `dcc-web admin` (self-hosted, `www.doncoleman.ca`, path `_emdash`, policy Allow with Don's
  address only, the identity provider already used for previews) and `dcc-web media` (path
  `_emdash/api/media/file`, policy Bypass for Everyone). Keep the `dcc-web admin` application's
  Application Audience (AUD) tag for T038 without pasting it into chat. Copy the AUD tag of the "Previews only" application from
  slice 2 the same way. Confirm the team domain (`<team>.cloudflareaccess.com`).
- [x] T038 **[DON]** Step 2, guarded script. In the repository root on branch `053-emdash-install`,
  with the nvm Node, run `! bash scripts/setup/cms-resources.sh`. It creates the six resources,
  puts the encryption keys, asks for the two AUD tags with hidden input, and writes
  `.cache/setup/cms-resources.json`. If it stops, fix the cause and run it again; a re-run
  completes only what is missing (FR-022b).
- [x] T039 **[DON]** Tell the orchestrator the script finished and give the Access team domain (not a
  secret). Never paste an AUD tag or key into chat.
  Note: Don reported T037 to T039 done on 2026-12-02; the script log ends with "six resources present, four secrets put".

## Phase 8: Real IDs

**Purpose**: write the returned values into the configuration, turn W6 green, and push.

**Independent test**: W6 is green and `pnpm setup:check` reports items 19 to 23 complete.

- [x] T040 [US4] Read `.cache/setup/cms-resources.json` and copy the four non-secret IDs into
  `wrangler.jsonc`: `CONTENT_DB` and `previews.CONTENT_DB` `database_id`, and `SESSION` and
  `previews.SESSION` `id` (handoff.md table). Put the team domain into `setup/config.json`
  `accessTeamDomain`. Remove the placeholder comments. Never write an AUD tag or key anywhere.
- [x] T041 [US4] Run `tests/unit/site/config-files.test.ts`: **W6 is now green**, and so is every
  other assertion. Then run
  `pnpm setup:check --item content-database --item media-bucket --item session-store --item emdash-secrets --item admin-access`
  (quickstart step 6): all five must report complete. If any is missing, report which and stop for
  the orchestrator. Commit locally.
- [x] T042 Run the changed-paths tier through the usual wrapper (quickstart step 5): fully green,
  no skipped W6. Ask Don before a full local `pnpm run verify`; otherwise CI runs it.
  Note: the changed-paths tier prints `full`. Don chose the local run. The full `pnpm run verify`
  passed on 2026-12-02 at commit b4727d97, under the memory guard (peak 7,055 MB).

**Checkpoint**: green gate, real IDs, still nothing pushed.

## Phase 9: Documentation (US5, US1)

**Purpose**: docs that need the real values or the final state.

- [x] T043 [P] Edit `docs/emdash-roadmap.md`: mark slice 5 built on the branch, point to
  `docs/content-model.md`, and list under slice 5 the results still to be recorded after the
  production checks (the save and publish measurement, the FR-026 re-tests, any admin barrier met
  per FR-033). Plain language. Do not invent figures.
- [x] T044 [P] Check `docs/setup.md`, `docs/content-model.md` and the walkthrough skill against the
  real final names and anchors; fix any drift. Run the docs drift tests and the docs tier.
  Commit locally.

## Phase 10: Final gate, pull request and preview checks

**Purpose**: the full gate, the first push, the PR, and Don's checks. Principle II: CI `verify`
must be green.

- [x] T045 Merge `origin/main` into the branch if it has moved, resolve only real conflicts, and rerun
  the changed-paths tier.
- [x] T046 First push (the hand-off is complete, so Access and the resources exist). Run
  `gh auth switch --user drc-agents`, push, `gh pr create`, then `gh auth switch --user drcdev`
  straight after. The PR body states: the expected added cost ($0 a month; fallback Workers Paid
  at $5 a month inside the $13 ceiling), the HTML comparison result from T025 with each difference
  it found listed for Don (T026a: the style hash removed with `build.inlineStylesheets: "never"`;
  the assessment loader's new file name and its one extra 1.8 KB file; the admin's client files
  under `/_astro/`, public like every `/_astro/` file; the 23 unlinked image originals that are
  deployed), that no baseline or
  threshold moved, the pnpm release-age note (no exclusion), that Dependabot security alerts cover
  the new packages through the lockfile (FR-027), and every `[PREVIEW-CHECK]` item below under its
  own heading, split into two groups (FR-022c): "On the preview, before approving" (T048 to T052,
  preview setup first) and "On production, straight after the merge" (T053 to T057), with the
  rule that Don approves only after the first group and only when he can do the production setup
  the same day.
- [x] T047 Arm auto-merge with `gh pr merge --auto --merge` after the final push (a late commit is
  carried in a docs-only follow-up PR). Watch the `verify` run by run id, not with
  `gh pr checks --watch`. CI green is the gate. If the gate fails, fix the cause on the branch and
  keep the resources (FR-029).
- [x] T048 [PREVIEW-CHECK] On the PR's preview (quickstart check 1, FR-012, FR-012a, FR-012b,
  SC-001): open `https://<alias>-dcc-web.drc-dev.workers.dev/_emdash/admin`; Access asks for
  sign-in; complete setup with "include sample content" unticked; confirm you are the only user,
  your own account, role Admin.
- [x] T049 [PREVIEW-CHECK] After T048, the model (quickstart check 2, FR-003, FR-014a, FR-017, SC-001): six
  collections, two taxonomies and two menus, all empty; no scheduling, comments or plugin page; the
  project `diagram` field accepts an SVG and a body image does not; the uploaded SVG's media
  address downloads and carries a `sandbox` policy; delete the test SVG.
- [x] T050 [PREVIEW-CHECK] After T048, re-tests (quickstart check 3, FR-011, FR-012a, FR-026): the
  account step offered no passkey sign-up; with only the service token
  `/_emdash/api/content/posts` answers 401; and a second setup call made with only the service
  token answers `ALREADY_CONFIGURED`, which records whether the service token can still complete
  setup.
- [x] T051 [PREVIEW-CHECK] After T048, the admin's own policy (quickstart check 4, FR-013, FR-014): the
  admin works with no console errors except EmDash's own policy messages; a public page's source
  on the preview has no `'unsafe-inline'` and no `Server-Timing` header.
- [x] T052 [P] [PREVIEW-CHECK] The CI crawl (quickstart check 5, FR-011): the `verify` crawl of the
  preview passed. Don approves only after checks 1 to 5 and only when he can do checks 6 and 7 the
  same day (FR-012a, FR-022c).
- [x] T053 [PREVIEW-CHECK] On production, straight after the merge, the anonymous access check before
  anything else (quickstart check 6, FR-010, FR-012a, SC-002): in a private window
  `/_emdash/admin` and `/_emdash/api/manifest` go to Access sign-in; an address under
  `/_emdash/api/media/file/` is not sent to sign-in and answers not found. If the admin is not
  sent to sign-in, do not open it and follow FR-012b.
- [x] T054 [PREVIEW-CHECK] Production sign-in and setup (quickstart check 7, FR-012, FR-012b, SC-001):
  open `https://www.doncoleman.ca/_emdash/admin`, sign in through Access, complete setup with
  sample content unticked; confirm the one user is you with role Admin.
- [x] T055 [PREVIEW-CHECK] The save and publish measurement on Workers Free (quickstart check 8,
  FR-025, SC-007, R10): tail `dcc-web` with `--env-file /dev/null` into
  `.cache/measure/tail.json`, create a test post, save, wait a minute, publish, stop the tail; note
  each request's `cpuTime` and `outcome` and the D1 read and write queries; delete the test post;
  report the figures to the orchestrator, which records them in T058; if either request was
  refused, move to Workers Paid ($5 a month, as Principle VIII allows) and report the move.
- [x] T056 [PREVIEW-CHECK] Setup check after setup (quickstart check 9, FR-023, SC-006): run
  `pnpm setup:check --item admin-sign-in`; it reports complete for both databases.
- [x] T057 [PREVIEW-CHECK] Public pages on production (quickstart check 10, FR-016, SC-003): the home
  page, a post, the contact form with one test message from Don, and the questions panel look and
  behave as before.
- [x] T058 After T053 to T057 have results, open the docs-only follow-up PR from `drc-agents` that
  writes the measurement, the re-test results and any admin barrier into `docs/emdash-roadmap.md`
  under slice 5 (FR-025, FR-026, FR-033, FR-034). If a request was refused and Don moved to
  Workers Paid, the PR records the move and states the new monthly cost, $5 (FR-025). The slice is
  not done until each `[PREVIEW-CHECK]` item has a result.

**Results (2026-12-02).** PR #233 merged with CI green. T053 was checked by the agent with
anonymous requests rather than a private window: the admin and the manifest went to Access
sign-in and a media address answered not found. The admin then failed to load on production;
PR #234 fixed it (see the roadmap, slice 5, "Barriers met"). After that Don completed setup
(T054), the measurement (T055) and the public page check (T057), and the setup check reported
"Admin set up" complete (T056). T058 is the pull request that adds this note; it also moves the
model to EmDash's Categories and Tags, so it is not docs-only.

## Dependencies and order

- Phase 1 (T001 time gate) blocks everything. Phase 2 follows Phase 1. Phase 3 needs the install
  (T003) and the Phase 2 config. Phase 4 needs Phases 2 and 3. Phases 5 and 6 need only Phase 2
  and can follow Phase 4 in order; Phase 6 comes after Phase 5 because the script's wording
  matches `docs/setup.md`.
- Phase 7 needs Phases 1 to 6 complete and committed. Phase 8 needs Phase 7. Phases 9 and 10
  need Phase 8. Nothing is pushed before T046.
- Within a phase, a test task precedes the implementation it covers, and the failing run is seen
  before the implementation starts.

## Parallel opportunities

- T005 to T010 (different test files); T012 beside T011; T019 and T020; T027 and T028; T032
  beside T031; T043 and T044. Don's preview checks are not all independent: T048 (setup) comes
  first, then T049 to T051 in any order; T052 needs only the CI run. On production, T053 comes
  first and T054 before T055 and T056.

## Implementation strategy

Stories US1 and US2 (P1) are delivered by Phases 2 and 4 plus the production checks; US5 by Phase
3; US4 by Phases 5 to 8; US3 by T048 to T052. The MVP is Phases 1 to 4: EmDash installed and
configured with no change to any public page. Everything before Phase 7 is local, so a failure
costs no Cloudflare state.

## Phase 11: Convergence

- [x] T059 In `tests/unit/content-model/description.test.ts`, add the missing direction of the three-way check: the collection names in the `EmDashCollections` block of `emdash-env.d.ts` equal the seed's collection slugs, and each generated interface's own fields (leaving out the fields EmDash adds to every entry, such as `id`, `slug`, `status`, `createdAt`, `updatedAt`, `publishedAt`, `byline`, `bylines` and `terms`) together with its `References` fields equal that collection's seed fields. Today the test checks only that each seed field appears in the types, so a collection or field left in a stale `emdash-env.d.ts` passes. Test-only work: first confirm the new check fails on a copy of the types with one extra field, then confirm it passes on the committed file. Run it before T042 per FR-021 (partial)
