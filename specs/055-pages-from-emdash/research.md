# Research: Serve pages, menus and site chrome from EmDash (slice 9)

Phase 0 for `specs/055-pages-from-emdash/plan.md`. Every finding was checked on 2026-12-06 against the
installed packages (`emdash@1.7.0`, `@astrojs/cloudflare@14.4.9`, Astro 7.4), this branch (merge
`07b78c60`, slice 10 included), the Astro docs through the Astro Docs MCP server, and Cloudflare's
static-assets docs. EmDash ships its TypeScript source, so EmDash citations are to
`node_modules/emdash/src/...` (written `emdash/src/...`). Slice 8's and slice 10's research
(`specs/054-posts-from-emdash/research.md`, `specs/056-projects-from-emdash/research.md`) is reused
where a finding is the same; it is cited, not repeated.

Each item has a **Decision**, the **Evidence**, the **Rationale** and the **Alternatives considered**.
Items marked **(settled risk)** are the questions the earlier phases left open.

## R1. Does EmDash purge the route cache when a menu changes? (settled risk: yes, by a menu tag)

**Decision.** Every page that shows the header and footer reads both menus with EmDash's
`getMenuWithCacheHint("header")` and `getMenuWithCacheHint("footer")` and gives each hint to
`Astro.cache.set()`, so the page carries the tags `emdash:menu:header` and `emdash:menu:footer`. EmDash
purges those tags on every menu write, so a menu change shows within a minute when the purge succeeds
(FR-004's fast case), and within the 6-minute lifetime in every case. The site writes no purge code.

Because a menu link to a page entry disappears when that page is unpublished (FR-010), and an unpublish
purges the `pages` tag and not the menu tag, every page that shows the menus also carries the `pages`
tag. A page publish, edit or unpublish therefore purges every cached page on the site (about 75 today,
one purge call), which is the cost of keeping every menu right within a minute.

**Evidence.**
- `emdash/src/cache/chrome-tags.ts:14`: `menuTag(name)` is `emdash:menu:<name>`; the file says these
  tags are "used by both the public read helpers (cacheHint) and the admin write routes
  (cache.invalidate), closing the Workers edge cache loop".
- Every menu write route calls `invalidateRouteCache(cache, [menuTag(name)])` after the write:
  `emdash/src/astro/routes/api/menus/index.ts:59` (create menu), `menus/[name].ts:65,88` (update,
  delete), `menus/[name]/items.ts:38` (add item), `menus/[name]/items/[id].ts:46,76` (edit, delete
  item), `menus/[name]/reorder.ts:40` (reorder), `menus/[name]/translations.ts:90`.
- `invalidateRouteCache` never throws and logs a failed purge (`emdash/src/cache/route-cache.ts:12-22`):
  "The pages stay cached until a later purge or their `maxAge`" — the 6-minute fallback.
- `getMenuWithCacheHint` returns `{ data, cacheHint: { tags: [menuTag(name)] } }`
  (`emdash/src/menus/index.ts`, "Use the returned `cacheHint` with `Astro.cache.set()` so pages that
  render this menu can be purged automatically when the menu is edited"); exported from `emdash`
  (`emdash/src/index.ts:641`).
- Content publish, unpublish, edit, delete and restore purge `[collection, id]`, so the tag is `pages`
  (slice 8 R2; `emdash/src/astro/routes/api/content/[collection]/[id]/*.ts`).
- Astro merges tags across `cache.set()` calls ("Merge behavior",
  https://docs.astro.build/en/guides/caching/).

**Rationale.** First-party end to end (Principle IV). FR-004's six-minute fallback stays true because
every route keeps the 5-minute lifetime plus 1 minute stale (`src/config/cache.ts`).

**Alternatives.** Only the 6-minute lifetime: allowed by FR-004 but slower, and EmDash already does
better. A site purge on menu change: no hook exists for it and EmDash already does it. Leaving the
`pages` tag off: an unpublished page's menu link would stay for up to 6 minutes; accepted by FR-004
but not needed.

## R2. How menu links to pages resolve, and why the site maps them (finding)

**Decision.** A menu link to a page is stored as an EmDash item of type `page` with
`referenceCollection: "pages"` and the entry's translation group (what the admin's picker and the
migration both write). The site reads the menu with `getMenuWithCacheHint` and then maps each item
whose resolved address is `/pages/<slug>` to the page's own `path`, using the list of published pages
it reads once per render (R4). An item whose address is not of that form (Writing, Projects, an
outside link) is drawn as written. An item EmDash left out stays out.

**Evidence.**
- Unpublished, trashed and missing targets are dropped by EmDash itself: `resolveContentReferences`
  keeps a row only when `deleted_at === null && (editMode || status === "published")`, and
  `resolveMenuItem` returns `null` for an unresolved page or post item (`emdash/src/menus/index.ts`,
  `isVisible`, `case "page"`). That is FR-010's rule, done by EmDash.
- The address is built from the collection's `url_pattern`, and the `pages` collection has none
  (`seed/seed.json`: no `urlPattern` on `pages`), so `interpolateUrlPattern` falls back to
  `/${collection}/{slug}` with the slug URI-encoded (`emdash/src/i18n/resolve.ts:92-110`). A nested
  address such as `/privacy/tempo/` cannot be expressed as a `url_pattern` with `{slug}`, because a
  slug is encoded and cannot hold `/`. So EmDash gives `/pages/privacy-tempo` for that link, and the
  site's mapping is the only way to reach the `path` field.
- A failed reference read is logged and the link dropped (`resolveContentReferences`, `catch`), not
  thrown; the site's own page-list read (R4) is the one that throws, so a database failure still answers
  the error page (FR-024e pattern, `src/lib/cms/failure.ts`).
- Menu items keep their stored order (`orderBy("i.sort_order", "asc")`) and their own labels.
- The object cache is not configured on this site, so `getMenu` reads D1 directly
  (`isObjectCacheActive()`, `emdash/src/object-cache/index.ts:853`; no `objectCache` option in
  `src/lib/emdash-options.ts`).

**Rationale.** Uses EmDash's menu storage, admin editor, published-only filter and purge, and adds one
pure mapping function (unit-tested) for the one thing EmDash cannot express.

**Alternatives.** Custom-URL items for every page: FR-010's "left out when unpublished" would then need
the site to compare every link with the page list and to know every code route; reference items let
EmDash do it. A `url_pattern` on `pages`: cannot hold a nested address. Reading `_emdash_menu_items`
directly: re-implements EmDash's resolver.

## R3. The sitemap (settled risk: EmDash's cannot list the code routes; the site serves its own)

**Decision.** The site serves its own `src/pages/sitemap.xml.ts`, on request: one `urlset` with every
published page (by `path`, skipping a path a code route or a redirect owns), every published post,
every listing, series and topic page with its page numbers, the Projects page and every published
project, and `/interactive/wayfinder/`. It carries the `pages`, `posts` and `projects` tags, the
5-minute lifetime, and answers an uncached 503 when any read fails (`answerEndpointFailure`). It
absorbs today's `src/pages/sitemap-writing.xml.ts` logic, which is deleted. A site file at that address
replaces EmDash's injected one.

The site also adds `src/pages/sitemap-[collection].xml.ts`, which answers a permanent forward to
`/sitemap.xml` for the three old names (`index`, `0`, `writing`) and an uncached 404 for every other
name. Its existence stops EmDash injecting its per-collection child sitemaps, which would otherwise
publish `/pages/<slug>` addresses that do not exist (R2) once the Worker answers every address (R6).

**Evidence.**
- EmDash's `/sitemap.xml` (`emdash/src/astro/routes/sitemap.xml.ts`) is a `sitemapindex` naming one
  child per collection, `/sitemap-{collection}.xml`, with `Cache-Control: public, max-age=3600` and no
  route-cache tag. Each child (`sitemap-[collection].xml.ts`) builds addresses from the collection's
  `url_pattern`, "Falls back to /{collection}/{slug}", and lists published, non-`noindex` rows only
  (`emdash/src/api/handlers/seo.ts:150-163`). So it cannot list the listing, series, topic and paginated
  pages, the Projects page or the assessment page (code routes), gives pages the wrong address (R2), and
  would keep a stale sitemap for an hour after a publish. It falls short of FR-016.
- A site file replaces each injected route: `injectCoreRoutes` injects `/sitemap.xml`,
  `/sitemap-[collection].xml` and `/robots.txt` only when `hasUserDefinedPublicRoute(srcDir, name)` is
  false, which checks `src/pages/<name>.{ts,js,...}` (`emdash/src/astro/integration/routes.ts:66-73,
  1098-1117`).
- Both sitemap paths are EmDash "public runtime routes" that get the full `locals.emdash`
  (`PUBLIC_RUNTIME_ROUTES`, `isCollectionSitemapPath`, `emdash/src/astro/middleware.ts:617-624`). The
  site's own route does not depend on that: it reads through `getEmDashCollection` and the slice 8 / 10
  readers, which use the request context (slice 10 R2).
- `@astrojs/sitemap` (the build-time `sitemap-index.xml` and `sitemap-0.xml`) lists only prerendered
  pages; after this slice none of the listed pages is prerendered (R6), so its output would be empty.
  It is removed from the Astro config here; the package itself goes in slice 11 with the rest of the
  file content system (spec follow-up).

**Rationale.** FR-016 asks for EmDash's sitemap "where it meets this requirement"; it does not, so the
site keeps the route slice 8 built, renamed to the standard address. One file, one address, no index.

**Alternatives.** EmDash's index plus a site child for code routes: two addresses Don cannot influence,
wrong page addresses, a one-hour stale index. An Astro `redirects` entry for the three old names: a
static redirect does outrank the injected dynamic route by Astro's priority rules, but the injected
per-collection route would still answer every other name; the override file answers both in one place.

## R4. Reading pages on request, and the catch-all route

**Decision.** One on-request route, `src/pages/[...slug].astro` (replacing today's built catch-all and
the separate `index.astro` and `about.astro`), draws every page:

1. A request with `_preview` at `/pages/<id>/` (the address EmDash's admin signs for a page, R5) reads
   `getEmDashEntry("pages", id)`; only a valid token for that entry reports `isPreview`.
2. Otherwise the path (normalised to a trailing slash) is looked up among published pages with
   `getEmDashCollection("pages", { status: "published", where: { path }, limit: 1 })`.
3. No entry: `answerNotFound` (R7). A failed read: `answerReadFailure` (error page, 500, uncached).
4. The entry's `template` chooses the layout component (`default`, `home`, `about`, `contact`); an
   unknown value draws `default`.

The menus and the page-path map come from one module, `src/lib/cms/navigation.ts`, which reads the two
menus (R1) and the list of published pages (`getEmDashCollection("pages", { status: "published" })`,
one query, request-cached by EmDash so the page lookup and the sitemap share it where both run) and
returns the header and footer links plus the cache hint. Every page that shows the shell calls it in
place of today's `getNavigation()` from `src/lib/pages.ts`.

Tags: every page carries `pages`, `emdash:menu:header`, `emdash:menu:footer` and the entry id; the home
template adds `posts` and `projects`, the About template `posts` (FR-003). Lifetime from `routeRules`:
`CACHE_ROUTES` gains `/[...slug]`, `/interactive/wayfinder`, `/sitemap.xml` and `/robots.txt`. More
specific route rules still win for the code routes (Astro route-rule priority).

**Measured query counts (T052, 2026-12-06).** Seeded fixture build under `wrangler dev` with `EMDASH_QUERY_LOG=1`
(passed as `--var`), one uncached cookie-less request each, `dbCount` from the `[emdash-stream-end]` line:
`/privacy/fixture-app/` 10, `/` 12, `/about/` 11, `/nope/` 9, `/sitemap.xml` 4. All are at most 15 (limit 50), and the
not-found render (9) is no higher than a default page (10). Nothing is above the target, so no site read was
reduced.

**Evidence.**
- `getEmDashCollection` accepts `where` with "Exact match on a content field"
  (`emdash/src/query.ts:190-201`), returns published entries to a visitor and is request-cached by
  `(type, filter)` (`query.ts:566-580`). `getEmDashEntry(type, id)` (`query.ts:1056`).
- Astro: "For on-demand rendered routes, only one rest parameter ... may be used", and a rest parameter
  at the root matches `/` with `slug` undefined ("On-demand dynamic routes", "Rest parameters",
  https://docs.astro.build/en/guides/routing/#on-demand-dynamic-routes). Route priority: "Routes with more
  path segments will take precedence", "Static routes without path parameters will take precedence over
  dynamic routes", "Dynamic routes using named parameters take precedence over rest parameters"
  (https://docs.astro.build/en/guides/routing/#route-priority-order), so `/writing/*`, `/projects/*`,
  `/interactive/wayfinder`, `/404`, `/500`, `/api/*` and EmDash's routes all outrank the catch-all.
- Anonymous visitors get a partial `locals.emdash` (slice 10 R2, `emdash/src/astro/middleware.ts:805-817`),
  so nothing here reads `locals.emdash`; image fields carry their stored sizes, and body pictures go
  through `EntryBody.astro` with `fillImageSizes` (slice 10 R6).
- Query count, estimated from the code (measured once in implementation with `EMDASH_QUERY_LOG=1`, as
  slice 10 did): page lookup 1, page list 1 (with terms hydration, none for pages), each menu 1 plus one
  shared `url_pattern` lookup and one reference read per linked collection (`buildMenuTree`,
  `getCollectionUrlPatterns`), so about 7 for a default page, plus the home page's existing post and
  project reads (slice 8 and 10 counts, under 10). Fixed: menu references are read in batches of
  `SQL_BATCH_SIZE`, and the page list is one query whatever the number of pages (FR-006). Target at most
  15, hard limit 50.

**Rationale.** One route matches Don's freedom to give any page any address and any template
(Edge Cases: two pages with one template). It also keeps the home and About visuals unchanged: the
templates are today's page bodies' widgets placed in code.

**Alternatives.** Keeping `index.astro` and `about.astro` as code routes: a template choice in the
admin would then be ignored for `/` and `/about/`. Reading all pages and filtering in code for the
lookup: works but loads every body on every render.

## R5. Draft pages and signed preview links (finding: the admin signs `/pages/<id>`)

**Decision.** The catch-all accepts a preview at `/pages/<id>/?_preview=<token>` and draws the draft by
its template with the draft notice, `noindex` and no cache tags; its canonical link is the page's own
`path` on `www.doncoleman.ca` (FR-007). `pages` joins the reserved first segments of the `path` rule
(R8), so no published page can sit under `/pages/`, and `/pages/<anything>/` without a valid token
answers the shared 404. The fixture-only `tests/fixtures/server/preview-link.ts` gains `pages` with the
prefix `/pages` and the entry id, so a seeded test signs a link the same shape as the admin's.

**Evidence.** `POST /_emdash/api/content/{collection}/{id}/preview-url`
(`emdash/src/astro/routes/api/content/[collection]/[id]/preview-url.ts`): with no explicit pattern and
no `url_pattern`, the path is the "generic `/{collection}/{id}` fallback", signed for
`${collection}:${entryId}`. `EMDASH_PREVIEW_PATH_PATTERN` would change the shape for every collection,
posts and projects included, so it is not used. `header-middleware.ts` already marks every `_preview`
response `private, no-store, no-transform` and drops `Cache-Tag` (slice 8 R7).

**Alternatives.** A `pathPattern` per call: the admin's preview button sends none. A `url_pattern` on
`pages`: cannot hold nested addresses (R2).

## R6. Which requests run the Worker (finding: `not_found_handling` is removed)

**Decision.** `wrangler.jsonc` drops `assets.not_found_handling: "404-page"`. With no not-found
handling, Cloudflare passes every request that matches no static asset to the Worker, so the catch-all,
the 404 page, the sitemap, `robots.txt` and the redirects all run there, and every static file
(`/_astro/*`, fonts, pictures, favicon) is still served from the asset layer without the Worker.
`run_worker_first` keeps only `/api/*`, `/_emdash/*` and `/_image`: the page entries (`/`, `/about`,
`/writing/*`, `/projects/*`, `/sitemap-writing.xml`) existed only to get past `404-page`, and once no HTML
page is prerendered no built file can answer an address first. The six negative patterns for the
`tempo` and topic redirects go, because those redirects are no longer `public/_redirects` lines (R9).
`tests/unit/site/config-files.test.ts` (lines 200-239 today) is rewritten to hold the new rule: no
`not_found_handling`, the three entries, and no built HTML page in `dist/client` (a build check).

**Evidence.** Cloudflare, https://developers.cloudflare.com/workers/static-assets/routing/worker-script/:
"If no asset matches, Cloudflare invokes that version's `fetch()` handler" and "A missing asset does not
automatically produce a `404` response"; https://developers.cloudflare.com/workers/static-assets/: "If no
matching asset is found and a Worker script is present, the request will be processed by the Worker."
`404-page` serves "the nearest `404.html`" for no match (same page), which is why today's
`run_worker_first` has to list every on-request address. Billing,
https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/: "Requests to static
assets are free and unlimited"; requests that invoke the Worker are billed under Workers pricing.

**Cost and limits (Principle IX).** Slice 8 found that with the edge cache on every request to the site
already counts toward Workers Free's 100,000 a day (roadmap "What slice 8 found", Request count), so the
count does not change. What changes is CPU: an address with no page (a broken link, a bot probing
`/wp-login.php`) now runs the catch-all and draws the 404 page with the menus, uncached (FR-005), at the
cost of an uncached render (slice 0: 17 to 34 ms on first hits, against Free's 10 ms, a risk decision 6
accepts). The assessment page moves from a free static file to a cached page: a hit costs nothing more.
USD 0 a month; the Workers Paid fallback ($5) is unchanged. A flood of 404s is the one new exposure; it
is listed under risks with Cloudflare's own edge protections as the mitigation.

**Bounds on the not-found answer (spec FR-006a, added at the checklist phase).** The 404 stays out of the
shared cache: a cached not-found would hold a page Don publishes later as missing until a purge, and probes
use many different addresses, which a cache keyed by address would not absorb. What bounds its cost instead:
an address the `path` pattern could never hold (an upper-case letter, a dot, an underscore or an empty
segment, as in `/wp-login.php` or `/.env`) is answered without the page lookup; the render reads only the
two menus and the published-page list they map against (about 5 queries, no post or project read), measured
once with the other routes (quickstart step 4); and no rate limit or firewall rule is added, because that
would be an account change. If Cloudflare refuses such requests for CPU, decision 6's Workers Paid fallback
applies.

**Alternatives.** `run_worker_first: true`: invokes the Worker for every static file too. Listing every
page address in `run_worker_first`: Don creates pages without a deploy, so the list cannot be known.
Keeping a static 404 for unknown addresses: shows menus from the build (FR-011 forbids it).

**Routes the build gets from integrations and Astro (finding, 2026-12-06, T060b).** Removing
`not_found_handling` also made reachable every route that EmDash, the adapter or Astro injects, because
before this slice the Worker ran only for `run_worker_first` matches and every other address with no
static file got the static 404. Read from EmDash 1.7.0 (`emdash/dist/astro/index.mjs`:
`injectCoreRoutes`, `injectMcpRoute`, `injectAuthProviderRoutes`, `injectBuiltinAuthRoutes`),
`@emdash-cms/cloudflare` 1.7.0 (no `injectRoute`; it provides the `/_image` endpoint the adapter
registers) and the route manifest of a production-mode build (`routeData` entries whose `origin` is not
`project`). Everything EmDash injects under `/_emdash/` (admin, API, auth, setup) sits behind Access
and is unchanged; `mcp: false` keeps `/_emdash/api/mcp` out; the Access provider adds no route outside
`/_emdash/`. The rest:

| Route (pattern) | Injected by | Reachable before slice 9 | Reachable after `not_found_handling` went | What the specs require | Answer now |
|---|---|---|---|---|---|
| `/_image` | adapter / `@emdash-cms/cloudflare` image endpoint | yes (`run_worker_first`) | yes | served (054 FR-009, W5; GW2) | served (403 for a host it may not fetch) |
| `/.well-known/oauth-protected-resource` | EmDash, always (`injectCoreRoutes`, not tied to `mcp`) | no (static 404) | yes, 200 JSON naming `/_emdash/api/mcp` | not-found (053 FR-015, N2) | site's not-found page |
| `/.well-known/oauth-authorization-server/_emdash` | EmDash, always | no (static 404) | yes, 200 JSON | not-found (053 FR-015: EmDash's `/.well-known/` addresses) | site's not-found page |
| `/_server-islands/[name]` | Astro (reserved route) | no (static 404) | yes, 400 | none makes it public; the site has no server island | site's not-found page |
| `/sitemap.xml`, `/sitemap-[collection].xml`, `/robots.txt` | EmDash, only when the site has no file of that name (`hasUserDefinedPublicRoute`) | not injected (site's own routes) | not injected | the site's own routes (FR-016, FR-017, G9 to G11) | not in the build |
| `/_emdash/api/mcp` | EmDash, unless `mcp: false` | — | not injected (`mcp: false`) | off (053) | not in the build |
| `/_actions/*` | Astro (reserved) | — | not in the manifest (the site has no actions) | — | falls to the catch-all: the site's not-found page |

The redirect routes Astro makes from `redirects` have `origin: project` and are G12's.

*First-party options checked.* EmDash has no setting that leaves out the discovery routes: they are in
`injectCoreRoutes` unconditionally, and `mcp: false` removes only the MCP endpoint. Shadowing them with
a site route of the same pattern is not supported: Astro's route priority has no rule that puts a file
route ahead of an injected one with the same pattern (docs.astro.build/en/guides/routing/#route-priority-order),
and `create-manifest.js` warns that such a collision "will result in a hard error in following versions
of Astro". (The sitemap shadowing of R3 is different: EmDash checks for the site's file and does not
inject.) Astro's reserved routes take priority over any project route, so the server-island route cannot
be shadowed either.

*Decision.* The site's outer middleware (`src/lib/header-middleware.ts`, which already wraps EmDash's
pipeline) answers a request whose resolved route pattern is in the not-found list of
`src/config/injected-routes.ts` with `answerNotFound` (the same rewrite to `/404` and the same headers as
any unknown address), before EmDash runs the route. Matching `context.routePattern`, not the address,
makes it exact: the slash and no-slash forms are one entry and no other address is caught. The list
classifies every injected route outside `/_emdash/` as `served` or `not-found`, and
`tests/build/on-demand-routes.test.ts` compares it with the built manifest, so a route a later EmDash or
Astro version adds fails the build tests until it is classified. Tests: `tests/unit/site/middleware.test.ts`
(the list and the answer), `tests/e2e/no-content-reads.spec.ts` (each address on the seeded server, no
cookies, status, body and headers equal to an unknown address's).

**Addresses under `/_emdash/` that no EmDash route serves (finding, 2026-12-06, full gate).** The table above
treated `/_emdash/` as wholly EmDash's, but the page catch-all `/[...slug]` matches every address no other route
serves, those under `/_emdash/` included. Read from the code: before this slice an address there that no EmDash route
matched (for example `/_emdash/api/mcp`, off with `mcp: false`) reached the Worker through `run_worker_first`, Astro
matched no route, and the adapter (`@astrojs/cloudflare` `fetch.js`, `hasMatchingRoute` then `fallbackToAssets`) handed
it to the asset layer, which answered the static `404.html` with `_headers` (`git show origin/main:wrangler.jsonc`:
`not_found_handling: "404-page"`). No middleware ran. Now the request resolves to the catch-all, so EmDash's middleware
runs first, and its sign-in check (`emdash/dist/astro/middleware/auth.mjs`) classifies by the address
(`pathname.startsWith("/_emdash/api")`), not by the route: with no Access token it answers 401 (`[external-auth] No
Access JWT present`) before the page can answer. That broke 053's L2 (`/_emdash/api/mcp` answers 404). The shapes, with
what they answered before and what they answer without the rule below:

| Address shape | Route it resolves to | Before slice 9 | After slice 9, before the rule | With the rule |
|---|---|---|---|---|
| `/_emdash/api/<anything no EmDash API route serves>` (e.g. `/_emdash/api/mcp`, `/_emdash/api/content` with no collection) | `/[...slug]` | static 404 | 401 from EmDash's sign-in check (with a valid Access token: the catch-all's not-found page) | site's not-found page, 404, public headers |
| `/_emdash`, `/_emdash/`, `/_emdash/<x>` outside `admin` and `api` (e.g. `/_emdash/no-such-page/`) | `/[...slug]` | static 404 | the catch-all's not-found page (EmDash treats the address as public; the `path` rule refuses `_` without a page read), 404, public headers through the `/404` rewrite | the same answer, given by the middleware before EmDash's pipeline and without running the catch-all |
| `/_emdash/admin` and `/_emdash/admin/<anything>` | `/_emdash/admin/[...path]` (EmDash) | EmDash (redirect to setup, or the admin) | unchanged | unchanged |
| Every other route EmDash injects under `/_emdash/` (API, auth, setup, media) | that route | EmDash | unchanged | unchanged |

*Decision.* The same design as the injected routes: `src/config/injected-routes.ts` names the page catch-all
(`PAGE_CATCH_ALL_ROUTE`) and the reserved system prefixes (`RESERVED_PREFIXES`, `/_emdash` only), and the outer
middleware answers a request whose route pattern is the catch-all and whose address is under a reserved prefix with
`answerNotFound`, before EmDash's pipeline runs, then applies the public header contract to that answer (as the static
404 had). It goes by `context.routePattern`, so every route EmDash serves under `/_emdash/` (its admin catch-all
included) still reaches EmDash and Access exactly as before; the rule only ever answers an address that EmDash would
not serve. The outer middleware is first in the chain (`buildMiddlewareEntries` in `emdash/dist/astro/index.mjs`
pushes `middleware.outer` before `emdash/middleware`, `setup` and `auth`). `answerNotFound` uses `context.rewrite("/404")`, which starts a new rendering phase and runs the middleware again for `/404` (docs.astro.build/en/guides/middleware/#rewriting, found through the Astro Docs MCP), so the not-found page itself is drawn exactly as for any unknown address. *First-party options checked:* Astro has no
way to exclude a prefix from a rest parameter's match (docs.astro.build/en/guides/routing/#rest-parameters; a page can
only refuse after it runs, which is after EmDash's sign-in check), and EmDash's sign-in middleware has no setting for
it. Tests: `tests/unit/site/middleware.test.ts` (the rule and the answer, a served EmDash route left alone, a
look-alike prefix let through), `tests/e2e/admin.spec.ts` (an unserved `/_emdash/api/` address and an unserved
non-API address answer the not-found page with an unknown address's headers; `/_emdash/api/manifest` still 401; L2),
`tests/build/on-demand-routes.test.ts` (the named catch-all is the build's own).

## R7. The not-found and error pages on request (FR-011, story 5)

**Decision.** `src/pages/404.astro` becomes `prerender = false`, reads the menus through
`src/lib/cms/navigation.ts`, and is never cached. `answerNotFound` changes from fetching the built
`/404` asset to `context.rewrite("/404")` and the existing `uncached(..., 404)` wrapper. Astro's own
unmatched-route handling (anything the catch-all does not take, which is nothing public) also draws the
on-request 404. A menu read that fails while drawing the 404 answers the error page (500), as every
other route does. The error page (`/500`) is already on request; it gains the same navigation module.

**Evidence.** `src/lib/cms/failure.ts:39-50` says the built `404.html` was used because "Astro cannot
rewrite to [a prerendered page] from an on-demand route" (docs.astro.build/en/reference/errors/
forbidden-rewrite/); with the 404 on request that restriction no longer applies. The no-store headers
keep it out of Astro's route cache (`failure.ts` header comment).

## R8. The `path` rule (FR-015): the reserved list checked against the routes

**Decision.** The new rule refuses a first segment of `writing`, `projects`, `interactive`, `api`,
`files`, `404`, `500` and `pages`:

`^\/(?!(?:writing|projects|interactive|api|files|404|500|pages)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$`

Checked against the routes on this branch: `src/pages/writing/**`, `src/pages/projects/**`,
`src/pages/interactive/wayfinder.astro`, `src/pages/404.astro`, `src/pages/500.astro`, `/api/*` (the
Worker's API, `src/worker.ts`), `/files/` (kept from slice 6's list; the rule is a superset and removing
a word would loosen it), and `/pages/` (R5). The addresses with a dot or underscore
(`/sitemap.xml`, `/robots.txt`, `/_emdash/`, `/_image`, `/_astro/`) are already refused by the segment
pattern, which allows only `[a-z0-9-]`. The old redirect sources are not refused by the rule (spec
follow-up); `docs/content-model.md` lists them.

The model step (`scripts/operations/page-model.ts`, R10) reads the field, goes on only if the stored
`validation` is exactly the old rule (today's `seed/seed.json` value) or already the new one, sends the
whole `validation` object with the new pattern, and reads it back. Two live databases may still hold
slice 6's rule without `interactive` (spec FR-015: slice 8 changed the committed model only), so "old"
means either of the two committed earlier values, both written into the script with their source
commits; anything else stops the round.

**Evidence.** Slice 10 R8: the field `PUT` stores `validation` verbatim, `required` changes are
refused, the CLI cannot change a field. `seed/seed.json` `pages.path` holds the slice 8 rule; the
roadmap's "Slice 8 status" says the live databases still lack `interactive`.

## R9. Old-site redirects into Astro's `redirects` (FR-018)

**Decision.** Every line of `public/_redirects` becomes an entry in a plain data module,
`src/config/redirects.ts`, which `astro.config.mjs` passes as `redirects`. Each entry keeps its status
(301) and destination. Where today's file lists both the slash and the no-slash form, one entry covers
both, because `trailingSlash: "ignore"` makes Astro match either. The two topic lines that keep the rest
of the address become `"/writing/topics/drift/[...page]": "/writing/drift/[...page]"` and the same for
convergence (the exact sources and destinations come from the file, tasks phase). `public/_redirects`
is deleted, and a unit test holds the module equal, line for line, to `tests/fixtures/redirect-lines.ts`,
a test-data copy of today's file made before it is deleted (the production reference is captured only at
the end, FR-021, so it cannot be the test's input). `scripts/site-check` `capture` then takes its redirect
sources from `origin/main`'s `public/_redirects`, passed with `--redirects`.

**Evidence.**
- Astro config reference, `redirects` (https://docs.astro.build/en/reference/configuration-reference/#redirects):
  "When using SSR ... status codes are supported. Astro will serve redirected GET requests with a status
  of `301`"; dynamic redirects need the same parameters on both sides; an object value sets the status.
- "These redirects follow the same priority rules as file-based routes and will always take lower
  precedence than an existing page file of the same name"
  (https://docs.astro.build/en/guides/routing/#configured-redirects). A static redirect outranks the
  dynamic catch-all, and a redirect under `/writing/topics/` has more segments than the catch-all.
  The one conflict is a page file of the same name: the topic redirects sit under
  `src/pages/writing/topics/[topic]/[...page].astro`, which has more parameters; the seeded tests
  (contract RD rows) prove each source answers the redirect, so a priority surprise fails a test.
- The Cloudflare adapter also appends the config's redirects to `dist/client/_redirects`
  (`@astrojs/cloudflare/dist/index.js:529-540`, `createRedirectsFromAstroRoutes`), and sets
  `build.redirects: false` (`:187`), so a redirect answers at the asset layer for a request that
  reaches it and in the Worker's router otherwise: the same status and destination either way.
- The Cloudflare adapter docs: "For dynamic routes, configure redirects in Astro directly"
  (https://docs.astro.build/en/guides/integrations-guide/cloudflare/#cloudflare-platform).

**What T050 found (M10).** A real build writes the configured redirects to `dist/client/_redirects` (read in the
fixture build output, appended by the adapter), so with `run_worker_first` limited to `/api/*`, `/_emdash/*` and
`/_image` the asset layer answers a redirect source before the Worker runs and the middleware never sees it. The
middleware's `X-Robots-Tag` on a redirect (unit test, middleware.test.ts) therefore applies only where the Worker
answers (the local `wrangler dev` seeded server, for which the G12 rows run). On a preview host the
`https://:worker.:subdomain.workers.dev/*` rule in `public/_headers` is the only no-index signal a redirect from the
asset layer could carry, and Cloudflare's headers page says only that "redirects are applied before headers", so whether
`_headers` rules are attached to a redirect response is not established by anything read here. It is left open
(spec follow-up list) and is a preview check for Don: `curl -sI https://<preview>/drift` and look for `x-robots-tag`.
The redirect answer is a 301 with no body and a preview is behind Access, so the risk is small.
The splat redirects need the target route's parameter name: the source `[...rest]` left the destination
unfilled (`/writing/drift/%5B...rest%5D`) because Astro generates the destination from the target route
`/writing/drift/[...page]`, so the entries use `[...page]`.

**What T060c found (2026-12-06).** Even with `[...page]` the targets were not today's: Astro fills a rest parameter
without its trailing slash (`/writing/topics/drift/2/` went to `/writing/drift/2`, where the old `:splat` kept `2/`), and
`trailingSlash` does not change a redirect destination. Worse, the adapter wrote the two entries to
`dist/client/_redirects` as `/writing/topics/drift/* /writing/drift/*/index.html`, which the asset layer answers before
the Worker in production. Astro's `redirects` has no form that keeps the rest exactly, so the two splat sources are
on-request routes, `src/pages/writing/topics/drift/[...page].ts` and `convergence/[...page].ts` (helper
`src/lib/topic-redirects.ts`: 301 to `/writing/<series>/` plus the rest as asked, `no-store`, no cache tag), the
fallback this slice already uses for the old sitemap addresses. The bare `/writing/topics/<series>` stays a static
config entry, which Astro ranks ahead of the route. `src/config/redirects.ts` holds only exact sources, and
`tests/build/on-demand-routes.test.ts` holds `dist/client/_redirects` to them.

**Alternatives.** Keeping `public/_redirects`: FR-018 moves them into reviewed config. EmDash's redirect
table: content, not reviewed code, and editable in the admin.

## R10. Migration, menus and Don's round script

**Decision.** Reuse slice 6's CLI and slice 10's round pattern:

1. **`scripts/migrate-content/entries.ts` `mapPages`** writes the new shapes (FR-012): the home body
   empty (its `Now`, `StartHere` and `RecentWriting` tags are dropped and reported as "placed by the home
   template"); About split at `<CareerTimeline />` (exists) with each `SideImage` turned into an image
   block followed by its text and link; Work with me's `Lead` as the first paragraph and `CallToAction`
   as a paragraph plus a "Get in touch" link to `/contact/`; Contact's note slot into `contact_note`
   (paragraphs joined by a blank line) and its privacy sentence dropped (the template owns it). The
   `draft`/`visible` report lines stay; the landing files are read for menus only.
2. **Menus (new, `scripts/migrate-content/menus.ts`)**: from today's `nav` settings and the two landing
   files, the header (Home, Writing, Projects, About, Contact) and footer (Privacy policy, Terms of use,
   Technology) are written through `POST /_emdash/api/menus/{name}/items`: page links as type `page`,
   `referenceCollection: "pages"`, the entry's id; Writing and Projects as `custom` with `/writing/` and
   `/projects/`. Work with me is not written (spec Assumptions). An item whose label and target already
   exist in the menu is skipped; nothing is reordered or deleted (FR-020a). The two menus exist in both
   live databases from setup (`seed/seed.json` `menus`); if one is missing the step stops.
3. **`scripts/operations/page-model.ts`** (new, on the `project-model.ts` pattern): the `path` rule (R8).
4. **`scripts/operations/migrate-pages.sh`** (new) on `scripts/operations/lib/migrate-round.sh`: fetch
   `origin/main`, print one commit, `git archive` `src/content/pages` (landing files included) and
   `src/assets/don-coleman.jpg` (the home photo lives outside the pages folder, `index.mdx` names it as
   `../../assets/don-coleman.jpg`) into a
   temporary folder, then per round: model step, CLI `--collection pages` (pages and menus), the report
   of what is left for Don's hands; preview round, pause, production round refused unless the preview
   round completed on that commit. Logs under `.cache/operations/`, tokens and Access values redacted.
   "Completed on that commit" is the round library's existing behaviour: the production round runs in the
   same run, from the commit already read, only after the preview round printed a summary with no error and
   Don typed `yes` at the pause (`lib/migrate-round.sh`).
5. **Report counts (spec FR-012, SC-002).** For each page the report gives the number of paragraphs,
   headings, list items, links and pictures in the file and in the mapped entry, and names each difference
   with the FR-012 change that accounts for it. Pages are matched for skipping by entry slug (the file
   name), menu items by label and target.

**Evidence.** `scripts/migrate-content/entries.ts:264-313` (`mapPages`, the `<CareerTimeline />` split,
the `nav` report "slice 9 writes the menus"); `scripts/operations/migrate-projects.sh` and
`lib/migrate-round.sh` (guards, archive, rounds, redaction); EmDash menu item API:
`createMenuItemBody` (`emdash/src/api/schemas/menus.ts:43-57`, types `custom | page | post | taxonomy |
collection`), permission `menus:manage` (`menus/[name]/items.ts:23`), which Don's Admin token holds.
Pictures: the CLI records width and height since PR #246 (spec, "Pictures may be migrated").

## R11. `noindex` on previews decided at request time (FR-019)

**Decision.** One helper, `src/lib/site-environment.ts`, reads `SITE_ENVIRONMENT` from
`cloudflare:workers` `env` at request time (`preview` on previews, unset on production; `wrangler.jsonc`
`previews.vars` and `env.preview.vars`). Two places use it:

- `src/lib/header-middleware.ts` adds `X-Robots-Tag: noindex` to every response it handles when the
  environment is not production. The helper fails safe (spec FR-019): only an unset or empty
  `SITE_ENVIRONMENT` reads as production, so `preview` or any misspelled value means no-index (pages, sitemap, robots, feed, redirects, the 404 and the error page).
  Responses under `/_emdash/` pass unchanged as today (they are behind Access). Static files on a
  preview address already get the header from `public/_headers`' `https://:worker.:subdomain.workers.dev/*`
  rule.
- `Seo.astro`'s default `noindex` becomes "the environment is not production" (the same fail-safe helper) in place of the build-time
  `isIndexableBuild(WORKERS_CI, WORKERS_CI_BRANCH)`; the not-found page, the error page and draft
  previews still pass `noindex` themselves. With no page prerendered, `src/lib/build-mode.ts` keeps only
  what other code still imports (checked in tasks; deleted if nothing does).

The cache cannot mix the two: a preview and production are different hosts, and the edge cache key holds
the host.

**Evidence.** `src/components/Seo.astro:35` (build-time default today); `src/lib/build-mode.ts:33-38`;
`wrangler.jsonc` `previews.vars.SITE_ENVIRONMENT = "preview"`; the prerender stub for
`cloudflare:workers` (`astro.config.mjs`, `dcc-web:cloudflare-workers-prerender-stub`) gives an empty
`env` to anything still prerendered, which reads as production; nothing public is prerendered after this
slice. A unit test drives both values through the middleware with a stubbed module, and a seeded test
holds production's absence of the signal.

**Alternatives.** Keeping the build-time rule: FR-019 forbids it; a preview version promoted or reused
would carry the wrong signal. A `Disallow` in `robots.txt`: hides the signal (FR-017).

## R12. `robots.txt` (FR-017)

**Decision.** The site keeps its own `src/pages/robots.txt.ts`, now on request and cached:
`User-agent: *`, `Allow: /`, and `Sitemap: <request origin>/sitemap.xml`, with no `Disallow`.

**Evidence.** EmDash's injected `robots.txt` (`emdash/src/astro/routes/robots.txt.ts:85-96`) always adds
`Disallow: /_emdash/`, which FR-017 forbids ("never carries a Disallow rule"); a site file replaces it
(R3 evidence).

## R13. The assessment page on request (FR-011)

**Decision.** `/interactive/wayfinder/` becomes `prerender = false`, reads the menus through the
navigation module, carries the `pages` and menu tags with the 5-minute lifetime, and keeps reading its
definition from the bundled data store (a file until slice 11). The build test
(`tests/build/on-demand-routes.test.ts`) gains the route: its chunk reaches no Sätteri module and no
`fs` import. Its inline script stays hashed in the CSP; Astro hashes on-request pages as it does for
posts.

**Evidence.** Slice 8 made home and About on-request while they read file collections from the bundled
store (`tests/build/on-demand-routes.test.ts`); slice 10 pinned the one allowed `fs` import (roadmap
"What slice 10 found"). The visual baseline `self-assessment-page-*` must stay byte-identical.

## R14. Visual baselines

**Decision.** The header, footer, open-menu and not-found shots are taken today on the 4321 server from
the page files in a non-production build, which shows the hidden Work with me page, so today's header
has six links (`tests/e2e/templates.ts` `PRIMARY`: Home, Work with me, Writing, Projects, About,
Contact). The 4322 server also copies the real page files today, so its full-page shots carry the same
six-link header. After this slice the 4321 server has no pages, and every shot is taken on 4322.

To keep every baseline byte-identical, the fixture seed's menus reproduce today's shell exactly: the
header holds those six labels in that order and the footer Privacy policy, Terms of use and Technology,
Writing and Projects as custom links and every other one a page link to a published fixture page at the
same address (neutral fixture text; menu labels and
addresses are not page copy, so the real-content guard allows them, which the guard test states). The
header also holds a seventh link, to the draft fixture page: EmDash leaves it out, so the pixels do not
change, and a seeded request proves it absent (`data-model.md` section 5). An outside link and an empty
menu would change the pixels, so they are not seeded; unit tests of the mapping and component tests of
the header and footer cover them.

Expected to stay byte-identical: `header-*`, `footer-*`, `menu-open-*`, `not-found-*`,
`home-now-start-here-*`, `career-timeline-*`, `contact-form-*`, `built-in-blocks-*` (the page fixture,
now a seeded page entry), `self-assessment-page-*`, and every post and project subject. Expected to go:
`sections-*` (16 files, both platforms), because its subject is the sections fixture page built from the
deleted components; no replacement baseline is added (the built-in blocks page covers the default
template's body). The three content changes (About's Recognition, Work with me, the contact note in a
field) are in real content, which the visual project never shoots. Any other diff is a regression to
fix, not a baseline to refresh (`.claude/skills/_shared/visual-baselines.md`); Linux images come from
`pnpm run test:visual:update:linux` only if one does move with a written cause.

**Result (T085, 2026-12-06).** The prediction above was wrong for four shot groups, because it missed
that the fixture site copied the real page files: the old home, About and contact-form shots held real
or file-fixture page text, which a seeded page cannot hold (fixture content only). The orchestrator ran
the visual project on the finished branch: 69 shots matched and 14 did not. Each pair of images was
read; none is a regression, and each has this cause:

- `home-now-start-here-*` (4). The old shot's introduction card held the real name, photo, tagline, bio
  and button labels from the real home page file. The seeded home holds fixture text and a fixture
  picture, so the card is 52 px (desktop) and 91 px (phone) shorter. Everything below the card is
  unchanged. The card's markup, classes and the 512 px photo drawing are the same as before.
- `contact-form-*` (4). Two changes the spec names: the privacy sentence above the form is now the
  contact template's own sentence (it was a sentence in the fixture page file), and the seeded page's
  note has two paragraphs so the note-in-a-field mapping is seen with more than one.
- `built-in-blocks-*` (4). The old subject was a fixture-only probe page with no shell, whose article
  was a bare block of prose. The subject is now a seeded page drawn by the default page template, so the
  same locator takes the page's article: the title, then the body in the content card. The blocks are
  the same; the table's header cells follow the page template's prose alignment (left).
- `career-timeline-phone-*` (2). Same size, every row one pixel lower. The timeline starts at a
  fractional offset (599.36 px) that the text above it sets, and that text is now the seeded About's,
  not the real About file's. The desktop pair is unchanged.

`footer-*` matches only with a page chosen per width (the seeded home on a phone, `/privacy-policy/` on
desktop), for the same fractional-offset reason; the footer itself is 189 px and 117 px on every page.
`header-*`, `menu-open-*`, `not-found-*`, `self-assessment-page-*`, `career-timeline-desktop-*` and
every post and project subject stayed byte-identical. The 14 macOS images and their Linux pairs were
regenerated (T086); no other image changed.

## R15. What proves the pages on the preview

**Decision.** The preview crawl starts at `robots.txt`, follows its `Sitemap:` line to `/sitemap.xml`
(a `urlset`, which `scripts/site-check/crawl.ts:151-175` already handles), and checks every listed page
and internal link. Before Don publishes the pages on the shared preview database, the crawl fails on the
links other pages make to `/about/` and `/contact/` (project invitations, posts); after, it passes. The
agent records the crawl's page count on the first green run and compares it with the count before
publishing; the seven page addresses must appear in the crawled list. A green crawl alone is not proof
(slice 10). The seeded server proves the behaviour; the preview proves the migrated content draws.

## R16. Cost (Principle IX)

| New thing | Free allowance | Expected use | Monthly cost |
|---|---|---|---|
| Pages, assessment, 404, sitemap and robots drawn on request | Workers Free, 100,000 requests a day (already counted since slice 8) | no change in count | USD 0 |
| Uncached renders (purge of every page on a page publish; 404s) | 10 ms CPU, 50 queries a request (risk accepted, decision 6) | a few dozen after each publish; 404s as they come | USD 0 |
| Purges | free-tier purge limits | one per publish or menu edit | USD 0 |
| Image transforms | 5,000 unique a month | 4 About pictures and 1 intro photo at about 7 widths, under 40 once | USD 0 |
| D1 reads | 5 million rows a day | about 7 queries per uncached render | USD 0 |
| R2 storage | 10 GB | 5 pictures, under 2 MB | USD 0 |

Total added: USD 0 a month. The site stays on Workers Free.

## Astro Docs MCP

Available and used on 2026-12-06. Pages relied on: "Configuration reference: redirects"
(https://docs.astro.build/en/reference/configuration-reference/#redirects), "Routing: Redirects" and
"Route Priority Order" (https://docs.astro.build/en/guides/routing/#redirects,
https://docs.astro.build/en/guides/routing/#route-priority-order), "On-demand dynamic routes"
(https://docs.astro.build/en/guides/routing/#on-demand-dynamic-routes), "Route caching: Route rules"
(https://docs.astro.build/en/guides/caching/#route-rules), "@astrojs/cloudflare: Cloudflare Platform"
(https://docs.astro.build/en/guides/integrations-guide/cloudflare/#cloudflare-platform), and slice 8's
and 10's citations for on-demand rendering and `Astro.rewrite`.
