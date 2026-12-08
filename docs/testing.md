# Testing: layers, placement and the gate

`pnpm run verify` is the gate for every PR and every push to `main`. CI runs the same scripts split across
parallel jobs and narrows them by the kind of change (see "CI jobs" and "Change tiers"). This page says what each
layer is for, how the one seeded server works, how CI runs the layers, where a new test goes and what the gate
costs. The pipeline skills point to `.claude/skills/_shared/verify-gate.md` for the gate rules and to
`.claude/skills/_shared/visual-baselines.md` for refreshing baselines; neither is repeated here.

## Layers

| Layer | Command | What only it can show | Files |
|---|---|---|---|
| secretlint, lint, typecheck | `pnpm run lint:secrets`, `pnpm run lint`, `pnpm run typecheck` | A committed secret, a lint error, type drift | Whole repository |
| Unit | `pnpm run test:unit`, Vitest `unit` project | Logic in isolation: this input gives this result. Includes the fixture seed (`tests/unit/content-model/fixture-seed.test.ts` runs EmDash's `validateSeed` on `seed/fixtures.json`), the CI scripts, the setup check and the docs-reading tests | `tests/unit/**`, 128 files |
| Component | `pnpm run test:unit`, same project | One Astro component or template rendered through the container API | `tests/component/**`, 61 files |
| Build | `pnpm run test:build`, Vitest `build` project | What only the output of a real `astro build` shows (below) | `tests/build/production-build.test.ts`, one file, one build |
| Worker | `pnpm run test:worker`, `vitest-pool-workers` | The API endpoints against the local Workers runtime, with a local D1 where one is used | `worker/test/`, 16 test files |
| E2E | Playwright `e2e` project (`pnpm run test:e2e` runs all five projects) | Journeys and pages in a real browser on the seeded server: navigation, theme, menus, contact submission, not-found, behaviour without JavaScript, layout geometry at 320, 390 and 1280 px, the theme token each key component resolves to in both themes | 1082 tests |
| Accessibility | Playwright `a11y` project (axe) | WCAG 2.2 AA per template, both widths, both themes | 793 tests |
| Visual | Playwright `visual` project | Pixel baselines of the design system, per platform (see "Visual coverage") | 82 tests, 82 images per platform |
| Budget | `pnpm run test:budget`, Playwright `budget` project | LCP, CLS, long tasks and bytes under throttling, at one worker | 70 tests |
| Preview crawl | `node scripts/site-check/preview.ts` | Sitemap and links on the deployed preview of the PR; it also waits for the Workers Builds preview build and fails if it failed | Once per PR, in the `e2e` job |

`playwright.config.ts` declares five projects: `fixture-seed` (the setup project, 1 test), `a11y`, `budget`,
`visual` and `e2e`. In all, `playwright test --list` reports 2028 tests in 46 files. `e2e` takes every spec the other
three do not match, so a new spec runs without a config change. Every other project depends on `fixture-seed`, so any
project selected alone still has a seeded server. `pnpm run test:e2e` runs all five; `pnpm run test:e2e:parallel`
runs `e2e`, `a11y` and `visual`, and `pnpm run test:budget` runs `budget` alone.

### What the build project shows

The `build` project is one file with one production-mode build (`WORKERS_CI=1`, `WORKERS_CI_BRANCH=main`, the
repository's `wrangler.jsonc` written into a temporary copy of the site). It holds the checks that no unit,
Worker or seeded test can make, because they read the files an `astro build` writes:

- The Worker chunks each on-request route reaches contain no `node:fs` and no Sätteri module beyond the one `fs`
  import of EmDash's renderer, and no public page is a built file (`dist/client` holds no `.html`).
- Every route that EmDash, the adapter or Astro injects outside `/_emdash/` is classified in
  `src/config/injected-routes.ts`, and the fixture-only routes are absent from the production build.
- Every file under `dist/client/_astro/` is named by a client file or by the server code, and every name the
  server code uses exists. A production-only build step once deleted the EmDash admin's files; only this check
  sees that.
- The eight self-hosted font faces are emitted byte for byte from the sources, with no other font file.
- `dist/client/_redirects` holds exactly the old file's exact source lines, and `dist/client/_headers` equals
  `public/_headers`.
- The adapter's generated `wrangler.json` runs the Worker first for exactly `/api/*`, `/_emdash/*` and `/_image`,
  at the top level and in every environment, and has no `not_found_handling`.
- No built text names the bare domain.

The project runs at most two workers (`maxWorkers` in `vitest.config.ts`; `config-files.test.ts` holds the cap)
because one build peaks at about 3.5 GB and an uncapped run once ran a 32 GB machine out of memory. Vitest refuses
two projects with different caps in one group, so `build` runs after `unit`. A second build file would need a
reason, and a row for what only its build shows.

What a build test does not cover has a cheaper home. Source-only facts (no `frame-src` in `public/_headers`, the
removed route files) are unit tests. That a PR's preview build succeeds is the preview crawl's wait. The gate's
own `pnpm run build` covers the default-environment build.

## Servers and the build layout

The site builds with the Cloudflare adapter. `pnpm run build` writes the pages and assets to `dist/client` and the
Worker to `dist/server`. No public page is prerendered: every page is an EmDash entry drawn on request by one
catch-all route (`src/pages/[...slug].astro`), and the writing, project, assessment, not-found, error, sitemap,
robots and feed routes are drawn on request too. `tests/unit/site/prerender.test.ts` holds the route list. The
Worker answers every address that has no static file (`wrangler.jsonc` has no `not_found_handling`).

- **The one Playwright server (port 4321).** It is the fixture site, and the only web server `playwright.config.ts`
  starts. `scripts/build-fixture-site.ts` builds it with the same adapter, and
  `wrangler dev --config .cache/fixture-site/dist/server/wrangler.json` serves it, so its static files carry the
  `public/_headers` headers. The generated `wrangler.jsonc` of the fixture root declares production's Worker entry,
  `CONTENT_DB`, `MEDIA`, `IMAGES`, the contact API's `send_email` binding, `TURNSTILE_SECRET_KEY` as its one
  required secret, a fixed preview-signing variable and `nodejs_compat`. It declares no `DB` or `ai`, because
  only the questions API needs them. The build copies four fixture-only pages from `tests/fixtures/server/` into the site (`header-probe.astro`,
  `empty-listing-probe.astro`, `preview-link.ts` and `media-record.ts`). `/built-in-blocks/` is a seeded page, not
  a copied file.
- **Not `astro preview`.** Under the adapter it sends every response uncompressed, where `wrangler dev` gzips
  text as Cloudflare does. The budget project's byte checks need the compressed size.
- **Readiness.** Playwright polls `/writing/`, because `/` is a not-found until the seed is applied. Local D1 and R2
  start empty on every run (`rm -rf .cache/fixture-state`).
- **Seed.** `seed/fixtures.json` (the content model plus fixture content) is copied into the fixture build as
  `.emdash/seed.json`, the first place EmDash looks for a project's seed. The production build bundles
  `seed/seed.json` instead and never applies fixtures. The `fixture-seed` project
  (`tests/e2e/fixture-seed.setup.ts`) posts to `/_emdash/api/setup` until `seedComplete` is true (two calls). A
  second setup call answers 409, which the project accepts only when `/built-in-blocks/` answers 200.
- **Seed images.** The seed holds no `$media` entries. Its pictures are PNGs under `tests/fixtures/seed/media/`,
  copied into the site's `public/fixture-media/`. One body block in `fixture-post-11` names a media record,
  `fixture-unsized-picture`, with no size. The seed format cannot make that record, so the setup project calls
  the fixture-only `POST /media-record/` route after seeding.
- **What the server holds.** `seed/fixtures.json` holds every post, page, project, career step, reading path, Now
  entry and menu the tests need, and nothing real. The header menu holds Home, Work with me, Writing, Projects,
  About, Contact and a link to a draft page; the footer holds Privacy policy, Terms of use and Technology.
- **Changing the seed.** `seed/fixtures.json` is maintained by hand. Edit the JSON, then run
  `tests/unit/content-model/fixture-seed.test.ts`, which runs `validateSeed`, checks the content against the
  fields and checks that everything except content and terms equals `seed/seed.json`. Then run the seeded specs
  that name what you changed: `tests/e2e/*-seeded.spec.ts` and the component tests count its posts and pictures.
- **Empty listings.** Nothing on 4321 is empty, so the empty states are scanned on a fixture-only page,
  `/empty-listing-probe/`, which renders the real series and topic components with no posts.
  `tests/component/cms/empty-listings.test.ts` ties its markup to the real routes.
- **The questions API.** 4321 has no `DB` or `ai` binding, so the panel journeys stub `/api/questions` in the
  browser (`tests/e2e/questions-stub.ts`). The API itself is tested by the Worker project.
- **Resized images.** `/_image?...` is refused on 4321 because `localhost` is not an allowed image host, so seeded
  pages draw their stored pictures. The widths a card asks for are tested in
  `tests/component/post/PostCard.test.ts`.
- **Fixture site root.** `scripts/build-fixture-site.ts` and `tests/build/site-build.ts` put no `node_modules` link
  in the site root, and each site's Astro and Vite caches go in a folder beside it, because a build scans its root
  for class names and a link or cache inside it made a build read EmDash's sources (10 GB, 30 s).
- **Worker tests** run the API router directly through the pool's `main` (`./src/index.ts`, set in
  `worker/vitest.config.ts`), not the built entry (`src/worker.ts`, covered by
  `tests/unit/site/worker-entry.test.ts`).
- **Header contract, two layers.** `public/_headers` is the one source. `header-contract.test.ts` checks the parser
  and `middleware.test.ts` checks that the middleware applies the same rules to a server-rendered response and
  skips a prerendered one. `tests/e2e/header-contract.spec.ts` is the second layer: only the running adapter build
  shows that the middleware runs on an on-demand response and that a file the asset layer answers
  (`public/og-default.png`) and the probe page end up with equal headers on the wire.
- **Unit runner.** `vitest.config.ts` drops Vite plugins named `cloudflare`, because the adapter's plugins make
  Node load the workerd builds of Sätteri and Shiki, which it cannot.

## CI jobs

`.github/workflows/ci.yml` runs the layers as parallel jobs. Each job installs its own dependencies, and `verify`
is the one check that branch protection requires.

| Job | Steps | When it runs |
|---|---|---|
| `changes` | `node scripts/ci/changed-paths.ts` | Always. Writes one output, `tier`. |
| `static` | `pnpm run lint:secrets`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:unit`, `pnpm run test:worker` | Always, but on a skip-safe change only secretlint runs, and on a docs change secretlint and `test:unit`. |
| `build-tests` | `pnpm run build`, then `pnpm run test:build` | Full tier only. |
| `e2e` | `pnpm run test:e2e:parallel`, `pnpm run test:budget`, and on pull requests `node scripts/site-check/preview.ts` | Full tier only. |
| `verify` | `node scripts/ci/verify-needs.ts` | Always, after the others finish. |

- The gate's `pnpm run build` runs in `build-tests`, off the `e2e` job's path. `e2e` does not build; its web server
  builds the fixture site itself.
- A new script, or a new Playwright or Vitest project, must be added to one of these jobs. The config tests (the
  per-layer script and project-coverage guards and the workflow tests) fail when a project runs in no job.
- Playwright runs at 4 workers in CI. The budget project runs on its own, after the parallel projects, at one worker
  (`test:budget` passes `--workers=1`), because it measures timing.
- `verify` passes when every job succeeded, or when `build-tests` and `e2e` were skipped on a skip-safe or docs
  change. A failed, cancelled or unexpectedly skipped job fails it, and so does an unknown tier.

### Change tiers

`scripts/ci/changed-paths.ts` sorts each pull request and each push to `main` into one of three tiers. A pull
request is diffed against its first parent; a push is diffed from `github.event.before` to the pushed commit, which
covers every commit in a multi-commit push. A missing, malformed or all-zero `before`, a failed fetch or diff, or
an empty diff is full. Otherwise the first matching row wins.

| Tier | What counts | What runs | What is skipped |
|---|---|---|---|
| Skip-safe | Every changed file is `CLAUDE.md`, `VOICE.md`, any file under `.claude/` or `.specify/` that is not a code file (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx`, `.astro`) and not under `.claude/skills/`, or a `.md`, `.yml`, `.yaml`, `.json`, `.sh`, `.py` or `.ps1` file under `specs/`. | secretlint (`static`) and `verify` | `build-tests`, `e2e`, and the lint, type-check, unit and worker steps of `static` |
| Docs | Every changed file is skip-safe, a `.md` file under `docs/` (lower-case `.md` only), or a non-code file under `.claude/skills/`, with at least one such file. | secretlint and the unit and component tests (`static`) and `verify` | lint, type check, worker tests, `build-tests` and `e2e` |
| Full | Everything else, an empty diff, any failure to compute the diff, and any path under the old `src/content/` folder. | Every job | Nothing |

