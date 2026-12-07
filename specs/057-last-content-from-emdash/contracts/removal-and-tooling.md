# Contract: what is removed, the build output, the test server and Don's tooling

## Repository after the merge (FR-023 to FR-025, FR-028, SC-007, SC-011)

| Row | Check (unit test over `git ls-files`, `tests/unit/site/file-content-removed.test.ts`) | Expected |
|---|---|---|
| RM1 | paths | no `src/content/`, `src/content.config.ts`, `tests/build/fixture-site.ts`, `tests/helpers/content.ts`, `tests/fixtures/{career,reading-paths,now,assessments}/`, `src/lib/prune-unreferenced-assets.ts`, `scripts/fixture-images.ts`, `scripts/e2e-wrangler-config.ts` |
| RM2 | text of tracked files outside `specs/`, `.specify/`, the roadmap's dated history, binaries and this test | none of `src/content/`, `content.config`, `getCollection(`, `getEntry(`, `render(` from `astro:content`, `@astrojs/mdx`, `@astrojs/markdown-satteri`, `@astrojs/sitemap`, `pruneDraftAssets`, `tests/build/fixture-site`, `tests/helpers/content`; allowed: `scripts/migrate-content/**`, `scripts/operations/migrate-*.sh`, `scripts/operations/lib/migrate-round.sh`, the path helper `src/lib/content/addresses.ts` they import, and their tests and fixtures (FR-025); the earlier slices' absence tests (`tests/unit/site/{no-post-files,file-based-pages-removed,file-based-projects-removed}.test.ts`), which name what they assert is gone (SC-007); and, added in Phase 12 for the same SC-007 reason, the files that must name a removed path or option to prove its absence or its tier: the CI tier tests `tests/unit/ci/{changed-paths,content-tier}.test.ts` (RM6 needs a former `src/content/` path to show it runs the full gate), the absence tests `tests/unit/site/{astro-config,fixture-site-content}.test.ts`, `pnpm-lock.yaml` (Astro's own dependency on `@astrojs/markdown-satteri`; RM3 holds that `package.json` does not name it), and for `astro:content` alone (the one live collection EmDash needs, not a collection read) `src/live.config.ts` and `tests/unit/site/no-content-reads.test.ts` |
| RM3 | `package.json` | no `@astrojs/mdx`, `@astrojs/markdown-satteri`, `satteri`, `@astrojs/sitemap`; `verify` unchanged in its steps |
| RM4 | `astro.config.mjs` (unit, `astro-config.test.ts`) | no `mdx()`, no `markdown` block, no `pruneDraftAssets`; `react()` and `emdash()` kept |
| RM5 | port | no tracked text file outside the exclusions names `4322` (SC-011) |
| RM6 | `scripts/ci/changed-paths.ts` | a path under `src/content/` is `full`; no path is `content-only` (FR-028) |
| RM7 | constitution | no "Transition to the CMS" heading; none of the four sentences FR-030 names |

## Production build output (FR-024a; build layer, `tests/build/production-build.test.ts`)

| Row | Build | Expected |
|---|---|---|
| PB1 | production (`WORKERS_CI=1`, branch `main`) and preview (other branch) | both build |
| PB2 | production | no fetchable unused asset: every file under `dist/client/_astro/` is named by a file under `dist/client/` or by the server code, and no server-code name of it is only a `createSvgComponent` declaration (an inlined SVG whose file no page requests, R9) |
| PB3 | production | every `"/_astro/<name>"` the server code names exists under `dist/client/_astro/` (nothing the server needs is missing), the font faces and the EmDash admin's entry scripts and styles named as regression cases (spec FR-024a) |
| PB6 | component (`tests/component/icons.test.ts`) | each of the six icon components renders the `<svg>` captured from the pre-change build, attributes and children identical after collapsing whitespace between tags, `aria-hidden="true"` kept (spec FR-024b) |
| PB4 | production | the eight font faces present (kept in `local-site.test.ts`) |
| PB5 | production | the on-request routes reach no `node:fs` and no Sätteri import (`on-demand-routes.test.ts`, kept) |

## Playwright (FR-027)

| Row | Check | Expected |
|---|---|---|
| PW1 | `playwright.config.ts` (unit, `config-files.test.ts`) | `webServer` is one entry: `pnpm run build:fixtures` then `wrangler dev … --port 4321`, ready on `http://localhost:4321/writing/`; `use.baseURL` `http://localhost:4321`; no project sets another `baseURL` |
| PW2 | `header-contract.spec.ts` | a static file and the probe page, both on 4321, carry the header contract |
| PW3 | `admin.spec.ts` | data routes refused, no admin page, MCP 404 and unserved `/_emdash/` addresses answer the not-found page, on the seeded server |

## Don's round script (FR-018 to FR-020; unit-tested with a stub CLI, `tests/unit/scripts/migrate-home-about-round.test.ts`)

| Row | Case | Expected |
|---|---|---|
| MR1 | no `EMDASH_PREVIEW_URL`, or a version address, or a production URL other than `https://www.doncoleman.ca` | refuses before anything runs |
| MR2 | normal run | prints the `main` commit read; preview round: typed `yes`, CLI with the three `--collection` flags and `--content-root`; one "Created …" line and the report lines for Don; pause; production round after its own `yes` |
| MR3 | `--production-only` without a preview record for the same commit | refuses |
| MR4 | `main` holds no `src/content/career` (after the merge) and no commit named | refuses, naming `<merge>^1` |
| MR5 | log | `.cache/operations/migrate-home-about-<UTC>.log` has every printed line with tokens, Access header values and the preview address removed |
| MR6 | CLI report | a reading-path item whose target is missing gives a `path-item` line; a career post missing gives a `relation` line; both printed for Don |

## Reference set (FR-022; `scripts/site-check`, public GETs only)

| Row | Step | Expected |
|---|---|---|
| RS1 | `capture --sitemap /sitemap.xml --redirects-config` against production before the merge | `reference/sitemap.xml` and `reference/answers-before.tsv`: every sitemap address, `/sitemap.xml`, `robots.txt`, every source in `src/config/redirects.ts`, the old sitemap addresses, the retired sample post's 404 |
| RS2 | `compare --reference specs/057-last-content-from-emdash/reference` after the deploy | every row the same status, `Location` and kind; result posted on the PR and recorded in the roadmap by a docs-only PR |
