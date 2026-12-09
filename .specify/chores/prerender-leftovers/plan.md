# Chore plan: prerender-leftovers (complexity review D3)

Branch: `chore/prerender-leftovers`, from `origin/main` at 4d38aa15 (after #283). There is no issue for D3: phases
D to F of the simplification plan run without issues. The source is row D3 of `docs/complexity-review.md` and its
Decisions table (no decision names D3; decision 6 keeps comments that cite a spec number valid). Line numbers below
are as of 4d38aa15.

## Goal

Row D3 of `docs/complexity-review.md` ("Simplify what served prerendered pages") removes what the site kept for
prerendered pages after every page moved to on-demand rendering. This chore:

- replaces the runtime parser of `public/_headers` with a plain header object in `src/lib/header-contract.ts`,
  held equal to `public/_headers` by one parity test, and drops the middleware's dead prerendered-response branch;
- trims `src/lib/site-origin.ts` to what its callers use;
- removes the prerender settings from `astro.config.mjs` (`prerenderConflictBehavior`, `prerenderEnvironment`,
  the `cloudflare:workers` prerender stub plugin, the `build: "compile"` image service) and, if the build allows,
  the direct `sharp` dependency;
- folds the shared preamble of the four listing routes (all posts, the two series, a topic) into one helper.

The row is then updated with what was done, the measured figures, and the claims that turned out stale. This is a
refactor with no visible change: every page, header and redirect answers the same before and after.

## Acceptance

**Before state (4d38aa15, measured 2026-12-09):**

| Measure | Before | Source command |
|---|---|---|
| `src/lib/header-contract.ts` | 85 lines | `wc -l` |
| `src/lib/header-middleware.ts` | 47 lines | `wc -l` |
| `tests/helpers/headers.ts` | 12 lines | `wc -l` |
| `public/_headers` | 20 lines | `wc -l` |
| `src/lib/site-origin.ts` | 91 lines | `wc -l` |
| `astro.config.mjs` | 208 lines | `wc -l` |
| `src/lib/prerender/cloudflare-workers-stub.mjs` | 12 lines | `wc -l` |
| `vitest.config.ts` | 67 lines | `wc -l` |
| Listing routes: `writing/all` 63, `convergence` 35, `drift` 35, `topics/[topic]` 39 | 172 lines | `wc -l src/pages/writing/{all,convergence,drift}/'[...page].astro' src/pages/writing/topics/'[topic]'/'[...page].astro'` |
| `tests/unit/site/header-contract.test.ts` | 78 lines, 13 tests | `wc -l`; Vitest JSON reporter |
| `tests/unit/site/headers.test.ts` | 134 lines, 20 tests | same |
| `tests/unit/site/middleware.test.ts` | 338 lines, 64 tests | same |
| `tests/unit/site/astro-config.test.ts` | 364 lines, 33 tests | same |
| `tests/unit/site/site-origin.test.ts` | 129 lines, 17 tests | same |
| `tests/unit/site/prerender.test.ts` | 25 tests | same |
| `tests/unit/site/no-content-reads.test.ts` | 120 lines, 14 tests | same |
| `tests/component/cms/empty-listings.test.ts` | 7 tests | same |
| The eight files above together | 193 tests, all passing | `bash scripts/run-guarded.sh 300 pnpm exec vitest run <the eight files> --reporter=json --outputFile=<scratch>` |
| `"sharp"` in `package.json` | line 44, `"sharp": "0.35.5"` | `grep -n '"sharp"' package.json` |

**After (mechanical checks):**

1. `git grep -n "parseHeaderRules\|_headers?raw\|isPrerendered" -- src` prints nothing. `src/lib/header-contract.ts`
   exports the header rules as a plain object, and a parity test in `tests/unit/site/header-contract.test.ts`
   checks that `public/_headers` is, byte for byte, that object written out in Cloudflare's `_headers` format.
   `git diff origin/main -- public/_headers` is empty.
2. `git grep -n "prerenderConflictBehavior\|prerenderEnvironment\|prerender-stub\|build: \"compile\"" -- astro.config.mjs tests/unit/site/astro-config.test.ts`
   prints nothing, and `src/lib/prerender/` does not exist. The adapter's image service is `"cloudflare-binding"`.
3. `package.json` has no `sharp` line, or row D3 records why it stayed (W4 backs it out if the build or its output
   changes).
4. `git grep -n "getPublishedPosts(), getSiteNavigation()" -- src/pages/writing` lists `writing/index.astro` only
   (it has no pagination and stays as it is); the four listing routes call the shared helper.
5. A production-mode `pnpm run build` passes, and the relative file list of `dist/client` is identical before
   (built at 4d38aa15) and after; any text file in `dist/client` whose content differs is explained in the row
   or the change that caused it is backed out.
6. Test counts after: `header-contract.test.ts` 12 (two parser tests out, one parity test in), `middleware.test.ts`
   63 (the prerendered-response test out), `astro-config.test.ts` 32 (the `prerenderConflictBehavior` test out;
   the stub test and the image-service test rewritten, not removed), `headers.test.ts` 20, `site-origin.test.ts`
   17, `prerender.test.ts` 25, `no-content-reads.test.ts` 14 and `empty-listings.test.ts` 7 unchanged, plus a new
   `tests/unit/cms/post-listing.test.ts` with at least 5 tests. Every removed assertion is mapped in its work item.
7. The full gate is green (`node scripts/ci/changed-paths.ts --base origin/main` gives the full tier; the
   orchestrator runs it after Don's go-ahead, or CI does). In it, `tests/e2e/header-contract.spec.ts`,
   `headers.spec.ts`, `blog-pagination.spec.ts`, `blog-seeded.spec.ts` and the build tests pass unchanged in their
   assertions.
8. Row D3 states what was done, the net lines of code and tests from `git diff --numstat origin/main`, and the
   claims that were stale.

## Scope

**In:**

- `src/lib/header-contract.ts`, `src/lib/header-middleware.ts`, `tests/helpers/headers.ts`, and the unit tests
  that read them (`header-contract.test.ts`, `middleware.test.ts`), with the stale comments in those files and in
  the two e2e header specs.
- `src/lib/site-origin.ts` (trim only; every exported function and constant with a caller stays).
- `astro.config.mjs` prerender settings and image service; `src/lib/prerender/cloudflare-workers-stub.mjs` moves to
  `tests/helpers/cloudflare-workers-stub.mjs` for Vitest; `vitest.config.ts`, `no-content-reads.test.ts` and
  `astro-config.test.ts` follow.
- `sharp` in `package.json` and `pnpm-lock.yaml`.
- A shared helper `src/lib/cms/post-listing.ts` for the four listing routes, with its unit test.
- Stale prerender and `_headers` comments that D2 left for D3 (`src/styles/global.css:6`, `astro.config.mjs:163`,
  `playwright.config.ts:5`, `scripts/setup-check/items.ts:47`, `src/lib/cms/failure.ts:35` if it reads as current
  behaviour), `docs/testing.md`, `docs/architecture.md`, `docs/operations.md` where the change makes them wrong,
  and row D3 plus the D3 bullet of "Not yet verified" in `docs/complexity-review.md`.

**Out:**

- `public/_headers` itself: it stays, unchanged. Cloudflare's asset layer still reads it for every static file
  (`/_astro/*`, `/og-default.png`, fonts), and the build test holds `dist/client/_headers` equal to it.
- One dynamic series route in place of `writing/convergence/` and `writing/drift/`. A route
  `src/pages/writing/[series]/[...page].astro` has more path segments than `src/pages/writing/[slug].astro`, so by
  Astro's route priority ("Routes with more path segments will take precedence", docs.astro.build/en/guides/routing/#route-priority-order)
  it would answer every post address `/writing/<slug>/`. That changes which route answers an address. Row E4 already
  plans "one series route in place of two" when topics come from the CMS. Here the two series files keep only their
  constant and a call to the shared helper.
- The two old-address stubs `src/pages/writing/topics/{convergence,drift}/[...page].ts`. The row does not name them,
  and folding them into `topics/[topic]/` would change which route answers `/writing/topics/drift/2/`.
- Replacing the build-time `site` with the request origin. Pages still read `Astro.site` on request (`Seo.astro`,
  feed links, `rss.xml.ts`), which comes from `resolveSiteOrigin` at build time; using the request host would change
  the canonical address on a version preview URL.

**Follow-ups (for the PR body):**

- A request for a missing file under `/_astro/` reaches the Worker (no static file matches and there is no
  `not_found_handling`), and the middleware applies the `/_astro/*` rule to the not-found answer, so that 404 carries
  `Cache-Control: public, max-age=31536000, immutable` over its own `no-store`. Found by reading code, not observed on
  the wire. Changing it changes a header, so it is not in this chore.
- One series route: row E4.

## Principles touched

- **I. Tests and the release gate.** Each code or config item starts with a test that fails first (the parity test,
  the new astro-config expectations, the helper's unit test). The `sharp` removal and the site-origin trim change no
  behaviour and are held by the existing tests and the build. Every removed assertion is mapped to where it lives
  after, or is removed with the code it covered. The full gate runs before the PR merges.
- **III. First-party before custom.** The Astro Docs MCP was consulted for the Cloudflare adapter's `imageService`
  (default `cloudflare-binding`; `compile` transforms only prerendered routes), `prerenderEnvironment` (only affects
  prerendering; on-demand pages always run in workerd) and route priority. The change moves the site onto the
  adapter's defaults and drops a custom Vite plugin.
- **IV. Architecture.** Every page is still rendered on request; `prerender.test.ts` and the build test "dist/client
  holds no .html page" stay as the guard that made the prerender settings dead.
- **VII. Access and security.** The header contract still applies to static and rendered responses alike, with a
  test that holds them equal: the new unit parity test holds the object equal to `public/_headers`, and
  `tests/e2e/header-contract.spec.ts` still holds the two paths equal on the wire. Every header every response
  carries is unchanged.
- **IX. Accessible, fast and private.** No visible change; image URLs and transforms on request are unchanged (same
  runtime image service).

## Decisions made in this plan

1. **The header object keeps all five rules, not only `/*`.** The middleware applies the contract to every
   on-demand response, and three non-`/*` rules can reach one: `/writing/*/question-source.json` (an on-demand
   route that carries `X-Robots-Tag: noindex` on production from this rule), the workers.dev host rule, and the
   `/_astro/*` rules on a Worker-answered miss (see the follow-up). Dropping them would change headers. So the
   object mirrors the file rule for rule, in file order, with the header names in the file's case, and the existing
   matcher (`headersFor`, `applyHeaderContract`) stays. What goes is the text parser and the `?raw` import of
   `public/_headers` into the Worker bundle.
2. **Parity by writing the object out, not by parsing the file.** The parity test renders the object in `_headers`
   format (pattern line, two-space-indented `Name: value` lines, a blank line between rules) and compares it with
   the file's bytes. No parser remains in `src/` or `tests/`. `tests/helpers/headers.ts` keeps its API
   (`headerRules()` returning lowercase-named maps, and `headersPath`) but builds the maps from the object, so the
   six e2e specs and `headers.test.ts` need no change beyond comments.
3. **The `context.isPrerendered` branch goes.** Nothing is prerendered (`prerender.test.ts`; build test GW3), so it
   is never taken.
4. **`site-origin.ts` is trimmed, not removed.** All five exported names except `SiteOriginEnv` and
   `PREVIEW_SERVING_WORKER_NAME` have callers outside the file. The trim: unexport those two (`SiteOriginEnv` is the
   parameter type of `resolveSiteOrigin`; keep it as an inline or local type), drop the `workerName` check in
   `resolveSiteOrigin` that `previewOrigin` already makes, merge the two branch checks, and rewrite the header
   comment (it names only two of its six callers). The test file's line 2 ("does not exist yet") is stale too.
5. **Image service: `"cloudflare-binding"`, stated explicitly.** It is the adapter default and its runtime half is
   the one in use today (`runtime: "cloudflare-binding"`); the build half only touches prerendered routes, of which
   there are none. Stating it keeps the dependency on the `IMAGES` binding visible next to `wrangler.jsonc`.
6. **The `cloudflare:workers` stub moves to `tests/helpers/`.** Vitest aliases `cloudflare:workers` to it
   (`vitest.config.ts:64`), so it is still needed, but only by tests. Its `src/` entry in `no-content-reads.test.ts`'s
   allow-list goes with it.
7. **`sharp` is its own item, after the image-service change.** It has no direct import. Astro lists it as an
   optional dependency and miniflare as a dependency (`pnpm-lock.yaml`), so it stays installed. W4 proves the removal
   with a production-mode build, the build tests and the `dist/client` comparison, and backs it out with the reason
   recorded if any of them changes.
8. **The listing fold is a helper, not a route.** `readPostListing(context, select)` in `src/lib/cms/post-listing.ts`
   does, in today's order: page number (not-found when invalid, before any read), the parallel read of posts and
   navigation (read failure answers the error page), `select(posts)` (not-found when it returns `undefined`, which is
   how the topic route rejects an unknown topic after the read, as today), `paginate` (not-found past the last page),
   then `cacheWithShell(context.cache, read.cacheHint, ["posts"], navigationRead.cacheHint)`. It returns either the
   `Response` to send or `{ page, navigation }`.

No `[NEEDS DECISION]` items: the tree settled each question.

## Work items

Each item leaves the tree green. Implementers run the targeted files named under the guard
(`bash scripts/run-guarded.sh <s> pnpm exec vitest run <files>`), then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`.

### W1: Header contract as a plain object, with one parity test

- [x] Test-first: add the parity test, see it fail, then replace the parser.
- Files: `src/lib/header-contract.ts`, `src/lib/header-middleware.ts`, `tests/helpers/headers.ts`,
  `tests/unit/site/header-contract.test.ts`, `tests/unit/site/middleware.test.ts`; comments only in
  `tests/e2e/header-contract.spec.ts` and `tests/e2e/headers.spec.ts`.
- Steps:
  1. In `header-contract.test.ts`, add the parity test (one primary layer: unit): render `HEADER_RULES` from
     `src/lib/header-contract.ts` in `_headers` format and expect it to equal `readFileSync(headersPath, "utf-8")`.
     It fails (no export).
  2. In `header-contract.ts`, export `HEADER_RULES` (pattern → header name in file case → value, the five rules of
     `public/_headers` in order) and remove `parseHeaderRules`. `headersFor` lowercases names. Keep `headersFor` and
     `applyHeaderContract`; their rules argument defaults to or is built from `HEADER_RULES`.
  3. In `header-middleware.ts`, drop `import contract from "../../public/_headers?raw"`, the parse, and
     `if (context.isPrerendered) return response;`. Rewrite the header comment so it no longer describes prerendered
     responses or `_headers` read at build time; keep the spec citations.
  4. `tests/helpers/headers.ts`: build `headerRules()` from `HEADER_RULES` (lowercase names), keep `headersPath`;
     update its comment. `middleware.test.ts`: take `rules` from the helper, drop the `isPrerendered` argument of
     `run()` and the context objects.
- Coverage mapping:
  - `header-contract.test.ts` "reads the file the way the test helper does" → replaced by the parity test (the file
    must equal the object the site and the helper both use; stronger).
  - `header-contract.test.ts` "skips comments and blank lines, lowercases names and keeps order" → removed with the
    parser it tested. Order and names are held by the parity test's byte comparison; lowercasing by the `headersFor`
    tests, which compare with the helper's lowercase maps.
  - `middleware.test.ts` "returns a prerendered response untouched" (M1) → removed with the branch; no prerendered
    response exists (`prerender.test.ts` "%s is drawn on request"; build test "GW3: dist/client holds no .html page").
  - `middleware.test.ts` "leaves a prerendered response and the admin alone" → keeps its admin half under the name
    "leaves the admin alone"; the prerendered half goes as above.
  - All other assertions in both files stay, with rules from the object.
- Test: run `header-contract.test.ts`, `middleware.test.ts`, `headers.test.ts`, `no-content-reads.test.ts`; expected
  counts 12, 63, 20, 14. `astro check` must pass (the `?raw` import is gone).

### W2: Trim `src/lib/site-origin.ts`

- [ ] Existing tests hold the behaviour; no new test (no behaviour changes).
- Files: `src/lib/site-origin.ts`; line 2 of `tests/unit/site/site-origin.test.ts` (stale "does not exist yet").
- Steps: per decision 4. Keep `FALLBACK_ORIGIN`, `SiteOriginConfig`, `previewAlias`, `previewOrigin`,
  `resolveSiteOrigin` and their behaviour exactly. Check `git grep -n "SiteOriginEnv\|PREVIEW_SERVING_WORKER_NAME"`
  shows no use outside the file before unexporting.
- Test: existing `site-origin.test.ts` (17), `astro-config.test.ts` (33 at this point), `deploy-preview.test.ts`,
  `config-files.test.ts`; then `verify:quick`. Target: `site-origin.ts` at 80 lines or fewer.

### W3: Remove the prerender settings from `astro.config.mjs`

- [ ] Test-first: change `astro-config.test.ts` expectations, see them fail, then change the config. Prove with a
  production-mode build.
- [ ] [PREVIEW-CHECK] On the branch preview, a post with pictures and the home page photo show their pictures
  (served through `/_image`), as on production.
- Files: `astro.config.mjs`, `src/lib/prerender/cloudflare-workers-stub.mjs` → `tests/helpers/cloudflare-workers-stub.mjs`,
  `vitest.config.ts`, `tests/unit/site/astro-config.test.ts`, `tests/unit/site/no-content-reads.test.ts`.
- Steps:
  1. Before any change, build at the current commit in production mode
     (`bash scripts/run-guarded.sh 900 pnpm run build`, with no `WORKERS_CI`) and save `find dist/client -type f | sort`
     and a `shasum` of each file to the scratchpad.
  2. In `astro-config.test.ts`: delete "sets prerenderConflictBehavior to error"; replace "stands in for
     cloudflare:workers in the prerender environment only (A5)" with "registers no prerender stand-in for
     cloudflare:workers" (no Vite plugin has `applyToEnvironment` naming `prerender`, and the config source has no
     `prerenderEnvironment`); replace the FR-009 regex with one that requires `imageService: "cloudflare-binding"`.
     See them fail.
  3. In `astro.config.mjs`: remove `prerenderConflictBehavior` and its comment, `prerenderEnvironment: "node"` and its
     comment, the `dcc-web:cloudflare-workers-prerender-stub` plugin (keep `tailwindcss()`), and set
     `imageService: "cloudflare-binding"` with a one-line comment (images are resized on request by the `IMAGES`
     binding). Remove `fileURLToPath` from the imports only if nothing else uses it (line 24 does). Fix the
     comment at line 163 (the frame-ancestors header is sent by the header contract: `public/_headers` for static
     files and the middleware for pages).
  4. `git mv` the stub to `tests/helpers/cloudflare-workers-stub.mjs`, rewrite its comment (a Vitest stand-in), point
     `vitest.config.ts` at it and fix the comment there, and drop its line from `ALLOWED` in `no-content-reads.test.ts`.
  5. Build again in production mode and compare with step 1: the file list must be identical; any differing text
     file is explained in the summary or the cause backed out.
- Coverage mapping: `prerenderConflictBehavior` test → removed with the setting; it governs only prerendered routes
  (docs.astro.build/en/reference/errors/prerender-route-conflict/), and `prerender.test.ts` keeps every page on
  request. The A5 stub test → replaced by the "no prerender stand-in" test; the stub's remaining use is exercised by
  every unit test that imports `src/lib/site-environment.ts` (for example `middleware.test.ts`). FR-009 → rewritten,
  still on the image service.
- Test: `astro-config.test.ts` (32), `no-content-reads.test.ts` (14), `middleware.test.ts`, `prerender.test.ts`;
  `bash scripts/run-guarded.sh 900 pnpm exec vitest run --project build` once (the build tests run the real build);
  then `verify:quick`. If the build fails without the stub or `prerenderEnvironment`, restore only the piece the
  build needs and record the error text in the summary for the row.

### W4: Remove the direct `sharp` dependency

- [ ] No behaviour: n/a (dependency removal; proven by the production build, the build tests and the `dist/client`
  comparison).
- Files: `package.json`, `pnpm-lock.yaml`.
- Steps: remove `"sharp": "0.35.5"` from `dependencies`; run `pnpm install` (through the guard's node, per
  `CLAUDE.md`) so the lockfile drops the importer entry only; confirm `git diff pnpm-lock.yaml` removes the
  `sharp` importer lines and adds or removes no other package. Build in production mode and compare `dist/client`
  with the W3 after-list; run the build project once under the guard.
- If the build fails, the lockfile changes other packages, or `dist/client` differs: revert both files and record
  the reason for the row.
- Test: `bash scripts/run-guarded.sh 900 pnpm exec vitest run --project build`, then `verify:quick`.

### W5: One helper for the listing routes' preamble

- [ ] Test-first: write `tests/unit/cms/post-listing.test.ts`, see it fail, then add the helper and move the routes
  onto it.
- Files: new `src/lib/cms/post-listing.ts`, new `tests/unit/cms/post-listing.test.ts`,
  `src/pages/writing/all/[...page].astro`, `src/pages/writing/convergence/[...page].astro`,
  `src/pages/writing/drift/[...page].astro`, `src/pages/writing/topics/[topic]/[...page].astro`.
- Steps: the helper per decision 8, typed with `AnswerContext` from `failure.ts`, `RouteCache` from `cache.ts`, and
  `params.page`. Each route keeps its own comment (trimmed of what the helper now says), its own `select` (all: every
  post; series: `isInTopic(post, SERIES)`; topic: `undefined` unless `topicPageIds(...)` includes the id, else the
  filtered posts) and its markup. The two series files keep `const SERIES` and differ by it and the comment only.
- Test (one primary layer: unit, with `getPublishedPosts` and `getSiteNavigation` mocked as in
  `tests/unit/cms/posts.test.ts` or `empty-listings.test.ts`): an invalid page number answers not-found without
  reading; a read that throws answers the read failure; `select` returning `undefined` answers not-found; a page
  past the last answers not-found; a good page returns `{ page, navigation }` and sets the cache with the `posts`
  tag and the navigation's tags. Then run `tests/component/cms/empty-listings.test.ts` (7, unchanged),
  `tests/unit/cms/pagination.test.ts`, `tests/unit/site/prerender.test.ts`, and `verify:quick`. The e2e specs
  `blog-pagination.spec.ts` and `blog-seeded.spec.ts` run in the gate unchanged.
- Target: the four routes together at 140 lines or fewer (from 172), helper included in the row's code figure.

### W6: Comments, docs and row D3

- [ ] No behaviour: n/a (docs and comments).
- Files: `src/styles/global.css` (line 6: the build no longer has prerender chunks, if W3 confirmed it; keep the
  `@source not` rules), `playwright.config.ts:5`, `scripts/setup-check/items.ts:47`, `src/lib/cms/failure.ts:35`
  (only if it reads as current prerender behaviour; it states a true fact today), `docs/testing.md` (lines 117-121
  "Header contract, two layers": the object and the parity test, no "skips a prerendered one"; line 357 if
  wording changed), `docs/architecture.md` (lines 44-45: headers come from `src/lib/header-contract.ts`, held equal
  to `public/_headers`; lines 24-31 if the route list mentions the helper), `docs/operations.md:151` and `:175`
  only if now wrong, `docs/complexity-review.md`.
- Steps:
  1. Run every acceptance command and record the after figures, and `git diff --numstat origin/main` split into code
     (`src/`, `astro.config.mjs`, `vitest.config.ts`, `package.json`), tests (`tests/`) and docs.
  2. In row D3's "Removes or saves" cell, append after the estimate, in the style of rows D1 and D2:
     "Done: …" (the orchestrator adds "in #<PR>" after the PR opens). Say what went; the net lines of code and tests;
     and what in the row was stale: `public/_headers` stays (the asset layer needs it; only the runtime parser went,
     and the object keeps all five rules because three can reach an on-demand response); `site-origin.ts` could only
     be trimmed (pages read `Astro.site` on request, which it sets at build); the series routes stay two files
     (Astro's route priority would hand post addresses to a `[series]` route; E4 owns one series route); the result
     for `sharp` and each prerender setting, with the reason for anything kept; and the row's estimate against the
     measured figures. Name the `/_astro/` 404 cache header as left open.
  3. Update the "Not yet verified" bullet on `sharp` and the prerender settings with the result.
- Test: `bash scripts/run-guarded.sh 600 pnpm exec vitest run tests/unit/site/docs-named-paths.test.ts` (every path
  a doc names exists; `src/lib/prerender/` must not be named anywhere in docs), then `verify:quick`.

## Risks

- **Production build differs from local** (it has before: PR #234). W3 and W4 build in production mode and compare
  `dist/client`; the build tests run the real build; the preview check covers image delivery on Workers Builds.
- **Astro may still build a prerender environment** with no prerendered route, and without the stub EmDash's
  top-level `cloudflare:workers` import could fail there. The default `workerd` prerender environment resolves the
  module natively, so it should not; if it does, W3 keeps the smallest piece the build needs and records why.
- **Header drift.** The object and the file can now be edited apart; the parity test fails on any byte difference,
  and the e2e header-contract spec still compares both paths on the wire.
- **Lockfile churn.** `pnpm install` could re-resolve other packages; W4 rejects any lockfile change beyond the
  `sharp` importer lines.
- **Parallel worktrees** hold ports 4321 and 4322; if the local gate is red only from port collisions, let CI run it
  (memory: CI verify when local is load-bound).