Runs on `main` are never cancelled: each push gets its own concurrency group (by commit SHA), while a newer pull
request run cancels the older one for the same ref. The rule fails closed: a path that is not positively
recognised runs the full gate, and an unset or unknown `tier` makes `verify` fail.

**Local tier.** Before opening a pull request, the pipelines run `node scripts/ci/changed-paths.ts --base
origin/main` after `git fetch origin`. It prints `tier=<tier>: <reason>` and writes no file. The pipelines then run
only that tier's checks: `pnpm run lint:secrets` for skip-safe, `pnpm run lint:secrets && pnpm run test:unit` for
docs, and `pnpm run verify` for full. CI recomputes the tier and remains the gate.

Accepted risk: nothing notices if a future check outside the unit tests starts reading files under `docs/` or
`.claude/skills/`. Whoever adds such a check must move that directory out of the docs tier.

## Inner loop: `verify:quick`

`pnpm run verify:quick` is the check to run after a change while working. It runs `lint:secrets`, `lint`,
`typecheck`, `test:unit`, `test:worker` and `build`. It leaves out the `build` Vitest project and every Playwright
project. The implement and fix subagents of the pipelines run it after a change. It never replaces the gate: only
the full `pnpm run verify` counts before a PR for a code change.

## Where a test goes

