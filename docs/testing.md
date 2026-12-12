# Testing: layers, placement and the gate

`pnpm run verify` is the gate for every PR and every push to `main`. CI runs the same scripts split across
parallel jobs and narrows them by the kind of change (see "CI jobs" and "Change tiers"). This page says what each
layer is for, how the one seeded server works, how CI runs the layers, where a new test goes and what the gate
costs. The pipeline skill's frame file, `.claude/skills/change/frame.md`, holds the gate rules; they are not repeated
here. There is no pixel comparison (Principle I); a test checks behaviour, accessibility or a standard, never exact
spacing, colour or class names.

## Layers

| Layer | Command | What only it can show | Files |
|---|---|---|---|
| secretlint, lint, typecheck | `pnpm run lint:secrets`, `pnpm run lint`, `pnpm run typecheck` | A committed secret, a lint error, type drift | Whole repository. Secretlint skips the old records under `specs/`, `.specify/chores/` and `.specify/bugs/` (decision 6 in `docs/complexity-review.md`), and `tests/unit/ci/secretlint.test.ts` proves it reports a planted secret on live paths and skips those three |
| Unit | `pnpm run test:unit`, Vitest `unit` project | Logic in isolation: this input gives this result. Includes the fixture seed (`tests/unit/content-model/fixture-seed.test.ts` runs EmDash's `validateSeed` on `seed/fixtures.json`), the generated types (`tests/unit/content-model/types.test.ts` compares `emdash-env.d.ts` byte for byte with EmDash's generator output for `seed/seed.json`), the HTML-validity and RSS 2.0 helpers, the CI scripts, the setup check and the docs-reading tests | `tests/unit/**`, 100 files |
| Component | `pnpm run test:unit`, same project | One Astro component or template rendered through the container API | `tests/component/**`, 61 files |
| Shell-script | `pnpm run test:scripts`, Vitest `scripts` project | What Don's shell scripts and the `content:pull` runner do when run, in a sandbox: the restore drill, the backup script, `scripts/run-guarded.sh`, the content-pull runner and the model-change routine (`tests/scripts/model-change.test.ts`: the seed round trip, which pins `seed/seed.json` as EmDash's export byte for byte, plus the `types`, `baseline` and `remove-field` commands, the last against a stub of the EmDash CLI). CI runs them only when a path they can read changed (see "Shell-script tests") | `tests/scripts/**`, 5 files, about a minute |
| Build | `pnpm run test:build`, Vitest `build` project | What only the output of a real `astro build` shows (below) | `tests/build/production-build.test.ts`, one file, one build |
| Worker | `pnpm run test:worker`, `vitest-pool-workers` | The API endpoints against the local Workers runtime, with a local D1 where one is used | `worker/test/`, 16 test files |
| E2E | Playwright `e2e` project (`pnpm run test:e2e` runs all four projects) | Journeys and pages in a real browser on the seeded server: navigation, theme, menus, contact submission, not-found, behaviour without JavaScript, layout geometry at 320, 390 and 1280 px, valid HTML of every scanned address and the RSS 2.0 rules of the served feed | 857 tests |
| Accessibility | Playwright `a11y` project (axe) | WCAG 2.2 AA and axe best practice on every sitemap address and every address outside it that the scan lists, both widths, both themes | 341 tests |
| Budget | Playwright `budget` project (`pnpm run test:e2e` runs it last) | LCP, CLS, long tasks and bytes under throttling, at one worker | 19 tests |
| Preview crawl | `node scripts/site-check/preview.ts` | Sitemap and links on the deployed preview of the PR; it also waits for the Workers Builds preview build and fails if it failed | Once per PR, in the `e2e` job |

