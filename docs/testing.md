# Testing: layers, placement and where each rule is proven

`pnpm run verify` is the gate for every PR and every push to `main` (narrowed by the change tiers below). This page says what each
layer of the gate is for, where a new test goes, where every build-error row of the content
contracts is asserted today, and how many Astro builds the `build` Vitest project may run.
It came out of [issue #26](https://github.com/drcdev/dcc-web/issues/26) (phases 1 and 2); the
numbers are the budget that the build project is held to. CI runs the same scripts split
across parallel jobs (see "CI jobs"); phase 3 of #26 added that. Phase 4 added a content-only
tier, which slice 11 emptied because no content is left in files, and `pnpm run verify:quick` for the
inner loop (see "Change tiers" and "Inner loop: `verify:quick`"). Phase 6 recorded the final
gate times (see "Measured gate times").

## Layers

| Layer | Tool and command | What only it can show | Depth | Verdict |
|---|---|---|---|---|
| secretlint, lint, typecheck | `pnpm run lint:secrets`, `pnpm run lint`, `pnpm run typecheck` | Leaked secrets, lint errors, type drift | Whole repository | Keep. Cheap. |
| Unit | `pnpm run test:unit`, Vitest `unit` project, `tests/unit/**` | Logic in isolation: does this input produce this message. This includes the committed fixture seed (`tests/unit/content-model/fixture-seed.test.ts`, which runs EmDash's `validateSeed` on `seed/fixtures.json`) and the migration scripts (`tests/unit/migrate-content/`) | Rule by rule, milliseconds per case | Keep. This is where rule-by-rule depth belongs. |
| Component | `pnpm run test:unit`, Vitest `unit` project, `tests/component/**` | One Astro component rendered through the container API; `BaseLayout.test.ts` checks the font preload, the Fonts API output for both families and that no JetBrains Mono file is preloaded (features 018, 019) | One component per file | Keep. |
| Build | `pnpm run test:build`, Vitest `build` project, `tests/build/site-build.ts` | What only the real `astro build` can show: that a production-mode build and a preview build both build, that every file under `dist/client/_astro/` is named and every named file exists, and that the built site's routes and Worker bundle are right. Tens of seconds per run. | One build per test file, many assertions read from it | Thin to what only a build can show. |
| Worker integration | `pnpm run test:worker`, `vitest-pool-workers` | The API endpoints against the local Workers runtime, with local D1 where one is used | Per endpoint | Keep. |
| Real `astro build` | `tests/build/on-demand-routes.test.ts` and `local-site.test.ts`, which build the repository's own site, plus `pnpm run build`, which runs in the `e2e` job in CI and in the local `verify` script. | That the real site builds, that no public page is prerendered, that the page, sitemap and robots routes pull in nothing the Worker cannot run, and that every route EmDash, the adapter or Astro injects outside `/_emdash/` is classified in `src/config/injected-routes.ts` (an unclassified one fails the build test). The robots and sitemap answers per environment are held by the seeded specs and unit tests, not a build. | One real build | Keep. |
| E2E | Playwright `e2e` and sibling projects, `pnpm run test:e2e` locally and `pnpm run test:e2e:parallel` in CI. Every project depends on `fixture-seed`, a setup project that seeds the fixture server first | Journeys in a real browser: navigation, theme, menu, contact submission, not-found, behaviour without JavaScript, layout geometry per template at 320, 390 and 1280 px (no sideways scroll, no element wider than the viewport, header and footer clear of the main content), the theme token each key component resolves to in both themes (`theme-tokens.spec.ts`) | Journeys, plus the template matrix | Keep journeys; review matrices (#40). |
| Accessibility | Playwright `a11y` projects (axe), `pnpm run test:e2e` locally and `pnpm run test:e2e:parallel` in CI | WCAG 2.2 AA per template, both widths, both themes | Full template matrix | Keep (Principle X). |
| Visual | Playwright `visual` project, `pnpm run test:e2e` locally and `pnpm run test:e2e:parallel` in CI | Pixel baselines of the design system: the shell (header, footer, open mobile menu) and the not-found page, taken on the fixture site (the real menus are in EmDash, so no shot reads them), and on the fixture site the post and story templates, the listing cards, the lead story, a series banner, four projects index rows (shipped, experiment, draft and in progress) and the contact form, and the built-in blocks page (code block, captioned image and table drawn by EmDash's renderers). Never real content. Text renders in self-hosted Inter and code in self-hosted JetBrains Mono, so the project waits for the fonts, including the code faces, before every shot (`tests/e2e/fonts.spec.ts` proves faces and requests). | Per platform | Keep, blocking. A diff is a design-system change, reviewed on its pull request. Real-content shots removed in #40 phase 1; fixture template shots added in phase 2; see "Visual coverage". |
| Budget | Playwright `budget` project, `pnpm run test:budget` | LCP, CLS, long tasks and bytes under throttling | Per template, own invocation with one worker (`pnpm run test:budget`) | Keep. Slow by design. |
| Preview site-check | `scripts/site-check`, run against the preview deployment | Sitemap and links on the deployed preview | Once per PR; the crawl runs in the `e2e` job on pull requests | Keep. |

## Servers and the build layout (#217)

The site builds with the Cloudflare adapter. `pnpm run build` writes the pages and assets to
`dist/client` and the Worker to `dist/server`; the build harness's `dist` is the client folder.
No public page is prerendered. Every page is an EmDash entry drawn on request by one catch-all route (`src/pages/[...slug].astro`), and the writing, project, assessment, not-found, error, sitemap, robots and feed routes are drawn on request too; `tests/unit/site/prerender.test.ts` holds the list and `tests/build/on-demand-routes.test.ts` holds that `dist/client` has no `.html` page. The Worker answers every address that has no static file (`wrangler.jsonc` has no `not_found_handling`), and the not-found page is drawn on request and never cached.

- **The one Playwright server (port 4321).** It is the fixture site, and it is the only web server `playwright.config.ts` starts (slice 11, FR-027). `scripts/build-fixture-site.ts` builds it with the same adapter and
  `wrangler dev --config .cache/fixture-site/dist/server/wrangler.json` serves it, so its static
  pages now carry the `public/_headers` headers. That config is the one the fixture root's
  `wrangler.jsonc` produces (`FIXTURE_WRANGLER_CONFIG`), which declares production's Worker entry
  (`src/worker.ts`, with the whole `worker/src` tree copied), `CONTENT_DB`, `MEDIA`, `IMAGES`, the
  contact API's `send_email` binding, `TURNSTILE_SECRET_KEY` as its one required secret (so
  `--env-file` binds it), a fixed preview-signing variable and the `nodejs_compat` flag, and has no
  `assets` rules, so there is no `not_found_handling` and a request that matches no file reaches
  the Worker. It declares no `DB` or `ai`: nothing only the questions API needs. The build also copies two server-rendered pages from
  `tests/fixtures/server/` into the site, `header-probe.astro`, `empty-listing-probe.astro` and `built-in-blocks.astro`, which
  exist only there.
- **Fixture seed (#219).** The 4321 server is the one seeded Playwright server. `seed/fixtures.json`
  (the content model plus fixture content) is copied into the fixture build as `.emdash/seed.json`,
  the first place EmDash looks for a project's seed, so the setup call applies it there and the
  production build, which bundles `seed/seed.json`, never does. The fixture root has a generated
  `wrangler.jsonc` (the item above says what it declares). The Playwright
  project `fixture-seed` (`tests/e2e/fixture-seed.setup.ts`) posts to `/_emdash/api/setup` until
  `seedComplete` is true, which takes two calls and about a second on a server that is ready in
  about 15 s. A second setup call answers 409, and the setup project accepts that only when
  `/built-in-blocks/` answers 200. Every other project depends on it. There is no second server.
- **Seed images.** The seed holds no `$media` entries. Its pictures are 22 PNGs under
  `tests/fixtures/seed/media/`, which the builder copies into the site's `public/fixture-media/`,
  and the seed's image fields point at `/fixture-media/...`. One body block in `fixture-post-11` names a
  media record, `fixture-unsized-picture`, and has no size (issue #244). The seed format cannot make that
  record, so the setup project calls the fixture-only `POST /media-record/` route
  (`tests/fixtures/server/media-record.ts`) after seeding, which inserts it at 2400 x 1200.
- **Changing the seed.** `seed/fixtures.json` is maintained by hand. Its generator
  (`scripts/migrate-content/fixture-seed.ts`) was deleted in slice 8 with the post files it read, so
  nothing writes the seed and nothing pins it to any file. To change it, edit the JSON, then run
  `tests/unit/content-model/fixture-seed.test.ts`, which runs EmDash's `validateSeed`, checks the
  content against the fields (`validateSeed` does not) and checks that everything except the content
  and the terms equals `seed/seed.json`. Then run the seeded specs that name what you changed, because
  fixed expectations in `tests/e2e/*-seeded.spec.ts` and the component tests count its posts and
  pictures. It is not part of the gate beyond those tests.
- **Fixture pages and menus (slice 9).** `seed/fixtures.json` holds a published page for each address Don keeps
  (`/`, `/about/`, `/contact/`, `/work-with-me/`, `/privacy-policy/`, `/terms-of-use/`, `/technology/`), the nested
  `/privacy/fixture-app/`, a draft page, and pages made for one rule each (a home page with every intro field, a
  contact page with a note, one without, a page whose feature picture has no alt text, one naming a missing
  picture, a body that starts with a level-1 heading, `/fixture-rich-page/`, `built-in-blocks`). The header menu
  holds Home, Work with me, Writing, Projects, About, Contact and a link to the draft page, and the footer holds
  Privacy policy, Terms of use and Technology. The labels and addresses reproduce the shell the visual baselines
  were taken on, so no shell shot moves. `seed/seed.json` holds no page and no menu link.
- **What the server holds (slices 8, 9 and 11).** The one server holds the seed: every post, page, project and menu
  the tests need, and nothing else. Since slice 11 there is no second server with an empty content database, so the
  empty listings are scanned in a browser on a fixture-only page, `/empty-listing-probe/`
  (`tests/fixtures/server/empty-listing-probe.astro`; `?listing=series`, `?listing=topic`, and `&menu=empty` for an
  empty header menu), which renders the real series and topic components with no posts and adds no seed entry, count or
  shot; `blog-fixture.a11y.spec.ts` scans it, and `tests/component/cms/empty-listings.test.ts` ties its markup to the
  real routes (the landing and all-posts empty states draw the same component and are asserted there). The open mobile menu
  over each listing template is scanned by `a11y.spec.ts` (`writing-landing`, `writing-all`, `writing-topic` and both
  series templates) and by the targets of `blog-fixture.a11y.spec.ts`. A test that needs a static file answered by the
  asset layer reads one from `public/` (`header-contract.spec.ts` uses `/og-default.png`). Since slice 9 the 4321 server runs production's Worker entry, so `/api/*`
  reaches the API router: `contact.spec.ts` submits the seeded contact page's form to the real
  contact API there (spec 055, FR-024). The questions API has no `DB` or `ai` binding on 4321, so
  the panel journeys stub `/api/questions` in the browser, and the API itself is tested by the
  Worker project and `worker-entry.test.ts`.
  Resized image addresses (`/_image?...`) are refused on 4321 because `localhost` is not an allowed
  image host, so a seeded page draws its stored pictures at their stored size. The budget project
  therefore measures those stored pictures, and the widths a card asks for are covered by component
  tests (`tests/component/post/PostCard.test.ts`).
- **Fixture site root (#218).** `scripts/build-fixture-site.ts`, which builds the Playwright site, and
  `tests/build/site-build.ts`, which builds the sites the build tests use, put no `node_modules` link in
  the site root: packages resolve by walking up to the repository's own. Each site's Astro and Vite caches
  go in a folder beside the root, one per site, and the helper's `cleanup` removes it with the site. A
  build scans its root for class names, so a link or a cache inside it made a fixture build read EmDash's
  sources: about 10 GB and 30 s a build, with admin classes in the site's stylesheet. Now one build takes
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
  response, that `_headers` does not also reach it, and that a file the asset layer answers and a
  server-rendered page end up with equal headers on the wire. No public page is prerendered since
  slice 9, so the asset path is a real static file (`public/og-default.png`, answered on the
  one server, port 4321) and the server path is the probe page on the same server; the CSP of the server page is held against the contract.
- **Unit runner.** `vitest.config.ts` drops Vite plugins named `cloudflare`, because the adapter's
  plugins make Node load the workerd builds of Sätteri and Shiki, which it cannot.
- **Readiness poll.** Playwright polls `/writing/` on the server, because `/` is a not-found on 4321 until the seed is applied.

## CI jobs

`.github/workflows/ci.yml` runs the layers above as parallel jobs. Each job installs its own
dependencies, and the `verify` job is the one check that branch protection requires.

| Job | Scripts | When it runs |
|---|---|---|
| `changes` | `node scripts/ci/changed-paths.ts` | Always. Decides the tier: skip-safe, docs or full (no path is content-only since slice 11), and writes one output, `tier`. |
| `static` | `pnpm run lint:secrets`, then `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:unit`, `pnpm run test:worker` | Always. On a skip-safe change only secretlint runs; on a docs change secretlint and `pnpm run test:unit` run. |
| `build-tests` | `pnpm run test:build` | Unless the change is skip-safe or docs. |
| `e2e` | `pnpm run build`, `pnpm run test:e2e:parallel`, `pnpm run test:budget`, and on pull requests `node scripts/site-check/preview.ts` | Unless the change is skip-safe or docs. |
| `verify` | `node scripts/ci/verify-needs.ts` | Always, after the others finish. |

- A new script, or a new Playwright or Vitest project, must be added to one of these jobs. The
  config tests (the per-layer script and project-coverage guards and the workflow tests) fail
  when a project runs in no job.
- Playwright runs at 4 workers in CI (`playwright.config.ts`). The budget project runs on its
  own, after the parallel projects, at one worker (`test:budget` passes `--workers=1`),
  because it measures timing and would be skewed by sibling tests competing for the CPU.
- The `verify` job passes when every job succeeded, or when `build-tests` and `e2e` were
  skipped on a skip-safe or docs change. A failed, cancelled or unexpectedly skipped job fails it. Only the
  skip-safe and docs tiers skip jobs.

### Change tiers

`scripts/ci/changed-paths.ts` sorts each pull request and each push to `main` into a tier and writes one
output, `tier`. A pull request is diffed against its first parent; a push is diffed from the commit before the push (`github.event.before`) to the pushed commit, which covers every commit in a multi-commit push. The script fetches that one commit by id. A missing, malformed or all-zero `before`, a failed fetch or diff, or an empty diff is full. Otherwise the first matching row wins.

| Tier | What counts | What runs | What is skipped |
|---|---|---|---|
| Skip-safe | Every changed file is `CLAUDE.md`, `VOICE.md`, any file under `.claude/` or `.specify/` that is not a code file (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx`, `.astro`, which `eslint .` and the type check read) and not under `.claude/skills/`, or a `.md`, `.yml`, `.yaml`, `.json`, `.sh`, `.py` or `.ps1` file under `specs/`. The constitution, agent settings and Spec Kit files run the skip-safe tier. `tier=skip-safe`. | secretlint only (`static`) and `verify` | `build-tests` and `e2e`, and the lint, type-check, unit and worker test steps of `static` |
| Docs | Every changed file is skip-safe, a `.md` file under `docs/` (lower-case `.md` only; images, `.mdx` and other files under `docs/` are not documentation), or a non-code file under `.claude/skills/` (the pipeline skills and `_shared/`, which a unit test reads), with at least one such file. `tier=docs`. | secretlint and the unit and component tests (`static`) and `verify` | lint, type check and worker tests, `build-tests` and `e2e` |
| Content-only | None. The tier name stays in the workflow and in the script, but no path is recognised as content-only: the content files are gone, so a path that was one (a former content data file) is not recognised and runs the full gate. `tests/unit/ci/changed-paths.test.ts` and `content-tier.test.ts` prove it. | The whole gate | Nothing |
| Full | Everything else, an empty diff, and any failure to compute the diff. `tier=full`. | Every job and the whole `test:build` project | Nothing |

Runs on `main` are never cancelled: each push gets its own concurrency group (by commit SHA), while a newer pull request run still cancels the older one for the same ref. Accepted risk: runs on `main` can queue for a runner behind other runs.

The rule fails closed: a path that is not positively recognised runs the full gate, and an
unset `tier` runs every job and `verify` fails.

**Local tier.** Before opening a pull request, the pipelines run
`node scripts/ci/changed-paths.ts --base origin/main` after `git fetch origin`. It diffs the merge
base of that ref against `HEAD`, prints `tier=<tier>: <reason>` and writes no output file; a base
that is not a plain ref prints `tier=full`. The pipelines then run only that tier's checks
locally: `pnpm run lint:secrets` for skip-safe, `pnpm run lint:secrets && pnpm run test:unit` for
docs, and the full `pnpm run verify` for full. CI recomputes the tier and remains
the gate.

Accepted risk: nothing notices if a future check outside the unit tests starts reading files under
`docs/` or `.claude/skills/`. A docs change would skip that check. Whoever adds such a check must
move that directory out of the docs tier.

`test:build:content` stays as a script that runs two build tests, `on-demand-routes.test.ts` and
`production-build.test.ts`. `tests/unit/ci/content-tier.test.ts` checks that it names only build test files
that exist and that no build test reads content, and that a path under the old content folder runs the full
gate.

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
- A page, a menu, the sitemap, `robots.txt`, a redirect or the not-found page is proved on the seeded 4321
  server, with a request that sends no cookies (a visitor's data path is not a mocked `locals.emdash`).
  The pages, menus and chrome have these seeded specs: `pages-seeded.spec.ts` (a page at its address, each
  template, pictures, headings, the header contract, the contact form's privacy link),
  `pages-preview-seeded.spec.ts` (a draft opens only through the admin's signed link at `/pages/<id>/`, and
  answers not-found otherwise), `chrome-seeded.spec.ts` (menus, the sitemap, `robots.txt`, redirects, the
  not-found page and the no-index meta tag when `SITE_ENVIRONMENT` is unset; the header per environment is
  `tests/unit/site/middleware.test.ts`) and `seo-seeded.spec.ts` (metadata for every address in
  `/sitemap.xml`). The injected routes that must answer not-found are in `no-content-reads.spec.ts` and
  `middleware.test.ts`. The per-menu and
  per-page reads are unit-tested in `tests/unit/cms/pages.test.ts`, `navigation.test.ts`, `not-found.test.ts`
  and `tests/unit/site/sitemap.test.ts`, `redirects.test.ts` and `site-environment.test.ts`; each template has a
  component test under `tests/component/templates/`.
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

### Content in tests

No content is held in files, so no test reads any. Every page, post, project story, career step, reading
path and Now entry that a test needs comes from `seed/fixtures.json`, which the one Playwright server
(port 4321) loads, or from inline data in a unit or component test (use neutral example data). The
assessment definition is a data module in code (`src/data/assessments/wayfinder.ts`), and the tests read it
from there.

- A fixed literal is allowed for content the test owns: the fixture seed and inline strings. Expected
  values for the seed are written in the spec, never computed from the seed (`data-model.md` of the feature
  holds the lists).
- `seed/fixtures.json` holds 21 posts (20 published and the draft `fixture-draft`; among them `every-part`,
  `long-title`, `text-only`, `built-in-blocks`, the generated `fixture-post-01` to `-13`, one with both
  series, one with no picture alt text and one at the reserved address `all`), 7 projects (6 published and
  the draft `draft`), the fixture pages and menus listed under "Fixture pages and menus (slice 9)" above,
  5 career steps (4 published and a draft), 7 reading paths (6 published and a draft; one holds only
  missing items) and 3 Now entries (the current one, an older one and a draft). No real post, project,
  page, career step, path or Now entry is in it. Its specs expect fixed counts and an exact order.
- The seeded specs for these are `home-about-seeded.spec.ts` (the Now section, Start here, the About page's
  timeline and the cache tags and lifetime), `career-timeline.spec.ts` and `self-assessment.spec.ts`. The
  readers are unit-tested in `tests/unit/assessment/` (`now.test.ts`, `reading-paths.test.ts`,
  `career.test.ts`, `career-links.test.ts`, `request-posts.test.ts`).
- A fixture-site build copies no content file: there is none to copy.

### Critical-thinking questions (feature 022)

The "Think while you read" panel and its API are covered once each, at the cheapest layer:

- **Worker tests** (`worker/test/questions*.test.ts`, run by `test:worker` against a real local D1
  and a fake `ai` binding) cover the endpoint, the cache, the site-wide token bucket, the output
  validation and the config module. No test reaches the real model.
- **Unit test** `tests/unit/questions/source.test.ts` covers building a post's question source.
- **Seeded e2e** `tests/e2e/posts-seeded.spec.ts` and `posts-preview-seeded.spec.ts` check the
  `question-source.json` of a seeded post (published, draft, unknown and preview addresses). The
  source is drawn on request now, so no build test is needed, and the questions API reads it through
  the site in `worker/test/questions-source.test.ts`.
- **Disclosure** (feature 046): the closed-by-default toggle markup is tested by the component test
  `tests/component/post/QuestionsPanel.test.ts`; its behaviour by `questions.spec.ts` (and
  `no-js.spec.ts` without JavaScript), with the a11y and forced-colours specs covering contrast
  and the trigger.
- **E2E** `tests/e2e/questions.spec.ts` (project `sections`) runs the panel journeys and layout on
  the fixture site, with `/api/questions` stubbed by `tests/e2e/questions-stub.ts`; the fixture
  site's Worker has no `DB` or `ai` binding for the questions API.
- **Accessibility:** the post templates are scanned idle in `a11y.spec.ts`. The ready, limited
  and error states are scanned again in `blog-fixture.a11y.spec.ts`, because their markup exists
  only after a press (the second layer's written reason).
- **Visual:** the panel appears only in the `post-template` element shots of the fixture post.

A change to any of these files runs the full gate.

### Visual coverage

The `visual` project snapshots the design system only: the shell (header, footer and the open
mobile menu), the not-found page and fixture subjects on the fixture site. The real-content
shots were removed in #40 phase 1, so a content edit cannot fail it. The geometry smoke test in
`tests/e2e/geometry.spec.ts`, the shell snapshots, the `a11y`
contrast checks and the existing e2e and build content tests took over what each one guarded.
Phase 2 added element shots of the fixture post and story templates, the listing cards, the
lead story, the Drift series banner, two projects index rows and the contact form. Each is an
element on fixture content, so a content edit still cannot fail the project. #48 added the draft
and in-progress projects index rows, making four. The retired status (feature 015) added two
more fixture subjects, `project-row-retired` (the retired index row, making five) and
`retired-story-header` (the story header with the retired pill and note), on the fixture
project `retired`. Since slice 10 these are taken on the seeded 4321 server, from EmDash entries.
Feature 041 added four more fixture subjects, `career-timeline-{phone,desktop}-{light,dark}`: the
fixture About page timeline with Leadership chosen, so an open step with highlighted items and a
muted step are in frame.
Slice 6 (#219) added four more fixture subjects, `built-in-blocks-{phone,desktop}-{light,dark}`,
on `/built-in-blocks/`, a fixture-only page. It draws the seed's code block with a file name, a
captioned image and a table with EmDash's own renderers and the site's `BlockTable`, so the visual,
accessibility and CSP checks run on them and an EmDash upgrade that changes their markup fails the
gate. The project then had 70 subjects per platform; slice 9 removed the four `sections-*` subjects with the page they showed.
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

Sharing-image fonts (feature 020): project diagrams live in the media library with their own
embedded fonts, and the site has no script or test for them. The unit test
`tests/unit/site/og-image.test.ts` checks the sharing image script, not
the PNG: whenever `scripts/og-image/render.ts` changes, re-run `node scripts/og-image/render.ts`
and commit `public/og-default.png`.

| Removed subject (4 images per platform) | Where its coverage lives now |
|---|---|
| `home` | Header, footer and menu: the kept shell snapshots, taken on `/`. Layout breakage: the geometry test. Contrast in both themes: `a11y` (axe on every template, both widths and themes). Introduction card: `pages-seeded.spec.ts` (T11) on the fixture home page. Copy: review only (#97). Home intro card pixels: review-only by decision (#40 phase 2): it is site copy, not a template. |
| `about` | Shell snapshots; geometry test; `a11y`; Copy: review only (#97). |
| `contact` | Shell snapshots; geometry test; `a11y`; the form and its states: `contact.spec.ts`, which submits the seeded contact page's form to the real contact API on 4321. The contact form's pixels: the `contact-form` snapshot of the fixture page `/contact-form/` (#40 phase 2). |
| `writing-landing` | Shell snapshots; geometry test; `a11y`; listing behaviour: the `sections` project's `posts-seeded.spec.ts`, `blog-seeded.spec.ts`, `blog-cards-seeded.spec.ts` and `blog-pagination.spec.ts`. Listing card pixels: `listing-cards`, the three fixture cards on `/writing/topics/fixture-cards/`. Lead-story pixels: `lead-story` on the fixture `/writing/`, whose lead is the fixture post `every-part` (dated 2099 so it is the lead). Card image widths and quality: component tests in `PostCard.test.ts`, E2E in the `sections` project's `blog-cards-seeded.spec.ts` (the seeded server does not resize pictures, so the widths are the component tests'). |
| `writing-all` | As `writing-landing`, including the card snapshot. Pagination: `blog-pagination.spec.ts`. |
| `writing-topic` | As `writing-landing`, including the card snapshot. |
| `writing-post` | Shell snapshots; geometry test (includes the code block and table scroll containers); `a11y` (`blog.a11y.spec.ts`, `blog-fixture.a11y.spec.ts`); table region: `blog-seeded.spec.ts` and `posts-seeded.spec.ts` (the copy button was removed in slice 8); forced colours: `blog-forced-colors.spec.ts`. Post template pixels: `post-template`, the article of the fixture post `/writing/every-part/`. Related posts are left out because they are chosen from all posts; their cards are the `listing-cards` component. |
| `writing-series` | Shell snapshots; geometry test; `a11y`; series intro and links: `posts-seeded.spec.ts`. Series banner pixels: `series-banner` on the fixture `/writing/drift/` (banner element only). |
| `projects` | Shell snapshots; geometry test; `a11y`; the Projects page on the seeded server: `projects-seeded.spec.ts`. Projects index row pixels: `project-row-minimal`, `project-row-every-setting`, `project-row-in-progress` and `project-row-retired` (row elements only; the seeded index lists exactly the six published fixture projects). |
| `project-story` | Shell snapshots; geometry test (reduced motion, final state); `a11y`; story body, retired note, comparison region and invitation: `projects-seeded.spec.ts`; reflow at narrow widths: `projects-reflow.spec.ts`; motion: `projects-motion.spec.ts`; forced colours: `projects-forced-colors.spec.ts`; no-JS: `projects-no-js.spec.ts`; draft and preview links: `projects-preview-seeded.spec.ts`. Story template pixels: `story-template`, the article of the fixture story `/projects/every-part/`, with reduced motion. |

Every phase-1 gap now has a fixture snapshot, except the home intro card, which is review-only
by decision. Every phase-2 subject is an element shot, which keeps the shell out of it, and the post's
Related posts are left out. `blog-cards-seeded.spec.ts` pins the lead, so a
fixture change that moves it fails there with a named reason.

`tests/e2e/theme-tokens.spec.ts` adds the token check that pixels cannot name. On three fixture
pages (`/fixture-rich-page/`, `/writing/every-part/`, `/projects/every-part/`) it reads the computed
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

A validation rule that a page or a template applies on request is proven once, at the cheapest layer: a unit
test of the plain function that decides it, or a component test when the check lives in a component, and a
seeded spec when only the running site can show it. The build no longer runs any content check, because the
build holds no content, so there is no `sync` or `build` call-site run to add. A rule that a field can check
on save is set in the content model (`docs/content-model.md`).

## Contract-row mapping

Where each row of the remaining `build-errors.md` contracts is asserted. Paths are relative to
`tests/`. "Unit" is `tests/unit/content/`. A row with "build only" is proven by a build run and
by no cheaper layer, because only a build can show it.

### Pages (slice 9)

Pages and the two menus are EmDash entries, not files, so the page rules (rows 1 to 17 of
`specs/003-standalone-pages/contracts/build-errors.md` and V1 to V12 of
`specs/029-page-visible-draft/contracts/page-settings.md`), the page and landing schemas, the page and body
validators, the section components and their prop checks, and the file-format check for `.md` pages were
deleted with the page machinery. EmDash's field rules replace the required fields and the address rule, and
`docs/content-model.md` "Lost rules" says who covers each rule it cannot hold. A page that breaks one of
those rules no longer fails a build. The page copes, and a test proves it on the seeded 4321 server:

| Rule that was a build error | Where it is proven now |
|---|---|
| Required title and description, the address (`path`) rule and its reserved first words, one address per page, a page at a route's address | `tests/unit/content-model/seed.test.ts` (the stored rule in `seed/seed.json` and `fixtures.json`, `PAGE_RESERVED_SEGMENTS` equal to the list in `src/lib/content-model.ts`, and every first segment of a route under `src/pages` in that list) and `fixture-seed.test.ts` |
| Intro fields all or nothing (7), the home page always published (8) | Template: `tests/component/templates/HomePage.test.ts` and `pages-seeded.spec.ts` T11 (a card with whatever is filled in) |
| Alt text required (9, 33), a missing picture (34) | Drawn as decorative, or left out: `tests/unit/cms/pages.test.ts` and `pages-seeded.spec.ts` T5 and T6 on the fixture pages for each case |
| A level-1 heading in the body (32), headings that skip a level | Accepted: drawn as written (`pages-seeded.spec.ts` T1); heading advice is in `docs/content-model.md` |
| An unknown or missing template | `tests/unit/cms/pages.test.ts` (falls to `default`) |
| The menus of every kind of page, the order and labels, a link to a draft left out, an empty menu | `chrome-seeded.spec.ts` GM1 to GM3; `tests/unit/cms/navigation.test.ts` |
| A draft never public | `pages-preview-seeded.spec.ts` G4 and T7; `chrome-seeded.spec.ts` G9 (not in the sitemap) |
| The old redirects, the sitemap and `robots.txt` | `chrome-seeded.spec.ts` G9 to G13; `tests/unit/site/redirects.test.ts`, `sitemap.test.ts` |
| The pages migrated as drafts, the per-page counts, the two menus | `tests/unit/migrate-content/` and `tests/unit/scripts/migrate-pages-round.test.ts`, with a temporary copy of the page files as input |

An address that no page could hold (a dot, an upper-case letter, an empty segment) answers the not-found
page without a database read (`tests/unit/cms/pages.test.ts` and `chrome-seeded.spec.ts` G6); the 404 render
reads only the menus and the page list (`tests/unit/cms/not-found.test.ts`).

The model step Don runs is tested in `tests/unit/scripts/page-model.test.ts`.

### Posts (slice 8)

Posts are EmDash entries, not files, so the file rules P1 to P26, their schema, validators and build call
sites (`post-schema.test.ts`, `post-validation.test.ts`, the post cases of `addresses.test.ts` and
`body.test.ts`, `shiki-classes.test.ts`) were deleted with the post machinery. EmDash's field rules
replace the required fields, and `docs/content-model.md` "Lost rules" says who covers each rule it
cannot hold. A post that breaks a rule no longer fails a build. The page copes, and a test proves it on
the seeded server:

| Rule that was a build error | Where it is proven now |
|---|---|
| No topic, a topic twice, two series, a free-form topic (P5, P7, P23, P24 to P26) | `tests/e2e/posts-seeded.spec.ts` and `blog-cards-seeded.spec.ts` on seed posts for each case; `tests/unit/cms/topics.test.ts` and `posts.test.ts` for the topic mapping |
| Feature picture with no alt text (P8) | The seeded `fixture-no-alt` post: drawn as decorative, and axe passes (`blog-cards-seeded.spec.ts`, `blog.a11y.spec.ts`) |
| A post at a reserved address (P16, P25) | The seeded post at `all`: the listing wins and the post is left out of lists, the feed and the sitemap (`posts-seeded.spec.ts`) |
| Draft never public (FR-014) | `posts-preview-seeded.spec.ts` |

Syntax highlighting is gone with Shiki, so no test asserts a colour class; `local-site.test.ts` asserts
that a build emits none.

### Projects (slice 10)

Projects are EmDash entries, not files, so the file rules (the schema, the story validators, the
`_template` file and the file-format check for `.md` projects) were deleted with the project machinery.
EmDash's field rules replace the required fields and the problem line's rule, and `docs/content-model.md`
"Lost rules" says who covers each rule it cannot hold. A project that breaks one of those rules no longer
fails a build. The page copes, and a test proves it on the seeded 4321 server (`sections` project):

| Rule that was a build error | Where it is proven now |
|---|---|
| Required fields, status, problem line (one sentence, at most 140 characters), https links | The stored rules in `seed/seed.json`: `tests/unit/content-model/seed.test.ts`; the label that states the problem rule: `description.test.ts` in the same folder |
| Themes, demo against stand-in, replacement only when retired, picked project against name (11, 13 to 17) | `tests/unit/cms/projects.test.ts` for the mapping; `tests/component/project/StoryHeader.test.ts` and `tests/e2e/projects-seeded.spec.ts` for the pages, on fixture projects `every-setting`, `retired`, `retired-named` and `retired-to-draft` |
| A picture with no alt text (19, 33) | Drawn as decorative: `projects-seeded.spec.ts`; the `a11y` project's story pages |
| Story shape (20), heading levels (32) | Accepted: nothing checks it. The `project-story` section is in `seed/seed.json`, covered by `tests/unit/content-model/` |
| Draft never public | `projects-preview-seeded.spec.ts` |
| The six stories migrated as drafts, photos placed, diagrams reported | `tests/unit/migrate-content/` and `tests/unit/scripts/migrate-projects-round.test.ts`, with a temporary copy of project files as input |

A page file under `/projects/...` still fails through the page address check:
`unit/content/addresses.test.ts` "fails for a page file under the projects story route's prefix" and
"row 14: page addresses against the real route files (/projects/ prefix)", with the call site
proven by the page build run for row 14.

The model step Don runs is tested in `tests/unit/scripts/project-model.test.ts`.

### Now, reading paths and career steps (slice 11)

These are EmDash entries, so the file rules (the schemas, the file-format check, the cross-file checks and
their build runs) were deleted with the file machinery. `docs/content-model.md` ("Lost rules", rules 21 to
31) says what covers each rule that the model cannot hold on save. The templates cope: a missing or
unresolved reference is left out and the rest of the page is drawn.

| What | Where it is proven |
|---|---|
| The Now section: the newest published entry, the open-to line, the "Updated" line, no section with no entry, no draft or older entry shown | `tests/unit/assessment/now.test.ts`, `tests/component/sections/Now.test.ts`, `tests/e2e/home-about-seeded.spec.ts` |
| Start here: at most four paths in position order, items that cannot be resolved left out, no draft path or item | `tests/unit/assessment/reading-paths.test.ts`, `tests/component/sections/StartHere.test.ts`, `tests/e2e/home-about-seeded.spec.ts` |
| The career timeline: newest first, the current role without a next move, related posts in order, an `http://` link shown without the link, the categories filter | `tests/unit/assessment/career.test.ts` and `career-links.test.ts`, `tests/unit/content/career-view.test.ts` and `career-filter.test.ts`, `tests/component/sections/CareerTimeline.test.ts`, `tests/e2e/career-timeline.spec.ts`, `career-timeline.a11y.spec.ts` |
| Cache tags and lifetime, and the failure answer when a read fails | `tests/e2e/home-about-seeded.spec.ts` and `tests/component/cms/home-page-failure.test.ts` |
| The self-assessment definition (title, scale, five shifts, fifteen statements) and a result link made before slice 11 | `tests/component/assessment/`, `tests/e2e/self-assessment.spec.ts` |
| The migration of these entries | `tests/unit/migrate-content/` and `tests/unit/scripts/migrate-home-about-round.test.ts` |

The home journey is `e2e/home.spec.ts`, and the `home-now-start-here-*` and `career-timeline-*` shots are in
`e2e/visual.spec.ts`.

## Build budget

The `build` Vitest project (`tests/build/**`) runs real Astro work, so it is capped. It runs at
most **two workers** (`maxWorkers` in `vitest.config.ts`), each running one build at a time, so
the project stays near 7 GB on a laptop and inside a CI runner's 16 GB. Without the cap Vitest
started a build on every core and once ran a 32 GB machine out of memory. Because Vitest refuses
two projects with different caps in one group, the `build` project runs after the `unit` project
in `pnpm test`.

The project holds three files after slice 11, all on `tests/build/site-build.ts`, which builds the
repository's own site entries (no content option) in a temporary folder:

| File | What it builds |
|---|---|
| `local-site.test.ts` | One shared build: the frame rule in `public/_headers`, no built page carrying the career filter script, and the self-hosted fonts in the output |
| `on-demand-routes.test.ts` | The real site: no prerendered page, and the on-request routes reach no `node:fs` outside the allowed renderer file and no Sätteri import |
| `production-build.test.ts` | A production-mode build and a preview build; every `_astro` file named and every named file present |

Adding a build means adding a row here. The earlier budget (a count of builds and syncs per file, 144 runs
before #26) went with the harness that ran them.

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
