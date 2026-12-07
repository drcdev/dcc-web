# Contract: page routes, menus, sitemap, robots, redirects, not-found and indexing

Row ids go in test titles so a search finds the test (`docs/testing.md`, "Where a test goes"). Slice 8's
(`specs/054-posts-from-emdash/contracts/public-routes.md`) and slice 10's
(`specs/056-projects-from-emdash/contracts/public-routes.md`) rows still hold except where a row here
replaces one (named in the row). "Seeded server" is the 4322 fixture build with `seed/fixtures.json`
applied. Every row about a visitor is tested with a request that sends **no cookies** (slice 10 R2).

## Routes

| Id | Address | Rendering | Answers |
|---|---|---|---|
| G1 | any address no other route owns (`src/pages/[...slug].astro`) | on request | 200 with the published page whose `path` equals the address (slash added); otherwise the shared 404 (G6) |
| G2 | `/` | G1 | the home template; replaces slice 8's `index.astro` route |
| G3 | `/about/` | G1 | the About template; replaces slice 8's `about.astro` route |
| G4 | `/pages/<id>/?_preview=<token>` | G1 | a valid token for that page entry: the draft drawn by its template, draft notice, `noindex`, canonical to the page's `path`; anything else: G6 |
| G5 | `/about/nothing/`, `/contact` (no slash), `/about/?x=1` | G1 | 404; 200 (the no-slash form answers the page, as today, `trailingSlash: "ignore"`); 200 with the canonical link and no query string |
| G6 | `/404` and every not-found answer | on request | the not-found page with the current menus, status 404, `noindex`, no canonical, never cached; replaces slice 8's built-404 read in `answerNotFound`. Bounded (spec FR-006a): an address the `path` pattern could never hold skips the page lookup; the render reads only the menus and the page list |
| G7 | a page whose read throws | on request | the error page, status 500 (slice 8 C8) |
| G8 | `/interactive/wayfinder/` | on request (was prerendered) | 200, unchanged markup, current menus |
| G9 | `/sitemap.xml` | on request | one `urlset` (R3): published pages by `path` (minus a path a code route or redirect owns), published posts, `/writing/` and every listing, series and topic page with its page numbers, `/projects/` and published projects, `/interactive/wayfinder/`; no draft, 404, 500, preview or redirect source; addresses only, absolute on `https://www.doncoleman.ca` on production and on the served host elsewhere; any failed read: uncached 503 |
| G10 | `/sitemap-index.xml`, `/sitemap-0.xml`, `/sitemap-writing.xml` | `src/pages/sitemap-[collection].xml.ts` | 301 to `/sitemap.xml`; any other `/sitemap-<name>.xml`: uncached 404 (EmDash's per-collection child is not injected) |
| G11 | `/robots.txt` | on request | `User-agent: *`, `Allow: /`, `Sitemap: <origin>/sitemap.xml`; no `Disallow` |
| G12 | every source line of today's `public/_redirects` | Astro `redirects` (`src/config/redirects.ts`) for the exact sources; the two splat sources are on-request routes `src/pages/writing/topics/<series>/[...page].ts` (T060c) | the same status (301) and destination as today, slash and no-slash forms; the two topic sources keep the rest of the address |
| G13 | an old address with no mapping (an unmapped Ghost address) | G1 | 404 |

Removed routes: `src/pages/index.astro`, `src/pages/about.astro`, the built `[...slug].astro`,
`src/pages/sitemap-writing.xml.ts`, the build-time `@astrojs/sitemap` output, `public/_redirects`.

## Worker routing (`wrangler.jsonc`)

| Id | Rule | Replaces |
|---|---|---|
| GW1 | no `assets.not_found_handling`; a request that matches no static file runs the Worker | slice 10 PW2 |
| GW2 | `assets.run_worker_first` is exactly `/api/*`, `/_emdash/*`, `/_image` | slice 8 W1, slice 10 PW1 |
| GW3 | the production build's `dist/client` holds no `.html` page (no public page is prerendered) | — |
| GW4 | every route the build gets from EmDash, the adapter or Astro outside `/_emdash/` is classified in `src/config/injected-routes.ts` (research R6 table); `/_image` is served, and `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server/_emdash` and `/_server-islands/<name>` (slash and no-slash) answer the not-found page (G6) with an unknown address's status and headers; the build test fails on an unclassified route | 053 N2 (restores its not-found answer) |
| GW5 | an address under `/_emdash/` that no EmDash route serves resolves to the page catch-all and answers the not-found page (G6) with an unknown address's status and headers, before EmDash's sign-in check (so `/_emdash/api/mcp` answers 404, 053 L2); every route EmDash serves there (its API, auth, setup, media and the admin catch-all `/_emdash/admin/[...path]`) answers as before (`/_emdash/api/manifest` 401 with no Access token). The rule is `isUnservedReservedAddress` in `src/config/injected-routes.ts` (research R6, "Addresses under `/_emdash/`") | 053 L2 (restores its 404) |

## Caching

| Id | Rule |
|---|---|
| GC1 | `CACHE_ROUTES` gains `/[...slug]`, `/interactive/wayfinder`, `/sitemap.xml` and `/robots.txt`, and loses `/`, `/about` and `/sitemap-writing.xml`; one lifetime (`maxAge: 300`, `swr: 60`) |
| GC2 | every page that shows the header and footer carries `Cache-Tag` with `emdash:menu:header`, `emdash:menu:footer` and `pages`; a page also its entry id; the home page also `posts` and `projects`; the About page also `posts` |
| GC3 | `/sitemap.xml` carries `pages`, `posts` and `projects`; `/robots.txt` carries none (it shows no content) |
| GC4 | not-found, error, `_preview`, signed-in and 3xx answers carry `Cloudflare-CDN-Cache-Control: no-store` (3xx: no `Cache-Tag`), never a `Set-Cookie` to a visitor, never `Vary` on a cookie or request header |
| GC5 | the site writes no purge code; EmDash purges `pages` and the id on page writes and `emdash:menu:<name>` on menu writes (research R1) |
| GC6 | cache keys and tags hold addresses, entry ids and fixed names only |

## Menus

| Id | Rule |
|---|---|
| GM1 | header and footer drawn from EmDash's `header` and `footer` menus in stored order with stored labels, on every page with the shell (G1, G6 to G8, every `/writing/*` and `/projects/*` page, `/500`) |
| GM2 | a page link resolves to the page's `path`; a link to a draft, trashed or missing page is left out |
| GM3 | a custom link is drawn as written; current-page and current-section marking as today (`src/lib/nav.ts`) |
| GM4 | an empty menu draws no list; the page passes the accessibility checks |
| GM5 | a menu read that throws answers the error page (G7), never a page with a short menu; the error page then draws its header and footer with no menu links, keeping the site name linked home |
| GM6 | a menu item's `target`, title and class settings are ignored; every menu link opens in the same tab |

## Indexing

| Id | Rule |
|---|---|
| GI1 | `SITE_ENVIRONMENT` set to any non-empty value (`preview` on previews; a misspelling fails safe): every response outside `/_emdash/` carries `X-Robots-Tag: noindex`, and every HTML page carries `<meta name="robots" content="noindex">`. A redirect the asset layer answers (the adapter writes the configured redirects to `dist/client/_redirects`) bypasses the middleware; its header then depends on the `_headers` preview-host rule, unverified (research R9) |
| GI2 | production (unset or empty): published pages, listings, posts, projects, the assessment page, the sitemap and robots carry neither; the 404, the 500 and draft previews carry the meta tag |
| GI3 | decided per request from the Worker's environment, never from build variables (`WORKERS_CI`) |

## Address comparison (FR-021)

| Id | Rule |
|---|---|
| GA1 | every address in the reference (`reference/`, captured before the merge) answers after the merge as before: status, redirect destination, kind of content |
| GA2 | accepted differences only: `/sitemap-index.xml` (and its children `/sitemap-0.xml`, `/sitemap-writing.xml`) now 301 to `/sitemap.xml`; `robots.txt` names `/sitemap.xml` |
| GA3 | `scripts/site-check` `compare` takes the accepted differences as a named list for this slice (`--accept sitemap-move`), not by loosening the existing comparison |
