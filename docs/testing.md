# Testing: layers, placement and where each rule is proven

`pnpm run verify` is the gate for every PR and every push to `main` (narrowed by the change tiers below). This page says what each
layer of the gate is for, where a new test goes, where every build-error row of the content
contracts is asserted today, and how many Astro builds the `build` Vitest project may run.
It came out of [issue #26](https://github.com/drcdev/dcc-web/issues/26) (phases 1 and 2); the
numbers are the budget that the build project is held to. CI runs the same scripts split
across parallel jobs (see "CI jobs"); phase 3 of #26 added that. Phase 4 added a content-only
tier for changes that touch nothing but content files, and `pnpm run verify:quick` for the
inner loop (see "Change tiers" and "Inner loop: `verify:quick`"). Phase 6 recorded the final
gate times (see "Measured gate times").

## Layers

| Layer | Tool and command | What only it can show | Depth | Verdict |
|---|---|---|---|---|
| secretlint, lint, typecheck | `pnpm run lint:secrets`, `pnpm run lint`, `pnpm run typecheck` | Leaked secrets, lint errors, type drift | Whole repository | Keep. Cheap. |
| Unit and schema | `pnpm run test:unit`, Vitest `unit` project, `tests/unit/**` | Logic and content schemas in isolation: does this input produce this message. This includes the committed fixture seed (`tests/unit/content-model/fixture-seed.test.ts`, which runs EmDash's `validateSeed` on `seed/fixtures.json`) and the migration scripts (`tests/unit/migrate-content/`) | Rule by rule, milliseconds per case | Keep. This is where rule-by-rule depth belongs. |
| Component | `pnpm run test:unit`, Vitest `unit` project, `tests/component/**` | One Astro component rendered through the container API; `BaseLayout.test.ts` checks the font preload, the Fonts API output for both families and that no JetBrains Mono file is preloaded (features 018, 019) | One component per file | Keep. |
| Build, `sync` | `pnpm run test:build`, Vitest `build` project, `buildFixtureSite(..., { mode: "sync" })` | That Astro runs a `src/content.config.ts` call site (collection schema, glob loader `generateId`) on real files and names the file in the error. About a second per run. | One broken file per run | Keep. Preferred over `build` wherever no HTML is read. |
| Build, `build` | `pnpm run test:build`, Vitest `build` project, `buildFixtureSite(...)` (default mode) | What the real build does: route generation, `getStaticPaths()` checks, render-time component checks, Astro's own errors (body image import), draft exclusion per environment, CSP and indexing output, code highlighting, cross-page output. Tens of seconds per run. | One build per fixture set, many assertions read from it | Thin to what only a build can show. |
| Worker integration | `pnpm run test:worker`, `vitest-pool-workers` | The API endpoints against the local Workers runtime, with local D1 where one is used | Per endpoint | Keep. |
| Real `astro build` | `tests/build/indexing.test.ts`, which runs `astro build` on the repository's own content in the main-branch and preview environments, plus `pnpm run build`, which runs in the `e2e` job in CI and in the local `verify` script. `indexing.test.ts` also runs on content-only changes, through `pnpm run test:build:content`. | That the real site builds and that its sitemap, robots and headers match the environment | Two environments | Keep. |
| E2E | Playwright `e2e` and sibling projects, `pnpm run test:e2e` locally and `pnpm run test:e2e:parallel` in CI. Every project depends on `fixture-seed`, a setup project that seeds the fixture server first | Journeys in a real browser: navigation, theme, menu, contact submission, not-found, behaviour without JavaScript, layout geometry per template at 320, 390 and 1280 px (no sideways scroll, no element wider than the viewport, header and footer clear of the main content), the theme token each key component resolves to in both themes (`theme-tokens.spec.ts`) | Journeys, plus the template matrix | Keep journeys; review matrices (#40). |
| Accessibility | Playwright `a11y` projects (axe), `pnpm run test:e2e` locally and `pnpm run test:e2e:parallel` in CI | WCAG 2.2 AA per template, both widths, both themes | Full template matrix | Keep (Principle X). |
| Visual | Playwright `visual` project, `pnpm run test:e2e` locally and `pnpm run test:e2e:parallel` in CI | Pixel baselines of the design system: the shell (header, footer, open mobile menu), the not-found page, and on the fixture site the sections page, the post and story templates, the listing cards, the lead story, a series banner, four projects index rows (shipped, experiment, draft and in progress) and the contact form, and the built-in blocks page (code block, captioned image and table drawn by EmDash's renderers). Never real content. Text renders in self-hosted Inter and code in self-hosted JetBrains Mono, so the project waits for the fonts, including the code faces, before every shot (`tests/e2e/fonts.spec.ts` proves faces and requests). | Per platform | Keep, blocking. A diff is a design-system change, reviewed on its pull request. Real-content shots removed in #40 phase 1; fixture template shots added in phase 2; see "Visual coverage". |
| Budget | Playwright `budget` project, `pnpm run test:budget` | LCP, CLS, long tasks and bytes under throttling | Per template, own invocation with one worker (`pnpm run test:budget`) | Keep. Slow by design. |
| Preview site-check | `scripts/site-check`, run against the preview deployment | Sitemap and links on the deployed preview | Once per PR; the crawl runs in the `e2e` job on pull requests | Keep. |

## Servers and the build layout (#217)

The site builds with the Cloudflare adapter. `pnpm run build` writes the pages and assets to
`dist/client` and the Worker to `dist/server`; the build harness's `dist` is the client folder.
Every route is still prerendered, so a request that matches no file never reaches Astro.

- **E2E server (port 4321).** `scripts/e2e-wrangler-config.ts` makes `dist/server/wrangler.e2e.json`
  from the adapter's generated `dist/server/wrangler.json`, and `wrangler dev` serves it with local
  D1. The server needs `pnpm run build` first.
- **Fixture site (port 4322).** `scripts/build-fixture-site.ts` builds it with the same adapter and
  `wrangler dev --config .cache/fixture-site/dist/server/wrangler.json` serves it, so its static
  pages now carry the `public/_headers` headers. That config is the one the fixture root's
  `wrangler.jsonc` produces, which declares only `CONTENT_DB`, `MEDIA` and the `nodejs_compat` flag
  and has no `assets` rules, so there is no `not_found_handling` and a request that matches no
  file reaches the Worker. The build also copies two server-rendered pages from
  `tests/fixtures/server/` into the site, `header-probe.astro` and `built-in-blocks.astro`, which
  exist only there.
- **Fixture seed (#219).** The 4322 server is the one seeded Playwright server. `seed/fixtures.json`
  (the content model plus fixture content) is copied into the fixture build as `.emdash/seed.json`,
  the first place EmDash looks for a project's seed, so the setup call applies it there and the
  production build, which bundles `seed/seed.json`, never does. The fixture root has a generated
  `wrangler.jsonc` that declares `CONTENT_DB`, `MEDIA` and the `nodejs_compat` flag. The Playwright
  project `fixture-seed` (`tests/e2e/fixture-seed.setup.ts`) posts to `/_emdash/api/setup` until
  `seedComplete` is true, which takes two calls and about a second on a server that is ready in
  about 15 s. A second setup call answers 409, and the setup project accepts that only when
  `/built-in-blocks/` answers 200. Every other project depends on it. Two servers remain (4321 for
  the real site, 4322 for the fixture site); the roadmap ends the 4321 server in slice 11.
- **Seed images.** The seed holds no `$media` entries. Its pictures are 22 PNGs under
  `tests/fixtures/seed/media/`, which the builder copies into the site's `public/fixture-media/`,
  and the seed's image fields point at `/fixture-media/...`.
- **Regenerating the seed.** `node scripts/migrate-content/fixture-seed.ts` writes
  `seed/fixtures.json` from the fixture files with byte-identical output. It is not part of the gate,
  and no test pins the seed to the fixture files, so the two may drift once content slices delete the
  files. `fixture-seed.test.ts` checks that everything except the content and the terms equals
  `seed/seed.json`.
- **Fixture site roots (#218).** Neither fixture builder (`tests/build/fixture-site.ts` for the
  `build` Vitest project, `scripts/build-fixture-site.ts` for the Playwright site) puts a
  `node_modules` link in the site root: packages resolve by walking up to the repository's own.
  Each site's Astro and Vite caches go in a folder beside the root (`<root>-cache`, from
  `fixtureCaches`), one per site, and the harness's `cleanup` removes it with the site. A build scans its root
  for class names, so a link or a cache inside it made a fixture build read EmDash's sources:
  about 10 GB and 30 s a build, with admin classes in the site's stylesheet. Now one build takes
  about 3.4 GB and 9 s.
- **Why not `astro preview`.** Under the adapter, `astro preview` runs the Worker in workerd but
  sends every response uncompressed (no `Content-Encoding`), where Vite's static preview and
  `wrangler dev` gzip text. The budget project's total-transfer check then measured
  `/writing/all/` at 349,619 bytes against 74,239 on the static preview, nearly all of it the
  fixture's 261 KB stylesheet arriving whole (37 KB gzipped). `wrangler dev` measures 77,465, the
  difference being the `_headers` headers. A page measured for the budget has to be served by
  Wrangler, which compresses as Cloudflare does in production.
- **Worker tests.** They run the API router directly through the pool's `main`
  (`./src/index.ts`, set in `worker/vitest.config.ts`), not the built Worker entry
  (`src/worker.ts`, made by `createWorkerEntry` in `src/lib/worker-entry.ts`, which
  `tests/unit/site/worker-entry.test.ts` covers).
- **Header contract, two layers.** `public/_headers` is the one source. `header-contract.test.ts`
  checks the parser and `middleware.test.ts` checks that the middleware applies the same rules to
  a server-rendered response and skips a prerendered one; both are functions, so they are unit
  tests. `tests/e2e/header-contract.spec.ts` (project `sections`) is the second layer, with its
  reason: only the running adapter build shows that Astro runs the middleware on an on-demand
  response, that `_headers` does not also reach it, and that a static and a server-rendered page
  end up with equal headers on the wire.
- **Unit runner.** `vitest.config.ts` drops Vite plugins named `cloudflare`, because the adapter's
  plugins make Node load the workerd builds of Sätteri and Shiki, which it cannot.
- **`indexing.test.ts`** builds inside the repository (`.cache/build-env-*`), because the adapter's
  prerender chunks cannot resolve `satteri` from the operating system's temp directory.

## CI jobs

`.github/workflows/ci.yml` runs the layers above as parallel jobs. Each job installs its own
dependencies, and the `verify` job is the one check that branch protection requires.

| Job | Scripts | When it runs |
|---|---|---|
| `changes` | `node scripts/ci/changed-paths.ts` | Always. Decides the tier: skip-safe, docs, content-only or full, and writes one output, `tier`. |
| `static` | `pnpm run lint:secrets`, then `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:unit`, `pnpm run test:worker` | Always. On a skip-safe change only secretlint runs; on a docs change secretlint and `pnpm run test:unit` run. |
| `build-tests` | `pnpm run test:build`; on a content-only change `pnpm run test:build:content` instead | Unless the change is skip-safe or docs. |
| `e2e` | `pnpm run build`, `pnpm run test:e2e:parallel`, `pnpm run test:budget`, and on pull requests `node scripts/site-check/preview.ts` | Unless the change is skip-safe or docs. |
| `verify` | `node scripts/ci/verify-needs.ts` | Always, after the others finish. |

- A new script, or a new Playwright or Vitest project, must be added to one of these jobs. The
  config tests (the per-layer script and project-coverage guards and the workflow tests) fail
  when a project runs in no job.
- Playwright runs at 4 workers in CI (`playwright.config.ts`). The budget project runs on its
  own, after the parallel projects, at one worker (`test:budget` passes `--workers=1`),
  because it measures timing and would be skewed by sibling tests competing for the CPU.
- The `verify` job passes when every job succeeded, or when `build-tests` and `e2e` were
  skipped on a skip-safe or docs change. A failed, cancelled or unexpectedly skipped job fails it. On a
  content-only change `build-tests` runs and must succeed; only the skip-safe and docs tiers skip jobs.

### Change tiers

`scripts/ci/changed-paths.ts` sorts each pull request and each push to `main` into one of four tiers and writes one
output, `tier`. A pull request is diffed against its first parent; a push is diffed from the commit before the push (`github.event.before`) to the pushed commit, which covers every commit in a multi-commit push. The script fetches that one commit by id. A missing, malformed or all-zero `before`, a failed fetch or diff, or an empty diff is full. Otherwise the first matching row wins.

| Tier | What counts | What runs | What is skipped |
|---|---|---|---|
| Skip-safe | Every changed file is `CLAUDE.md`, `VOICE.md`, any file under `.claude/` or `.specify/` that is not a code file (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx`, `.astro`, which `eslint .` and the type check read) and not under `.claude/skills/`, or a `.md`, `.yml`, `.yaml`, `.json`, `.sh`, `.py` or `.ps1` file under `specs/`. The constitution, agent settings and Spec Kit files run the skip-safe tier. `tier=skip-safe`. | secretlint only (`static`) and `verify` | `build-tests` and `e2e`, and the lint, type-check, unit and worker test steps of `static` |
| Docs | Every changed file is skip-safe, a `.md` file under `docs/` (lower-case `.md` only; images, `.mdx` and other files under `docs/` are not documentation), or a non-code file under `.claude/skills/` (the pipeline skills and `_shared/`, which a unit test reads), with at least one such file. `tier=docs`. | secretlint and the unit and component tests (`static`) and `verify` | lint, type check and worker tests, `build-tests` and `e2e` |
| Content-only | Every changed file is skip-safe, documentation or an `.mdx` file or an image or video file under `src/content/pages`, `src/content/posts` or `src/content/projects`, or a data file: a `.yaml` file directly under `src/content/career`, `src/content/reading-paths` or `src/content/assessments`, or `src/content/now/now.mdx`. `.md` files, schemas, `src/content.config.ts` and `public/` are not content-only. `tier=content-only`. | The whole gate, except that `build-tests` runs `pnpm run test:build:content` (`indexing.test.ts`, `local-site.test.ts`, `navigation.test.ts`, `on-demand-routes.test.ts` and `project-template.test.ts`, the build files that read real content by name) | The other build files (listed below) |
| Full | Everything else, an empty diff, and any failure to compute the diff. `tier=full`. | Every job and the whole `test:build` project | Nothing |

Runs on `main` are never cancelled: each push gets its own concurrency group (by commit SHA), while a newer pull request run still cancels the older one for the same ref. Accepted risk: runs on `main` can queue for a runner behind other runs.

The rule fails closed: a path that is not positively recognised runs the full gate, and an
unset `tier` runs every job and `verify` fails.

**Local tier.** Before opening a pull request, the pipelines run
`node scripts/ci/changed-paths.ts --base origin/main` after `git fetch origin`. It diffs the merge
base of that ref against `HEAD`, prints `tier=<tier>: <reason>` and writes no output file; a base
that is not a plain ref prints `tier=full`. The pipelines then run only that tier's checks
locally: `pnpm run lint:secrets` for skip-safe, `pnpm run lint:secrets && pnpm run test:unit` for
docs, and the full `pnpm run verify` for content-only or full (`/content` narrows this for code-free
content edits, as its Gate section states). CI recomputes the tier and remains
the gate.

Accepted risk: nothing notices if a future check outside the unit tests starts reading files under
`docs/` or `.claude/skills/`. A docs change would skip that check. Whoever adds such a check must
move that directory out of the docs tier.

**Coverage on a content-only change.** Each skipped file, and where its guarantee lives:

| Skipped on content-only | Why the guarantee holds |
|---|---|
| `drafts.test.ts`, `blog-listing.test.ts`, `page-validation.test.ts`, `post-validation.test.ts`, `project-validation.test.ts` | They test the schema, loader, route and render machinery with fixture files. That machinery lives in `src/content/collections/**`, `src/content.config.ts`, `src/lib/**`, components and pages. None of those is content-only, so a change to them runs the full gate. That the real content still builds is proven by `pnpm run build` in `e2e`, and the unit tests that read the real content files still run in `test:unit`. |
| `fixture-site.test.ts` | Harness tests (`tests/build/fixture-site.ts`, not content-only). Its sync of the real posts is covered by the real `pnpm run build` in `e2e`. |
| `career-timeline.test.ts`, `home-sections.test.ts`, `assessment-scripts.test.ts`, `question-source.test.ts` | They test the career timeline, home sections, assessment scripts and question source with fixture files. Their machinery (schemas, `src/content.config.ts`, `src/lib/**`, components) is not content-only. The real data files are parsed by `indexing.test.ts` (it runs `astro build`) and by `pnpm run build` in `e2e`, and the unit tests under `tests/unit/content/` that read the real data still run in `test:unit`. A future build test that reads a real data entry by name outside `test:build:content` would be skipped on a data edit, and `content-tier.test.ts` walks pages, posts and projects only; the rule against naming real entries in tests covers it. |

`focus-pocus.test.ts` moved from `tests/build/` to `tests/unit/content/` in phase 4. It never
ran a build, so it runs in `test:unit` on every non-skip-safe change.

The build tests that read real content by name are the ones listed in `test:build:content`.
`tests/unit/ci/content-tier.test.ts` fails when `test:build:content` names a missing file, or
when a build test outside that list names a real content entry. A dynamic read, such as
`realPostNames` in `fixture-site.test.ts`, escapes the guard; it is harness-only. A real-content
build assertion belongs in a file listed in `test:build:content`.

Residual risk: fixture builds copy the real `src/`, so the real pages and projects are present
in them. A content edit whose text collides with a fixture assertion's string would show only
on the push run on `main`, which runs the full gate only when the merge is not content-only or docs-only. A content-only merge therefore loses its full `main` backstop. That is a test-isolation flaw to
fix, not a gap in the gate. One known case: `drafts.test.ts` reads the home page built from the
real `src/content/pages/index.mdx` (its `<RecentWriting />` assertions, "mentions no draft ... home
page" and "leaves the Recent writing section off the home page"), so a literal collision in that
file would show only on a full-tier `main` push run.

## Inner loop: `verify:quick`

`pnpm run verify:quick` is the check to run after a change while working. It runs
`lint:secrets`, `lint`, `typecheck`, `test:unit`, `test:worker` and `build`, and takes about
33 s locally. It leaves out the `build` Vitest project and every Playwright project (E2E,
accessibility, visual and budget). The implement and fix subagents of the pipelines run it
after a change. It never replaces the gate: only the full `pnpm run verify` counts before a PR.

## Where a test goes

Every behaviour gets **one primary layer**: the cheapest layer that can observe it.

- E2E is for journeys and for anything only a browser can show.
- Build tests are for what only the real build shows: call-site wiring, Astro's own errors
  and output that spans pages.
- Accessibility and visual tests cover templates, not stories.
- A second layer needs a reason, written in the test's comment.

The constitution's Development Workflow makes this rule binding: every test task in the pipelines
names its layer and gives the reason for any second layer.

The test title or a comment carries the contract row id (`row 7`, `P13`), so a search for the
id finds the test.

### Invariants, not mirrors

A test checks behaviour or a rule that must hold (no `'unsafe-inline'`, read-only permissions,
every spec in exactly one project). It does not restate wording, page copy or a literal
configuration value, because Don reviews every pull request (#97).

### Real content in tests

Tests never name a real post or project. They read `src/content/**` through
`tests/helpers/content.ts`, so publishing a story, flipping a `draft` flag or rewriting a title
never needs a test edit.

- An expectation is computed from the frontmatter and the build mode (for example the sitemap
  and the listings), or written as a rule that runs over every entry of a kind (for example
  "every draft shows the review notice").
- A fixed literal is allowed only for content the test owns: the fixture site and fixture
  projects under `tests/fixtures/`, inline strings in a unit test (use neutral example data),
  and the FR-035 sample post, which is a draft by contract.
- The Playwright fixture site (`scripts/build-fixture-site.ts`, port 4322) is built from fixture
  content only: its file-based pages come from 16 fixture posts (13 generated and the fixture
  posts `every-part`, `long-title` and `text-only`) and 5 fixture projects. No real post, project
  or the sample post is in it. The real pages are kept so the shell and the home page are
  unchanged. Its specs expect fixed counts and an exact order. Separately, the seed loaded from
  `seed/fixtures.json` holds 17 posts, 5 projects, 2 pages, 3 career steps, 2 reading paths and 1
  Now entry; only `/built-in-blocks/` reads it today.
- `tests/unit/content/no-real-content-in-tests.test.ts` enforces this. It builds its needles from
  the content (every real post and project address, entry file name and quoted title) and fails
  when a file under `tests/e2e/`, `tests/build/` or `tests/unit/content/` contains one. It needs
  no upkeep when the content changes. It also builds needles from the pages (each external link
  in a page body and each heading of two or more words, quoted). Page addresses, file names and
  titles are routes and labels, so they are not needles.
- A build test that imports the helper reads real content, so it belongs in
  `test:build:content` (the content-only CI tier). `tests/unit/ci/content-tier.test.ts` checks
  this.

### Critical-thinking questions (feature 022)

The "Think while you read" panel and its API are covered once each, at the cheapest layer:

- **Worker tests** (`worker/test/questions*.test.ts`, run by `test:worker` against a real local D1
  and a fake `ai` binding) cover the endpoint, the cache, the site-wide token bucket, the output
  validation and the config module. No test reaches the real model.
- **Unit test** `tests/unit/questions/source.test.ts` covers building a post's question source.
- **Build test** `tests/build/question-source.test.ts` runs the real `astro build` and checks the
  `question-source.json` files, which only the real build produces.
- **Disclosure** (feature 046): the closed-by-default toggle markup is tested by the component test
  `tests/component/post/QuestionsPanel.test.ts`; its behaviour by `questions.spec.ts` (and
  `no-js.spec.ts` without JavaScript), with the a11y and forced-colours specs covering contrast
  and the trigger.
- **E2E** `tests/e2e/questions.spec.ts` (project `sections`) runs the panel journeys and layout on
  the fixture site, with `/api/questions` stubbed by `tests/e2e/questions-stub.ts`; the fixture
  site has no Worker.
- **Accessibility:** the post templates are scanned idle in `a11y.spec.ts`. The ready, limited
  and error states are scanned again in `blog-fixture.a11y.spec.ts`, because their markup exists
  only after a press (the second layer's written reason).
- **Visual:** the panel appears only in the `post-template` element shots of the fixture post.

These files are not content-only: a change to any of them runs the full gate.

### Visual coverage

The `visual` project snapshots the design system only: the shell (header, footer and the open
mobile menu), the not-found page and fixture subjects on the fixture site. The real-content
shots were removed in #40 phase 1, so a content edit cannot fail it. The geometry smoke test in
`tests/e2e/geometry.spec.ts`, the shell snapshots, the sections fixture snapshot, the `a11y`
contrast checks and the existing e2e and build content tests took over what each one guarded.
Phase 2 added element shots of the fixture post and story templates, the listing cards, the
lead story, the Drift series banner, two projects index rows and the contact form. Each is an
element on fixture content, so a content edit still cannot fail the project. #48 added the draft
and in-progress projects index rows, making four. The retired status (feature 015) added two
more fixture subjects, `project-row-retired` (the retired index row, making five) and
`retired-story-header` (the story header with the retired pill and note), on the fixture
project `retired`.
Feature 041 added four more fixture subjects, `career-timeline-{phone,desktop}-{light,dark}`: the
fixture About page timeline with Leadership chosen, so an open step with highlighted items and a
muted step are in frame.
Slice 6 (#219) added four more fixture subjects, `built-in-blocks-{phone,desktop}-{light,dark}`,
on `/built-in-blocks/`, a fixture-only page. It draws the seed's code block with a file name, a
captioned image and a table with EmDash's own renderers and the site's `BlockTable`, so the visual,
accessibility and CSP checks run on them and an EmDash upgrade that changes their markup fails the
gate. The project now has 70 subjects per platform, up from 66.
The project also sets the footer year to 2026 before every shot (`tests/e2e/footer-year.ts`), so
a new calendar year cannot fail it (the helper skips a page that has no footer); the real year is checked by `SiteFooter.test.ts` and
`shell.spec.ts`.

Fonts (feature 018): the site self-hosts Inter through Astro's Fonts API from four subset
files in `src/assets/fonts/`. The unit tests `font-files.test.ts`, `font-coverage.test.ts` and
`astro-config.test.ts` check the files, the charset coverage guard and the config; the E2E
spec `fonts.spec.ts` proves the faces and at most four font requests, and `headers.spec.ts`
checks one HTML page and one font file under `/_astro/` against the rules in `public/_headers`,
served by the real server (#74, #97). `headers.test.ts` checks the invariants of those rules
(one immutable `/_astro/*` rule, no other `Cache-Control`, the sandboxed CSP on `/_astro/*.svg`
(#95), checked only at the unit layer), not their exact text. The total-transfer budget is
150 KB. The Linux baselines come from the Playwright image (run in `container` or Docker), which keeps DejaVu as the system
fallback, so only Inter text is pinned by the web font and any glyph outside the subset
falls back to DejaVu there.

Code font (feature 019): code is drawn in self-hosted JetBrains Mono 2.304, also through the
Fonts API, from four files in `src/assets/fonts/jetbrains-mono/` (regular, italic, bold, bold
italic). They are not preloaded, so a page without code requests none. The guard
`font-coverage.test.ts` checks both families, `font-files.test.ts` and `astro-config.test.ts`
the files and the config, and `design-tokens.test.ts` the `--font-mono` token. `fonts.spec.ts`
proves the mono faces and that a page without code fetches no mono file, and the visual project
waits for the code faces. Only the `post-template` baselines show code. They also show the questions panel (feature 022),
as a closed bar above the body, or beside it from 1280 px.

Diagram and sharing-image fonts (feature 020): the project diagrams embed their own Inter
subsets. The unit test `tests/unit/site/diagram-fonts.test.ts` is the gate (fonts embedded,
every label character covered, Inter requested, file under 16 KB) and the E2E spec
`tests/e2e/diagram-fonts.spec.ts` proves each diagram draws in Inter with every label inside
its box. The unit test `tests/unit/site/og-image.test.ts` checks the sharing image script, not
the PNG: whenever `scripts/og-image/render.ts` changes, re-run `node scripts/og-image/render.ts`
and commit `public/og-default.png`. After editing a diagram label, run `pnpm run fonts:diagrams`
(see `docs/projects.md`).

| Removed subject (4 images per platform) | Where its coverage lives now |
|---|---|
| `home` | Header, footer and menu: the kept shell snapshots, taken on `/`. Layout breakage: the geometry test. Contrast in both themes: `a11y` (axe on every template, both widths and themes). Introduction card: `pages.spec.ts` and the build tests. Copy: review only (#97). Home intro card pixels: review-only by decision (#40 phase 2): it is site copy, not a template. |
| `about` | Shell snapshots; geometry test; `a11y`; Copy: review only (#97). |
| `contact` | Shell snapshots; geometry test; `a11y`; the form and its states: `contact.spec.ts`. The contact form's pixels: the `contact-form` snapshot of the fixture page `/contact-form/` (#40 phase 2). |
| `writing-landing` | Shell snapshots; geometry test; `a11y`; listing behaviour: `blog.spec.ts` and the `sections` project's `blog-fixtures.spec.ts` and `blog-pagination.spec.ts`. Listing card pixels: `listing-cards`, the three fixture cards on `/writing/topics/fixture-cards/`. Lead-story pixels: `lead-story` on the fixture `/writing/`, whose lead is the fixture post `every-part` (dated 2099 so it is the lead). Card image widths and quality: component tests in `PostCard.test.ts`, E2E in the `sections` project's `blog-fixtures.spec.ts`. |
| `writing-all` | As `writing-landing`, including the card snapshot. Pagination: `blog-pagination.spec.ts`. |
| `writing-topic` | As `writing-landing`, including the card snapshot. |
| `writing-post` | Shell snapshots; geometry test (includes the code block and table scroll containers); `a11y` (`blog.a11y.spec.ts`, `blog-fixture.a11y.spec.ts`); Copy button and table region: `blog.spec.ts`; forced colours: `blog-forced-colors.spec.ts`. Post template pixels: `post-template`, the article of the fixture post `/writing/every-part/`. Related posts are left out because they are chosen from all posts; their cards are the `listing-cards` component. |
| `writing-series` | Shell snapshots; geometry test; `a11y`; series intro and links: `blog.spec.ts`. Series banner pixels: `series-banner` on the fixture `/writing/drift/` (banner element only). |
| `projects` | Shell snapshots; geometry test; `a11y`; two-column and one-column rows: `projects.spec.ts`; fixture listings: `projects-fixtures.spec.ts`. Projects index row pixels: `project-row-minimal`, `project-row-every-setting`, `project-row-draft` and `project-row-in-progress` (row elements only; the fixture index lists exactly the five fixture projects, and the test waits for those five rows). |
| `project-story` | Shell snapshots; geometry test (reduced motion, final state); `a11y`; part layout at 390 and 1280, comparison region and invitation: `projects.spec.ts`; motion: `projects-motion.spec.ts`; forced colours: `projects-forced-colors.spec.ts`; no-JS: `projects-no-js.spec.ts`. Story template pixels: `story-template`, the article of the fixture story `/projects/every-part/`, with reduced motion. |

Every phase-1 gap now has a fixture snapshot, except the home intro card, which is review-only
by decision. Every phase-2 subject is an element shot, which keeps the shell out of it, and the post's
Related posts are left out. `blog-fixtures.spec.ts` pins the lead, so a
fixture change that moves it fails there with a named reason.

`tests/e2e/theme-tokens.spec.ts` adds the token check that pixels cannot name. On three fixture
pages (`/sections/`, `/writing/every-part/`, `/projects/every-part/`) it reads the computed
colour of the key components (header, footer, pills, buttons, code block, table, quote, links
and focus rings), compares each with the theme's token in both themes, and flips the `dark`
class without a reload to prove the class alone drives the value. The site has no callout
component, so the prose blockquote stands in for "callouts". The CTA button is theme-invariant
by design (`bg-rust-600 text-white`, no `dark:` variant), so the test pins it equal in both
themes.

The focus-ring probes also check that the ring is the site's own rule (solid, 2px, offset 2px,
and no outline before focus) and that it keeps its token colour when the text colour is
overridden in place. That matters in dark mode, where the prose link and its ring share
`accent-400`, so a ring that fell back to `currentColor` would otherwise pass. The specs that
need a colour theme before first paint share one helper, `tests/e2e/color-theme.ts`
(`setTheme`, `expectThemeClass`), instead of each carrying a copy.

### Check functions and call sites

A validation rule has two parts, and each is proven once.

1. **Logic**: does this input produce this message? That belongs in the unit test of the plain
   function or schema that decides it (`src/lib/content/`, `src/content/collections/`,
   `src/components/sections/validate.ts`), or a component test when the check lives in a
   component. Astro's `errorMap` is not a public export, so schema unit tests format zod's issues
   like Astro does (`<path>: <message>`) and assert the row's phrase against that text.
2. **Wiring**: does Astro actually run that function on real files, and does its message reach
   the build output with the file name? One failing run per distinct call site:
   - **`sync`** for call sites in `src/content.config.ts`: the collection schema and the glob
     loader's `generateId`. `sync` runs `generateId`.
   - **`build`** for call sites in route `getStaticPaths()` (`src/pages/[...slug].astro`,
     `src/pages/projects/[slug].astro`, `getCheckedPosts` in `src/lib/posts.ts`), in render-time
     component checks, and for errors raised by Astro itself (an MDX body image that does not
     exist). Some checks pass `sync` and fail only a build (post P13, project row 09), so
     they need a build.

A row whose function is wired at a call site that another row's run already proves maps to that
run: the run proves the call site, the unit test proves the row. The build stops at the first
error, so each failing run holds exactly one broken file.

## Contract-row mapping

Where each row of the four `build-errors.md` contracts is asserted. Paths are relative to
`tests/`. "Unit" is `tests/unit/content/`. A row with "build only" is proven by a build run and
by no cheaper layer, because only a build can show it.

### Page files: `specs/003-standalone-pages/contracts/build-errors.md`

Call-site runs, all in `build/page-validation.test.ts`:

- **sync**: "rows 1 to 5: the pages schema is wired and Astro names the file";
  "row 6: generateId runs assertImagesExist"; "row 17: generateId runs idFromPath"; "row 13:
  generateId runs the twin check (x.mdx and x/index.mdx)".
- **build**: "row 7: Astro rejects a body image that does not exist"; "row 14: the route checks
  addresses over the src/pages route-file list (404.mdx against 404.astro)"; "rows 8 to 10 and
  16: the route runs validatePageBody"; "rows 11 and 12: a section check names the section and the page file".

| Row | Rule | Primary assertion | Call-site run |
|---|---|---|---|
| 1 | No `title` | `unit/content/collections/page-schema.test.ts` "row 1: a missing title names title" | sync, rows 1 to 5 |
| 2 | No `description` | `unit/content/collections/page-schema.test.ts` "row 2: a missing description names description" | sync, rows 1 to 5 |
| 3 | Wrong type | `unit/content/collections/page-schema.test.ts` "row 3: a wrong type for nav.position names position" | sync, rows 1 to 5 |
| 4 | Misspelled key | `unit/content/collections/page-schema.test.ts` "row 4: a misspelled key is named in the issue text" | sync, rows 1 to 5 |
| 5 | Image without alt | `unit/content/collections/page-schema.test.ts` "row 5: image and featureImage without alt name alt" | sync, rows 1 to 5 |
| 6 | Missing frontmatter image | `unit/images.test.ts` "names the page file and the image path when a file is missing" | sync, row 6 |
| 7 | Missing body image | `build/page-validation.test.ts` "row 7" (build only: Astro's own message, which may not name the page file) | build, row 7 |
| 8 | Empty alt in the body | `unit/body.test.ts` "rejects an image with empty alt text" | build, rows 8 to 10 and 16 |
| 9 | Empty body | `unit/body.test.ts` "rejects an empty body" | build, rows 8 to 10 and 16 |
| 10 | Unknown section | `unit/body.test.ts` "rejects an unknown capitalised tag, naming the file, the tag and the valid sections" | build, rows 8 to 10 and 16 |
| 11 | Section missing a prop | `component/sections/CallToAction.test.ts` "throws naming the section and the missing or invalid prop" | build, rows 11 and 12 (names the page file) |
| 12 | Image section without image | `component/sections/Images.test.ts` "throws naming the section when there is no image", and `unit/section-schemas.test.ts` "says an image is needed" | build, rows 11 and 12 (same `checkSection` path) |
| 13 | Two files, one address | `unit/addresses.test.ts` "fails for x.mdx together with x/index.mdx, with the same message from either entry (row 13)" (`assertNoTwin`) | sync, row 13 (`x.mdx` with `x/index.mdx`; `generateId` runs the twin check) |
| 14 | Address used by a route | `unit/addresses.test.ts` "fails for a page against a route file in src/pages", "fails for a page against a generated route file such as robots.txt.ts", "fails for the home page against src/pages/index.astro", "fails for a page under the fixed prefix of a route with a variable part", and "row 14: page addresses against the real route files (/projects/ prefix)" (which also covers pages at `writing.mdx` and `projects.mdx` against the Writing and Projects route files); the route-file list at the call site: `build/page-validation.test.ts` "row 14" (a page at `404.mdx` against `src/pages/404.astro`) | build, row 14 (the route-file list, `assertPageAddressesFree` in the route) |
| 15 (V6, V11) | Same navigation position or link text in one menu | `unit/navigation.test.ts` "fails when two pages use one position in a menu, naming both files in path order, the menu and the position" and "fails when two entries in one menu show the same link text" | `build/page-validation.test.ts` "V6" and "V11", and `build/navigation.test.ts` (the menus of every built page equal the menus from the page files) |
| 16 | Level-1 heading | `unit/body.test.ts` "rejects a level-1 Markdown heading and an <h1>, saying to use ##" | build, rows 8 to 10 and 16 |
| 17 | Bad file or folder name | `unit/addresses.test.ts` "addressFromPath" `it.each` over bad names (the rejects table) | sync, row 17 |

### Page settings and menus: `specs/029-page-visible-draft/contracts/page-settings.md`

Rows V1 to V12 replace row 15 above. Paths are relative to `tests/`; "Unit" is
`tests/unit/content/`.

| Row | Rule | Primary assertion | Call-site run |
|---|---|---|---|
| V1 | `visible` or `draft` not a boolean | `unit/content/collections/page-schema.test.ts` "V1" | `build/page-validation.test.ts` "V1" |
| V2 | `nav.location` not header or footer | `unit/content/collections/page-schema.test.ts` "V2" | sync, via V1 run |
| V3 | `nav` without `location`, or empty | `unit/content/collections/page-schema.test.ts` "V3" | sync, via V1 run |
| V4 | `nav` without `position` | `unit/content/collections/page-schema.test.ts` "V4" | sync, via V1 run |
| V5 | Home page not visible | `unit/content/collections/page-flags.test.ts` (`assertHomeVisible`) | `build/page-validation.test.ts` "V5" |
| V6 | Position clash in one menu | `unit/content/navigation.test.ts` (position clash) | `build/page-validation.test.ts` "V6"; `build/navigation.test.ts` |
| V7 | Landing file with extra keys | `unit/content/collections/page-schema.test.ts` "V7" | `build/page-validation.test.ts` "V7" |
| V8 | Landing file with a body | `unit/content/collections/page-flags.test.ts` (`assertLandingBody`) | `build/page-validation.test.ts` "V8" |
| V9 | Landing file missing | build only | `build/page-validation.test.ts` "V9" |
| V10 | Landing file without `nav` | `unit/content/collections/page-schema.test.ts` "V10" | `build/page-validation.test.ts` "V10" |
| V11 | Link text clash in one menu | `unit/content/navigation.test.ts` "V11" | `build/page-validation.test.ts` "V11" |
| V12 | Landing file in the footer | `unit/content/collections/page-schema.test.ts` "V12" | `build/page-validation.test.ts` "V12" |

Behaviour, not errors: not-visible pages (production omits, preview keeps) are in
`build/drafts.test.ts`; the menus of every built page against the page files, and pages with no
`nav`, are in `build/navigation.test.ts`; the footer with no page entries is
`component/SiteFooter.test.ts`.

### Post files: `specs/008-blog/contracts/build-errors.md`

Call-site runs, all in `build/post-validation.test.ts`:

- **sync**: "validates drafts too: the posts schema is wired and Astro names the file (P23,
  FR-012a)"; "P4: generateId runs assertPostDates"; "P9: generateId runs
  assertImagesExist with the post wording"; "P17: generateId runs the twin check"; "P21 (changed): a removed controlled
  topic id is accepted as a free-form topic".
- **build**: "P22: Astro rejects a body image that does not exist"; "P13: getCheckedPosts runs
  assertPostFiles"; "P20: getCheckedPosts runs validatePageBody with the post wording".

"Schema sync" below means the first sync run (the posts schema wired, file named).

| Row | Rule | Primary assertion | Call-site run |
|---|---|---|---|
| P1 | No or blank `title` | `unit/content/collections/post-schema.test.ts` "rejects a missing, empty or blank %s, naming the key (P1, P2)" | schema sync |
| P2 | No or blank `summary` | same `it.each` as P1 | schema sync |
| P3 | No `date` | `unit/content/collections/post-schema.test.ts` "rejects a missing date, naming date (P3)" | schema sync |
| P4 | Unreadable date | `unit/content/collections/post-schema.test.ts` "rejects date: %s, naming the file, date and the value found (P4)" (the four contract inputs), and "rejects date: %j, naming the file and date" | sync, P4 |
| P5 | No or empty `topics` | `unit/content/collections/post-schema.test.ts` "rejects a missing or empty topics list, naming topics (P5)" | schema sync |
| P6 | Unknown topic | `unit/content/collections/post-schema.test.ts` "rejects a near-miss of a controlled id, naming it, the intended id and every controlled id in list order (P6)" | schema sync |
| P7 | Same topic twice | `unit/content/collections/post-schema.test.ts` "rejects the same topic twice, naming topics (P7)" | schema sync |
| P8 | `featureImage` without alt | `unit/content/collections/post-schema.test.ts` "rejects a feature image without alt or with empty alt, saying alt and alt text (P8)" | schema sync |
| P9 | Missing feature image | `unit/images.test.ts` "names the post file, with the post wording, when a post's feature image is missing (P9)" | sync, P9 |
| P10 | `updated` before `date` | `unit/content/collections/post-schema.test.ts` "rejects updated earlier than date, naming updated (P10)" | schema sync |
| P11 | Unknown setting | `unit/content/collections/post-schema.test.ts` "rejects an unknown or misspelled setting, naming it (P11)" | schema sync |
| P12 | Body image, empty alt | `unit/body.test.ts` "keeps the same rules: use ##, unknown section with the list, alt text" and "starts every message with Post file and names the file" | build, P20 |
| P13 | `.md` file | `unit/addresses.test.ts` "rejects a .md file, naming the file and saying to rename it to .mdx (P13)" | build, P13 |
| P14 | Sub-folder | `unit/addresses.test.ts` "rejects a post in a sub-folder, naming the file and the sub-folder (P14)" | build, P13 (same `assertPostFiles` call) |
| P15 | Bad file name | `unit/addresses.test.ts` "rejects %s ... (P15)" (the `it.each` over bad names) | build, P13 |
| P16 | Reserved slug | `unit/addresses.test.ts` "rejects the reserved slug %s, naming the address (P16)" | build, P13 |
| P17 | Two files, one slug | `unit/addresses.test.ts` "fails for two post files with one slug, naming both files and the address (P17)" (`assertNoTwin`) | sync, P17 |
| P18 | Level-1 heading | `unit/body.test.ts` "keeps the same rules: use ##, unknown section with the list, alt text" (post kind) | build, P20 |
| P19 | Unknown section tag | same case, `Callout` and the section list | build, P20 |
| P20 | Empty body | `unit/body.test.ts` "says the post has no content, not the page" | build, P20 |
| P21 | Removed topic id (changed in 013) | sync "P21 (changed)": the id is accepted as free-form. Rendering a free-form topic page is proven by `build/blog-listing.test.ts` "builds a plain banner and listing for a free-form id named by a visible post" | sync, P21 |
| P22 | Missing body image | `build/post-validation.test.ts` "P22" (build only: Astro's own import error) | build, P22 |

Not rows, but kept: an unknown code-fence language builds as plain text
(`build/local-site.test.ts` "things that are not errors"); a Shiki colour with no class fails the
build (`build/local-site.test.ts` "fails the build, naming the colour, when a token colour has
no class", with the transformer logic in `unit/markdown/shiki-classes.test.ts`).

### Project files: `specs/014-project-four-part-story/contracts/build-errors.md`

Every run in `build/project-validation.test.ts` sets `env: { PROJECT_VALIDATION_CANARY }` and
asserts that the message does not contain it (no environment value or secret in a message).
Call-site runs:

- **sync**: "validates drafts too: the projects schema is wired and Astro names the file (row 03,
  FR-073)" (production environment); "row 17: generateId runs assertImagesExist (and the clip check of row 19)";
  "row 27: generateId runs slugFromPath (and rejects a nested file the same way)"; "R01: a
  removed setting in a draft fails at sync under production"; "a .md project fails, naming
  the file and saying to rename it to .mdx" (S11).
- **build**: "a malformed options table in a
  draft fails a production build" (T06) and "an MDX element in a draft fails a production
  build" (R05): `validateProjectStory` runs on every entry, drafts included.
- **template**: `build/project-template.test.ts` "X01: _template.mdx is excluded" and "X02: a renamed copy
  of the template builds with four parts, links and the invitation" (in `test:build:content`).

Schema rows are asserted in `unit/content/collections/project-schema.test.ts` (the row id is in each title). Body
rows are asserted in `unit/content/collections/project-story.test.ts`, one `it` per row id. The template itself
is checked by `unit/project-template.test.ts`, and the guide by `unit/projects-guide.test.ts`.

| Rows (contract ids) | Rule | Primary assertion | Call-site run |
|---|---|---|---|
| S01 to S08 | Required settings, status, themes, pictures, unknown setting, problem length, addresses, picture name. S02 changed in `specs/015-project-retired-status/contracts/build-errors.md`: its message now lists `retired` too | `unit/content/collections/project-schema.test.ts` "S01" to "S08" | schema sync (row 03 run) |
| S09 | Missing picture file | `unit/images.test.ts` "names the project file, with the project wording, when a visual is missing (S09)" | sync, row 17 |
| S10 | Bad file name, nested file | `unit/addresses.test.ts` "slugFromPath (projects)" rejects table and "rejects a nested file" | sync, row 27 |
| S11 | A `.md` project file (two files with one slug can no longer happen) | `unit/content/file-format.test.ts` (`assertFileFormat`) | sync, "a .md project fails, naming the file and saying to rename it to .mdx" |
| R01 to R04 | Removed settings: `order`, `demo.embed`, a clip picture, `comparison` | `unit/content/collections/project-schema.test.ts` "R01" to "R04" | sync, "R01" run |
| R05, R06 | MDX element, import or export in the body | `unit/content/collections/project-story.test.ts` "R05", "R06" | build, "an MDX element in a draft" |
| N01 to N03 | `part` value, one picture per part, `invitation` text | `unit/content/collections/project-schema.test.ts` "N01" to "N03" | schema sync |
| P01 to P07 | The four parts, heading level, body images, text before the first part | `unit/content/collections/project-story.test.ts` "P01" to "P07" | build, "a malformed options table in a draft" run (same call) |
| T01 to T13 | The Options constraint list, table, bold option and "Why" line | `unit/content/collections/project-story.test.ts` "T01" to "T13" | build, "a malformed options table in a draft" |
| X01, X02 | The template is excluded; a renamed copy builds | `unit/project-template.test.ts`; `build/project-template.test.ts` "X01", "X02" | build |
| RP01 to RP03 | Retired status and `replacedBy` (`specs/015-project-retired-status/contracts/build-errors.md`): replacement on a non-retired project, `project` and `name` both or neither or `href` beside `project`, bad `href`, unknown key, empty `name`, null | `unit/content/collections/project-schema.test.ts` "RP01" to "RP03" | schema sync (row 03 run) |
| RP04, RP05 | `replacedBy.project` names no project file, or the project itself | `unit/content/collections/project-replaced-by.test.ts` "RP04", "RP05" | build, "RP04: a retired draft naming a missing project fails a production build" (RP05 shares the `checkReplacements` call) |

A page file under `/projects/...` fails through the page address check:
`unit/addresses.test.ts` "fails for a page file under the projects story route's prefix" and
"row 14: page addresses against the real route files (/projects/ prefix)", with the call site
proven by the page build run for row 14.

### Now and reading paths: `specs/040-home-now-start-here/contracts/build-errors.md`

| Rows (contract ids) | Rule | Primary assertion | Call-site run |
|---|---|---|---|
| N01, N04, N05, N09 | Now `updated` missing, a topic missing or blank, unknown key, topic over 200 characters or on more than one line | `unit/content/collections/now-schema.test.ts` "N01", "N04", "N05", "N09" | schema sync |
| N02, N03 | `updated` is not a real day; `updated` is after the build date (UTC) | `unit/content/dates.test.ts` (N02, N03) and `unit/content/collections/now-schema.test.ts` "N02", "N03" | build, `build/home-sections.test.ts` "N03" |
| N06, N08 | The body links to `/contact/`; it is one paragraph with no heading | `unit/content/collections/now-body.test.ts` "N06", "N08" | build, "N06" |
| N07 | Exactly one Now file, named `now.mdx` | `build/home-sections.test.ts` "N07" (two files, no file) and "a now.md fails, naming the file and saying to rename it to .mdx" | build, sync |
| R01, R02, R03, R08, R10 | Path settings, one-sentence description, 1 to 5 items, item shape, position 1 to 4 | `unit/content/collections/reading-path-schema.test.ts` "R01" to "R10" | schema sync |
| R04 to R07 | Missing target, duplicate item, more than four paths, shared position | `unit/content/collections/reading-paths.test.ts` "R04" to "R07" | build, "R04" |
| R09 | YAML that does not parse | `build/home-sections.test.ts` "R09" | build |

The section markup is asserted in `component/sections/Now.test.ts` and
`component/sections/StartHere.test.ts`, the home journey in `e2e/home.spec.ts`, and the
`home-now-start-here-*` shots in `e2e/visual.spec.ts`.

### File format: issue #200

A file with a body is `.mdx` and a file without one is `.yaml`. `assertFileFormat` in
`src/lib/content/file-format.ts` fails a file with the wrong extension, naming it and saying what to
rename it to. It is asserted in `unit/content/file-format.test.ts`, which also keeps the post
message unchanged. Each loader in `src/content.config.ts` matches the wrong extension only so that
the check can fail it, and a sync run per collection proves the loader calls the check:

| Collection | Run |
|---|---|
| pages | `build/page-validation.test.ts` "a .md page fails, naming the file and saying to rename it to .mdx" |
| landing | `build/page-validation.test.ts` "a .md landing file fails, naming the file and saying to rename it to .mdx" |
| projects | `build/project-validation.test.ts` "a .md project fails, naming the file and saying to rename it to .mdx" |
| now | `build/home-sections.test.ts` "a now.md fails, naming the file and saying to rename it to .mdx" |
| reading paths | `build/home-sections.test.ts` "a .yml reading path fails, naming the file and saying to rename it to .yaml" |
| career | `build/career-timeline.test.ts` "a .yml career step fails, naming the file and saying to rename it to .yaml" |
| assessments | `build/post-validation.test.ts` "a .yml assessment fails, naming the file and saying to rename it to .yaml" |

Posts keep their build-time `.md` check (P13).

### Writing series: `specs/013-writing-series/contracts/build-errors.md`

| Row | Rule | Primary assertion | Call-site run |
|---|---|---|---|
| P23 | Both series on one post | `unit/content/collections/post-schema.test.ts` "rejects both series, naming both ids and one series (P23)" | `build/post-validation.test.ts` sync "validates drafts too" (a draft with both series) |
| P24 | Free-form id near a controlled id | `unit/content/collections/post-schema.test.ts` "rejects the near-miss %s, naming %s (P24)" | schema sync |
| P25 | Post file named for a series | `unit/addresses.test.ts` "rejects the series slug %s, naming the address (P25)" | build, P13 |
| P26 | Free-form id breaking the id rules | `unit/content/collections/post-schema.test.ts` "rejects ids that break the id rules (P26)" | schema sync |
| P6 (changed) | Near-miss message names the intended id | `unit/content/collections/post-schema.test.ts` P6 case (see the post table) | schema sync |
| P21 (changed) | Removed topic id builds | `build/post-validation.test.ts` sync "P21 (changed)" | the same run |
| Must build: no series tag | Builds, no warning | `build/local-site.test.ts` "builds a post that is untagged, with a silent build" | the L1 build |
| Must build: only a free-form topic | Builds; the pill links to an existing topic page | `build/local-site.test.ts` "builds a post that is free-form only, with a silent build"; the topic page: `build/blog-listing.test.ts` "builds a plain banner and listing for a free-form id named by a visible post" | the L1 build |
| Must build: one series plus others | Builds | `build/local-site.test.ts` "builds a post that is series plus others, with a silent build" | the L1 build |

### Career timeline: `specs/041-career-timeline/contracts/build-errors.md`

| Rows | Rule | Primary assertion | Call-site run |
|---|---|---|---|
| T01 to T07, T12, T14 | Required text, `YYYY-MM` and `present`, end not before start, unknown key, empty lists, award shape and https `href`, duplicate post, text limits, `volunteer` true or false | `unit/content/collections/career-schema.test.ts` (row id in each title) | schema sync, `build/career-timeline.test.ts` "T01" |
| T08, T09 | The current role (latest start) has no `nextMove` and ends `present` | `unit/content/collections/career.test.ts` "T08", "T09" | build, `build/career-timeline.test.ts` "T09" |
| T10, T11 | A listed post exists and is not a draft | `unit/content/collections/career.test.ts` "T10", "T11" | the same build run as T09 |
| T13 | A step file that does not parse | none: Astro's YAML loader decides it | none |

The timeline markup is asserted in `component/sections/CareerTimeline.test.ts`, the filter logic
in `unit/content/career-filter.test.ts`, the journeys in `e2e/career-timeline.spec.ts`, the
filtered states in `e2e/career-timeline.a11y.spec.ts`, and the placement and launch rules in
`unit/content/career-launch.test.ts`.

## Build budget

The `build` Vitest project (`tests/build/**`) runs real Astro work, so it is capped. It runs at
most **two workers** (`maxWorkers` in `vitest.config.ts`), each running one build at a time, so
the project stays near 7 GB on a laptop and inside a CI runner's 16 GB. Without the cap Vitest
started a build on every core and once ran a 32 GB machine out of memory. Because Vitest refuses
two projects with different caps in one group, the `build` project runs after the `unit` project
in `pnpm test`. The target is **20 full builds or fewer**, and `sync` runs are listed separately
because a `sync` takes about a second where a build takes tens of seconds.

**Counting rule.** Count each `buildFixtureSite(` call that runs in `mode: "build"` (the
default), each real `astro build` in `indexing.test.ts`, and each call in `mode: "sync"`
separately. Expand `beforeAll` (one run per call, not per `it`), `describe.each` and
`it.each` (one run per row when the run is inside the callback), and helpers such as
`expectRejected(mode, ...)` (one run per call). Shared builds read many assertions from one
run. Adding a build means updating this table.

Counted on 2026-10-01 after phase 2:

| File | Builds | Syncs |
|---|---|---|
| `local-site.test.ts` | 5 (L1, L2, L3, code baseline, code with a broken colour) | 0 |
| `drafts.test.ts` | 2 (production, preview) | 0 |
| `blog-listing.test.ts` | 1 | 0 |
| `indexing.test.ts` | 2 (real `astro build`, main-branch and preview environments) | 0 |
| `page-validation.test.ts` | 5 | 3 |
| `post-validation.test.ts` | 3 | 4 |
| `project-validation.test.ts` | 2 | 3 |
| `fixture-site.test.ts` | 0 | 2 |
| **Total** | **20** | **12** |

Feature 041 (career timeline) adds `career-timeline.test.ts`: 1 build (T09, the About page) and
2 syncs (T01 and a site with no step files). The T10 and T11 rows reach the build through the same
call site and are proven at the unit layer.

Issue #200 (content file format) adds 7 syncs and no builds, one per row of the "File format"
table above. The table is not recounted here.

Before phase 2 the project ran 144 runs: 132 full builds and 12 syncs.

On a content-only change the project runs only `indexing.test.ts` (2), `local-site.test.ts`
(5) and `project-template.test.ts` (2): 9 builds and 0 syncs. `focus-pocus.test.ts` (0 and 0) moved to `tests/unit/content/` in
phase 4.

## Measured gate times

Measured on 2026-10-02, after phase 5 (#36), at commit 75e73fc.

| Gate | Before (2026-10-01) | Final | Target |
|---|---|---|---|
| CI `verify` on `main` | 31 min (run 36814114154) | 6 min 15 s (run 37090465334); range 6:15 to 7:59 across the `main` runs since #31 | 10 min or less, met |
| Local `pnpm run verify`, Mac | 8 to 10 min | 5 min 39 s (339 s) | 4 min or less, not met; revised to 6 min or less, met; the 4 min target moved to #37, now replaced by #40 |

Per-job time in run 37090465334, the push of the #36 merge to `main` (full tier, every job
succeeded):

| Job | Time |
|---|---|
| `changes` | 15 s |
| `static` | 93 s |
| `build-tests` | 338 s |
| `e2e` | 341 s |
| `verify` | 13 s |

`e2e` is the long pole in every `main` run (341 to 451 s). `build-tests` is next (245 to 393 s).
`e2e` is longer than `build-tests` in every run. The a11y and no-js matrices were left alone
under D8.

Local stages, one `pnpm run verify` on commit 75e73fc:

| Stage | Result | Time |
|---|---|---|
| Vitest (unit and build projects) | 180 files, 2570 passed, 1 skipped | 156.45 s |
| Worker tests | 12 files, 132 passed | 3.47 s |
| Playwright (all projects, including `budget`) | 1388 passed | 144 s (2.4 min) |
| Total | VERIFY_EXIT=0 | 339 s |

Locally, Vitest (mostly the `build` project) is slightly longer than Playwright, while in CI
`e2e` is the long pole.

Method:

- CI wall time is the earliest job `startedAt` to the `verify` job's `completedAt`, from
  `gh run view <id> --json jobs`, on a full-tier push to `main`; pick a full-tier run, because the tiers differ. Docs-tier timings exclude the wait for the first runner. PR runs add the preview site-check.
- Local time is `date +%s` around one `pnpm run verify` on the Mac, under the guard (`CLAUDE.md`, Local toolchain),
  with the agent-shell setup and nothing else running.
- Re-measure when a layer or job changes, and add a dated row rather than overwrite.

### Visual refocus, #40 phase 1 (2026-10-03)

| Measure | Before (run 37136029981, `main` push of #39) | After |
|---|---|---|
| `e2e` job | 473 s | 353 s (5 min 53 s), run 37140329856 (PR #41, first run) |
| `test:e2e:parallel` step | 335 s | 241 s (4 min 1 s), same run |
| Visual tests | 58 | 18 |
| E2E tests | 583 | 619 |

After figures are from this PR's CI run, which adds the preview site-check; the
`test:e2e:parallel` step is the comparable number.

### Visual refocus, #40 phase 2 (2026-10-03)

| Measure | Before (run 37141574364, `main` push of #41) | After |
|---|---|---|
| `e2e` job | 305 s | 447 s (7 min 27 s), run 37146856024 (`main` push of #43) |
| `test:e2e:parallel` step | 208 s | 318 s (5 min 18 s), same run |
| Visual tests | 18 | 50 |
| Visual PNGs | 36 | 100 |
| E2E tests | 619 | 625 |

Before and after are both `main` push runs, so they compare directly. The PR's own run
(37146278538) had 437 s for the job and 311 s for the step. Across the whole of #40, the `e2e` job
went from 473 s to 447 s and the run (first job start to `verify` end) from 500 s to 465 s.
Each figure is a single run.

### Playwright theme and layout tidy, #49 (2026-10-03)

| Measure | Before (run 37168636278, `main` push of #58) | After |
|---|---|---|
| `e2e` job | 449 s | 394 s (6 min 34 s), run 37169411244 (PR #59, first run) |
| `test:e2e:parallel` step | 320 s | 269 s (4 min 29 s), same run |
| E2E tests | 617 | 611 |
| Accessibility tests | 626 | 608 |
| All Playwright tests (`--list`, five local projects) | 1429 | 1405 |

The tidy moved the colour-theme helper into one file and folded the sideways-scroll checks into
the geometry test, which now runs at 320, 390 and 1280 px. The a11y 320 px reflow check went
with it. Counts are from `playwright test --list` on the branch after merging `main` at #58;
the visual (58), sections (55) and budget (73) projects are unchanged.