`playwright.config.ts` declares four projects: `fixture-seed` (the setup project, 1 test), `a11y`, `budget` and `e2e`.
In all, `playwright test --list` reports 1218 tests in 39 files: `a11y` 341 (300 in `a11y.spec.ts`, 25 in
`self-assessment.a11y.spec.ts` and 16 in `career-timeline.a11y.spec.ts`; the `a11y` project takes every spec whose
name ends in `a11y.spec.ts`), `e2e` 857, `budget` 19 and `fixture-seed` 1. A listing of one project with
`--project` counts the `fixture-seed` test as well, so it reads one high, except `--project=budget`, which lists
every project it depends on (`fixture-seed`, `a11y` and `e2e` as well as its own tests). `e2e` takes every spec the other two do
not match, so a new spec runs without a config change. Every other project depends on `fixture-seed`, so any
project selected alone still has a seeded server. `pnpm run test:e2e` runs all four in one invocation. `budget`
also depends on `e2e` and `a11y`, so it starts only after every other test has finished, at one worker, on the same
server, with nothing running beside it. `pnpm run test:a11y` runs the `a11y` project alone.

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
  only the questions API needs them. The build copies six fixture-only pages from `tests/fixtures/server/` into the site (`header-probe.astro`,
  `empty-listing-probe.astro`, `preview-link.ts`, `media-record.ts`, `seo-panel.ts` and `now-times.ts`). `/built-in-blocks/` is a seeded page, not
  a copied file.
- **Not `astro preview`.** Under the adapter it sends every response uncompressed, where `wrangler dev` gzips
  text as Cloudflare does. The budget project's byte checks need the compressed size.
- **Readiness.** Playwright polls `/writing/`, because `/` is a not-found until the seed is applied. Local D1 and R2
  start empty on every run (`rm -rf .cache/fixture-state`).
- **Seed.** `seed/fixtures.json` (the content model plus fixture content) is copied into the fixture build as
  `.emdash/seed.json`, the first place EmDash looks for a project's seed. The production build bundles
  `seed/seed.json` instead and never applies fixtures. The `fixture-seed` project
  (`tests/e2e/fixture-seed.setup.ts`) posts to `/_emdash/api/setup` until `seedComplete` is true (two calls). The
  call sends the title and tagline from the seed's `settings`, because setup writes both from its body. A
  second setup call answers 409, which the project accepts only when `/built-in-blocks/` answers 200.
- **Seed images.** The seed holds no `$media` entries. Its pictures are PNGs under `tests/fixtures/seed/media/`,
  copied into the site's `public/fixture-media/`. One body block in `fixture-post-11` names a media record,
  `fixture-unsized-picture`, with no size. The seed format cannot make that record, so the setup project calls
  the fixture-only `POST /media-record/` route after seeding.
