# Implementation Plan: Serve career steps, reading paths and Now from EmDash, and remove file content

**Branch**: `057-last-content-from-emdash` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/057-last-content-from-emdash/spec.md` (issue #224, slice 11 of
`docs/emdash-roadmap.md`).

## Summary

The home page's Now and Start here sections and the About page's career timeline read published entries
from EmDash's `now`, `reading_paths` and `career_steps` collections through EmDash's query API, one list
query per collection, read by the page catch-all before anything is drawn and tagged `now`,
`reading_paths` or `career_steps` beside the tags the pages already carry; the route cache (5 minutes,
1 minute stale) and EmDash's purge on publish are unchanged. A career step's related posts come from the
`career_posts` relation, read for every step in one query of EmDash's link table, which holds only the
live selection (research R2). Each reader applies the lost rules the Template now owns (rules 23 to 29)
and leaves out what it cannot use. The self-assessment definition becomes a typed TypeScript module with a
run-time rule check and a unit test that pins its statement-set version at `ec56a808`. Don moves the 7
steps, 2 paths and the Now entry with one guarded round script (`migrate-home-about.sh`, preview then
production) that runs the existing migration CLI from a named `main` commit. Then `src/content/`, the
content configuration, the MDX, Sätteri and sitemap packages, the draft-asset pruning step (with the six
icon files it was silently removing, R9), the file-based build harness, the content test helper, the file
fixtures and the tests that only covered them are deleted. Playwright keeps one server, the seeded build,
moved from port 4322 to 4321 in one mechanical commit. The constitution's "Transition to the CMS" section
and its content-in-files wording go by amendment through the `speckit-constitution` skill in this PR.
Research: `research.md`.

## Technical Context

**Language/Version**: TypeScript (strict), Astro 7.4.12, Node 24 (`.nvmrc`), Bash for Don's round script

**Primary Dependencies**: `emdash` 1.7.0 and `@emdash-cms/cloudflare` 1.7.0 (query API, `getDb()` from
`emdash/runtime`, route-cache purge), `@astrojs/cloudflare` 14.4.9, `@astrojs/react`, Tailwind CSS. **Removed**:
`@astrojs/mdx` 8.1.6, `@astrojs/markdown-satteri` 0.4.10 (Astro keeps its own copy as a dependency, R7),
`satteri` 0.11.7, `@astrojs/sitemap` 3.7.5. No new package.

**Storage**: D1 `dcc-web-content` (three collections, the `career_posts` links), Workers Cache (rendered
pages). Previews: the shared preview database. Nothing in R2.

**Testing**: Vitest (unit, component, `build`), Playwright on the one seeded server at port 4321 (`sections`
and `e2e` projects plus `a11y`, `visual`, `budget`), a unit-tested stub for Don's round script, the
post-deploy address comparison with `scripts/site-check`.

**Target Platform**: one Cloudflare Worker on Workers Free (`dcc-web`), `www.doncoleman.ca`; Worker Previews
behind Access.

**Project Type**: web site (Astro with the Cloudflare adapter, EmDash inside it).

**Performance Goals**: home and About within the mobile budget (LCP ≤ 2.5 s, CLS < 0.1, JS ≤ 10 KB, total
≤ 150 KB) as today; a cache hit runs no Worker code; a publish shows within a minute when the purge succeeds
and 6 minutes at worst; an uncached home or About render makes a fixed number of queries, expected 14 and 13
(R5), target ≤ 15, measured once with `EMDASH_QUERY_LOG=1`, hard limit 50 (FR-002a).

**Constraints**: hash-based CSP, no `'unsafe-inline'`; WCAG 2.2 AA; readable with JavaScript off; Workers
Free (10 ms CPU, 50 queries a request); no plugin, custom block or site renderer; no model change; the
statement-set version unchanged; no file under `src/content/` after the merge.

**Scale/Scope**: 7 career steps, 2 reading paths, 1 Now entry, 1 assessment module; about 60 test files
deleted, rewritten or trimmed; 51 tracked files name port 4322 today; 4 packages removed.

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1. Result: PASS on every principle, with two custom
pieces justified under Principle IV (Complexity Tracking). Astro Docs MCP was available and used; the pages
are named in `research.md`.*

### I. Test-First (NON-NEGOTIABLE) — PASS

Every code and configuration change starts with a failing test at its layer ("Test plan"), seen to fail
before the readers change (FR-021 step 1). Career, path and Now behaviour is tested against the seeded
server, the integration layer the principle names, with cookie-less requests; the real entries are never
test input. The assessment module gets a unit test of its rules and its version (FR-016, FR-015). Don's
round script is tested against a stub CLI before he runs it; the `site-check` changes are unit-tested. Writing
and publishing the ten entries is content and has no test of its own. Where a test is deleted with the files
it covered, the "Test plan" says what replaces the coverage or why the behaviour no longer exists. After the
amendment (R14) the principle no longer speaks of schema tests for content in files, because none is left.

### II. Automated Release Gate — PASS

`verify` stays the whole local gate with the same steps (`lint:secrets`, `lint`, `typecheck`, `test`,
`build`, `test:e2e`); `verify:quick` is unchanged; no check is skipped or weakened. CI's e2e job keeps its
`pnpm run build` step as the production build check. The content-only tier classifies nothing (FR-028); the
tier itself stays for slice 12. The ten entries reach production by Don's publish, without CI. The branch
preview reads the shared preview content; its crawl passes once the entries are published there (FR-021
step 3). The gate time is measured from CI runs, the median of `main`'s last three green `verify` runs
against the PR's last green run, within 10% (SC-010, R15).

### III. Human Review of Every Change — PASS

One PR, opened from `drc-agents`, approved by Don; auto-merge armed only after the final push, which is the
reference commit (FR-021 step 6). The post-merge comparison goes to the roadmap in a docs-only follow-up PR
(FR-031). Only Don publishes: the CLI writes drafts only, and Don runs both rounds; no agent holds a content
token (decision 14). The constitution amendment is reviewed in this PR.

### IV. First-Party Before Custom — PASS with two justified pieces

| Capability | First-party option (Astro / Cloudflare / EmDash) | Used, or why it falls short |
|---|---|---|
| Read Now, paths, steps | EmDash `getEmDashCollection(…, { status: "published" })` | Used; the site maps entries to the existing view shapes only |
| A step's related posts | EmDash `getEmDashEntry(…, { references })` / `getEmDashReferences()` | Falls short: one entry at a time, about 3 queries per step, growing with steps (FR-002a). **Custom**: one select of `_emdash_content_references` through EmDash's own `getDb()` (R2), as slice 8 reads `_emdash_redirects` |
| Following a renamed post or project in a path | none: EmDash has no public redirect read | Slice 8's resolver, reused unchanged |
| Cache and purge | Astro route cache, `cacheCloudflare()`, Workers Cache; EmDash purges the collection tag | Used; no purge code |
| Self-assessment definition | Astro content collections (removed by Principle VI's move); `astro/zod` | A TypeScript module with tuple and literal types and a unit-tested check (R6); a collection would keep the content layer alive for one file, and Zod at run time parses a constant |
| No Markdown left | Astro's default Sätteri (bundled with Astro), `@astrojs/mdx` | Not needed: nothing is Markdown; the packages go (R7) |
| Live collection for EmDash | Astro live collections, `src/live.config.ts` | Kept as is (R8) |
| Sitemap | `@astrojs/sitemap` | Already replaced by the site's own `/sitemap.xml` in slice 9; the unused package goes |
| Icons | Astro SVG components (docs.astro.build/en/guides/images/#svg-components) | Falls short once pruning goes: the build emits each SVG file although it is drawn inline, leaving six fetchable unused files (FR-024a). **Custom**: six `.astro` icon components with the same markup (R9) |
| Unused build assets | none (pruning was custom) | Deleted; a build test proves nothing unused and nothing missing (FR-024a) |
| Migration | EmDash content API through the slice 6 CLI | Used; two report kinds added (`path-item`, `award-link`); the existing `now-link` split widened to FR-018a's shapes |
| Reference capture | none | `scripts/site-check` taught to read `/sitemap.xml` and `src/config/redirects.ts` (R13) |

No plugin, custom block or site renderer is added.

### V. Cached by Default — PASS

Home and About show CMS content, are drawn on request and served from the edge cache with the added
collection tags and the same lifetime; publishing purges the tag; a hit runs no Worker code. The assessment
page stays on request with its tags (slice 9). No server route is added; no client JavaScript is added (the
career filter stays the island it is). Pages stay readable with JavaScript off.

### VI. Content in the CMS, Code in Git — PASS

Career steps, reading paths and Now live in EmDash; the self-assessment stays in Git as a feature
definition (FR-017). The model is unchanged, so no baseline change. Templates leave out what they cannot use
(lost rules 23 to 29; data-model §3). Visitors never see a draft (SC4). The restore drill is done (slice 7).
Nothing is mirrored to Git; after this PR no collection has a second home in files.

### VII. Private Data: Minimal and Protected — PASS

No visitor data is added; cached pages carry no `Set-Cookie`. The round script never prints or logs a token,
header value or preview address (MR5).

### VIII. Cloudflare Best Practices — PASS

One Worker; no new route, binding, Access application or resource; no account change. Previews bind only the
preview database. The site stays on Workers Free (decision 6); the existing Workers Paid fallback covers the
CPU risk. Queries per uncached render stay fixed and are measured once (SC5). The link-table select reads
an indexed relation id and parent groups (EmDash's own indexes).

### IX. Cost Ceiling — PASS, USD 0 a month added

Two more list queries on an uncached home render and two on About, one purge per publish of the three
collections, about ten D1 rows. Nothing new is billed (R16). The PR body states USD 0.

### X. Accessible, Fast and Private — PASS

Home, About and the assessment page are scanned by axe at 390 and 1280 px in both themes with zero CSP
violations on the seeded server, and are within the mobile budget (HA1, HA3). The markup of the three sections
is unchanged apart from the "open to" line, which keeps its wrapper and link styles.

### XI. Spec Kit Workflow — PASS

One feature on `057-last-content-from-emdash`. **Parallel work:** slice 3 (#216, retire `dcc-web-preview`)
is open and may run in a sibling worktree; files both may touch: `docs/testing.md`, `docs/operations.md`,
`CLAUDE.md`, `.github/workflows/ci.yml`. Rule: whichever lands second rebases and keeps both sides' wording;
no other overlap. A sibling worktree holding port 4321 collides with this branch's single server; run the
Playwright step in CI when one does (memory "Parallel worktree Playwright port collision").

### Security Baseline — PASS

Header contract unchanged; the header-contract spec still compares a static file with a server page, now on
one server (PW2). CSP stays hash-based. Admin and previews stay behind Access. Dependabot: four packages fewer.

### Development Workflow — PASS

Each test task names its layer; second layers carry a written reason. Astro choices cite the docs in
`research.md`. Out-of-scope items are in the spec's follow-up list and below.

*Post-design re-check (after Phase 1): unchanged, PASS. The design adds one module per collection, the
assessment module, one test helper, the round script and two small tooling changes, all within the
principles above.*

## Project Structure

### Documentation (this feature)

```text
specs/057-last-content-from-emdash/
├── plan.md                       # this file
├── research.md                   # Phase 0
├── data-model.md                 # Phase 1
├── quickstart.md                 # Phase 1: validation and Don's order of work
├── contracts/
│   ├── home-about-sections.md    # SC, HN, HS, HC, HA, SA rows
│   └── removal-and-tooling.md    # RM, PB, PW, MR, RS rows
├── reference/                    # captured from production in FR-021 step 6 (FR-022)
└── tasks.md                      # Phase 2 (speckit-tasks)
```

### Source code (what changes)

```text
src/lib/cms/
├── now.ts                        # NEW: getNow(request); pick rule, date, open-to (data-model §3)
├── reading-paths.ts              # NEW: getReadingPaths(request); order, cut, dedupe, resolve
├── career.ts                     # NEW: getCareerTimeline(request); order, rules 23–25, links (R2)
├── career-links.ts               # NEW: one select of the career_posts links via getDb()
├── posts.ts                      # CmsPostSummary gains `group` (translationGroup)
└── request-posts.ts              # memoises the three reads per draw beside posts and projects
src/pages/[...slug].astro         # home: + now, reading_paths reads and tags; about: + career_steps
src/layouts/templates/{HomePage,AboutPage}.astro  # pass the read data to the sections
src/components/sections/{Now,StartHere,CareerTimeline}.astro  # props from the readers; Now's open-to line
src/lib/content/{career-view,reading-path-view}.ts  # inputs from entries, not files; rules moved off *-rules.ts
src/lib/content-model.ts          # constants the seed tests need (from the deleted rules modules)
src/lib/assessment/types.ts       # NEW: Assessment type and checkAssessment()
src/lib/assessment/ids.ts         # headingId, assessmentContentId (from lookup.ts)
src/data/assessments/wayfinder.ts # NEW: the definition, word for word
src/pages/interactive/wayfinder.astro, src/components/assessment/SelfAssessment.astro  # import the module
src/icons/*.astro                 # NEW: six icon components replacing the .svg imports (R9)
src/components/{SiteFooter,SiteHeader,ThemeToggle}.astro, page/HomeIntro.astro, sections/ContactForm.astro
astro.config.mjs                  # drop mdx(), markdown block, pruneDraftAssets; comments
package.json, pnpm-lock.yaml      # drop four packages; test:build:content names the kept build tests
seed/fixtures.json                # data-model §6
playwright.config.ts              # one webServer on 4321, baseURL localhost:4321
scripts/build-fixture-site.ts     # no reading-path, career or Now copy steps
scripts/ci/changed-paths.ts       # no content pattern (FR-028)
scripts/site-check/{cli,reference}.ts  # --sitemap, --redirects-config (R13)
scripts/migrate-content/{entries,write}.ts  # path-item and award-link report kinds
scripts/operations/lib/migrate-round.sh     # several collections per round
scripts/operations/migrate-home-about.sh    # NEW: Don's two-round script
tests/build/site-build.ts         # NEW: copy-and-build helper with no content options (R10)
```

**Deleted in the same PR (FR-024).** `src/content/**` (7 career files, 2 reading-path files, `now.mdx`,
`wayfinder.yaml`, the four `collections/*-rules.ts`), deleted **last** in the code removal, once no code on
the branch reads them (FR-023); nothing later needs them (the migration reads `main` with `git archive`, and
the migration tests use their own fixtures). `src/content.config.ts`; `src/lib/{now,reading-paths,career}.ts`;
`src/lib/assessment/lookup.ts`; `src/lib/content/{file-format,dates,schema-fields}.ts`;
`src/lib/prune-unreferenced-assets.ts`; `src/icons/*.svg` once replaced; `scripts/fixture-images.ts`;
`scripts/e2e-wrangler-config.ts` and `scripts/lib/e2e-wrangler-config.ts` (the comment in `scripts/lib/jsonc.ts` naming them is corrected); `tests/build/fixture-site.ts`;
`tests/helpers/content.ts`; `tests/fixtures/{career,reading-paths,now,assessments}/` (after the migration tests' inputs are copied to `tests/fixtures/migrate-content/`);
`tests/component/sections/NowOpenTo.astro`; and the tests listed below. Each remaining file is searched for
importers and kept or deleted by FR-024's rule; the task records each search. Kept: `src/lib/content/{errors,addresses}.ts`
(the migration path helpers use them until slice 12; `addresses.ts` names the old content folders for the migration only), `src/lib/build-mode.ts` (`site-origin.ts`),
`src/live.config.ts`, `scripts/migrate-content/**`, every `scripts/operations/migrate-*.sh` (FR-025).

**Structure decision:** the existing single Astro project; the three readers sit beside slices 8 to 10's in
`src/lib/cms/`; the assessment definition gets a `src/data/` folder for feature definitions held as code.

## Order of implementation

The order FR-021 makes binding, with the two mechanical steps placed so nothing is half-moved:

1. **Tests first** (seen to fail; committed before the code they cover, the guarded failing run's
   `RUN_EXIT=` line and failing test names recorded in the task notes, FR-021): reader unit tests, component tests on the new props, the seeded specs
   with the fixture-seed additions, the assessment module test, the production-build test, the round-script
   test, the `site-check` tests, the absence test (RM rows fail until the end; marked as the last to pass).
2. **Data path**: readers, catch-all reads and tags, templates and sections, the assessment module, the
   icons, the round script, the CLI report kinds, the `site-check` options.
3. **Port move (one commit, mechanical, R11)**: remove the empty server, set `baseURL`, replace `4322` → `4321`
   and `127.0.0.1:4321` → `localhost:4321` across the 50 text files below in one pass (other files naming
   `127.0.0.1:4321`, such as `scripts/site-check/crawl.ts` and `worker/test/`, are not Playwright's and stay), rewrite `admin.spec.ts`,
   `header-contract.spec.ts` and `blog-fixture.a11y.spec.ts`, delete the e2e config scripts, update
   `docs/testing.md`, `CLAUDE.md` and `.claude/skills/` wording that names the servers, then run the seeded
   projects once under the guard. Nothing else is in the commit.
4. **Removals**: the build harness and its tests, the fixture-site copy steps, the packages and config, the
   pruning step, the CI pattern, the content helper and file fixtures, the rules modules; the content files
   last (FR-023). Visual baselines refreshed only where they move (R19).
5. **Constitution amendment** with the `speckit-constitution` skill (R14), after the content files are
   gone on the branch: PATCH, 5.0.0 → 5.0.1, for the reason spec FR-030 gives; then the documentation.
6. **Gate**: the changed-paths tier is `full`; ask Don before a local full `verify`, or let CI run it.
7. **Don's rounds, reference, approval, comparison** (quickstart "Order of work").

**Files naming 4322 today (step 3):** `docs/emdash-roadmap.md` (outside its dated history only),
`docs/testing.md`, `playwright.config.ts`, `tests/component/HomeIntro.test.ts`,
`tests/component/templates/DefaultPage.test.ts`, `tests/unit/site/{config-files,config-mdx,fixture-site-content}.test.ts`,
and in `tests/e2e/`: `a11y`, `analytics`, `blog-cards-seeded`, `blog-fixture.a11y`, `blog-forced-colors`,
`blog-pagination`, `blog-seeded`, `budget`, `built-in-blocks`, `career-timeline.a11y`, `career-timeline`,
`chrome-seeded`, `contact`, `fixture-seed.setup`, `header-contract`, `headers`, `home-about-seeded`, `home`,
`menu`, `no-content-reads`, `no-js`, `pages-preview-seeded`, `pages-seeded`, `posts-preview-seeded`,
`posts-seeded`, `projects-filter-seeded`, `projects-forced-colors`, `projects-motion`, `projects-no-js`,
`projects-preview-seeded`, `projects-reflow`, `projects-seeded`, `questions-stub`, `questions`,
`self-assessment.a11y`, `self-assessment`, `seo-seeded`, `shell`, `site-links`, `templates`, `theme-tokens`,
`visual` (`.spec.ts` or `.ts`); plus the binary `contact-form-phone-dark-visual-darwin.png`, which is not
edited. `CLAUDE.md` and `.claude/skills/` name no port today; their wording about "the fixture site" and two
servers (`.claude/skills/_shared/visual-baselines.md`) is corrected in the same step.

## Test plan (layer for each kind of behaviour)

Placement follows the constitution's Development Workflow and `docs/testing.md` "Where a test goes".

| Behaviour | Layer | Files (new or rewritten) |
|---|---|---|
| Now pick rule (several, tie by `publishedAt`, none), date as UTC day, unreadable date, open-to present only with both fields; one list query; a failed query throws | Unit | `tests/unit/cms/now.test.ts` (new) |
| Path order, cut at four after removing empty paths, shared position by title, unknown kind, missing/draft/loop item, repeat by resolved address; one list query | Unit | `tests/unit/cms/reading-paths.test.ts` (new); `tests/unit/content/reading-path-view.test.ts` (rewritten) |
| Step order and ties, newest as current role with next move left out, non-https award, related posts by group in order, draft or repeated post left out; one list and one link query for 50 steps | Unit | `tests/unit/cms/career.test.ts`, `tests/unit/cms/career-links.test.ts` (new); `career-view.test.ts`, `career-filter.test.ts` (kept, new inputs) |
| Assessment rules and version `ec56a808` | Unit | `tests/unit/assessment/definition.test.ts` (new); `version.test.ts`, `score.test.ts`, `result-link.test.ts` kept |
| Home and About read failures answer the error page | Component | `tests/component/cms/home-page-failure.test.ts` (mocks the new readers) |
| Now (no section when null, the open-to line, no line when empty), Start here, timeline on the new props | Component | `tests/component/sections/{Now,StartHere,CareerTimeline}.test.ts` |
| Icon components render today's `<svg>` exactly | Component | `tests/component/icons.test.ts` (new; expected markup captured from the current build first) |
| Assessment page and island read the module | Component | `tests/component/assessment/{SelfAssessment,WayfinderPage}.test.ts` |
| Seed holds the additions; model unchanged; constants from `content-model.ts` | Unit (seed) | `tests/unit/content-model/{seed,fixture-seed,description}.test.ts` |
| Home and About sections, tags and lifetime, drafts hidden, cookie-less | Integration on the seeded server | `tests/e2e/home-about-seeded.spec.ts` (HN, HS, SC rows), `tests/e2e/career-timeline.spec.ts` (HC rows), `tests/e2e/home.spec.ts` (trimmed to what it alone shows) |
| Assessment journey and old result link | E2E | `tests/e2e/self-assessment.spec.ts` (imports the module) |
| A11y, visual, budget on home, About, assessment | A11y / Visual / Budget | `a11y.spec.ts`, `career-timeline.a11y.spec.ts`, `self-assessment.a11y.spec.ts`, `visual.spec.ts`, `budget.spec.ts` |
| Production build: nothing unused fetchable, nothing needed missing; preview build builds | Build | `tests/build/production-build.test.ts` (replaces `drafts.test.ts`), `on-demand-routes.test.ts`, `local-site.test.ts` (via `site-build.ts`) |
| Config: no MDX, markdown block or prune; one web server on 4321 | Unit (config) | `tests/unit/site/astro-config.test.ts`, `config-files.test.ts` |
| Absence of removed files, packages, references and port 4322 | Unit | `tests/unit/site/file-content-removed.test.ts` (new); its RM2 allowed list also covers the CI tier tests (RM6), the two absence tests `astro-config` and `fixture-site-content`, and `src/live.config.ts` with `no-content-reads.test.ts` for `astro:content` (Phase 12) |
| CI tier: no content-only path | Unit | `tests/unit/ci/{changed-paths,content-tier}.test.ts` |
| Round script guards, rounds, log redaction | Unit | `tests/unit/scripts/migrate-home-about-round.test.ts` (new); the three existing round tests stay green |
| CLI `path-item`, `award-link`; mappers on fixture input | Unit | `tests/unit/migrate-content/{entries,write}.test.ts` (input from `tests/fixtures/migrate-content/{career,reading-paths,now}/`, new copies of today's `tests/fixtures/{career/valid,reading-paths,now}/`, beside the existing `posts/` and `pages/`) |
| `docs/operations.md` editing section and the three tags in "After a publish" (FR-029) | Unit (docs structure) | `tests/unit/site/docs-operations-structure.test.ts` (extended) |
| `capture --sitemap /sitemap.xml --redirects-config` | Unit | `tests/unit/site-check/capture.test.ts`, `cli.test.ts` |
| Query count (FR-002a) | Measurement, once | `EMDASH_QUERY_LOG=1`, recorded in R5, the PR and the roadmap |
| Every old address answers as before | Post-deploy check | `scripts/site-check` `compare` |

Second layers, with reasons: the reader rules are unit-tested (edge cases a seed cannot hold, such as no Now
or a tie) and shown once on the seeded server because only a real EmDash read proves the field shapes and the
link table; the sections are under a11y and visual because only a browser shows contrast and pixels.

**Deleted tests, and what replaces their coverage:**

| Deleted | Why, or what covers it now |
|---|---|
| `tests/build/{assessment-validation,career-timeline,home-sections,fixture-site}.test.ts`, `tests/build/fixture-site.ts` | They built sites from file fixtures to prove build-time content errors; files and build-time checks no longer exist. The admin's field rules replace the schema checks; the Template rules are unit- and seeded-tested; the assessment rules by `definition.test.ts` |
| `tests/build/drafts.test.ts` | Replaced by `production-build.test.ts` (both builds build; PB2, PB3) |
| `tests/unit/content/collections/{assessment-schema,boundaries,career-schema,career,now-body,now-schema,reading-path-schema,reading-paths}.test.ts` | The schemas and file checks are gone; `definition.test.ts` and the reader unit tests cover what remains a rule |
| `tests/unit/content/{career-launch,launch-paths,job-title-only-on-about,no-real-content-in-tests,content-helper,file-format,dates}.test.ts` | They read real content files, which no longer exist in the repository; the job-title rule becomes Don's convention (`docs/operations.md`; follow-up check in the spec) |
| `tests/unit/assessment/lookup.test.ts`, `tests/component/assessment/lookup.test.ts` | The collection lookup is gone; the page imports the module |
| `tests/unit/site/{config-mdx,prune-unreferenced-assets,fixture-images}.test.ts` | The MDX config, the prune step and the image-folder helper are gone; RM4 and PB2/PB3 hold their absence and the build output |
| `tests/component/sections/NowOpenTo.astro` | The rendered body is replaced by two fields |

**Trimmed (content parts removed, rest kept):** `tests/unit/content/{errors,addresses,build-mode}.test.ts`,
`tests/unit/site/{fixture-site-content,docs-content-structure,no-content-reads,font-coverage,sitemap}.test.ts`,
`tests/unit/site/{file-based-pages-removed,file-based-projects-removed}.test.ts` (their reads of `src/content.config.ts` and
`src/lib/content/schema-fields.ts` become absence checks), the comment in `tests/unit/site/font-files.test.ts` that names
`tests/helpers/content.ts`, `tests/e2e/{budget,no-content-reads,templates,self-assessment.a11y}`.

**Re-pointed to `tests/build/site-build.ts`:** `tests/build/on-demand-routes.test.ts` (PB5) and
`tests/build/local-site.test.ts` (PB4), both of which import `tests/build/fixture-site.ts` today. The helper
is written first, with `production-build.test.ts`, so the build test never waits on later code.

**Guards and helpers:** `tests/helpers/content.ts` goes (its last users read the assessment, which they now
import); `tests/helpers/assessment.ts` builds its sample from the new type.

## Documentation

- `docs/content-model.md`: the intro and the three collection sections say the collections are filled; rules
  21 to 31 marked settled in slice 11 with what covers each; the reading-path note on renames corrected
  (renamed entries are followed); "What stays in code" names `src/data/assessments/wayfinder.ts` (FR-013a).
- `docs/operations.md`: "Editing Now, a reading path or a career step" (fields, the open-to line's two
  fields, publishing on preview too, the conventions that are no longer checks: Don's job title on About
  only, one current role, at most four paths, one Now entry, `updated` not in the future); "After a publish"
  names the three tags; `migrate-home-about.sh` recorded as the slice's script; rollback by stage (FR-029).
- `docs/testing.md`: one Playwright server on 4321; the removed helpers, harness and fixtures; the seed rows
  for the three collections.
- `CLAUDE.md` and `.claude/skills/content/SKILL.md`: the `/content` skill has nothing left to edit and says
  so (its retirement is slice 13); `CLAUDE.md`'s `/content` sentence corrected.
  `.claude/skills/_shared/visual-baselines.md`: one server.
- `docs/emdash-roadmap.md`: "Slice 11 status" with results and the measured counts; the comparison result in
  a docs-only follow-up PR (FR-031).
- `.specify/memory/constitution.md`: by the `speckit-constitution` skill only (R14), version 5.0.1 (PATCH,
  spec FR-030); the PR body carries `Closes #243` as moot.
- `docs/design-source.md`: its `src/content.config.ts` and `src/content/collections/` rows go (FR-029).

## Risks and open points

| Risk | Plan |
|---|---|
| The link-table select depends on EmDash internals | Seeded HC3 and unit tests; checked at every EmDash upgrade (R2) |
| The newest-first ordering of seeded steps changes many existing timeline assertions | Rewritten once with fixed values in the same task (R17) |
| The six icon components drift from Astro's SVG output (an attribute lost) | Component test against the markup captured from the current build, exact per spec FR-024b; no visual baseline may move (R9). Settled: the spec (FR-024b) requires the `.astro` components and rejects keeping six unused SVG files |
| Seeded admin spec behaves differently after setup | PW3 rows adjusted; the first-time-setup redirect is not reachable on a seeded database (R11) |
| Empty-listing a11y targets need an empty seeded listing | The task checks the seed; adds a category term with no post only if none exists (R11) |
| `capture` cannot read production today | `--sitemap` and `--redirects-config` added and unit-tested before step 6 (R13) |
| The preview crawl stays red until the entries are published on the preview | Ordered in quickstart step 3 |
| A sibling worktree holds port 4321 | Run Playwright in CI (XI) |
| The Now line's apostrophe and full stop differ from today's rendered Markdown | Accepted differences listed in the PR body for Don's read (R4) |
| An entry changed in the admin after the switch must be reverted | Copy back by hand in the revert PR; backups A and B |

**Steps only Don can run:** backups A and B (`scripts/operations/backup-content.sh`); the preview and
production rounds of `scripts/operations/migrate-home-about.sh`; repairing, reading and publishing the ten
entries in the preview admin and then the production admin; the edit freeze; approving the PR; the
production Now-edit check. No Cloudflare dashboard change is needed. The scripts record what is needed in
their own logs under `.cache/operations/` (the commit read, the summary lines, the report lines, the backup
bookmarks); the reference set and the comparison come from `site-check` and are committed or posted by the
agent. Don writes or pastes no record.

## Follow-up work (out of scope)

- Slice 12: delete the `build` Vitest project and the content-only tier, fold the `sections` and `e2e`
  Playwright projects, regenerate every visual baseline, delete the migration CLI and round scripts, rewrite
  `docs/testing.md`.
- Slice 13: the writing guide, retiring `/content`, the pipeline skills and `CLAUDE.md`'s rewrite.
- A check that Don's job title appears only on About; a scheduled production crawl; the open slice 9 and 10
  items (Search Console, the diagrams, the redirect `X-Robots-Tag` check); asking Astro upstream for an
  option not to emit inlined SVG files.

## Complexity Tracking

| Custom piece | Why needed | Simpler alternative rejected because |
|---|---|---|
| One select of `_emdash_content_references` (`src/lib/cms/career-links.ts`) | FR-002a: related posts of every step in one query | `getEmDashEntry({ references })` per step grows with the number of steps (about 3 queries each) |
| Six `.astro` icon components in place of Astro SVG components | FR-024a: with pruning gone, the SVG imports leave six fetchable unused files in the production build | Keeping a prune step contradicts FR-024; `public/` icons are still unused files; `?raw` loses attribute passing |
