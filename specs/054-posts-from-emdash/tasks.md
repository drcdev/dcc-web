# Tasks: Serve posts from EmDash

**Input**: `specs/054-posts-from-emdash/` (spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: plan.md, spec.md, constitution 5.0.0. Issue #221, slice 8 of `docs/emdash-roadmap.md`.

**Tests are mandatory** (constitution Principle I; the template's "optional" does not apply). Every
behaviour has test tasks ordered before the implementation they cover, written to fail first. Each test
task names its one primary layer in `**[Layer: ...]**`, the cheapest layer that can observe the
behaviour ("Where a test goes" in `docs/testing.md`; Development Workflow in the constitution). A second
layer appears only with a written reason in the task.

## Format and markers

`- [ ] T### [P?] [US#?] Description with file path`

- **[P]**: can run in parallel with other [P] tasks in the same phase (different files, no unfinished dependency).
- **[US1]..[US5]**: the spec's user stories. Phases 1 to 4 (setup, platform, data) carry no story label.
- **`[DON-ONLY]`**: a step only Don can run (decision 14: no agent holds a content token, and agents never
  run a content script against a deployed site) or a decision only he makes. **An implement subagent MUST NOT
  attempt it, MUST leave it unticked and MUST list it in its summary.**
- **`[PREVIEW-CHECK]`**: work a subagent cannot verify locally because it needs a deployment or Don's eyes.
  Per `.claude/skills/_shared/preview-check.md` (mandatory): leave it unticked, list it in the summary; the
  orchestrator collects every open one under its own heading in the PR body. They do not hold back auto-merge.
- Tasks in **Phase 17** are the only ones an agent does not do during `/speckit-implement`. Most carry one or
  both markers. Two are agent work that needs production and waits for Don (reference capture and comparison);
  they are marked `[PREVIEW-CHECK]` and run by the orchestrator when the task's own wait condition holds. The
  last (branch clean-up) is orchestrator work that waits for the merge and carries no marker.
- Task ids are stable. Where analysis moved a task or added one (T125 to T127), the file order is the order of
  work, not the id order.

## Commands

Every `pnpm`, `astro`, `playwright` or `wrangler` call follows `CLAUDE.md` "Local toolchain": run `node -v`;
heavy runs go through `bash scripts/run-guarded.sh <seconds> <cmd...>` and the `RUN_EXIT=` line is read.
`pnpm run verify:quick` means `bash scripts/run-guarded.sh 900 pnpm run verify:quick`. Ask Don before a full
`pnpm run verify` (Phase 16). Seeded server = Playwright's fixture site on port 4322 (`fixture-seed` and
`sections` projects); real-content server = port 4321.

## Checkpoint rule

`verify:quick` runs lint, types, `test:unit` (the Vitest `unit` project, which holds both `tests/unit/**`
and the component tests in `tests/component/**`), `test:worker` and the real-content build. It does not run
the `build` Vitest project or any Playwright project. Each phase's checkpoint says whether `verify:quick` is
green, and names any red in the other layers as an expected consequence of the switch. A component test
changed in a phase is made to pass in that phase. **Expected red, by design, until the phase named:**

- Phase 5 commits the seeded tests failing (FR-024a step 1). Red there: the new seeded specs only.
- Phase 6 commits the component, unit and browser tests for the post page and the lists failing. It has no
  checkpoint of its own: `verify:quick` is red from those tests until Phase 7 ends, and Phase 7's checkpoint
  is the next green one. Phases 6 and 7 are one unit of work because the post page and the lists share the
  card components and the `PostSummary` type; switching one without the other breaks the typecheck and the
  build.
- Phases 7 to 11 replace file-based routes with EmDash-served ones. From Phase 7, the old file-based **build
  tests and e2e specs** that still open posts on the real-content server (4321) go red as their routes
  move. They are listed in Phase 12 and are rewritten or deleted there; none is loosened.

---

## Phase 1: Setup and the build proof

**Purpose**: the plan's first risk. Prove the home and About routes can be drawn on request without modules
that use `node:fs` or Sätteri (research R10). Later tasks depend on its outcome.

**Fallback (named in the plan, research R10)**: if `render()` of a page file still pulls a Worker-unsafe
module, import the compiled MDX modules directly (`import Home, { frontmatter } from
"../content/pages/index.mdx"`, which carries no Markdown processor at run time).

- [X] T001 Run `node -v` (use `source ~/.nvm/nvm.sh && nvm use` if it differs from `.nvmrc`), confirm no sibling worktree holds ports 4321 or 4322, and read `docs/testing.md` ("Where a test goes", "Servers and the build layout"), `.claude/skills/_shared/visual-baselines.md`, `.claude/skills/_shared/preview-check.md` and research R10. No file changes.
- [X] T002 **[Layer: Build]** Write `tests/build/on-demand-routes.test.ts`, run through `tests/build/run-astro.ts`, failing first: after a production build with `src/pages/index.astro` and `src/pages/about.astro` on request, (a) the Worker bundle's chunks for those two routes import no `node:fs` and no Sätteri module, (b) every `_astro/` image the server code names survives the production-only prune step (`src/lib/prune-unreferenced-assets.ts`; About has three `SideImage` pictures; slice 5 barrier), (c) `dist` holds no prerendered `index.html` or `about/index.html`. Why this layer: only the real `astro build` can show bundling and the prune step (research R10; Development Workflow on build tests). The fixture-only preview-link route check is added to this file in Phase 9 (T061).
- [X] T003 [P] **[Layer: Unit]** Write `tests/unit/reading-time.test.ts` (moved from `tests/unit/markdown/reading-time.test.ts`): `minutesForWords` and `words` behave as before, at least 1 minute, and the module has no Sätteri or `node:fs` import (FR-005).
- [X] T004 [P] **[Layer: Unit]** Extend `tests/unit/content/addresses.test.ts`: the pure href helpers (`postHref`, `projectHref`) are importable from a module with no `node:fs`, and the existence checks stay in a separate module (research R10).
- [X] T005 Split `src/lib/content/addresses.ts` into pure href helpers and the `node:fs` checks (new file beside it); move `minutesForWords` and `words` to `src/lib/reading-time.ts`; update every importer; `src/lib/markdown/reading-time.ts` keeps working until Phase 13 deletes it. T003 and T004 pass.
- [X] T006 Add `src/pages/index.astro` and `src/pages/about.astro` with `export const prerender = false`, drawing the page files with `render()` exactly as `src/pages/[...slug].astro` does; leave both addresses out of that route's `getStaticPaths()` (so `prerenderConflictBehavior: "error"` never sees two routes). Section components that need posts (`RecentWriting`, `StartHere`, `CareerTimeline`), and `src/lib/career.ts` and `src/lib/reading-paths.ts` behind them, read through a new `src/lib/cms/posts.ts` placeholder that returns no posts and re-exports the existing `PostSummary` type, so nothing on these routes imports `src/lib/posts.ts` (it imports Sätteri). Any component test that fed these sections posts from files is updated here so `verify:quick` stays green. Filled in Phase 8.
- [X] T007 Run T002's test. If it passes, record "R10 proof passed, no fallback" as a dated line under R10 in `specs/054-posts-from-emdash/research.md`. If it fails on a Worker-unsafe import, apply the fallback above, run it again and record which fallback was used and why. If prune removes a server-named image, fix `src/lib/prune-unreferenced-assets.ts` to keep it, with a case in the same test.

**Checkpoint**: T002 green; `verify:quick` green. The real-content server (4321) has an empty content database,
so its home and About pages now draw with no posts; build-project and e2e tests that expect posts there
are red by design until Phase 12.

---

## Phase 2: Platform configuration (cache, routing, images, headers)

**Purpose**: the settings every on-demand page depends on (FR-002, FR-008, FR-009, FR-016, FR-031a).
Contracts: `contracts/public-routes.md` rows W1 to W4, C1 to C8, H1, H2.

- [X] T008 [P] **[Layer: Unit (config)]** Extend `tests/unit/site/config-files.test.ts`: `assets.run_worker_first` holds `/api/*`, `/_emdash/*`, `/_image`, `/`, `/about`, the `/writing` routes and `/sitemap-writing.xml` per W1 and no `/interactive` path (the assessment page stays a static asset), with the four negative patterns that keep `public/_redirects` lines (`/writing/topics/drift` and `/writing/topics/convergence`, with and without a tail) on the asset layer (FR-031a); `not_found_handling` stays `404-page` (W2); `images: { binding: "IMAGES" }` at the top level and under `previews` and not in legacy `env.preview` (W3, W4).
- [X] T009 [P] **[Layer: Unit (config)]** Extend `tests/unit/site/astro-config.test.ts`: `cache.provider` is `cacheCloudflare()`, `routeRules` come from `src/config/cache.ts` (`maxAge` 300, `swr` 60, one route list), `image.service` is `{ build: "compile", runtime: "cloudflare-binding" }`, `customSitemaps` names `sitemap-writing.xml` (C1, FR-002, FR-009, FR-026).
- [X] T010 [P] **[Layer: Unit]** Update `tests/unit/site/prerender.test.ts` and `tests/unit/site/no-content-reads.test.ts` to the allow list of on-demand routes (post pages, listings, series, topics, feed, `sitemap-writing.xml`, question source, home, About, `500.astro`); `/interactive/wayfinder/` and every other page stay prerendered (Principle V, FR-003).
- [X] T011 [P] **[Layer: Unit]** Extend `tests/unit/site/worker-entry.test.ts`: the Worker entry's `ASSETS` stand-in answers `question-source.json` by an in-process call to the site with no credentials, cookies or preview token, and passes every other asset request through (FR-017, Q4); `/api/*` responses carry `Cloudflare-CDN-Cache-Control: no-store` (C6).
- [X] T012 [P] **[Layer: Unit]** Extend `tests/unit/site/header-contract.test.ts` and `tests/unit/site/middleware.test.ts`: on-demand responses carry the `public/_headers` contract (H1) and a hash-based CSP with no `'unsafe-inline'` (H2); the feed and sitemap carry the same contract as the static files they replace (FR-008). The existing pair that holds `_headers` and `header-middleware.ts` equal stays the second layer; no new second layer.
- [X] T013 Add `src/config/cache.ts` (one lifetime: `maxAge` 300, `swr` 60, and the route list); set `cache.provider`, `routeRules`, `image.service` and `customSitemaps` in `astro.config.mjs` (consult the Astro Docs MCP for `experimental` route cache and the Cloudflare adapter image service; name the pages in the commit message or research note, constitution Development Workflow); T009 and T010 pass.
- [X] T014 Update `wrangler.jsonc`: `run_worker_first` with the negative patterns, the `IMAGES` binding at the top level and under `previews`, nothing for legacy `env.preview`; check that `scripts/e2e-wrangler-config.ts` (the 4321 server) carries the new rules and the `IMAGES` binding through and keeps dropping `routes`; add `images: { binding: "IMAGES" }` to `FIXTURE_WRANGLER_CONFIG` in `scripts/build-fixture-site.ts`, because the seeded server (4322) has its own config with no `assets` rules (every request reaches its Worker, so `run_worker_first` does not apply there) and its `/_image` needs the binding; T008 passes.
- [X] T015 Add the `ASSETS` stand-in and the `/api/*` `no-store` header to `src/lib/worker-entry.ts`; ensure on-demand responses get the header contract and CSP in `src/lib/header-middleware.ts`; T011 and T012 pass.
- [X] T016 Run `pnpm run verify:quick`.

**Checkpoint**: `verify:quick` green. No page changes yet.

---

## Phase 3: Data libraries, part 1 (topics, pagination, reading time, post mapping)

**Purpose**: the pure and near-pure code that turns EmDash entries into the existing view shapes
(`data-model.md` sections 1 and 2; FR-005, FR-006, FR-012, FR-013, FR-002c). New code lives in `src/lib/cms/`.

- [x] T017 [P] **[Layer: Unit]** Write `tests/unit/cms/topics.test.ts`, failing: `topicsFromTerms(terms, topics)` maps Categories only (tags ignored); no category gives no pills; a repeated category appears once; two series give one series marker, the first in `src/config/topics.ts` order; a term with no settings entry is a free-form `TopicRef` with the term's label; a series-id category (`drift`, `convergence`) is that series (FR-012).
- [x] T018 [P] **[Layer: Unit]** Write `tests/unit/cms/pagination.test.ts`, failing: slicing 12 a page, newest first, a page past the last returns nothing (the route answers 404), page 1 has no `/1/` address (FR-001, L1).
- [x] T019 [P] **[Layer: Unit]** Extend `tests/unit/reading-time.test.ts` with Portable Text: `readingMinutes(content)` = `minutesForWords(words(extractPlainText(content)))`, code blocks and images handled, empty body gives 1 minute, never throws (FR-005, P7, FR-013).
- [x] T020 [P] **[Layer: Unit]** Write `tests/unit/cms/posts.test.ts`, failing: `toPostSummary(entry)` fills `PostSummary` (`data-model.md` 2); missing `alt` on the feature picture gives `alt: ""` (decorative, FR-013); missing picture gives none; `updated` before `date` or unparseable is left out; an entry with no slug is skipped; a reserved slug (`all`, `drift`, `convergence`, `topics`, `rss.xml`) is left out of every list; the list function issues one collection query however many posts there are (checked with 200 fake entries, the sized bound), and picks related posts in code (FR-002c, with a counting fake of `getEmDashCollection`); a query that errors (database unavailable) throws, so the route answers the error page, and never returns a short or empty list (L5, FR-024e); a missing or unusable value inside a returned entry is left out and the rest is mapped (FR-013).
- [x] T021 [P] Implement `src/lib/cms/topics.ts` (`topicsFromTerms`, pure) and `src/lib/cms/pagination.ts` (pure); T017 and T018 pass.
- [x] T022 Implement `readingMinutes` in `src/lib/reading-time.ts` (T019 passes) and `src/lib/cms/posts.ts`: `getPublishedPosts()`, `getPostBySlug(slug, { preview })`, `toPostSummary`, `toPostView` using EmDash `getEmDashCollection`, `getEmDashEntry` and `entry.data.terms`, adding the `posts` cache hint to every list and the entry id hint to the entry (C2, C3); reuse the unchanged `selectRelated`, `selectLanding`, `selectRecent` from `src/lib/content/post-order.ts` (P8, L2, L3). The Phase 1 placeholder's no-post functions stay beside these, and the home and About sections keep calling them until T057 wires them to the real ones. The new mapping returns its own type (`CmsPostSummary`, `featureImage` as the EmDash image value) beside the unchanged `PostSummary`, so the file-based routes and the card components keep type-checking; T043 makes it the one `PostSummary` when every caller switches in Phase 7. T020 passes. Consult the Astro Docs MCP and EmDash's query API docs for the exact call shapes.
- [x] T023 Run `pnpm run verify:quick`.

**Checkpoint**: `verify:quick` green. Nothing is routed to the new libraries yet.

---

## Phase 4: Data libraries, part 2 (redirect following, question source) and the fixture seed

**Purpose**: renamed posts in lists (FR-003b), the questions text source (FR-017), and the seed that every later
integration test reads (FR-028, `data-model.md` section 5).

- [x] T024 [P] **[Layer: Unit]** Write `tests/unit/cms/redirects.test.ts`, failing, given rows: `resolveNamedPosts(slugs, published, redirectRows)` keeps a published slug; follows a renamed slug to the new post with its current title; follows at most 3 hops; a loop, a chain longer than 3 and a chain ending at an unpublished or missing post leave the link out; a slug that resolves to the same post twice appears once; order is the file's order; rows are read once and only when a named post is missing (FR-003b, L4).
- [x] T025 [P] **[Layer: Unit]** Rewrite `tests/unit/questions/source.test.ts`, failing: `buildQuestionSource(entry)` takes Portable Text: paragraphs and headings as text, code blocks as `[code example]`, images dropped, capped at `MAX_INPUT_CHARS`; `hash` = SHA-256 of `JSON.stringify([title, summary, JSON.stringify(content)])`; it is built from the published entry only and ignores `_preview` (FR-017, FR-018, Q1 to Q3).
- [x] T026 [P] **[Layer: Unit]** Update `tests/unit/content-model/fixture-seed.test.ts` for the seed additions below (`data-model.md` section 5a) (model part still equal to `seed/seed.json`), failing until T028.
- [x] T027 Implement `src/lib/cms/redirects.ts` (read-only query of `_emdash_redirects` through EmDash's `getDb()`, enabled rows only, source compared with and without the trailing slash) and `src/lib/cms/resolve-posts.ts` (T024 passes); implement `src/lib/questions/source.ts` for Portable Text with EmDash `extractPlainText` (T025 passes).
- [x] T028 Add the seed additions of `data-model.md` section 5a to `seed/fixtures.json`: draft `fixture-draft`; redirect `/writing/fixture-old-address/` to `/writing/text-only/`; one post with both `drift` and `convergence` categories; one post whose feature picture has no alt text; one published post with the reserved slug `all`; two redirects pointing at each other (`/writing/fixture-loop-a/`, `/writing/fixture-loop-b/`); a code line wider than 320 px in the `built-in-blocks` entry if it has none. Reading paths and career steps are still files on the seeded server, so their additions (section 5b) are T127 in Phase 8, after the rules take plain slugs. Follow `docs/testing.md` "Real content in tests" (fixture slugs are literals in tests). T026 passes.
- [x] T029 [P] Set the preview-signing secret variable (`EMDASH_PREVIEW_SECRET`, a fixed test value) in the seeded server's generated config in `scripts/build-fixture-site.ts` (used in Phase 9). Do not add reading-path or career fixture items that name missing or renamed posts yet: the rule files still check `reference("posts")` until T056, and such items would fail the seeded build and every seeded test with it.
- [x] T030 Run `pnpm run verify:quick`.

**Checkpoint**: `verify:quick` green.

---

## Phase 5: Seeded integration tests, written failing (FR-024a step 1)

**Purpose**: Principle I and FR-024a step 1: the tests against the fixture seed exist and fail because the
data path is not routed yet. **[Layer: Integration on the seeded server]** for every task here, in the
`sections` project: request-level and journey checks on port 4322, with fixed expectations and fixture slugs
as literals. Why this layer and not E2E: these behaviours depend on content held in the CMS, which is what
the constitution's integration layer covers; only journeys and browser-only behaviour go to E2E (Phases 8 to 10, 12).

The seeded integration tests live in three files, as the plan's test plan names them:
`tests/e2e/posts-seeded.spec.ts` (posts, lists, feed, sitemap, redirect, bodies),
`tests/e2e/posts-preview-seeded.spec.ts` (drafts, previews, cache headers, question source) and
`tests/e2e/home-about-seeded.spec.ts` (home and About). All run in the `sections` project. Tasks that write the
same file run in order.

Local servers do not run Workers Cache ("Local Vitest tests do not exercise Workers Caching", research R2), so
these tests check the headers that drive caching, never a cache hit; Don's production check (T122) checks hits,
purges and that a preview request cannot fill or read a visitor's copy.

- [X] T031 Register the new specs in the fixture-site list at the top of `playwright.config.ts` (`posts-seeded`, `posts-preview-seeded`, `home-about-seeded`) so they run on 4322 only.
- [X] T032 [P] [US1] Write `tests/e2e/posts-seeded.spec.ts` (posts and lists), failing: each seeded post page shows the parts of P1, and each post page and listing page (including `/writing/all/2/`) has a canonical link to its own `www.doncoleman.ca` address with no query string, also when requested with one (FR-004, FR-008a); topic pills from categories, free-form topics, no-category post, both-series post shows one series marker (FR-012, P9); related posts published only, at most 3 (FR-006); `/writing/`, `/writing/all/`, `/writing/all/2/`, a page 3 that answers 404, `/writing/drift/`, `/writing/convergence/`, `/writing/topics/<seeded topic>/` list the right posts newest first, 12 a page, with the pagination landmark and current page marked (FR-001, R2 to R5, L1); an unknown topic is 404 (R5); the reserved-slug post `all` is left out of every list, the feed and the sitemap and the code route wins (edge case).
- [X] T033 [US1] Same file, `tests/e2e/posts-seeded.spec.ts` section "feed, sitemap, redirect": `/writing/rss.xml` lists published posts only with title, address, date, summary (FR-007, R6); `/sitemap-index.xml` names the built sitemap and `sitemap-writing.xml`, which lists `/`, `/about/`, every listing, series and topic page with page numbers and every published post, addresses only, no draft; the built `sitemap-0.xml` lists `/interactive/wayfinder/` and `sitemap-writing.xml` does not (FR-019, FR-026, R10, R11, R12); `/writing/fixture-old-address/` and `/writing/fixture-old-address/?x=1` answer 301 to `/writing/text-only/` with no query string (FR-031, R13). The error status of an unreadable sitemap is T048's (unit), because the seeded server cannot make its database fail; FR-031a's routing is T008's (config) and the production comparison's (T121), because the seeded server has no `assets` rules. Run after T032 (same file).
- [X] T034 [US1] Same file, section "bodies": for `/built-in-blocks/` and every fixture post, the drawn body has no `style` attribute, no inline `<script>` and no `on*` attribute (FR-010b, B-rows); tables sit in a keyboard-reachable region named "Table 1", "Table 2" in body order with header cells marked (FR-010a); a feature picture with no alt text draws as `alt=""` (FR-013, P5). Run after T033 (same file).
- [X] T035 [P] [US2] Write `tests/e2e/posts-preview-seeded.spec.ts`, failing: a draft address without a link answers 404 with the same page as an unknown address, a past-last page and an expired or altered `_preview` token (FR-014, V1, V3); the draft is in no listing, feed, sitemap, related list, home, About, question source (SC-007); a valid signed link (made by the fixture-only page, Phase 9) draws the draft with the post template, a `noindex` meta tag, `Cache-Control: private, no-store, no-transform`, the header contract, no questions panel and no questions script or request, and a canonical link to the public address (FR-015, FR-008a, V2, V5, C5); not-found responses from the on-demand routes (a draft, an unknown slug, a past-last page, an unknown topic) carry `Cloudflare-CDN-Cache-Control: no-store` (FR-002a, C8; the error response's header is T055's unit case); every page response from R1 to R10 to a visitor carries the `posts` tag, the entry id on R1 and R7, `max-age=300` and `stale-while-revalidate=60`, no `Set-Cookie` and no `Vary` on a cookie or request header (FR-002, FR-002a, C2 to C4); a request carrying `_preview`, valid or not, gets `Cache-Control: private, no-store, no-transform` and no shared-cache directive that allows storing (FR-002a, C5).
- [X] T036 [P] [US1] Write `tests/e2e/home-about-seeded.spec.ts`, failing: home Recent writing shows the newest published posts (L3); Start here shows the post named by `fixture-old-address` under its new address and current title, leaves out the missing slug and the loop item, and the page still draws (FR-003, FR-003b, L4); About's career step follows the rename and drops `fixture-draft` (FR-003a, R9); an unpublished post is gone from both. The fixture reading-path and career items these cases name arrive in T127 (Phase 8), so until then these cases fail for that reason too, which is the data path not yet built. A database failure on these pages is the error page (FR-024e), covered by T020 and T055 at the unit layer.
- [X] T037 [US5] Add to `tests/e2e/posts-preview-seeded.spec.ts` (after T035, same file): `/writing/<published>/question-source.json` answers 200 with the published text and hash; a draft or unknown address answers 404 with the same body; `?_preview=` is ignored (FR-017, R7, Q1 to Q3).
- [X] T038 Run the new specs: `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections` on the new files only, and confirm each fails for the expected reason (routes not on EmDash yet), not for a typo. Commit them failing (the `after_tasks`/implement commit hooks do the committing); record the failure list in the PR notes. **Do not weaken a test to get green.**

**Checkpoint**: `verify:quick` green (Playwright is not part of it). **Expected red:** the new seeded specs only.

---

## Phase 6: User Story 1, part A: tests for the post page, the lists, the feed and the sitemap, written failing (Priority: P1) MVP

**Goal**: every test that Phase 7 makes pass exists and fails first (Principle I). Phases 6 and 7 are one unit
of work: the post page and the listings share `PostCard`, `LeadStory`, `SeriesBanner` and the `PostSummary`
type, so changing those for the post page while the listings still read files would break the typecheck and
the build (see "Checkpoint rule"). **No checkpoint here**: `verify:quick` is red from these tests until Phase
7 ends.

- [X] T039 [P] [US1] **[Layer: Component]** Update `tests/component/post/PostLayout.test.ts`, failing: parts in P1 order; no assessment link in the title card (P2, `title-extra` slot unfilled); body is `<PortableText>` with `BlockTable` for tables; table regions named "Table 1", "Table 2" in body order (FR-010a); preview variant shows a draft notice and leaves out the questions panel (P10, FR-015); no feature picture or a picture without alt still draws (FR-013). Why not integration: slot and prop wiring is cheapest to see in the component layer; the drawn page is covered by T032.
- [X] T040 [P] [US1] **[Layer: Component]** Update `tests/component/post/PostCard.test.ts`, `LeadStory.test.ts`, `PostHero.test.ts`, `SeriesBanner.test.ts` for the EmDash image value (`{ src, alt, caption, width, height }`) at the display widths: cards 320, 400 and 640 at quality 65, the lead story and series banner at their current widths, the hero at the post column widths with early loading and high priority, stored width and height on every picture and none when missing (FR-009, P4, P5). Failing first.
- [X] T041 [P] [US1] **[Layer: Component]** Update `tests/component/post/Share.test.ts` and the SEO checks in `tests/component/Seo.test.ts`: share image is a 1200 px wide JPEG of the feature picture through the image endpoint, the site default when none (P6); a preview's canonical link is the public address (FR-008a).
- [X] T046 [P] [US1] **[Layer: Component]** Update `tests/component/post/Pagination.test.ts`, `CardGrid.test.ts`, `FeaturedGrid.test.ts`, `SeriesIntro.test.ts`, `TopicBanner.test.ts`, `RelatedPosts.test.ts` for the new post shape and the labelled navigation landmark with the current page marked (FR-001). Failing first.
- [X] T047 [P] [US1] **[Layer: Unit]** Update `tests/unit/site/feed.test.ts`: the feed builds from published `PostSummary` items only, same title, address, date and summary, same address `/writing/rss.xml` (FR-007). Failing first.
- [X] T048 [P] [US1] **[Layer: Unit]** Write `tests/unit/site/sitemap-writing.test.ts`: the list function returns `/`, `/about/`, each listing, series and topic page with its page numbers, every published post, `/interactive/wayfinder/` is not duplicated, addresses only, reserved-slug posts left out; a failing read throws so the route answers an error status, never a short list (FR-026). Failing first.
- [X] T055 [P] [US1] **[Layer: Component]** Write `tests/component/ServerError.test.ts`: the error page (`src/pages/500.astro`) uses the site layout, meets the accessibility rules (a single level-1 heading, a link home), has no canonical link and says nothing about the cause (FR-024e, FR-008a). In the same file, the shared failure path the on-request routes use answers status 500 with that page and `Cloudflare-CDN-Cache-Control: no-store` (FR-002a, C8). Why the component layer for the failure path: the seeded server cannot make its database fail, and the failure path is a function of the route helper. Failing first.
- [X] T125 [P] [US1] **[Layer: E2E]** Extend `tests/e2e/built-in-blocks.spec.ts` (seeded server), failing: at 320 CSS px wide, `/built-in-blocks/` and a seeded post with a long code line have no sideways scroll outside a table's own region (long code lines wrap); the code block shows its file name in the site's mono font; a captioned picture is a `figure` whose `figcaption` holds the caption (FR-011, B1, B3). Remove the page-local caption rule from `tests/fixtures/server/built-in-blocks.astro` in this task, so the real rule has to come from site CSS (B2). Why E2E: layout width and computed fonts need a browser.
- [X] T126 [P] [US1] **[Layer: Accessibility]** Extend `tests/e2e/a11y.spec.ts` now for `/built-in-blocks/` and one seeded post page at 390 and 1280 px in both themes with zero CSP violations, failing: with the page-local caption rule gone (T125), the dark-theme caption fails contrast until T042, and the post page is not drawn by EmDash until T044 (FR-011 contrast, B2, B4). T084 extends the matrix to every other moved template in Phase 12. Why this layer: contrast needs axe in a browser.

---

## Phase 7: User Story 1, parts A and B: the post page, listings, series, topics, feed and sitemap (Priority: P1)

**Goal**: any seeded post opens at `/writing/<slug>/` with every part of today's page, its body drawn by
EmDash's renderers (table by the site's `BlockTable`), styled in both themes, images resized on request; every
listing, series and topic page and its pages, the feed and the sitemap read published EmDash posts and keep
today's addresses, order, page size and markup. Card components, `PostSummary` and every route that uses them
switch together in this phase.

**Independent Test**: the T032 to T034 specs pass; the Phase 6 tests pass.

- [X] T042 [US1] Add `src/styles/built-in-blocks.css` (imported once from the global styles): styles the code block with its file name in the site mono font and no highlighting, the table, the captioned figure, quotes, lists and headings in both themes; the dark-theme caption colour found in slice 6 (`--emdash-caption-color` per B2); text at least 4.5:1 and meaningful borders 3:1; long code lines wrap so nothing scrolls sideways at 320 px except a table's own region (FR-011, B1 to B4). Consult the Astro Docs MCP for how the site's global CSS is wired. T125 passes; T126 passes for `/built-in-blocks/`.
- [X] T043 [US1] Make `CmsPostSummary` (T022) the one `PostSummary` in `src/lib/content/post-summary.ts` (`featureImage` as the EmDash image value). Update `src/layouts/PostLayout.astro` and `src/components/post/*` (`PostCard`, `LeadStory`, `PostHero`, `SeriesBanner`, `Share`, `PostMeta`, `TopicPill*`) to take the EmDash image value and `PostView`; use EmDash `<PortableText>` with `components={{ type: { table: BlockTable } }}`, the existing `BlockTable` renderer (named regions "Table n"), and EmDash `<Image>` with widths as props; no `title-extra` slot content. `src/lib/posts.ts` has no caller left after this phase's routes switch; if it no longer type-checks, delete it here rather than adapt it (T091 lists it). T039 to T041 pass.
- [X] T058 [US1] Add `src/pages/500.astro` (the site's error page for on-request routes, never cached, `no-store`) and the shared failure path every on-request route uses when a read throws (FR-024e, FR-002a). T055 passes.
- [X] T044 [US1] Replace `src/pages/writing/[slug].astro` with an on-request route (`prerender = false`) that reads `getPostBySlug` and answers the site's not-found page (identical for a draft, an unknown slug and a reserved slug, FR-014) and, through T058's failure path, the error page on a failed read (FR-024e); sets the `posts` and entry-id cache hints and `Cloudflare-CDN-Cache-Control: no-store` on a 404 or 5xx (C8); keeps the canonical link and CSP. Preview handling lands in Phase 9. Replace the `src/pages/writing/[slug]/` question-source route with an on-request `question-source.json.ts` using the Phase 4 source, answering 404 the same way for a draft (R7).
- [X] T049 [US1] Implement the on-request routes (`prerender = false`, reading `src/lib/cms/posts.ts` and `pagination.ts`) in `src/pages/writing/index.astro`, `all/`, `drift/`, `convergence/`, `topics/` (landing, listing, series and topic pages with page numbers; unknown topic and past-last page answer the shared not-found page; a failed read uses T058's failure path), the shared tag and lifetime, and the components of T046; topic pages list `src/config/topics.ts` plus every category in use (`getTaxonomyTerms("category", { includeCounts: true })`, research R12). T046 passes.
- [X] T050 [US1] Rewrite `src/lib/feed.ts` and `src/pages/writing/rss.xml.ts` to read published posts through `src/lib/cms/posts.ts` (`@astrojs/rss`, on request, same tag and lifetime, T058's failure path). T047 passes.
- [X] T051 [US1] Add `src/pages/sitemap-writing.xml.ts` (on request, same tag and lifetime, an error status if posts cannot be read, never a short list) and `src/pages/sitemap-index.xml` handling so the index names the built `sitemap-0.xml` and `sitemap-writing.xml`, with `robots.txt` still naming the index (R10, R11; `src/pages/robots.txt.ts`). T048 passes.
- [X] T045 [US1] Run `pnpm run verify:quick` and `bash scripts/run-guarded.sh 900 pnpm run test:build -- tests/build/on-demand-routes.test.ts`.
- [X] T052 [US1] Run T032 (post pages, parts and lists), T033 (feed, sitemap, redirect), T034 (bodies), T125, T126 (`/built-in-blocks/` and the post page) and the question-source cases of T037 on the seeded server; fix until green. Run `pnpm run verify:quick`.

**Checkpoint**: `verify:quick` green. T032 to T034, T037's question-source cases, T125 and T126 green on 4322.
Red in other layers: the old file-based post build tests and 4321 specs that open posts (Phase 12).

---

## Phase 8: User Story 1, part C: home, About, reading paths and career (Priority: P1)

**Goal**: the home and About pages show current published posts, follow renamed posts and leave out missing
ones.

- [X] T053 [P] [US1] **[Layer: Unit (schema)]** Update the rule tests under `tests/unit/content/collections/` for `career-rules.ts` and `reading-path-rules.ts`: posts are plain slugs (pattern `^[a-z0-9]+(-[a-z0-9]+)*$`, no repeats in a career list), not checked against any post; project references in reading paths stay `reference("projects")` (FR-029, FR-030, R11). Failing first.
- [X] T054 [P] [US1] **[Layer: Component]** Update `tests/component/sections/StartHere.test.ts`, `RecentWriting.test.ts`, `CareerTimeline.test.ts` and `tests/unit/content/reading-path-view.test.ts`, `career-view.test.ts`: sections take resolved posts from `resolveNamedPosts`, show current titles and new addresses, and leave out a missing post (FR-003, FR-003a, L4). Failing first.
- [X] T056 [US1] Change `src/content/collections/career-rules.ts` and `reading-path-rules.ts` to plain slugs; update `src/content/career/*.yaml` and `src/content/reading-paths/*.yaml` to plain slugs; remove the cross-file post checks (FR-029). T053 passes.
- [X] T127 [US1] Add the fixture file additions of `data-model.md` section 5b: in `tests/fixtures/reading-paths/`, an item naming `fixture-old-address`, one naming a slug that does not exist and one naming `fixture-loop-a`; in `tests/fixtures/career/valid/`, a step whose post list names `fixture-old-address` and `fixture-draft`. Update the rule tests' fixture expectations if they count these files (T053). Now that the rules take plain slugs, the seeded build accepts them.
- [X] T057 [US1] Update `src/lib/career.ts`, `src/lib/reading-paths.ts` and `src/components/sections/{RecentWriting,StartHere,CareerTimeline}.astro` to resolve named posts through `src/lib/cms/resolve-posts.ts` (one redirect read per page draw, only when a named post is missing) and wire `src/pages/index.astro` and `src/pages/about.astro` to the real `src/lib/cms/posts.ts` functions in place of the Phase 1 placeholder, with the shared tag and lifetime and T058's failure path. T054 passes.
- [X] T059 [US1] Re-run `tests/build/on-demand-routes.test.ts` (T002) with the real data path to prove the home and About bundle is still Worker-safe; run T036 (home and About seeded) and fix until green; run `pnpm run verify:quick`.

**Checkpoint**: `verify:quick` green. User Story 1's seeded specs (T032 to T034, T036) green on 4322.

---

## Phase 9: User Story 2: drafts, signed previews and publishing behaviour (Priority: P1)

**Goal**: Don can open a signed preview link for a draft and see it in the site's template; a visitor never
sees a draft; a publish, edit or unpublish reaches every page that shows posts.

**Independent Test**: T035 passes; the publish-and-purge timing is checked on production in T122 (caching cannot
run locally, "Local Vitest tests do not exercise Workers Caching", and Worker Previews are never cached).

- [X] T060 [P] [US2] **[Layer: Component]** Extend `tests/component/post/PostLayout.test.ts` and `tests/component/DraftNotice.test.ts`: a preview draws the draft notice (meeting contrast), a `noindex` robots meta, no questions panel and no panel script (FR-015, P10, V5). The analytics beacon is added by Cloudflare, not by the site, so its absence is T035's `no-transform` header and Don's production check (T122), not a component case.
- [X] T061 [P] [US2] **[Layer: Build]** Extend `tests/build/on-demand-routes.test.ts`: the production build has no fixture-only preview-link route (FR-015); the fixture build has it. Why this layer: only the real build shows which routes exist in each mode.
- [X] T062 [US2] Add the preview handling to `src/pages/writing/[slug].astro` using EmDash's signed preview links (`_preview`, `keepDraftsUncached`; consult the EmDash docs through the research notes): a valid token draws the draft's latest content with the post template, `noindex`, `Cache-Control: private, no-store, no-transform`, the header contract, no questions panel, no related-list leak beyond the accepted case (risk table), canonical link to the public address; an expired or altered token and a draft with no token answer the shared 404; site code never logs a preview address (FR-014, FR-015, FR-008a, V2, V3, C5). T060 passes.
- [X] T063 [US2] Add `tests/fixtures/server/preview-link.ts` (a fixture-build-only page that signs a link for a seeded draft whose id is made at seed time) and make `scripts/build-fixture-site.ts` copy it into the fixture build only (decision recorded in the plan's Complexity Tracking). T061 passes.
- [X] T064 [US2] Confirm from EmDash's middleware (research R7 style: cite the file and line in `research.md`) that a page drawn for a signed-in editor is marked private, and that no site code on the on-request routes sets `Set-Cookie` or `Vary` on a cookie or header (FR-002a, C4); fix in the route or middleware where T035 shows a gap. A signed-in session needs Access, so the editor case is checked on production in T122, not locally.
- [X] T065 [US2] Run T035 on the seeded server and fix until green; run `pnpm run verify:quick`.
- [X] T066 [P] [US2] Add a short "After a publish" section to `docs/operations.md`: what purges (the `posts` tag and the entry id, by EmDash), the 5-minute lifetime plus 1-minute stale window, a media edit purges nothing and shows within 6 minutes, a deploy empties the cache (FR-002, FR-002b).
- [ ] T067 [PREVIEW-CHECK] [US2] A signed preview link from the preview admin shows a draft without the questions panel, with the draft notice (FR-015). Don checks it on this branch's preview (quickstart "Preview checks"). The analytics beacon is checked on production in T122, since Cloudflare adds it on the zone, not on preview addresses.
- [ ] T068 [PREVIEW-CHECK] [US2] On this branch's preview, a publish, edit and unpublish of a scratch post in the preview admin show on the post page, listings, home, About, feed and sitemap on the next request (Worker Previews are never cached, research R2, so this proves the pages follow the content, not the cache timing). The SC-004 timing (1 minute on a purge, 6 minutes at most) is checked on production in T122. Don can do it at any time after the PR opens; it needs no migration run.

**Checkpoint**: `verify:quick` green. T035 green on 4322.

---

## Phase 10: User Story 5: the questions panel on EmDash posts (Priority: P3)

**Goal**: the questions API reads a published post's text from the site itself; a draft or unknown address
answers "not found" without calling a model.

- [X] T069 [P] [US5] **[Layer: API (vitest-pool-workers)]** Extend the questions API tests under `worker/` (the existing `pnpm run test:worker` suite): the handler reads the source through the `ASSETS` stand-in; a draft and an unknown address get the same status and body and call no model; a caller can supply only an address, a version hash and the fresh flag, and every other field, the query string and the headers are ignored; the same-origin check and the usage bucket run before the source read; a cache keyed by the new hash regenerates once per version (FR-017, FR-018). Failing first.
- [X] T070 [P] [US5] **[Layer: Component]** Update `tests/component/post/QuestionsPanel.test.ts`: the panel receives the post's hash and is absent on a preview (P10).
- [X] T071 [US5] Adjust the questions handler and `src/lib/questions/` wiring (only where T069 shows a gap: the source address, the stand-in call, the 404 body) and `QuestionsPanel.astro` input; T069 and T070 pass.
- [X] T072 [US5] **[Layer: E2E]** Update `tests/e2e/questions.spec.ts` and `tests/e2e/no-js.spec.ts` post cases to the seeded server (4322) with the stubbed API (`tests/e2e/questions-stub.ts`): reading a post with JavaScript off shows the whole post; the panel journey works (P10, P11). Add both files to the fixture-site list in `playwright.config.ts`. Why E2E: a real browser journey; the request-level rows are Phase 5's.
- [X] T073 [US5] Run `bash scripts/run-guarded.sh 600 pnpm run test:worker` and the two specs; run `pnpm run verify:quick`.

**Checkpoint**: `verify:quick` green.

---

## Phase 11: User Story 3: the self-assessment on its own page (Priority: P2)

**Goal**: `/interactive/wayfinder/` holds the assessment with a title, introduction and post link; the result
has one "Read the Wayfinder post" link and the printable sheet shows the post's address.

- [X] T074 [P] [US3] **[Layer: Unit (schema)]** Update the assessment rule tests under `tests/unit/content/collections/`: `wayfinder.yaml` gains a required `post` address (`/writing/<slug>/`) and `shifts[].anchor` is removed (data-model section 4, FR-019a). Failing first.
- [X] T075 [P] [US3] **[Layer: Unit]** Update `tests/unit/assessment/result-link.test.ts`, `lookup.test.ts`, `question-text.test.ts`: result links are `/interactive/wayfinder/#result=...`; no post expansion in question text; a link made on the old post address shows no result (FR-019, FR-020, A2, A7). Failing first.
- [X] T076 [P] [US3] **[Layer: Component]** Update `tests/component/assessment/SelfAssessment.test.ts`: one "Read the Wayfinder post" link in the result, none per mindset; the printable sheet shows the post's address; no ARIA label or description names a removed id; nothing else changed (FR-019a, A3, A4).
- [X] T077 [P] [US3] **[Layer: Component]** Write `tests/component/assessment/WayfinderPage.test.ts`: one level-1 heading (the page title), an introduction and a post link inside `main` before the assessment, the assessment's own heading is level 2; the canonical link is `https://www.doncoleman.ca/interactive/wayfinder/` with no query string (FR-019, FR-008a, A1). Failing first.
- [X] T080 [US3] **[Layer: E2E]** Move `tests/e2e/self-assessment.spec.ts` and `tests/e2e/self-assessment.a11y.spec.ts` to `/interactive/wayfinder/` on 4322 (add to the fixture-site list), slimmed to the journey: answer, result, copy the result link, open it in a new window, same result, one post link; a result link opened with JavaScript off shows no result; focus handling, spoken status message, copy confirmation and chart alternative as today; no header or footer menu link points at the page (A6). Delete the tests of the removed per-mindset links and section addresses; do not loosen others (FR-019, FR-028). Written before T078 and T079 and seen to fail (the page does not exist yet). The page's `a11y` and `budget` entries are added in Phase 12 (T084, T085). Why E2E: it is a user journey in a browser.
- [X] T081 [US3] **[Layer: Build]** Update `tests/build/assessment-scripts.test.ts` so the CSP-hash and script checks target the new page, or delete it with the check moved into T080 if nothing else needs it (FR-008). Written before T078 and T079 and seen to fail.
- [X] T078 [US3] Update `src/content/collections/assessment-rules.ts`, `src/content/assessments/wayfinder.yaml`, `src/lib/assessment/{result-link,client,question-text}.ts`, `src/components/assessment/SelfAssessment.astro` and `src/lib/assessment/client.css`; remove the per-mindset links and section addresses; T074 to T076 pass.
- [X] T079 [US3] Add the prerendered page `src/pages/interactive/wayfinder.astro` (title, an introduction written in the page's code, a link to the post from the assessment file, then `SelfAssessment`), with no menu entry (`src/content/` navigation untouched, A6), included in `sitemap-0.xml` and open to search engines, the canonical link `https://www.doncoleman.ca/interactive/wayfinder/`. T077, T080 and T081 pass. T010's test already holds `/interactive/wayfinder/` as a built page.
- [X] T082 [US3] Run `pnpm run verify:quick` and the assessment specs.
- [ ] T083 [PREVIEW-CHECK] [US3] On this branch's preview, the Wayfinder post (once Don has written its link) links to `/interactive/wayfinder/`, the assessment page works and links back (FR-021, quickstart "Preview checks").

**Checkpoint**: `verify:quick` green.

---

## Phase 12: Move the remaining content-coupled tests to the seeded server (FR-028)

**Purpose**: before anything is deleted, every old test that opened a post has a replacement (or is named for
deletion with its code). Fixed expectations, fixture slugs as literals; no test on 4321 opens a post address.

- [X] T084 [P] **[Layer: Accessibility]** Move post addresses in `tests/e2e/a11y.spec.ts`, `blog-fixture.a11y.spec.ts`, `blog-forced-colors.spec.ts`, `career-timeline.a11y.spec.ts` to seeded ones (post page, listing, topic and series pages, `/built-in-blocks/`, the draft preview, home, About, not-found, `/interactive/wayfinder/`; the error page's structure is T055's, since the seeded server cannot make its database fail) at 390 and 1280 px in both themes with zero CSP violations (SC-005, FR-008). Second layer, reason: axe and contrast need a browser; the integration specs cannot see them.
- [X] T085 [P] **[Layer: Budget]** Update `tests/e2e/budget.spec.ts` to seeded posts, listings, series and topics, home, About and `/interactive/wayfinder/` on 4322, one run each, with the existing profile (SC-006). If over budget, make the fixture pictures smaller in `scripts/fixture-images.ts`, never loosen the budget (plan risk table).
- [X] T086 [P] **[Layer: Visual]** Update `tests/e2e/visual.spec.ts` post shots to seeded addresses: post page, post cards on listings, series banner, built-in blocks (both themes, phone and desktop), home, About, assessment page. The baselines are refreshed in Phase 15, not here (FR-028).
- [X] T087 [P] **[Layer: E2E]** Rewrite the post and career parts of `tests/e2e/home.spec.ts`, `career-timeline.spec.ts` and `seo.spec.ts` to 4322, or delete the cases that only proved deleted behaviour (the seeded rows cover them); `blog.spec.ts` and `blog.a11y.spec.ts` lose every post case on 4321; add survivors to the fixture-site list (FR-028, plan "Deleted tests").
- [X] T088 [P] **[Layer: Build]** Rewrite the post parts of `tests/build/{indexing,local-site,home-sections,career-timeline,navigation}.test.ts` (home and About now on demand: they check built pages only); mark `tests/build/{post-validation,question-source,blog-listing,drafts}.test.ts` for deletion in Phase 13 with the surviving behaviours mapped in a comment table at the top of the PR notes (each maps to a Phase 5 to 10 row).
- [X] T089 Run the seeded Playwright projects and the updated build tests: `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections --project=a11y` and `bash scripts/run-guarded.sh 900 pnpm run test:build`; fix what moved. Run `pnpm run verify:quick`.

**Checkpoint**: `verify:quick` green. Remaining red in build and e2e, named: the tests listed for deletion in
Phase 13 (they still open post files that Phase 13 deletes).

---

## Phase 13: User Story 4: delete the file-based machinery (Priority: P2)

**Goal**: the repository holds no post file, schema, validator, file fixture, author guide or body component.
This lands in the same pull request as the switch, after the EmDash-served routes and their tests exist
(Phases 5 to 12). Rule for a file not named: delete it when everything using it is deleted here; keep it when
any page, project or remaining test still uses it (FR-027).

- [X] T094 [US4] **[Layer: Unit]** Write `tests/unit/site/no-post-files.test.ts`: a guard that fails if any `src/content/posts`, `reference("posts")`, `getCollection("posts")`, `docs/posts.md`, `CodeBlock`, `ScrollTable`, `PostImage`, `Figure`, `PracticalApplication`, `AssessmentLink` or `shiki` remains outside `specs/`, `.specify/` and the roadmap's history (SC-008). Why a unit guard: the repository's own files are the observable; no running site is needed. Write it first and see it fail; T090 to T093 make it pass.
- [X] T095 [US4] **[Layer: Unit (config)]** Update `tests/unit/site/astro-config.test.ts` and `config-mdx.test.ts`, failing first: no `markdown.shikiConfig`, Markdown `syntaxHighlight: false` (FR-027). T092 makes them pass.
- [X] T090 [US4] Delete the tests that covered only deleted code: `tests/unit/content/collections/post-schema.test.ts`, `tests/unit/content/sample-posts.test.ts`, `tests/unit/site/fixture-posts.test.ts`, `tests/unit/site/docs-posts.test.ts`, `tests/unit/markdown/reading-time.test.ts`, `tests/unit/markdown/shiki-classes.test.ts`, `tests/component/post/{CodeBlock,ScrollTable,PostImage}.test.ts`, `tests/component/assessment/PracticalApplication.test.ts`, `tests/build/{post-validation,question-source,blog-listing,drafts}.test.ts`, `tests/e2e/{blog-fixtures,blog-pagination}.spec.ts` (replaced by the seeded rows), and the post cases of `tests/unit/content/post-order.test.ts` only if they test removed code (the selectors stay).
- [X] T091 [US4] **Done: the posts folder was deleted in Phase 16 (T111); the rest in Phase 13.** The migration reads the post files as they stand on `main` in git, not this branch's working tree (FR-023, "Migration source"), so deleting them here is safe once `scripts/operations/migrate-posts.sh` exists; Phase 16 deletes them and un-skips the guard in `tests/unit/site/no-post-files.test.ts`. Delete `src/content/posts/**` (the five posts and image folders, the sample post included: FR-022), the posts collection in `src/content.config.ts`, `src/content/collections/post-rules.ts`, `src/lib/posts.ts`, the post part of `src/lib/content/images.ts` and of `src/lib/prune-unreferenced-assets.ts` (if nothing else needs them), `src/lib/markdown/reading-time.ts`, `tests/fixtures/posts/**`, the post build steps in the fixture site build and the changed-paths check (`scripts/ci/changed-paths.ts`, `tests/unit/ci/content-tier.test.ts` drop `src/content/posts`).
- [X] T092 [US4] Delete `CodeBlock`, `ScrollTable`, `PostImage`, `Figure` (no page uses it; confirm with `grep`), `PracticalApplication`, `AssessmentLink`, the in-post `SelfAssessment` placement, the assessment heading checks, `src/lib/assessment/question-text.ts`'s post expansion, `src/lib/markdown/shiki-theme.ts` and `shiki-classes.ts`, `markdown.shikiConfig` and the Shiki colours in `src/styles/global.css`; set Markdown `syntaxHighlight: false` in `astro.config.mjs` (a code fence in a page or project then shows as plain code with no inline style; none exists today). Keep `WideImage`, `FullImage`, `SideImage`, `Lead` and `CallToAction` (used by pages until slice 9).
- [X] T093 [US4] Delete `docs/posts.md` and its guard (`tests/unit/site/docs-posts.test.ts` already gone in T090); remove post needles from `tests/unit/content/no-real-content-in-tests.test.ts`; remove post exports from `tests/helpers/content.ts`; confirm `tests/unit/content-model/fixture-seed.test.ts` still holds the seed equal to `seed/seed.json`.
- [X] T096 [US4] Run `pnpm run lint` (unused exports and imports left by the deletions) and `pnpm run typecheck` and fix every dangling reference; T094 and T095 pass. Run `pnpm run verify:quick`, then `bash scripts/run-guarded.sh 900 pnpm run test:build` and `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=e2e` (the 4321 server) and confirm no test opens a post address there (FR-028).

**Checkpoint**: `verify:quick` green; build and e2e layers green. This ends the "expected red" list.

---

## Phase 14: Documentation and the address reference tooling

**Purpose**: docs the spec requires (FR-030, FR-030a) and the tooling for FR-025's before-and-after comparison.

- [X] T097 [P] **[Layer: Unit]** Extend `tests/unit/site-check/` (new `capture.test.ts`, `compare.test.ts`, with an injected fetcher like `crawl.ts`): `capture` writes `sitemap-index.xml`, each child sitemap it names and `answers-before.tsv` (status, `Location`, content kind) for every sitemap address, every `public/_redirects` source, `/writing/rss.xml`, `/sitemap-index.xml`, `/robots.txt` and `/writing/sample-everything/`; `compare` passes only when every address has the same status, the same `Location` for a redirect and the same kind of content, addresses requested exactly as listed, the sample post still 404, no other exception (FR-025, FR-025a). Failing first.
- [X] T098 Add `capture` and `compare` modes to `scripts/site-check/` (public GETs only, no credentials, no secret in output; Don's Access service token is not needed for the production domain); T097 passes. Add `reference/` as the output directory under `specs/054-posts-from-emdash/` (created at capture time).
- [X] T099 [P] **[Layer: Unit]** Update `tests/unit/migrate-content/entries.test.ts` first, failing: the posts collection reader skips draft posts (the sample post is not migrated, FR-022) and every other behaviour is unchanged; the script is safe to run again (a second run on a database that already holds the addresses creates nothing: FR-023). Then edit `scripts/migrate-content/entries.ts` so the tests pass.
- [X] T100 [P] Update `docs/content-model.md`: posts are filled; lost rule 6 settled by FR-013; lost rules 1 to 5 now apply to live posts and how templates cope (FR-012, FR-013); career steps and reading paths name posts by plain slug; the reserved post addresses `all`, `drift`, `convergence`, `topics`, `rss.xml` (FR-030).
- [X] T101 [P] Update `docs/testing.md`: drop "Post files" from the contract-row mapping, update "Real content in tests" and "Servers and the build layout" (post tests run on 4322; 4321 keeps pages and projects until slice 11) (plan "Guards and helpers").
- [X] T102 [P] Add "What slice 8 found" to `docs/emdash-roadmap.md`: results, the home and About pages drawn on request, the assessment's address, the extra child sitemap, the request-count finding (FR-002c, Assumptions) and the R10 proof outcome (FR-030a). The address comparison's result is added in T118.
- [X] T103 Run `pnpm run verify:quick` and the docs-structure tests (`tests/unit/site/docs-*.test.ts`, `tests/unit/setup/docs-structure.test.ts`).

**Checkpoint**: `verify:quick` green.

---

## Phase 15: Visual baselines, accessibility and budget on the moved templates

**Purpose**: this slice alters templates and the design system (post body block styles, the post template, the
new assessment page, the new error page), which the visual project snapshots. Follow
`.claude/skills/_shared/visual-baselines.md` (mandatory). Refresh only the shots this slice moves; every other
baseline waits for slice 12 (FR-028). A visual diff nobody predicted is a regression to fix, not a baseline to
refresh.

- [X] T104 List the visual shots that move (post page, post cards on listings, series banner, built-in blocks, home, About, assessment page: FR-028's list) from `git diff`/a visual run against the old baselines; any shot outside that list that differs is a regression to fix first.
- [X] T105 Refresh the macOS baselines: `bash scripts/run-guarded.sh 1500 pnpm run test:visual:update` (run in the background with the nvm and shim wrapper; open() loads lazy images; compare `-previous.png`). Review each changed image by eye against the plan.
- [X] T106 Refresh the Linux baselines (what CI compares against): `bash scripts/run-guarded.sh 1800 pnpm run test:visual:update:linux`, which runs in Apple's `container` when `container system status` succeeds and in Docker otherwise. If neither runs, ask Don to start one with an `AskUserQuestion` whose question text carries the instruction (`CLAUDE.md`, "Local toolchain"). There is no other way to make the Linux baselines.
- [X] T107 Commit and push the images in `tests/e2e/visual.spec.ts-snapshots/` before the PR opens so `verify` is green. If CI's visual check fails on images the local runtime made, stop and tell Don; do not refresh from a CI run. (Commit done in Phase 15; the push is the orchestrator's.)
- [X] T108 Run `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=a11y --project=visual` and `bash scripts/run-guarded.sh 900 pnpm run test:budget`; all green (SC-005, SC-006).
- [X] T109 Ask Don (an `AskUserQuestion` whose text says what will run and that his machine may be loaded) before running the full gate, then run `bash scripts/run-guarded.sh 1800 pnpm run verify` or push and let CI be the gate if Don says so (memory: check in before a full verify). Read the `RUN_EXIT=` line.

**Checkpoint**: `verify` green on the branch; baselines committed for both platforms.

---

## Phase 16: Migration script for Don and the PR body

**Purpose**: the agent's part of Don's steps (FR-023, FR-024a). Agents write the guarded script and the
checklists; they never run them against a deployed database and hold no token (decision 14).

- [X] T110 [P] **[Layer: Unit]** Write `tests/unit/scripts/migrate-posts-round.test.ts` for `scripts/operations/migrate-posts.sh` with a stubbed CLI: it reads its pauses first (`docs/testing.md` lesson: read a Don-run script's pauses first), fetches `origin/main`, resolves it to one commit and prints that commit, extracts `src/content/posts` from that commit into a temporary folder with `git archive` and passes the folder's `src/content` as `--content-root` to both rounds, takes an optional commit argument for a later re-run, and refuses with a clear message when the commit (the default, `main`, after the merge) holds no `src/content/posts` (the last commit that does is the merge's first parent); runs `scripts/migrate-content/cli.ts --collection posts` against the preview database with `EMDASH_PREVIEW_TOKEN`, pauses for Don to read each draft on this branch's preview, then runs against production with `EMDASH_TOKEN`, prints each report's summary line (drafts created, skipped, pictures uploaded, categories created, errors), never prints a token or `.env*` contents, creates drafts only (no publish call), and works on Linux CI as well as macOS. Failing first.
- [X] T111 Write `scripts/operations/migrate-posts.sh` (guarded; Don runs it with `!`; scripts and `docs/operations.md` already hold the backup scripts for A and B: `scripts/operations/backup-content.sh`), reading the post files from `main` in git as T110 says (FR-023, "Migration source": the branch deletes the files, so the branch cannot be the source); T110 passes; run `pnpm run lint` and `pnpm run typecheck`. Then delete `src/content/posts/**` (the rest of T091) and un-skip the guard case in `tests/unit/site/no-post-files.test.ts`, and run `verify:quick`.
- [X] T112 Run the migration CLI dry run locally against `astro dev` with an empty local database, twice, reading the post files from `main` in git as the script does (`git archive` into a temporary folder, its `src/content` as `--content-root`; quickstart "Local checks" step 5, research R14 step A): four drafts and their pictures the first time, nothing the second time, the sample post skipped, and a report listing the Wayfinder's dropped components and the one code caption. Record the report's summary lines in the PR notes. No token is involved (`--dev-bypass`).
- [X] T113 Prepare the PR body sections (open `[PREVIEW-CHECK]` items under their own heading, from Phase 9, 11 and 17; USD 0 a month added; the interpretation for Don to confirm: home and About drawn on request, research R16; the table of Don-only steps in FR-024a with what starts and ends each; the freeze rule FR-024b; the rollback summary FR-024d). Read each real post's reading time from production's public post pages now (public GETs; production still serves the file versions) and record the four figures in the PR body, so FR-005's comparison never depends on files the merge deletes and is in place before Don publishes (FR-024a step 5). The orchestrator opens the PR from `drc-agents` (`.claude/skills/_shared/open-pr.md`). The final push is T118's reference commit (or a recapture), so auto-merge is armed in T118, not when the PR opens (`CLAUDE.md` "Merging").

**Checkpoint**: `verify:quick` green; everything an agent does before Don's steps is done.

---

## Phase 17: Don's steps and the post-deploy checks (not for implement subagents)

**Every task here but T124 is `[DON-ONLY]` or `[PREVIEW-CHECK]`; T124 is orchestrator clean-up after the merge.
An implement subagent stops before this phase, leaves all of it unticked and lists it in its summary.** Each
agent task here (T118, T121, T124) names what it waits for. The binding order is spec FR-024a; Don reports each result
as a comment on the pull request. No agent runs a content script, holds a token or publishes (Principle III).

- [ ] T114 [DON-ONLY] [PREVIEW-CHECK] Step 3a: take **backup A** (`bash scripts/operations/backup-content.sh`: database dump and Time Travel bookmark; the media copy is skipped in this slice, Don's decision of 2026-12-05, FR-024c, #242); comment the time and the bookmark on the PR (FR-024c).
- [ ] T115 [DON-ONLY] [PREVIEW-CHECK] Step 3b: run `scripts/operations/migrate-posts.sh` round 1 against the shared preview database; the report must show four drafts and no error; read each draft on this branch's preview (SC-002; US2 scenario 1); make the same hand repairs there as on production (or enough that a reviewer can read the post) and publish the four posts in the preview admin, because the preview crawl in `verify` gates the merge and follows the project stories' and the assessment page's links to them; then re-run the failed CI job (`gh run rerun <run id> --failed`, or the "Re-run failed jobs" button on the PR's checks) until `verify` is green. The posts stay published in the shared preview database, which serves every later pull request's preview. Paste the summary line in the PR.
- [ ] T116 [DON-ONLY] [PREVIEW-CHECK] Step 4: run the migration against production; confirm four drafts with their pictures and categories. **The edit freeze starts here (FR-024b)**: no post file changes on `main` and no post entry changes in the admin apart from the step 5 repairs. Paste the summary line in the PR.
- [ ] T117 [DON-ONLY] [PREVIEW-CHECK] Step 5: today's production reading times are already in the PR body (T113, FR-005). Make the hand repairs from the report: the dropped components, inline HTML, the one code caption as a file name, category labels, any picture the script could not upload (SVGs), the two Wayfinder figures as captioned images, the Wayfinder's five Practical Application paragraphs written in after each shift and its plain link to `/interactive/wayfinder/` (FR-021; his publish approves the copy). Write the accepted differences per post in the PR before the read. Read each post side by side with production's file version, in both themes and with JavaScript off (SC-002), check the heading levels start at 2 with none skipped (FR-011), check reading time within one minute of today's figure, then publish the four posts on production. Nothing public changes until the merge (FR-024).
- [ ] T118 [PREVIEW-CHECK] Step 6 (agent, public GETs only, runs when Don says step 5 is done): capture the reference set from production with the `capture` mode of `scripts/site-check` into `specs/054-posts-from-emdash/reference/` (`sitemap-index.xml`, each child sitemap, `answers-before.tsv`), commit and push it to the PR; recapture if anything else deploys to production before the merge (FR-025). This is the PR's final push: arm auto-merge right after it (`gh pr merge --auto --merge`, `.claude/skills/_shared/open-pr.md`), and again after any recapture push.
- [ ] T119 [DON-ONLY] [PREVIEW-CHECK] Step 6: take **backup B** (database dump and Time Travel bookmark, no media copy, as T114) after the four posts are published and before approving (FR-024c); comment the time and the bookmark on the PR.
- [ ] T120 [DON-ONLY] [PREVIEW-CHECK] Step 7: approve the PR when all four posts are published on production, each side-by-side read and reading-time comparison is recorded, the reference set is committed, both backups are taken, `verify` is green, and the `[PREVIEW-CHECK]` items that come before the merge (T067, T068, T083, T114 to T119) are ticked. Confirm or reject the Transition-bullet interpretation (research R16); if rejected, a PATCH amendment through `speckit-constitution` comes first. Auto-merge lands it and CI deploys.
- [ ] T121 [PREVIEW-CHECK] Step 8 (agent, public GETs only, after the deploy has finished): run the `compare` mode against production with `reference/` and record the result for each address in the PR (FR-025, FR-025a, SC-001); also record the same comparison's result in `docs/emdash-roadmap.md` "What slice 8 found" (T102) in a follow-up commit or a docs-only PR. A mismatch is fixed forward the same day; if a post address answers not-found and cannot be fixed that day, revert the merge (FR-024d). The freeze (FR-024b) ends when it passes.
- [ ] T122 [DON-ONLY] [PREVIEW-CHECK] Step 9: on production, open a signed preview link for a scratch draft (no analytics beacon, no questions panel); check that a visitor request to the same address afterwards gets the visitor's page, not the draft (FR-002a); while signed in to the admin, check a public page carries `Cache-Control: private` and a visitor request afterwards shows no editing toolbar (FR-002a); look for `Cf-Cache-Status: HIT` on a second visitor request to a post (Principle V); take the scratch post from first draft to live in under 10 minutes with no pull request (SC-003); check the publish shows on the post, listing, home, About, feed and sitemap within a minute (SC-004); time the first uncached view of a post against 2.5 s (SC-006); unpublish it and check it goes. Report the result as a PR comment or a new issue (FR-015, FR-024a).
- [ ] T123 [DON-ONLY] [PREVIEW-CHECK] After the first week: note the Worker's daily request count in the dashboard (about 11,000 page views a day fit under 100,000 requests; the fallback is Workers Paid at USD 5, recorded in its own PR) and the image-transform count against 5,000 a month (FR-009, SC-009, research R2).
- [ ] T124 Orchestrator, waits for the merge: switch to `main`, pull and delete the local branch (`git branch -d 054-posts-from-emdash`); `CLAUDE.md` "Merging".

---

## Dependencies and execution order

### Phase dependencies

- Phase 1 (build proof) blocks everything: a failed proof changes the on-demand design (fallback T007).
- Phase 2 (platform) and Phases 3 and 4 (data libraries and seed) follow; Phase 3 and Phase 2 do not touch the same files and can run in parallel in separate worktrees, but share one branch here, so run in order.
- Phase 5 (failing seeded tests) needs the seed (Phase 4); it must be committed failing before Phase 6 (FR-024a step 1).
- Phases 6 and 7 are one unit (US1 parts A and B): Phase 6 writes the failing tests for the post page, the lists, the feed, the sitemap, the error page and the block CSS; Phase 7 switches the shared card components, `PostSummary` and every post and list route together. Phase 6 has no green checkpoint; Phase 7's is the next one. Phase 8 (US1 part C: home and About) follows Phase 7.
- Phase 9 (US2) needs Phase 7; Phase 10 (US5) needs Phases 4 and 7; Phase 11 (US3) needs Phase 7 (the post address) and can run alongside Phase 10 on a separate branch only if no file is shared (they share `playwright.config.ts`, so keep them sequential).
- Phase 12 (move remaining tests) needs Phases 7 to 11. Phase 13 (deletions) needs Phase 12. Phase 14 follows 13 (T100 to T103 may start earlier). Phase 15 needs 13 and 14. Phase 16 needs 14. Phase 17 needs the PR open, and each of its tasks waits for the step before it as FR-024a orders them.

### User story dependencies

- **US1** (Phases 6 to 8) is the MVP and blocks the rest.
- **US2** (Phase 9) builds on the post route of US1.
- **US5** (Phase 10) reads the question source built in Phase 4 and routed in Phase 7.
- **US3** (Phase 11) needs only the post address and the assessment file; independent of US2 and US5.
- **US4** (Phases 12 to 14) comes last by design: nothing is deleted before its replacement and tests exist.

### Within a phase

Tests first and seen to fail, then the implementation; [P] tasks touch different files. Where two tasks
write the same file (T032 to T034, T035 and T037), run them in order.

### Parallel examples

```text
Phase 3:  T017, T018, T019, T020 (four test files)   then   T021 [P], T022
Phase 6:  T039, T040, T041, T046, T047, T048, T055, T125, T126 (test files)
Phase 7:  T042, T043, T058, T044, T049, T050, T051 (in order: shared components first)
Phase 11: T074, T075, T076, T077, T080, T081 (tests)  then   T078, T079
Phase 12: T084, T085, T086, T087, T088 (different spec files)
```

## Implementation strategy

1. Phases 1 to 5 first: the proof, the platform, the data libraries, the seed and the failing seeded tests.
2. **MVP = Phases 6 to 8** (User Story 1): every address and list reads EmDash on the seeded server. Stop and
   validate on 4322 before going on.
3. Add US2 (Phase 9), US5 (Phase 10), US3 (Phase 11) in that order; each is testable on 4322 alone.
4. Then the cleanup of the file machinery (Phases 12 to 14), baselines and gate (Phase 15), Don's script
   (Phase 16). Nothing public changes until the PR merges; Don's steps (Phase 17) follow FR-024a exactly.
5. The merge is the point of no easy return; the rollback is FR-024d.

## Requirement coverage

Each row names the test tasks first, then the tasks that build or check the behaviour.

| Requirement | Tasks |
|---|---|
| FR-001 | T018, T032, T046, T049 |
| FR-002 | T009, T010, T035, T013, T014, T049 to T051, T057, T066, T122 |
| FR-002a | T035, T055, T044, T058, T062, T064, T122 |
| FR-002b | T066, T068, T122 |
| FR-002c | T020, T024, T022, T027 |
| FR-003, FR-003a, FR-003b | T024, T036, T054, T027, T057, T127, T059 |
| FR-004, FR-006 | T032, T039, T043 |
| FR-005 | T019, T022, T113, T117 |
| FR-007 | T033, T047, T050 |
| FR-008 | T012, T032, T084, T015, T044 |
| FR-008a | T032, T035, T041, T055, T077, T044, T062, T079 |
| FR-009 | T009, T040, T085, T043, T123 |
| FR-010, FR-010a, FR-010b | T034, T039, T043 |
| FR-011 | T125, T126, T084, T042, T117 |
| FR-012, FR-013 | T017, T020, T032, T034, T021, T022 |
| FR-014 | T035, T044, T062, T065 |
| FR-015 | T035, T060, T061, T062, T063, T067, T122 |
| FR-016 | T008, T014 (no Access change; previews `noindex` as today) |
| FR-017, FR-018 | T011, T025, T037, T069, T070, T027, T071 |
| FR-019, FR-019a, FR-020 | T033, T074 to T077, T080, T081, T078, T079, T083 |
| FR-021 | T117 (Don), T083 |
| FR-022 | T097, T099, T091 |
| FR-023 | T099, T110, T111, T112, T115 to T117 |
| FR-024, FR-024a to FR-024d | T113, T114 to T124 |
| FR-024e | T020, T055, T058, T044 |
| FR-025, FR-025a | T097, T098, T118, T121 |
| FR-026 | T033, T048, T051 |
| FR-027 | T094, T095, T090 to T093, T096 |
| FR-028 | T031 to T038, T084 to T089, T093, T104 to T107 |
| FR-029, FR-030, FR-030a | T053, T056, T100 to T102, T121 |
| FR-031 | T033, T028 |
| FR-031a | T008, T014, T121 |
| SC-001 | T121 |
| SC-002 | T117 |
| SC-003 | T122 |
| SC-004 | T068, T122 |
| SC-005 | T126, T084, T108 |
| SC-006 | T085, T108, T122 |
| SC-007 | T035, T036, T069 |
| SC-008 | T094 |
| SC-009 | T113, T123 |

## Phase 18: Converge

Appended by `speckit-converge` (2026-12-04) after an assessment of the code against spec.md, plan.md,
tasks.md and the constitution. T128, T129 and T131 to T133 are for implement subagents; T130 is a
preview check that waits for T129's push; T134 is Don's.

- [X] T128 [P] **[Layer: Unit]** Write `tests/unit/cms/body-images.test.ts`, failing: a pure function in `src/lib/cms/` (beside `tables.ts`) returns a copy of a Portable Text body in which every top-level `image` node whose stored width (`width`, else `asset.width`) is over 1280 gets `displayWidth: 1280`; an image at or under 1280, an image with no stored width, an image that already has a `displayWidth`, and every other node come back unchanged, and the input is not mutated. Row id P4 in the test title. Unit is the primary layer because the seeded server refuses `localhost` as an image host, so no local page shows a resized body picture (the preview check T130 is the second layer) per FR-009 and contracts/post-rendering.md P4 (partial: `src/lib/cms/PostBody.astro` passes no display width, so a body picture's `sizes` names its own width, not the post column)
- [X] T129 Add that function to `src/lib/cms/` and apply it in `src/lib/cms/PostBody.astro` together with `numberTables` before `<PortableText>`, so EmDash's image block draws a wide body picture with `sizes="(min-width: 1280px) 1280px, 100vw"` and candidates up to twice the column; no site image renderer is added (Principle VI, decision 15). T128 passes; `tests/e2e/built-in-blocks.spec.ts` and `tests/e2e/posts-seeded.spec.ts` stay green per FR-009, P4 (partial)
- [ ] T130 [PREVIEW-CHECK] After T129 is pushed, on this branch's preview (Don, or the orchestrator with the CI service token, public GETs only): open a seeded preview post that has a feature picture, a body picture and a listing card. Each picture's `srcset` names `/_image?href=https://<preview host>/_emdash/api/media/file/...` candidates, and opening one answers 200 with a WebP of that width (not 403 or 404, and not the full-size original); the feature picture is `loading="eager"` with `fetchpriority="high"`; the body picture is lazy with the `sizes` from T129; cards offer 320, 400 and 640 px. No local test can see a resized picture (spike finding 11), so this is the only check of the production image path before the merge per FR-009 (missing: no `[PREVIEW-CHECK]` covered a resized picture)
- [X] T131 [P] **[Layer: Unit]** Tighten `tests/unit/site/prerender.test.ts`: drop the "either way" branch (`prerender = (true|false)`) and the comment that some allow-listed routes move "in a later phase"; every allow-listed route that exists (the `/writing/` routes, `sitemap-writing.xml`, `500`, home and About) must say `export const prerender = false`, every other page `= true`, and the allow list may not name a route file that does not exist. Check that flipping one route to `true` makes it fail, then put it back per FR-002, FR-003 and Principle V (partial: the test still accepts either mode for the ten allow-listed routes that exist besides home and About)
- [X] T132 [P] **[Layer: Unit and Component]** Replace `importSource()` with direct, type-checked imports in `tests/unit/site/feed.test.ts`, `tests/unit/site/sitemap-writing.test.ts` and `tests/component/ServerError.test.ts` (the files they load exist now, `tests/helpers/source.ts` says to import them directly once they do). Keep `tests/helpers/source.ts` only if another test still needs it; otherwise delete it. The three files pass unchanged per Principle I and the helper's own rule (unrequested leftover)
- [X] T133 [P] Correct what this slice made false, with no behaviour change (comments and docs, outside Principle I's test-first scope): `docs/testing.md` "Servers and the build layout" ("Every route is still prerendered") and the Content-only tier row (still names `src/content/posts`, which `scripts/ci/changed-paths.ts` and its test no longer treat as content); the `astro.config.mjs` comment above `output: "server"` ("every page prerendered ... each file under src/pages exports `prerender = true`"); the `assessments` row of `.claude/skills/content/SKILL.md` ("unique `id` and `anchor`": the shift anchors are gone); and the header comment of `src/lib/cms/failure.ts`, which should say that the answers stay out of the cache because their `Cache-Control: no-store` makes EmDash opt the route out of Astro's route cache (`keepUnsharedResponsesOutOfRouteCache`), since Astro would otherwise apply the route rule's five-minute lifetime over the `Cloudflare-CDN-Cache-Control` header the helper sets per FR-030 and FR-024e (partial: docs and comments that contradict the code)
- [ ] T134 [DON-ONLY] [PREVIEW-CHECK] Before approving (T120): the pages `path` rule in `seed/seed.json` now refuses addresses under `interactive` (Phase 11), but the seed applies only to a fresh database, so neither content database holds that rule yet. Apply the changed `path` pattern to the shared preview content database first and then to production, in the admin under Content Types or with `emdash schema` (`docs/operations.md`, "Changing the content model"), and comment on the PR when done; or decide to carry the change into slice 9 (the first slice that serves pages from EmDash) and say so on the PR. Either way the committed baseline and the live model must not disagree silently per Principle VIII ("A change is applied to the preview content database before production, and a pull request updates the committed baseline to match") (missing: no Phase 17 step applies it)
