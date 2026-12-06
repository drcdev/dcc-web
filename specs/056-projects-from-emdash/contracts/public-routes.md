# Contract: project routes, caching and visibility

Row ids (`PR1` …) go in test titles so a search finds the test (`docs/testing.md`, "Where a test goes").
Slice 8's rows (`specs/054-posts-from-emdash/contracts/public-routes.md`, R, W, C, V, H) still hold; this
file lists only what this slice adds or changes. "Seeded server" is the 4322 fixture build with
`seed/fixtures.json` applied. Every row about a visitor is tested with a request that sends **no cookies**
(research R2).

## Routes

| Id | Address | Rendering | Reads | Answers |
|---|---|---|---|---|
| PR1 | `/projects/<slug>/` | on request | one published project with its `replaced_by` reference page; all published projects (navigation) | 200 story page; 404 for a draft, an unknown slug or an altered or expired preview link, the same not-found page for each |
| PR2 | `/projects/` | on request | the `projects` landing file; all published projects | 200 index, newest first, filter only above `PROJECT_FILTER_THRESHOLD`; the empty state when none |
| PR3 | `/` | on request (since slice 8) | as slice 8 R8, plus published projects for Start here project items | a missing or unpublished project left out; a renamed project followed (at most 3 hops) with its current title and reading time |
| PR4 | `/sitemap-writing.xml` | on request (since slice 8) | as slice 8 R10, plus published projects | also lists `/projects/` and every published project; no draft; uncached 5xx if either read fails |
| PR5 | `/sitemap-index.xml` | prerendered | — | unchanged: names `sitemap-0.xml` and `sitemap-writing.xml`; `sitemap-0.xml` no longer lists project addresses |
| PR6 | `/projects/<old-slug>/` after a rename | EmDash middleware | `_emdash_redirects` | 301 to `/projects/<new-slug>/` |
| PR7 | `/projects/tempo/privacy`, `/projects/tempo/privacy/` | asset layer `_redirects` | — | 301 to `/privacy/tempo/`, as today |

Every project address and `/projects/` in the last sitemap built from files, every line of
`public/_redirects`, the sitemap index, `robots.txt` and the home page answer as before (FR-025).

## Worker routing (`wrangler.jsonc`)

| Id | Rule |
|---|---|
| PW1 | `assets.run_worker_first` gains `/projects`, `/projects/`, `/projects/*`, `!/projects/tempo/privacy`, `!/projects/tempo/privacy/`; slice 8's entries stay |
| PW2 | `not_found_handling` stays `404-page` |

## Caching

| Id | Rule |
|---|---|
| PC1 | `src/config/cache.ts` `CACHE_ROUTES` gains `/projects` and `/projects/[slug]`, with the one lifetime (`maxAge: 300`, `swr: 60`) |
| PC2 | PR1 to PR4 responses to a visitor carry `Cloudflare-CDN-Cache-Control` with `max-age=300` and `stale-while-revalidate=60`, and a `Cache-Tag` that includes `projects` (PR3 and PR4 also keep `posts`) |
| PC3 | PR1 also carries the entry's id tag |
| PC4 | a 404 or 5xx from PR1 or PR2, and any `_preview` response, carries `Cloudflare-CDN-Cache-Control: no-store` and no `Cache-Tag`; a `_preview` response carries `Cache-Control: private, no-store, no-transform` |
| PC5 | no PR1 to PR4 visitor response carries `Set-Cookie` or `Vary` on a cookie or request header |
| PC6 | the site writes no purge code; EmDash's purge of `projects` and the entry id covers every row |

## Visibility

| Id | Rule |
|---|---|
| PV1 | a draft project appears in no visitor response: not PR1, PR2, PR3, PR4, not as a story-navigation neighbour, not as a retired note's replacement |
| PV2 | a valid signed preview link on PR1 draws the draft with the story template, the draft notice, a `noindex` robots meta tag, and a canonical link to the story's public address without `_preview` |
| PV3 | an altered or expired `_preview` token on a draft's PR1 answers the same 404 as an unknown slug |

## Headers and policy

| Id | Rule |
|---|---|
| PH1 | PR1, PR2 and their 404 and 5xx answers carry the `public/_headers` contract (`header-middleware.ts`) |
| PH2 | PR1 and PR2 carry the hash-based CSP with no `'unsafe-inline'` and load with zero CSP violations, including the title transition's style hash and the filter island |
| PH3 | the canonical link is `https://www.doncoleman.ca/projects/…/` with no query string |
