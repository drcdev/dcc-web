# Contract: public routes, caching and visibility

Row ids (`R1` …) go in test titles so a search finds the test (`docs/testing.md`, "Where a test goes").
"Seeded server" is the 4322 fixture build with `seed/fixtures.json` applied.

## Routes

| Id | Address | Rendering | Reads | Answers |
|---|---|---|---|---|
| R1 | `/writing/<slug>/` | on request | one published post; all published posts for related | 200 post page; 404 for a draft, an unknown slug or a code-route name, the same not-found page for each |
| R2 | `/writing/` | on request | published posts | 200 landing: lead story, featured, latest, series lead (as today) |
| R3 | `/writing/all/`, `/writing/all/<n>/` | on request | published posts | 200, 12 a page, newest first; page 1 has no number; `n` past the last page or `n` = 1 → 404 (as today) |
| R4 | `/writing/drift/[<n>/]`, `/writing/convergence/[<n>/]` | on request | published posts in that series category | as R3 |
| R5 | `/writing/topics/<topic>/[<n>/]` | on request | published posts in that category | as R3; `<topic>` is a `src/config/topics.ts` id or a category in use on a published post, else 404; a known topic with no posts answers as today |
| R6 | `/writing/rss.xml` | on request | published posts | 200 RSS 2.0, same title, items: title, link, date, summary; no draft |
| R7 | `/writing/<slug>/question-source.json` | on request | one published post | 200 JSON `QuestionSource`; 404 for draft or unknown; ignores `_preview` |
| R8 | `/` | on request | home page file; published posts (Recent writing, Start here) | 200; a missing or unpublished post is left out; a renamed post followed (at most 3 hops) |
| R9 | `/about/` | on request | About page file; career files; published posts for the step's links | 200; links show current titles; rename followed; missing left out |
| R10 | `/sitemap-writing.xml` | on request | published posts and topics | 200 sitemap: `/`, `/about/`, R2 to R5 addresses with every page number, every published post (not reserved slugs); addresses only, no `lastmod`; no draft; 503 `no-store` if the post read fails |
| R11 | `/sitemap-index.xml` | prerendered | — | names `sitemap-0.xml` and `sitemap-writing.xml` |
| R12 | `/interactive/wayfinder/` | prerendered | assessment file | 200; in `sitemap-0.xml`; no menu entry |
| R13 | `/writing/<old-slug>/` after a rename | EmDash middleware | `_emdash_redirects` | 301 to `/writing/<new-slug>/` |
| R14 | `/writing/topics/drift[/*]`, `/writing/topics/convergence[/*]` | asset layer `_redirects` | — | as today |
| R15 | `/_image?…` | on request (Astro image endpoint, `IMAGES` binding) | media from R2 | resized image |

Every address in the last static sitemap and every line of `public/_redirects` answers as before
(FR-025, FR-025a). The reference set also holds the retired sample post's address, which answers 404 before
and after because it was never on production.

## Worker routing (`wrangler.jsonc`)

| Id | Rule |
|---|---|
| W1 | `assets.run_worker_first` holds `/api/*`, `/_emdash/*`, `/_image`, `/`, `/about`, `/about/`, `/writing`, `/writing/*`, `/sitemap-writing.xml`, and the negations `!/writing/topics/drift`, `!/writing/topics/drift/*`, `!/writing/topics/convergence`, `!/writing/topics/convergence/*` |
| W2 | `not_found_handling` stays `404-page` |
| W3 | `images: { binding: "IMAGES" }` at the top level and under `previews` |
| W4 | the legacy `env.preview` block is not given the new bindings (slice 3 removes it; `config-files.test.ts` rules apply) |
| W5 | the seeded server's own config (`FIXTURE_WRANGLER_CONFIG` in `scripts/build-fixture-site.ts`) gains the `IMAGES` binding; it has no `assets` rules, so every request reaches its Worker and W1 is checked by the config test and the production comparison, not on 4322 |

## Caching

| Id | Rule |
|---|---|
| C1 | `astro.config.mjs` sets `cache.provider` to `cacheCloudflare()` and `routeRules` for R1 to R10 from `src/config/cache.ts` (`maxAge: 300`, `swr: 60`); no rule on a catch-all and none under `/_emdash/` |
| C2 | R1 to R10 responses to a visitor carry `Cloudflare-CDN-Cache-Control` with `max-age=300` and `stale-while-revalidate=60`, and a `Cache-Tag` that includes `posts` |
| C3 | R1 and R7 responses also carry the entry's id tag |
| C4 | no cached public response carries `Set-Cookie` |
| C5 | a response to a request with `_preview` carries `Cache-Control: private, no-store, no-transform` and no shared-cache directive |
| C9 | a visitor response from R1 to R10 has no `Vary` on a cookie or request header; its cache key is the full address, query string included (spec FR-002a). Locally only the headers are checked; that a preview or editor request cannot fill or read a visitor's copy is checked on production (tasks T122) |
| C6 | `/api/*` responses carry `Cloudflare-CDN-Cache-Control: no-store` (the API router does not pass through Astro, so the adapter's default does not reach it) |
| C7 | the site writes no purge code; EmDash's purge of `posts` and the entry id covers every row above |
| C8 | a 404 or 5xx response from R1 to R10 carries `Cloudflare-CDN-Cache-Control: no-store` (spec FR-002a); the 5xx is the site's own error page (`src/pages/500.astro`) |

## Visibility (FR-014, FR-015, FR-016)

| Id | Rule |
|---|---|
| V1 | a draft appears in no R1 to R10 response to a visitor, including related posts, home lists, the career step, the feed, the sitemap and R7 |
| V2 | a valid signed preview link on R1 draws the draft with the post template, a `noindex` robots meta tag, the draft notice, no questions panel and no question hash |
| V3 | an expired or altered `_preview` token on R1 answers 404 for a draft, the same page and status as an unknown slug |
| V5 | a preview response carries no questions-panel script, makes no request to `/api/questions`, and has a canonical link to the post's public address (no `_preview`) |
| V4 | a branch preview build is `noindex` on every page, as today (build-time `WORKERS_CI_BRANCH`) |

## Headers and policy (FR-008)

| Id | Rule |
|---|---|
| H1 | every on-demand public response carries the `public/_headers` contract (existing `header-middleware.ts`) |
| H2 | every on-demand public page carries the hash-based CSP with no `'unsafe-inline'`, and loads with zero CSP violations |