- **Now times.** The home page's Now date and order come from the entry's own publish and update times, which the
  seed cannot set. After seeding, the setup project calls the fixture-only `POST /now-times/` route, which gives
  the three Now entries fixed times (`now` 15 January 2026, `now-older` 1 June 2025, `now-draft` 1 March 2026).
  The fixture content also keeps two cases the removal of the old fields left to test: a page's share image
  from the SEO panel (`/fixture-rich-page/`, set through the fixture SEO panel route), and the retired
  project `retired-named`, whose `replaced_by` points at `fixture-project-04` (a long title, so the retired
  note's wrapping at 320 px stays tested).
- **What the server holds.** `seed/fixtures.json` holds every post, page, project, career step, reading path, Now
  entry and menu the tests need, and nothing real. The header menu holds Home, Work with me, Writing, Projects,
  About, Contact and a link to a draft page; the footer holds Privacy policy, Terms of use and Technology; the home-buttons menu holds the two home buttons.
  Its `settings` hold a fixture site title, tagline and GitHub and LinkedIn values that differ from the values in
  code, so a seeded spec can tell a CMS value from the fallback. The values the specs expect are the literals in
  `tests/helpers/fixture-settings.ts`. No default share image is seeded.
- **Widget areas.** `seed/fixtures.json` also holds the three widget areas (`footer-note`, `views-note`,
  `recent-writing-intro`) with text that differs from the code text. The values the specs expect are the literals in
  `FIXTURE_WIDGETS` in `tests/helpers/fixture-settings.ts`, and `tests/e2e/widgets-seeded.spec.ts` is the seeded spec.
  The wording of the term-built Recent writing sentence is covered at the component layer
  (`tests/component/sections/RecentWriting.test.ts`), because the seeded home page draws the fixture widget. That the
  home route reads the series terms is still covered end to end by the series markers test in
  `tests/e2e/blog-seeded.spec.ts`.
- **Changing the seed.** `seed/fixtures.json` is maintained by hand. Edit the JSON, then run
  `tests/unit/content-model/fixture-seed.test.ts`, which runs `validateSeed`, checks the content against the
  fields and checks that everything except content and terms equals `seed/seed.json`. The model parts of `seed/fixtures.json`
  follow the canonical seed, which is EmDash's export (its format, with tabs); keep them in that shape. Then run the seeded specs
  that name what you changed: `tests/e2e/*-seeded.spec.ts` and the component tests count its posts and pictures. The empty entries (see "Where a test goes") must stay empty:
  `fixture-seed.test.ts` pins them, so a field filled in or a reference repaired fails it.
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
- **Header contract, two layers.** `HEADER_RULES` in `src/lib/header-contract.ts` is what the middleware applies, and
  `public/_headers` is what Cloudflare's asset layer applies to static files. `header-contract.test.ts` writes the
  object out in `_headers` format and holds it equal to the file byte for byte, and `middleware.test.ts` checks
  that the middleware applies those rules to a server-rendered response. `tests/e2e/header-contract.spec.ts` is the second layer: only the running adapter build
  shows that the middleware runs on an on-demand response and that a file the asset layer answers
  (`public/og-default.png`) and the probe page end up with equal headers on the wire.
- **Unit runner.** `vitest.config.ts` drops Vite plugins named `cloudflare`, because the adapter's plugins make
  Node load the workerd builds of Sätteri and Shiki, which it cannot.

## CI jobs

`.github/workflows/ci.yml` runs the layers as parallel jobs. Each job installs its own dependencies, and `verify`
is the one check that branch protection requires.

| Job | Steps | When it runs |
|---|---|---|
| `changes` | `node scripts/ci/changed-paths.ts` | Always. Writes two outputs, `tier` and `script_tests`. |
| `static` | `pnpm run lint:secrets`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:unit`, `pnpm run test:scripts`, `pnpm run test:worker` | Always, but on a skip-safe change only secretlint runs, and on a docs change secretlint and `test:unit`. `test:scripts` runs when `script_tests` is not `false` (see "Shell-script tests"). |
| `build-tests` | `pnpm run build`, then `pnpm run test:build` | Full tier only. |
| `e2e` | Two runners (matrix `project: [e2e, budget]`), each `pnpm run test:e2e --project=<leg>`; on pull requests the `e2e` leg also runs `node scripts/site-check/preview.ts` | Full tier only. |
| `verify` | `node scripts/ci/verify-needs.ts` | Always, after the others finish. |

- The gate's `pnpm run build` runs in `build-tests`, off the `e2e` job's path. `e2e` does not build; its web server
  builds the fixture site itself.
- A new script, or a new Playwright or Vitest project, must be added to one of these jobs. The config tests (the
  per-layer script and project-coverage guards and the workflow tests) fail when a project runs in no job.
- Playwright runs on two runners at 4 workers each, and each runner builds, seeds and serves its own fixture site.
  The `e2e` leg runs `--project=e2e`, which pulls in `fixture-seed` and runs the 846 `e2e` tests. The `budget` leg
  runs `--project=budget`, which pulls in `fixture-seed` and `a11y` and then runs the 19 budget tests alone at one
  worker (`workers: 1` in its project), because they measure timing. The job sets `E2E_SPLIT=1`, which makes
  `playwright.config.ts` list `fixture-seed` and `a11y` as the only dependencies of `budget`; without it
  (every local run) `budget` also waits for `e2e`, so `pnpm run test:e2e` still runs all four projects with
  `budget` last. The split is by project, not `--shard`: a shard that picks a budget test still runs every
  project that test depends on. Each leg uploads its own failure artifact (`playwright-output-<leg>`).
- Chromium comes from Playwright's container image, not a cache or a run-time install. The `e2e` job runs in
  `mcr.microsoft.com/playwright:v<version>-noble`, pinned by tag and `sha256` digest, so no step installs a browser
  or OS packages (two earlier runs lost ten minutes to a slow `apt` mirror, not to the browser download). The tag
  must equal the `@playwright/test` version in `package.json`, and `tests/unit/ci/workflows.test.ts` fails when
  they differ or the digest is missing. When `@playwright/test` is bumped, change the tag and the digest together.
  The digest is the index digest from the registry:

  ```sh
  curl -sI -H "Accept: application/vnd.oci.image.index.v1+json" \
    -H "Accept: application/vnd.docker.distribution.manifest.list.v2+json" \
    https://mcr.microsoft.com/v2/playwright/manifests/v<version>-noble | grep -i docker-content-digest
  ```

  The job's container `options` is `--user 1001`, which runs the job as the runner's own user instead of root (the pinning test expects it). If
  Chromium ever crashes on shared memory in the container, add `--ipc=host` to those `options` and update the
  pinning test in `workflows.test.ts` to expect it.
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
| Docs | Every changed file is skip-safe, a `.md` file under `docs/` (lower-case `.md` only), or a non-code file under `.claude/skills/`, with at least one such file. | secretlint and the unit and component tests, not the shell-script tests (`static`) and `verify` | lint, type check, worker tests, `build-tests` and `e2e` |
| Full | Everything else, an empty diff, any failure to compute the diff, and any path under the old `src/content/` folder. | Every job | Nothing |

Runs on `main` are never cancelled: each push gets its own concurrency group (by commit SHA), while a newer pull
request run cancels the older one for the same ref. The rule fails closed: a path that is not positively
recognised runs the full gate, and an unset or unknown `tier` makes `verify` fail.

**Local tier.** Before opening a pull request, the pipelines run `node scripts/ci/changed-paths.ts --base
origin/main` after `git fetch origin`. It prints `tier=<tier>: <reason>` and writes no file. The pipelines then run
only that tier's checks: `pnpm run lint:secrets` for skip-safe, `pnpm run lint:secrets && pnpm run test:unit` for
docs, and `pnpm run verify` for full. On the full tier the reason ends by saying whether the shell-script tests run. The full local gate
(`verify`, through `vitest run`) and `verify:quick` always run the shell-script tests; only CI narrows them. CI
recomputes the tier and remains the gate.

The docs tier keeps `test:unit` because `tests/unit/site/docs-named-paths.test.ts` reads `docs/` to check that every
path and script a doc names exists, and other unit tests read the skill files. It stays that way: the unit step takes
about 12 seconds in CI, and that test is the only check on the docs (B3 in `docs/complexity-review.md`).

### Shell-script tests

The five files in `tests/scripts/` (Vitest project `scripts`, `pnpm run test:scripts`) run copies of the scripts under
`scripts/` in a sandbox and take about a minute, the longest being the restore drill. `changed-paths.ts` writes a
second output, `script_tests`, which is `true` or `false`, and the `static` job runs `test:scripts` unless it is
`false`. A pull request gets `false` only when every changed file is skip-safe, docs, or under a prefix none of
those tests can read: `src/`, `worker/`, `public/`, `migrations/`, `tests/unit/`, `tests/component/`,
`tests/build/`, `tests/e2e/`, `tests/fixtures/` or `tests/helpers/`. Every other path runs them: root config files,
`package.json`, `pnpm-lock.yaml`, `.nvmrc`, `vitest.config.ts`, `.github/`, `setup/`, `scripts/`, `tests/scripts/`,
`seed/` (the model-change tests read the seed files) and any path not recognised.

The rule fails closed. The tests also run on every full-tier push to `main`, whatever the paths, and whenever the event is
unknown, the diff could not be computed or is empty, or a path is malformed. The skip-safe and docs tiers never
run them, because a change in those tiers cannot touch anything they read. The setup-check tests (`drift.test.ts`
and the rest of `tests/unit/setup/`) stay in the always-run `unit` project: all of them together take well under a
second, and they hold `setup/github-ruleset.json` against the CI job names and validate `setup/config.json`, so
making them path-conditional would save nothing and widen what could slip through.

`pnpm run test:scripts -- --reporter=json` drops the extra flag. For a JSON report run
`pnpm exec vitest run --project scripts --reporter=json`.

Accepted risk: nothing notices if a future check outside the unit tests starts reading files under `docs/` or
`.claude/skills/`. Whoever adds such a check must move that directory out of the docs tier.

## Inner loop: `verify:quick`

`pnpm run verify:quick` is the check to run after a change while working. It runs `lint:secrets`, `lint`,
`typecheck`, `test:unit`, `test:scripts`, `test:worker` and `build`. It leaves out the `build` Vitest project and every Playwright
project. The implement and fix subagents of the pipelines run it after a change. It never replaces the gate: only
the full `pnpm run verify` counts before a PR for a code change.

## Where a test goes

Every behaviour gets **one primary layer**: the cheapest layer that can observe it.

- Unit is for a function or a file-system fact: what a script, helper or reader returns, and what a source file
  contains. Component tests are for one rendered component or template.
- A test that runs one of Don's shell scripts, or the `content:pull` runner, in a sandbox goes in `tests/scripts/`
  (the `scripts` project), not `tests/unit/`. A test of a script's plain functions stays a unit test.
- E2E is for journeys and for anything only a browser can show.
- Build tests are for what only the real build shows (see "What the build project shows"). A new build test row
  goes in `production-build.test.ts`, on its one build.
- A page, a menu, the sitemap, `robots.txt`, a redirect or the not-found page is proved on the seeded 4321 server,
  with a request that sends no cookies (a visitor's data path is not a mocked `locals.emdash`). The seeded specs
  are `pages-seeded.spec.ts`, `pages-preview-seeded.spec.ts`, `chrome-seeded.spec.ts` and `seo-seeded.spec.ts`;
  the per-menu and per-page reads are unit-tested in `tests/unit/cms/` and `tests/unit/site/`, and each template
  has a component test under `tests/component/templates/`.
- Accessibility tests cover templates, not stories.
- A rule that a page or template applies on request is proven once: a unit test of the plain function that decides
  it, a component test when the check lives in a component, and a seeded spec when only the running site can show
  it. A rule that a field can check on save is set in the content model (`docs/content-model.md`).
- **Built-in blocks are tested as a reader sees them.** The fixture seed holds one of each built-in block the site
  uses (a code block with a file name, a table, a captioned image), on the seeded `/built-in-blocks/` page. The
  accessibility and CSP checks run on that page, so an EmDash upgrade that changes the markup shows up in the gate. No
  component test stands in for EmDash's own block markup.
- Previews are `noindex` and never serve an unpublished entry to a visitor, and a template leaves out what it cannot
  use instead of failing. The seeded specs prove both.
- A second layer needs a reason, written in the test's comment.
- **The axe scan reads the sitemap.** `a11y.spec.ts` scans every address the fixture sitemap lists (60 of them), each
  once per width and theme pair, so a new page is scanned without a list edit. An address the sitemap does not list
  (a not-found, an error page, a signed preview, a query-string state) goes in `OUTSIDE_SITEMAP` in
  `tests/e2e/addresses.ts` (14 addresses now, six of them the entries the SEO panel keeps out of the sitemap; 296 scans in all with the sitemap ones). A guard test compares them to
  the sitemap by full address, query string included, because `/projects/?theme=tooling` shares its path with a
  sitemap address. Every scan records content security policy violations and asserts there are none, asserts no `h1`
  outside `main` and that the first heading is an `h1`, and runs axe with the WCAG A and AA tags plus
  `best-practice`, from the one list in `tests/e2e/axe.ts` that every axe call uses. A per-address exception goes in
  `EXPECTED` in `addresses.ts`, with its reason; no rule is turned off for the whole site. There is one: axe's
  `heading-order` on the element `#career-heading` at `/fixture-about-short/` and `/fixture-empty-about/`, because
  the About template draws Career as an `h3` whatever the body holds (issue #273). It is filtered per node, so the
  rest of those two scans still counts, and the fix for #273 removes both entries.
- **HTML validity.** `tests/e2e/html-validity.spec.ts` (in the `e2e` project) fetches the served HTML of each
  scanned address once, not once per width and theme, and checks it with `html-validate`'s `html-validate:standard`
  preset, with no rule turned off (`tests/helpers/html-validity.ts`; its unit test is
  `tests/unit/site/html-validity.test.ts`). It reads its addresses from `tests/e2e/addresses.ts`, so the list stays
  single. The second layer, beside the unit test of the helper, is that only the running site draws real entries.
- **The feed.** `rssProblems` (`tests/helpers/rss-feed.ts`) checks a feed against the RSS 2.0 rules. Its unit test
  is `tests/unit/site/rss-feed-check.test.ts`, and `R6 the served feed is a valid RSS 2.0 feed` in
  `posts-seeded.spec.ts` runs it on the served feed, because only the running site shows the real feed.
- **Empty entries.** A template leaves out what it cannot use. The seed holds one entry per collection with every
  optional field empty and every reference dangling, to hold the templates to that: the post and the project
  `fixture-empty`, the career step `00-empty-step`, and four pages, `fixture-empty-default`, `fixture-empty-home`,
  `fixture-empty-about` and `fixture-empty-contact`, one for each page template because each template reads
  different optional fields. A reference dangles by naming the collection's draft, which a visitor never sees (EmDash
  skips a reference to a missing entry when it applies the seed), and a picture by naming a media record that is not
  in the library. The reading-path one is `fixture-path-empty`, whose items all name entries that
  do not exist. There is no empty Now entry: every Now field is required and Now has no reference. The sitemap scan
  covers the addresses of the empty entries, and `tests/e2e/empty-entries-seeded.spec.ts` checks what each leaves
  out.
- **Shell behaviour is tested on three templates, not all.** The header, footer, skip link, menu, forced colours,
  reduced motion and no-JavaScript render are the same on every template, so they run on `SHELL_TEMPLATES` in
  `tests/e2e/templates.ts`: `home`, `writing-post` and `project-story`. Each draws a different page shell and puts
  something different beside the header (the most focus stops, the sticky questions sidebar, the reading-progress
  bar and view transitions). A shell check goes on that list, not on every template.

The constitution's Principle I makes this rule binding: every new or moved test in a plan's work items names its layer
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
- The seed holds 22 posts (21 published and the draft `fixture-draft`), 12 projects (11 published and the draft
  `draft`), the fixture pages (four of them empty) and menus, 6 career steps (5 published and a draft), 7 reading
  paths (6 published and a draft; one holds only missing items) and 3 Now entries (the current one, an older one
  and a draft). No real entry is in it.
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
- **Accessibility:** the post pages are scanned idle in the sitemap scan of `a11y.spec.ts`. The ready, limited and
  error states are scanned again in its "blog states the default views do not show" block, because their markup
  exists only after a press (the second layer's reason).

## Where each template is covered

Where a template or component is covered, by subject:

| Subject | Where its coverage lives |
|---|---|
| Header, footer and menu | `shell.spec.ts` and `no-js.spec.ts` on the three shell templates (home, writing-post, project-story); `menu.spec.ts` and `theme.spec.ts` on one page (the home page); `chrome-seeded.spec.ts` checks the menus on eight kinds of page; the geometry test (`geometry.spec.ts`); `a11y` contrast in both themes |
| Home, About, Contact and other pages | `pages-seeded.spec.ts`, `home-about-seeded.spec.ts`, `contact.spec.ts` (submits the form to the real contact API on 4321) |
| Writing listings | `posts-seeded.spec.ts`, `blog-seeded.spec.ts`, `blog-cards-seeded.spec.ts`, `blog-pagination.spec.ts` |
| A post | `blog-seeded.spec.ts`, `posts-seeded.spec.ts`, `blog-forced-colors.spec.ts`; axe and HTML validity in the sitemap scan |
| A series | `posts-seeded.spec.ts` |
| Projects and stories | `projects-seeded.spec.ts` (82 tests), `projects-preview-seeded.spec.ts`, `projects-filter-seeded.spec.ts`; axe and HTML validity in the sitemap scan |
| Standards on every address | The axe scan in `a11y.spec.ts` (WCAG, best practice, content security policy, the heading checks) and `html-validity.spec.ts`; the feed in `posts-seeded.spec.ts` |
| An entry with nothing filled in | `empty-entries-seeded.spec.ts` and the sitemap scan, on the empty entries of the seed |

Specs that need a colour theme before first paint share `tests/e2e/color-theme.ts`.

Fonts: the site self-hosts Inter through Astro's Fonts API from four subset files in `src/assets/fonts/`, and code
in JetBrains Mono from four files in `src/assets/fonts/jetbrains-mono/` (not preloaded, so a page without code
requests none). `font-files.test.ts`, `font-coverage.test.ts` (both families) and `astro-config.test.ts` check
the files, the charset coverage and the config. `fonts.spec.ts` proves the faces, at most four font requests and no
mono file on a page without code, and `headers.spec.ts` checks one HTML page and
one font file against the rules in `public/_headers`. `headers.test.ts` checks the invariants of those rules (one
immutable `/_astro/*` rule, no other `Cache-Control`, the sandboxed CSP on `/_astro/*.svg`). The total-transfer
budget is 150 KB. The sharing image is checked by `tests/unit/site/og-image.test.ts`: whenever
`scripts/og-image/render.ts` changes, re-run `node scripts/og-image/render.ts` and commit `public/og-default.png`.

## Measured gate time

Each figure is one run. Before is run 48218807764, the first full-tier push to `main` after the CI mechanics change
(B3, #262); after is run 48232442778, the first full-tier push to `main` after the standards checks (B4, #263). The
pull request's own run, 48231132286, took 333 s.

| Measure | Before | After |
|---|---|---|
| Playwright tests | 1175 in 37 files | 1183 in 39 files |
| CI full tier, whole run | 304 s | 337 s |
| CI `e2e` leg | 215 s | 192 s |
| CI `budget` leg | 287 s | 318 s |

`e2e` and `budget` are the two legs of one job, and the longer one sets the whole run. A change that does not
shorten the longer leg shortens `static` and `build-tests` only, which are off the critical path.

Method:

- CI wall time is the `changes` job's `started_at` to the `verify` job's `completed_at`, from
  `gh api repos/drcdev/dcc-web/actions/runs/<id>/jobs`, on a full-tier run. A pull request run also runs the preview
  crawl, which a push to `main` does not, so its step time is subtracted. The reference figure is the median of the
  last three green full-tier pushes to `main`.
- Local time is the `real` line of `/usr/bin/time -p bash scripts/run-guarded.sh 1800 pnpm run verify`
  (`CLAUDE.md`, Local toolchain), with nothing listening on port 4321 and no other heavy run. The run counts only
  with `RUN_EXIT=0` and no `RUN_KILLED=`.
- Re-measure when a layer or job changes, and replace the table rather than add to it.