Every behaviour gets **one primary layer**: the cheapest layer that can observe it.

- Unit is for a function or a file-system fact: what a script, helper or reader returns, and what a source file
  contains. Component tests are for one rendered component or template.
- E2E is for journeys and for anything only a browser can show.
- Build tests are for what only the real build shows (see "What the build project shows"). A new build test row
  goes in `production-build.test.ts`, on its one build.
- A page, a menu, the sitemap, `robots.txt`, a redirect or the not-found page is proved on the seeded 4321 server,
  with a request that sends no cookies (a visitor's data path is not a mocked `locals.emdash`). The seeded specs
  are `pages-seeded.spec.ts`, `pages-preview-seeded.spec.ts`, `chrome-seeded.spec.ts` and `seo-seeded.spec.ts`;
  the per-menu and per-page reads are unit-tested in `tests/unit/cms/` and `tests/unit/site/`, and each template
  has a component test under `tests/component/templates/`.
- Accessibility and visual tests cover templates, not stories.
- A rule that a page or template applies on request is proven once: a unit test of the plain function that decides
  it, a component test when the check lives in a component, and a seeded spec when only the running site can show
  it. A rule that a field can check on save is set in the content model (`docs/content-model.md`).
- **Built-in blocks are tested as a reader sees them.** The fixture seed holds one of each built-in block the site
  uses (a code block with a file name, a table, a captioned image), on the seeded `/built-in-blocks/` page. The visual,
  accessibility and CSP checks run on that page, so an EmDash upgrade that changes the markup shows up in the gate. No
  component test stands in for EmDash's own block markup.
- Previews are `noindex` and never serve an unpublished entry to a visitor, and a template leaves out what it cannot
  use instead of failing. The seeded specs prove both.
- A second layer needs a reason, written in the test's comment.

The constitution's Development Workflow makes this rule binding: every test task in the pipelines names its layer
and gives the reason for any second layer.

### Invariants, not mirrors

A test checks behaviour or a rule that must hold (no `'unsafe-inline'`, read-only permissions, every spec in
exactly one project). It does not restate wording, page copy or a literal configuration value, because Don reviews
every pull request.

### Real content in tests

No content is held in files, so no test reads any. Every page, post, project story, career step, reading path and
Now entry that a test needs comes from `seed/fixtures.json`, which the one Playwright server loads, or from inline
data in a unit or component test (use neutral example data). The assessment definition is a data module in code
(`src/data/assessments/wayfinder.ts`), and the tests read it from there.

- A fixed literal is allowed for content the test owns: the fixture seed and inline strings. Expected values for
  the seed are written in the spec, never computed from the seed, and the specs expect fixed counts and an exact
  order.
- The seed holds 21 posts (20 published and the draft `fixture-draft`), 7 projects (6 published and the draft
  `draft`), the fixture pages and menus, 5 career steps (4 published and a draft), 7 reading paths (6 published and
  a draft; one holds only missing items) and 3 Now entries (the current one, an older one and a draft). No real
  entry is in it.
- The seeded specs for the home, About and assessment content are `home-about-seeded.spec.ts`,
  `career-timeline.spec.ts` and `self-assessment.spec.ts`. The readers are unit-tested in `tests/unit/assessment/`.

### Critical-thinking questions

The "Think while you read" panel and its API are covered once each, at the cheapest layer:

- **Worker tests** (`worker/test/questions*.test.ts`, run against a real local D1 and a fake `ai` binding) cover the
  endpoint, the cache, the site-wide token bucket, the output validation and the config module. No test reaches the
  real model.
- **Unit test** `tests/unit/questions/source.test.ts` covers building a post's question source.
- **Seeded e2e** `posts-seeded.spec.ts` and `posts-preview-seeded.spec.ts` check the `question-source.json` of a
  seeded post (published, draft, unknown and preview addresses).
- **Disclosure:** the closed-by-default toggle markup is tested by `tests/component/post/QuestionsPanel.test.ts`;
  its behaviour by `questions.spec.ts` (and `no-js.spec.ts` without JavaScript), with the a11y and forced-colours
  specs covering contrast and the trigger.
- **E2E** `questions.spec.ts` runs the panel journeys and layout with `/api/questions` stubbed.
- **Accessibility:** the post templates are scanned idle in `a11y.spec.ts`. The ready, limited and error states are
  scanned again in `blog-fixture.a11y.spec.ts`, because their markup exists only after a press (the second layer's
  reason).
- **Visual:** the panel appears only in the `post-template` shots of the fixture post.

## Visual coverage

The `visual` project snapshots the design system only, on the seeded fixture site, so a content edit cannot fail it.
There are 82 shots, counting each width and theme, with a baseline per platform in
`tests/e2e/visual.spec.ts-snapshots/` (82 `*-darwin.png` and 82 `*-linux.png`). The subjects are:

- The shell: header, footer and the open mobile menu, and the not-found page.
- Fixture templates and components, as element shots: `post-template`, `story-template`, `retired-story-header`,
  `listing-cards`, `lead-story`, `series-banner`, `series-intro`, four projects index rows (`project-row-minimal`,
  `-every-setting`, `-in-progress` and `-retired`), `contact-form`, `home-now-start-here`, `career-timeline`,
  `self-assessment-page` and `built-in-blocks` (a code block with a file name, a captioned image and a table,
  drawn by EmDash's renderers and the site's `BlockTable`, so an EmDash upgrade that changes their markup fails the
  gate; `built-in-blocks-post` is the same blocks in a post).

The project sets the footer year to 2026 before every shot (`tests/e2e/footer-year.ts`), so a new calendar year
cannot fail it; the real year is checked by `SiteFooter.test.ts` and `shell.spec.ts`. It waits for the self-hosted
fonts, including the code faces, before every shot. The Linux baselines come from the Playwright image (see
`.claude/skills/_shared/visual-baselines.md`), which keeps DejaVu as the system fallback, so a glyph outside the
Inter subset falls back to DejaVu there.

What covers a template where there is no whole-page shot:

| Subject | Where its coverage lives |
|---|---|
| Header, footer and menu on every page | The shell shots; the geometry test (`geometry.spec.ts`); `a11y` contrast in both themes |
| Home, About, Contact and other pages | `pages-seeded.spec.ts`, `home-about-seeded.spec.ts`, `contact.spec.ts` (submits the form to the real contact API on 4321); the home intro card's pixels are review-only |
| Writing listings | `posts-seeded.spec.ts`, `blog-seeded.spec.ts`, `blog-cards-seeded.spec.ts`, `blog-pagination.spec.ts`; pixels in `listing-cards` (on `/writing/topics/fixture-cards/`) and `lead-story` (on `/writing/`, whose lead is the fixture post `every-part`, dated 2099); card image widths in `PostCard.test.ts` |
| A post | `blog-seeded.spec.ts`, `posts-seeded.spec.ts`, `blog-forced-colors.spec.ts`; pixels in `post-template` on `/writing/every-part/` (related posts left out, because they are chosen from all posts) |
| A series | `posts-seeded.spec.ts`; pixels in `series-banner` on `/writing/drift/` |
| Projects and stories | `projects-seeded.spec.ts`, `projects-reflow.spec.ts`, `projects-motion.spec.ts`, `projects-forced-colors.spec.ts`, `projects-no-js.spec.ts`, `projects-preview-seeded.spec.ts`; pixels in the `project-row-*`, `story-template` and `retired-story-header` shots |

`tests/e2e/theme-tokens.spec.ts` adds the check that pixels cannot name. On three fixture pages
(`/fixture-rich-page/`, `/writing/every-part/`, `/projects/every-part/`) it reads the computed colour of the key
components (header, footer, pills, buttons, code block, table, quote, links and focus rings), compares each with
the theme's token in both themes, and flips the `dark` class without a reload to prove the class alone drives the
value. The CTA button is theme-invariant by design, so the test pins it equal in both themes. The focus-ring
probes check the ring is the site's own rule and keeps its token colour when the text colour is overridden. The
specs that need a colour theme before first paint share `tests/e2e/color-theme.ts`.

Fonts: the site self-hosts Inter through Astro's Fonts API from four subset files in `src/assets/fonts/`, and code
in JetBrains Mono from four files in `src/assets/fonts/jetbrains-mono/` (not preloaded, so a page without code
requests none). `font-files.test.ts`, `font-coverage.test.ts` (both families), `astro-config.test.ts` and
`design-tokens.test.ts` check the files, the charset coverage and the config. `fonts.spec.ts` proves the faces, at
most four font requests and no mono file on a page without code, and `headers.spec.ts` checks one HTML page and
one font file against the rules in `public/_headers`. `headers.test.ts` checks the invariants of those rules (one
immutable `/_astro/*` rule, no other `Cache-Control`, the sandboxed CSP on `/_astro/*.svg`). The total-transfer
budget is 150 KB. The sharing image is checked by `tests/unit/site/og-image.test.ts`: whenever
`scripts/og-image/render.ts` changes, re-run `node scripts/og-image/render.ts` and commit `public/og-default.png`.

## Measured gate time

Each figure is one run on the day shown. Before is the base commit of slice 12 (`4736f3b0`), taken on
2026-12-07; after is the final commit of the slice 12 branch.

| Gate | Before | After |
|---|---|---|
| Local `pnpm run verify`, Mac | 303.22 s | 268.44 s |
| Local `pnpm run test` (Vitest and Worker tests) | 93.07 s | 70.18 s |
| CI `verify`, full tier, wall time | 7:59 (run 47988143044); median of the last three full-tier pushes to `main` 10:06 | 7:46 (run 48000197387, pull request #253: 7:56 less the 0:10 preview crawl) |

The before runs were 208 Vitest files with 3335 tests, 17 Worker files with 247 tests and 2028 Playwright tests.
The after runs were 190 Vitest files with 2922 tests, and the same Worker and Playwright counts. The Worker layer has
16 test files (above) but reports 17, because its two Vitest projects run `worker/test/environments.test.ts` twice:
once in `production` and once in `preview`. CI per-job times in the before run: `changes` 0:08, `static` 2:18,
`build-tests` 1:21 and `e2e` 7:36 (of which the Playwright step 5:25, the budget project 0:54 and the gate's
`pnpm run build` 0:10). `e2e` is the long pole, so a change that does not shorten it shortens `static` and
`build-tests` only, which are off the critical path.

Method:

- CI wall time is the `changes` job's `started_at` to the `verify` job's `completed_at`, from
  `gh api repos/drcdev/dcc-web/actions/runs/<id>/jobs`, on a full-tier run. A pull request run also runs the preview
  crawl, which a push to `main` does not, so its step time is subtracted. The reference figure is the median of the
  last three green full-tier pushes to `main`.
- Local time is the `real` line of `/usr/bin/time -p bash scripts/run-guarded.sh 1800 pnpm run verify`
  (`CLAUDE.md`, Local toolchain), with nothing listening on port 4321 and no other heavy run. The run counts only
  with `RUN_EXIT=0` and no `RUN_KILLED=`.
- Re-measure when a layer or job changes, and replace the table rather than add to it.
