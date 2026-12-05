# Research: Serve posts from EmDash (slice 8)

Phase 0 for `specs/054-posts-from-emdash/plan.md`. Every finding below was checked on 2026-12-03
against the installed packages in `node_modules` (EmDash `emdash@1.7.0`, `@emdash-cms/cloudflare@1.7.0`,
`astro@7.4.12`, `@astrojs/cloudflare@14.4.9`, `@astrojs/sitemap@3.7.5`, Wrangler 4.169.1), the
repository, the Astro docs through the Astro Docs MCP server, and the current Cloudflare docs. EmDash
ships its TypeScript source in `node_modules/emdash/src/`, so EmDash citations are to that tree
(`emdash/src/...`); the package carries no docs folder. Paths are project-relative.

Each item has a **Decision**, the **Evidence** (what was read and where), the **Rationale**, and the
**Alternatives considered**.

## R1. Reading posts at request time

**Decision.** Post pages, listings, topic and series pages, the feed, the sitemap's post list, the
home page and the About page read posts with EmDash's own query API: `getEmDashCollection("posts", { status: "published", orderBy, limit })`
for lists and `getEmDashEntry("posts", slug)` for one post. A post's topics come from
`entry.data.terms.category`. One module, `src/lib/cms/posts.ts`, wraps these calls and maps an
entry to the existing `PostSummary` shape, so the existing listing and card components keep their
props.

**Evidence.**
- `getEmDashCollection(type, filter?)` (`emdash/src/query.ts:566`) returns
  `{ entries, error?, cacheHint, nextCursor?, hasMore? }`; filter has `status`, `limit`, `where`,
  `orderBy` (default `{ created_at: "desc" }`), `cursor` or `offset` (`query.ts:181-267`). Status
  defaults to published (`emdash/src/loader.ts:1812`). `where: { category: "<slug>" }` filters by
  term (`query.ts:185-196`).
- `getEmDashEntry(type, idOrSlug)` (`query.ts:1056`) returns `{ entry, error?, isPreview, cacheHint }`;
  a public request sees only `published` (`isVisible`, `query.ts:1239`).
- Terms ride on each entry as `entry.data.terms.<taxonomy>` (`query.ts:1778-1852`). Bulk helpers
  exist (`getTermsForEntries`, `emdash/src/taxonomies/index.ts:610`) but are not needed.
- An image field value is `{ id, src?, alt?, caption?, width?, height?, ... }`
  (`emdash/src/fields/image.ts:5-25`).
- `tests/fixtures/server/built-in-blocks.astro` already reads `getEmDashEntry("posts", ...)` on the
  seeded server (slice 6).

**Rationale.** EmDash's query API is the built-in path (Principle IV), filters drafts by default
(Principle VI), and returns the cache hint the route cache needs (R3). Keeping `PostSummary` keeps
`PostCard`, `CardGrid`, `LeadStory`, `RelatedPosts` and the pure ordering helpers in
`src/lib/content/post-order.ts` unchanged.

**Alternatives.** Astro's live collection `getLiveCollection("_emdash")` through `src/live.config.ts`:
works, but EmDash's own helpers add terms, preview handling and cache hints that the live API leaves
to the caller. A direct D1 query: rejected, it re-implements EmDash.

**Sorting and pagination.** Posts are sorted by the `date` field, newest first (`orderBy: { date: "desc" }`
is a field order EmDash supports; `sortNewestFirst` in `post-order.ts` is kept as the tie-break so the
order matches today). A site has a handful of posts, so a list page reads all published posts once
(`limit` unset) and pages them in code; `paginate()` only runs inside `getStaticPaths()`, which an
on-demand route has none of (Astro docs, "Routing reference > paginate()":
https://docs.astro.build/en/reference/routing-reference/#paginate). The page size stays
`src/config/blog.ts` `pageSize` (12). A page number past the last page answers 404.

## R2. Route caching and purge on publish (clarify risk 1 and 2)

**Decision.** Turn on Astro's route cache with the Cloudflare provider
(`cache: { provider: cacheCloudflare() }` in `astro.config.mjs`), and name every public on-demand
route in `routeRules` with one lifetime from one module, `src/config/cache.ts`:
`maxAge: 300` (5 minutes) and `swr: 60`. Each page also calls `Astro.cache.set({ tags })` with the
tags from EmDash's `cacheHint` for every query it makes. No purge code of the site's own is written:
EmDash already purges the `posts` tag and the entry's id on publish, unpublish, update, delete,
restore and term changes, and every page that shows a post carries the `posts` tag.

| Page | Tags it carries | Purged on any post publish, edit or unpublish |
|---|---|---|
| `/writing/<slug>/` | the entry id (from `getEmDashEntry`) and `posts` (from the related-posts list) | yes |
| `/writing/`, `/writing/all/…`, `/writing/drift/…`, `/writing/convergence/…`, `/writing/topics/<t>/…` | `posts` | yes |
| `/writing/rss.xml` | `posts` | yes |
| `/sitemap-writing.xml` (R6) | `posts` | yes |
| `/` (home) | `posts` (Recent writing, Start here) | yes |
| `/about/` | `posts` (the career step's post links) | yes |
| `/writing/<slug>/question-source.json` (R8) | the entry id, `posts` | yes |

**Evidence.**
- Astro docs, "Route caching" (https://docs.astro.build/en/guides/caching/): `cache.provider`,
  `routeRules`, `Astro.cache.set({ maxAge, swr, tags })`, tags accumulate across calls, and the
  Cloudflare provider "sets `Cloudflare-CDN-Cache-Control` and `Cache-Tag` headers" and "enables the
  Cloudflare Workers Cache"; "cache hits are served straight from the CDN without invoking your
  server function". Route rules match like file routes; patterns, not globs.
- Config keys are top level, not experimental, in the installed Astro
  (`astro/dist/core/config/schemas/base.js:294-295`).
- `@astrojs/cloudflare/dist/wrangler.js:57-58` adds `cache: { enabled: true }` to the generated
  Worker config when the provider is `cloudflare`; `dist/utils/response.js` sets
  `Cloudflare-CDN-Cache-Control: no-store` on every Astro response that declares no cache intent
  (so the admin and API responses that pass through Astro are not cached by accident).
- `@astrojs/cloudflare/dist/cache/provider.js`: adds `astro-path:<pathname>` and
  `astro-version:<id>` tags, and `invalidate()` calls `cache.purge({ tags })` from
  `cloudflare:workers`: no API token, no zone binding.
- EmDash purges through `invalidateRouteCache(cache, [collection, id])`
  (`emdash/src/cache/route-cache.ts:12`), called from publish (`astro/routes/api/content/[collection]/[id]/publish.ts:96`),
  unpublish (`unpublish.ts:68`), update and delete (`[id].ts:128,144,202`), restore, schedule,
  discard-draft, term and bulk-tag routes. Entry hints carry `tags: [row.id]` (`loader.ts:754`),
  list hints `tags: [type]` (`loader.ts:2136`).
- Cloudflare docs, Workers Cache (https://developers.cloudflare.com/workers/cache/, `/purge/`,
  `/configuration/`, `/limitations/`, read 2026-12-03): purge by `tags` or `pathPrefixes`;
  "Workers Cache always uses the Free tier limits" for purges; a response may carry up to 1,000 tags;
  "by default, the cache is partitioned by Worker version, so each deployment starts cold";
  `cross_version_cache` is optional; "Local Vitest tests do not exercise Workers Caching"; test on a
  deployed Worker and look for `Cf-Cache-Status: HIT`.
- Spike question 13 (roadmap "Slice 0 results"): public pages on the zone hostname are served from
  Workers Cache with Access on `/_emdash`, and a publish purged at once. Worker Previews are never
  cached.

**Rationale.** Principle V asks for exactly this: render on request, serve from the edge cache, purge
on publish, and a lifetime so a missed purge corrects itself. Tagging every post-showing page with
`posts` means one purge call per publish covers the home page, About, the sitemap and the feed with
no site code. A publish makes one purge call, well inside the free purge rate. Five minutes is short
enough that a failed or rate-limited purge, a media edit (which purges nothing) or a slug change
(R4) corrects itself quickly, and long enough that a cached page serves most views.
`cross_version_cache` stays off: a deploy changes asset hashes, and an old page could name a stylesheet
the new deploy no longer serves.

**Alternatives.** A site purge hook through a trusted in-process EmDash plugin
(`content:afterPublish`, `emdash/src/plugins/types.ts:1789-1806`): rejected, the constitution allows no
plugins and the `posts` tag already covers it. Watching admin responses in `middleware.outer`:
rejected for the same reason. The Cache API (`caches.default`) in the Worker: a hit still runs the
Worker, which Principle V forbids. Prerendering with a rebuild on publish: decision 2 rejected it.

**Cost finding (Principle IX).** "When caching is enabled, every request to your Worker is charged at
the standard Workers request rate, including requests that are normally free: static asset requests"
(Workers Cache overview). On Workers Free that means every request, static files included, counts
toward the 100,000 requests a day (Workers pricing page). A page view is the HTML plus about 4 to 8
files (stylesheet, one or two fonts, pictures, the analytics beacon is off-host). At 5 to 9 requests a
view that allows roughly 11,000 page views a day before Cloudflare starts refusing requests (the spec's
figure). The money cost stays USD 0. The
risk is accepted under Principle VIII's existing fallback (Workers Paid, USD 5 a month, no amendment
needed). The plan asks Don to note the daily request count in the dashboard after the first week.

## R3. Which addresses run the Worker (assets first today)

**Decision.** `wrangler.jsonc` `assets.run_worker_first` becomes:
`["/api/*", "/_emdash/*", "/_image", "/", "/about", "/about/", "/writing", "/writing/*", "/sitemap-writing.xml", "!/writing/topics/drift", "!/writing/topics/drift/*", "!/writing/topics/convergence", "!/writing/topics/convergence/*"]`.
`not_found_handling: "404-page"` stays for every other address.

**Evidence.**
- Today `run_worker_first` is `["/api/*", "/_emdash/*"]` with `not_found_handling: "404-page"`, so
  an address with no built file never reaches Astro (`wrangler.jsonc`; roadmap "What slice 4 found").
- Cloudflare docs, static assets binding: "The array supports glob patterns with `*` for deep
  matching and negative patterns with `!` prefix"; "Negative patterns have precedence"; at most 100
  entries.
- Cloudflare docs, `_redirects`: "Redirects defined in the `_redirects` file are not applied to
  requests served by your Worker code." `public/_redirects` has 26 lines; the four whose source is
  under `/writing/` are `/writing/topics/drift`, `/writing/topics/drift/*`,
  `/writing/topics/convergence`, `/writing/topics/convergence/*`. The negative patterns keep those
  four on the asset layer, where `_redirects` still applies them.
- EmDash's renamed-post 301 (R4) is middleware and only runs when the Worker runs, so `/writing/*`
  must reach it.
- The runtime image endpoint is `/_image` (Astro); with `imageService` runtime `cloudflare-binding`
  it must reach the Worker (R5).

**Rationale.** The smallest change that puts every on-demand public route and the image endpoint in
front of the Worker while static pages and `_redirects` keep working as today.

**Alternatives.** Drop `not_found_handling` so every unmatched address reaches Astro: larger change
to 404 handling, which slice 9 owns. Move the four `/writing/topics/*` redirects into Astro's
`redirects` config now: slice 9 moves all old-site redirects together; doing four now splits them.

## R4. Renamed posts: the 301 and following a rename in lists (clarify risk 4)

**Decision.**
1. The old address's 301 is EmDash's own redirect middleware; the site adds nothing but routing
   (R3).
2. Reading paths and the About career step name posts by slug. When a named slug has no published
   post, `src/lib/cms/redirects.ts` looks the old address up in EmDash's redirect table and follows
   it to the new slug, then reads that post. EmDash collapses chains, so one hop is the normal case;
   the resolver follows at most 3 hops in memory over the rows already read, and a loop, a longer
   chain or a destination with no published post leaves the link out (spec FR-003b). A slug that
   resolves to nothing is left out.
3. The lookup reads `_emdash_redirects` through EmDash's own database handle, `getDb()` from
   `emdash/runtime`, read-only: `select source, destination from _emdash_redirects where enabled = 1`.
   It matches the source with and without its trailing slash, as EmDash's middleware does. It is one
   query per page render and only runs when a named slug is missing.

**Evidence.**
- Table `_emdash_redirects` (`source`, `destination`, `type` default 301, `is_pattern`, `enabled`,
  `auto`, `group_name`, …) (`emdash/src/database/migrations/029_redirects.ts:8-20`).
- A slug change on a published entry writes an automatic redirect and collapses chains
  (`emdash/src/database/repositories/redirect.ts:581-665`, `createAutoRedirect`), from
  `createSlugChangeRedirect` (`emdash/src/api/handlers/content.ts:800`) on update of a published entry
  (`:1836-1849`) and on a publish that changes the slug (`:2711-2728`). Source and destination are built
  from the collection's `url_pattern` (`emdash/src/i18n/resolve.ts:92`), which the seed sets to
  `/writing/{slug}/` (`seed/seed.json:22`), so a rule reads `/writing/old/` → `/writing/new/`.
- EmDash's redirect middleware (`emdash/src/astro/middleware/redirect.ts`, registered `order: "pre"`
  at `emdash/src/astro/integration/index.ts:405`) answers exact and pattern rules on every Worker
  request except `/_emdash` and `/_image`, trailing slash tolerant (`redirect.ts:72-79`).
- There is no public read API for redirects: `loadCachedRedirects` and `RedirectRepository` are
  internal, plugins get `createRedirectAccess` (`emdash/src/index.ts:326`), the admin API at
  `/_emdash/api/redirects` needs sign-in. `getDb()` is exported from `emdash/runtime`
  (`emdash/src/runtime.ts:17`, a Kysely instance).
- The seed format accepts redirects (`emdash/src/seed/types.ts:58`, `SeedRedirect`
  `{ source, destination, type?, enabled?, groupName? }`, applied in `emdash/src/seed/apply.ts:1245-1278`),
  so the fixture seed can hold one for the test.
- A slug change does not purge the old path itself (`emdash/src/cache/redirect-paths.ts` purges only
  on redirect add, edit or delete), but the old page carried the `posts` tag, which the publish purges
  (R2).

**Rationale.** EmDash records the redirect and serves the 301; the only gap is reading it for a list,
which no API exposes. A one-table read through EmDash's own handle is the smallest custom code
(Principle IV names why the built-in falls short: no public read function). Reading only `source`
and `destination` from an enabled row ties the site to two columns of a stable table.

**Alternatives.** Fetch the old address inside the Worker and follow its `Location`: a sub-request per
missing link and a full page render; rejected. A plugin with `createRedirectAccess`: no plugins
(constitution). Leaving renamed posts out: rejected by the spec (FR-003b).

**Risk.** An EmDash release could rename the table or columns. The integration test on the seeded
server (a seeded redirect and a reading path that names its old slug) shows it at upgrade.

## R5. Images on server-rendered pages

**Decision.** `imageService` becomes `{ build: "compile", runtime: "cloudflare-binding" }`, and the
`IMAGES` binding (`"images": { "binding": "IMAGES" }`) is declared at the top level of
`wrangler.jsonc` and repeated under `previews` (previews inherit no bindings). Body images are drawn by
EmDash's image block; the post template passes display widths through `<PortableText>`'s image
component props so `sizes` matches the post column: today's `PostImage` sends
`sizes="(min-width: 1280px) 1280px, calc(100vw - 2rem)"` with widths 360 to 1536
(`src/components/post/PostImage.astro:31-32`), and the new template passes the same `sizes` and a
display width of 1280. The feature image uses EmDash's `<Image>` with the column width. The share
image is `getImage({ src: <absolute media URL>, width: 1200, format: "jpg" })`. Prerendered pages keep
build-time compile. `prune-unreferenced-assets.ts` is checked against server-referenced images
(roadmap slice 5 "Barriers met").

**Evidence.**
- `@astrojs/cloudflare/dist/utils/image-config.d.ts:2-9`: `{ build: "compile" | "cloudflare-binding", runtime?: "passthrough" | "cloudflare-binding" }`;
  `imagesBindingName` defaults to `IMAGES`.
- With `"compile"`, the runtime endpoint is the passthrough one, and EmDash deliberately leaves it
  (`PASSTHROUGH_IMAGE_ENDPOINTS`, `emdash/src/astro/integration/index.ts:241,268`), so server pages
  would serve originals; with `cloudflare-binding` EmDash installs
  `@emdash-cms/cloudflare/image-endpoint`, which reads R2 and resizes through `IMAGES`
  (`@emdash-cms/cloudflare/src/image-endpoint.ts:6,50-56`).
- Resizing only happens for absolute URLs on the media origin (`emdash/src/media/responsive.ts:111`),
  which is `siteUrl`, else `EMDASH_SITE_URL` (`emdash/src/api/public-url.ts:47,90`), else the request
  origin. Production sets `EMDASH_SITE_URL`; `image.remotePatterns` already allows the media route on
  `www.doncoleman.ca` and `**.drc-dev.workers.dev` (`astro.config.mjs`).
- `responsiveWidths(width, originalWidth)` picks from `[640, 750, 828, 960, 1080, 1280, 1600, 1920]`
  up to twice the display width; `sizes` is `(min-width: Wpx) Wpx, 100vw` (`emdash/src/media/responsive.ts:21-46`),
  and a passed `sizes` wins on the plain `<img>` path (`emdash/src/components/EmDashImage.astro:333`).
  The Portable Text image block uses the block's `displayWidth` or the original size
  (`emdash/src/components/Image.astro:23-127`), which is why the spike found `sizes` from the image's
  own width (roadmap spike question 11).
- Spike question 11: with the setting, WebP at 640 to 1920 px and a 1200 × 630 JPEG share image
  (80 KB) worked; about seven transforms an image.
- Cloudflare Images pricing (https://developers.cloudflare.com/images/pricing/, read 2026-12-03): 5,000
  unique transformations a month free; binding transformations count; past it, new transformations
  fail with error 9422, cached ones keep working, nothing is charged.

**Rationale and cost.** The four real posts hold 9 pictures in all, 4 feature pictures and 5 in bodies
(spec FR-009; the sample's pictures are retired); at about seven transforms each that is under 100 unique
transformations, once, against 5,000 a month. USD 0.

**Alternatives.** Keep `compile` and serve originals: the spike measured a post at 1,144 KB, over the
150 KB budget. URL-based Cloudflare Image Resizing (`/cdn-cgi/image/`): a zone feature that needs
enabling and is not what EmDash's endpoint uses; the binding is the first-party path EmDash supports.

## R6. The sitemap at its current address (clarify risk 2, FR-026)

**Decision.** Keep `@astrojs/sitemap` for prerendered pages and its index at `/sitemap-index.xml`
(which `robots.txt` names). Add one server route, `src/pages/sitemap-writing.xml.ts`, that lists every
on-demand public address: the home page, `/about/`, `/writing/`, every page of `/writing/all/`, the
two series pages and every topic page (with their page numbers), and every published post. Name it in
the index with the integration's `customSitemaps` option (`new URL("/sitemap-writing.xml", site)`).
It carries the `posts` tag and the 5-minute lifetime, so it follows publishing like the listings.
If its post query fails it answers 503 with `no-store` rather than a short list (spec FR-026, FR-024e), and it
leaves out any post whose slug is a reserved code-route name.
`/interactive/wayfinder/` is prerendered, so the integration lists it in `sitemap-0.xml` without help.

**Evidence.**
- `@astrojs/sitemap` lists only prerendered pages; an on-demand route has no static paths (Astro docs,
  sitemap integration guide, "Usage" note on server routes:
  https://docs.astro.build/en/guides/integrations-guide/sitemap/). Moving the home page, About and
  `/writing/` on demand drops them from `sitemap-0.xml`, so the new route has to carry them too.
- `customSitemaps` exists in the installed integration (`@astrojs/sitemap/dist/schema.js:11`, an
  array of URLs; written into the index by `write-sitemap-chunk.js:9`).
- EmDash injects `/sitemap.xml` and `/sitemap-[collection].xml` unless the site has a page of that
  name (`emdash/src/astro/integration/routes.ts:1097-1117`, `hasUserDefinedPublicRoute` at `:66`).
  Neither address reaches the Worker under R3's `run_worker_first`, so both stay unreachable as today.
  Its `/sitemap-posts.xml` would list posts only, not the listing, topic, home or About pages.

**Rationale.** Search engines keep the same index address, nothing is listed twice, and the new
child sitemap follows publishing. Slice 9 replaces this with EmDash's sitemap at `/sitemap.xml`.

**Alternatives.** EmDash's `/sitemap-posts.xml` (add to `run_worker_first` and `customSitemaps`):
it lists posts only, so the home, About, listing and topic pages would vanish from the sitemap. A
server route that replaces the index: it would have to rebuild the static page list at run time.

## R7. Drafts and signed preview links (clarify risk 5)

**Decision.** The post route reads with `getEmDashEntry`; when the result's `isPreview` is true the
template adds `noindex`, the draft notice, and leaves out the questions panel and the question hash
(so nothing calls the questions service). The route also appends `no-transform` to the
`Cache-Control: private, no-store` that `keepDraftsUncached` sets, so Cloudflare's automatic Web
Analytics injection (zone-level, `docs/setup.md` item 15) does not add the beacon and the token
reaches no other service (spec FR-015). Production needs no new secret: EmDash generates and stores
its preview signing secret. The fixture server sets `EMDASH_PREVIEW_SECRET` to a fixed test value in
its generated `wrangler.jsonc` vars, and a fixture-only server page (`tests/fixtures/server/preview-link.ts`,
copied into the fixture build like `header-probe.astro`) returns a signed link for a seeded draft by
calling EmDash's exported `getPreviewUrl`/`generatePreviewToken`. The test also tampers with the token
and checks the draft is not shown.

**Evidence.**
- The admin's preview button calls `POST /_emdash/api/content/{collection}/{id}/preview-url`
  (`@emdash-cms/admin/dist/App-BlMuZHDa.js:1264`; route `emdash/src/astro/routes/api/content/[collection]/[id]/preview-url.ts`),
  body `{ expiresIn?, pathPattern? }`, default 1 hour, maximum 7 days (`:53`); the path comes from the
  collection's `url_pattern`.
- Token: `base64url(JSON{ cid: "collection:id", exp, iat }).base64url(HMAC-SHA256)` in `?_preview=`
  (`emdash/src/preview/tokens.ts:1-8,125`; `emdash/src/preview/urls.ts:72`). Exported helpers:
  `generatePreviewToken`, `verifyPreviewToken`, `getPreviewUrl`, `buildPreviewUrl`,
  `isPreviewRequest`, `getPreviewToken` (`emdash/src/index.ts:585-593`).
- The request-context middleware verifies the token and scopes the preview to that entry
  (`emdash/src/astro/middleware/request-context.ts:76-84,348`); `getEmDashEntry` then serves the draft
  (`query.ts:1213-1218,1305`).
- `keepDraftsUncached` (`request-context.ts:111-122`): any `_preview` request calls
  `Astro.cache.set(false)`, and a response that served drafts gets `Cache-Control: private, no-store`.
  No noindex helper exists, so the template adds it.
- Secret: `EMDASH_PREVIEW_SECRET` (or legacy `PREVIEW_SECRET`) from the environment wins; otherwise
  one is generated and stored in `options` under `emdash:preview_secret`
  (`emdash/src/config/secrets.ts:19-22,67,333-343`).
- In preview mode `getEmDashCollection` also serves drafts and skips its object cache
  (`query.ts:593-598`), so a draft preview's related posts may include drafts. The response is
  `no-store` and needs the signed link, so no visitor sees them.

**Rationale.** All built in. The fixture-only page is the only way a test can learn a seeded draft's
database id (a ULID made at seed time) without an admin token, and it exists only in the fixture
build, as `header-probe.astro` does.

**Alternatives.** Signing in the test with a hard-coded id: ids are generated at seed time. Using the
admin API from the test: needs a signed-in session through Access.

**What only Don can check.** A signed preview link on production, from the admin's button, before he
publishes each migrated post (quickstart, "Don's steps").

**Phase 9 findings (2026-12-03).**
- The secret reaches EmDash through the Worker's `vars`: `resolveSecrets()` takes `EMDASH_PREVIEW_SECRET`
  from the environment first (`emdash/src/config/secrets.ts:330-343`), and the request middleware verifies
  the token with that value (`request-context.ts:76-84`, `verifyPreview`). Shown on the seeded server: a
  link signed by the fixture page with the `vars` value draws the draft, an altered or expired one is the
  shared 404 (`tests/e2e/posts-preview-seeded.spec.ts`, V2, V3). A secret generated into the database would
  not match the fixture's value, so a passing V2 proves the `vars` entry is the one in use.
- Editor responses (T064): `injectToolbar` marks a response that got the toolbar `Cache-Control: private,
  no-store` and opts the route out of the shared cache (`request-context.ts:177-199`, `optOutOfRouteCache`
  at `:67`); `keepDraftsUncached` does the same for any `_preview` request and for a response that served
  drafts (`:111-122`; the `_preview` check is at `:261` and `:295`). A signed-in editor session needs
  Access, so the editor case is checked on production (T122).
- `Cache-Control: private, no-store` from EmDash lacks `no-transform`, and a junk token gets no
  `Cache-Control` at all, so `src/lib/header-middleware.ts` (the outer middleware, which sees the final
  response) sets `private, no-store, no-transform`, `Cloudflare-CDN-Cache-Control: no-store` and drops
  `Cache-Tag` on every `_preview` request outside `/_emdash/`. No site code sets `Set-Cookie` or `Vary`
  (grep of `src/` and `worker/src/`), and no site code logs a request address.
- Token scope: `getEmDashEntry` returns `isPreview: true` only when the token's id matches the resolved
  entry (`query.ts`, "Preview tokens are item-scoped"), so a valid token for one post shows no draft of
  another.

## R8. The questions API's post text

**Decision.** `/writing/<slug>/question-source.json` becomes a server route that reads the published
post with `getEmDashEntry` (never with a preview token) and builds the source with a Portable Text
version of `prepareQuestionSource`: text from EmDash's `extractPlainText(content)`, code blocks
replaced by `[code example]` as today, capped by `MAX_INPUT_CHARS`, and the hash
`sha256(JSON.stringify([title, summary, JSON.stringify(content)]))`. The Worker entry gives the API an
`ASSETS` stand-in whose `fetch` falls through to the site handler for that one path, so the handler in
`worker/src/questions/handler.ts` is unchanged and the caller still sends only `{ slug, hash }`.

**Evidence.**
- Today the handler reads `env.ASSETS.fetch('/writing/${slug}/question-source.json')`, a prerendered
  file (`worker/src/questions/handler.ts`; `src/pages/writing/[slug]/question-source.json.ts`).
- Spike question 12: an `ASSETS` stand-in that falls back to an in-Worker call to a server route
  built from the slug worked; drafts and unknown slugs answered 404; a real generation ran and ignored
  caller text.
- `extractPlainText(blocks | jsonString)` is exported from `emdash` (`emdash/src/index.ts:735`;
  `emdash/src/search/text-extraction.ts:76`, a wrapper of `@portabletext/toolkit` `toPlainText`).
- `src/lib/worker-entry.ts` already routes `/api/*` to the API and the rest to the site, so the
  stand-in lives there and is unit-tested (`tests/unit/site/worker-entry.test.ts`).

**Rationale.** The handler, its Worker tests, the bucket and the D1 cache stay as they are. The hash
input changes once at the switch (FR-018), so each post's set regenerates once within the bucket.

**Alternatives.** Read D1 from the API router directly: duplicates EmDash's query and draft rule.

## R9. Reading time

**Decision.** Words are counted from `extractPlainText(content)` with the existing `minutesForWords`
rule, moved from `src/lib/markdown/reading-time.ts` (which imports `satteri`) to a satteri-free module,
`src/lib/reading-time.ts`. The Markdown plugin is deleted with the Markdown processor's last post use
(projects still use `project-parts`, so `satteri` stays configured until slice 10).

**Evidence.** `src/lib/markdown/reading-time.ts:12` imports `defineMdastPlugin` from `satteri`; the
roadmap's slice 4 finding is that an on-demand route reaching Sätteri fails to bundle ("Rolldown failed
to resolve @bruits/satteri-wasm32-wasi"). FR-005 asks for one minute of today's figure; the quickstart
compares each migrated post.

## R10. Home and About drawn on request while their content stays in files (clarify risk 1)

**Decision.** Two new on-demand routes, `src/pages/index.astro` and `src/pages/about.astro`, render
the home and About page files with `render()` from `astro:content` exactly as `[...slug].astro` does,
with the section components that need posts (`RecentWriting`, `StartHere`, `CareerTimeline`) now
reading EmDash. `[...slug].astro` leaves those two addresses out of `getStaticPaths()`, so
`prerenderConflictBehavior: "error"` never sees two routes for one address. Every module those routes
import must be Worker-safe: no `node:fs` and no `satteri`.

**Evidence.**
- Today both pages are MDX under `src/content/pages/` served by the prerendered `[...slug].astro`.
- The Sätteri failure in slice 4 came from site modules, not Astro's runtime:
  `node_modules/astro/dist/content/runtime.js` names Sätteri only in a comment; the imports are in
  `src/lib/markdown/reading-time.ts` (via `src/lib/posts.ts`) and
  `src/content/collections/project-rules.ts`. `node:fs` is imported by `src/lib/content/addresses.ts`
  (used by `[...slug].astro` and, through `projectHref`, by `src/lib/reading-paths.ts`),
  `src/lib/content/images.ts`, `src/lib/content/draft-pages.ts` and `src/lib/prune-unreferenced-assets.ts`.
- Astro supports content collections and `render()` in on-demand routes (Astro docs, "Content
  collections > Rendering body content" and "On-demand rendering":
  https://docs.astro.build/en/guides/content-collections/,
  https://docs.astro.build/en/guides/on-demand-rendering/).
- Roadmap slice 5 "Barriers met": the production-only prune step removes `_astro/` files no built
  file names; a server-rendered page with an imported picture meets it (About has three `SideImage`
  pictures).

**Rationale.** The pages keep their file content until slice 9, as the spec says, and gain the
post data path. Splitting the pure parts of `addresses.ts` (`postHref`, `projectHref`) from its
`node:fs` checks removes the known blockers.

**Proof first.** Not every import edge can be proven without a build. The first implementation task
is a build-layer test that runs the production build with the two on-demand routes and checks that
the Worker bundles and that the prune step keeps every image the server code names. **Fallback** if
`render()` of a page file still pulls a Worker-unsafe module: import the compiled MDX module for the
two pages directly (`import Home, { frontmatter } from "../content/pages/index.mdx"`), which carries
no Markdown processor at run time (Astro docs, MDX integration, "Using exported variables":
https://docs.astro.build/en/guides/integrations-guide/mdx/).

**Outcome (2026-12-03, T007).** R10 proof passed, no fallback. `render()` of the page files works on
request: after the `node:fs` checks moved to `twins.ts`, the arithmetic moved to `src/lib/reading-time.ts`
and the post readers behind the home and About sections moved to `src/lib/cms/posts.ts`, a production
build's chunks for both routes reach no `node:fs` and no Sätteri import (the test follows static and
literal dynamic imports, and stops at the server entry's route table, which names every page).
`tests/build/on-demand-routes.test.ts` holds it. The prune step did remove the pictures the two pages
draw (the `_astro` originals of About's award pictures, its feature image, and `src/assets`), so
`src/lib/prune-unreferenced-assets.ts` now keeps by name the pictures the on-demand page files name and
those in `src/assets`; other pictures the server names, a draft project's among them, are still
removed. The sitemap integration still lists `/` and `/about/` (it reads routes, not prerendered files).

**Prune check across every on-request route (2026-12-04).** A production-mode build (`WORKERS_CI=1`,
`WORKERS_CI_BRANCH=main`) lacks 21 files a build without those conditions has: the draft page
`work-with-me/index.html` and 20 `_astro` files. Of the 104 `_astro` names the server code holds, those
20 are the only ones missing: 12 SVGs imported as components (six icons, five project architecture
diagrams and one pipeline diagram), which are drawn inline as `<svg>` and never requested, and 8
project picture originals, whose prerendered project pages name only their resized copies. The built
Worker, seeded with `seed/fixtures.json`, drew 35 on-request addresses (home, About, `/writing/`, the
listing pages, both series, six topics, every seeded post including the one with a table and code
block, and the 404 answers), and all 52 same-origin files they reference answered 200, the originals
behind the 24 `/_image` addresses included. Nothing an on-request page loads was removed.
`tests/build/on-demand-routes.test.ts` (d) now fails if the production build removes any file the
server code names other than those two kinds; with the server-code pass of the prune step taken out
it failed on the post page stylesheet and the EmDash admin and block scripts.

**Alternatives.** Server islands (`server:defer`) for the post lists on prerendered pages: they need
client JavaScript to load, so the lists vanish with JavaScript off (Principle V), and they add a
script to the CSP. Keeping the pages prerendered and rebuilding on publish: decision 2 rejected it.

## R11. Career step and reading-path references (clarify risk 3)

**Decision.** `src/content/collections/career-rules.ts` changes `posts: list("posts", reference("posts"))`
to a list of plain post slugs (lowercase words joined by hyphens, no repeats), and
`src/content/collections/reading-path-rules.ts` changes `post: reference("posts")` to a plain slug.
The cross-file checks that a named post exists are removed (FR-029). At render, each slug is resolved
against published EmDash posts, then through the redirect map (R4), and left out if still missing.
Project references in reading paths stay `reference("projects")` until slice 10.

**Evidence.** `src/content/collections/reading-path-rules.ts:33` and `career-rules.ts:59` (inventory);
`src/lib/career.ts` and `src/lib/reading-paths.ts` call `getPostLookup()` and `getCollection("posts")`.
`reference("posts")` cannot resolve once the posts collection is deleted, so the build would fail.

## R12. Topics from Categories

**Decision.** A pure function, `topicsFromTerms(terms, topics)` in `src/lib/cms/topics.ts`, maps
`entry.data.terms.category` to the site's topic ids: de-duplicated by slug, ordered as today
(series first by `src/config/topics.ts` order), one series marker (the first series in topic-settings
order), and a term with no settings entry is a free-form topic with the term's label. Tags are
ignored. Topic pages list the topics in `src/config/topics.ts` plus every category term in use on a
published post (`getTaxonomyTerms("category", { includeCounts: true })`, `emdash/src/taxonomies/index.ts:287`);
an unknown topic address answers 404, and a known topic with no posts answers as today.

**Evidence.** `src/config/topics.ts` (controlled ids and series flags); decision 12; FR-012; the
`TaxonomyTerm` type `{ id, name, slug, label, ... }` (`emdash/src/taxonomies/types.ts:22`).

## R13. The self-assessment page

**Decision.** `src/pages/interactive/wayfinder.astro`, prerendered (it shows no CMS content,
Principle V), draws a title, an introduction written in the page, a link to the Wayfinder post, then
`SelfAssessment` as today. The post's address comes from one new field in the assessment file,
`post` (the post's address), read by the page, the result's "Read the Wayfinder post" link and the
printable sheet, so no code holds the slug. `client.ts` builds result links on
`/interactive/wayfinder/`. The per-mindset links and per-section addresses are removed (FR-019a), and
the shift `anchor` fields are deleted from the file and its rules.

**Evidence.** `src/components/assessment/SelfAssessment.astro`, `src/lib/assessment/client.ts:160`
(printable sheet), `src/lib/assessment/result-link.ts`, `src/content/assessments/wayfinder.yaml`
(anchors per shift), `src/content/collections/assessment-rules.ts` (inventory C).

## R14. Content migration order and who runs what (clarify risk 6)

**Decision.** The migration follows the roadmap's six steps (see `quickstart.md`, "Order of work").
Agents build and test the code and the CLI changes; Don runs every step against a deployed database:

| Step | Who | What |
|---|---|---|
| A | Agent | CLI: posts with `draft: true` are skipped (the sample post is not migrated, FR-022). Dry run locally against `astro dev` twice; the second run creates nothing. |
| A2 | Agent | Migration source (decision, Phase 13 finding): the CLI reads the post files from `main` in git, not from the branch. Don's script `migrate-posts.sh` fetches `origin/main`, resolves it to one commit and prints it, extracts `src/content/posts` from that commit with `git archive` into a temporary folder and passes that folder as the content root, in both rounds. It takes an optional commit for a later re-run, and after the merge refuses unless a commit that holds the files is named (the merge's first parent is the last one). |
| B | Don | Run the script (the CLI with `--collection posts`) against the **shared preview** first, read the report, check each draft on a preview, make the same hand repairs there as he will on production (or enough that a reviewer can read the post) and publish the four posts in the preview admin. The preview crawl gates the merge and the project stories and the assessment page link to these posts, so `verify` passes only after this, on a re-run of the failed CI job. The shared preview database serves every later pull request's preview once this merges, so the posts stay published there. |
| C | Don | Run it against **production**, on the same commit of `main` the preview run printed (his Admin token, his shell). Four drafts, their pictures and categories arrive. |
| D | Don | Hand repairs in the admin, from the report: the Wayfinder's five Practical Application paragraphs written in, the link to `/interactive/wayfinder/`, the two figures as captioned images, the one code caption, category labels. |
| E | Don | Open each draft's signed preview link (the admin's preview button). It is drawn by the current production template only after the merge, so before the merge he checks the draft in the admin editor and on the branch preview against the preview database; after the merge the signed link on production uses the new template. Publish each. Freeze post edits from here to the merge. |
| F | Agent | Merge-ready PR; Don approves; CI deploys. |
| G | Agent | Address comparison against production (public GETs only) and record the result in the PR. |

**Why `main` and not the branch.** The issue requires the post files to be deleted in the same pull
request as the switch, so the branch holds no post file once Phase 16 is done, and the migration has to
run before the merge. Reading `main` keeps both true: the files are still there until the merge, and the
edit freeze (FR-024b) keeps them unchanged from the production run until the comparison passes. The
alternatives were a copy of the posts kept somewhere else in the repository (a second source of truth that
needs deleting later) and deleting the files after the merge in a second pull request (the issue says
the same one).

**Evidence.** `scripts/migrate-content/cli.ts` (`--collection`, `--dry-run`, `--dev-bypass`, drafts
only, skips existing slugs, no publish call); roadmap "What slice 6 found" (the dry run's repair list:
dropped components 8 in posts, inline HTML 11, one code caption); `docs/operations.md` (agents never
run content scripts against a deployed site); decision 14 (no agent token).

**Note on step E.** Until the merge, production's post pages are prerendered from files and do not
read EmDash, so a signed link on production shows nothing new. The preview of this branch reads the
shared preview database, which holds the preview run (step B). That is where Don sees the new
template on the migrated drafts before the merge. Step B ends with the four posts published in the
preview admin, because the preview crawl follows links to them and gates the merge.

## R15. Tests that read post files move to the seed (clarify risk 7)

**Decision.** Every test that derives expectations from post files is rewritten against the fixture
seed on the 4322 server with fixed expectations, or deleted with what it covered. The seed and the fixture
reading-path and career files gain only the cases a test needs and lacks; `data-model.md` section 5 is the
list (5a for the seed, 5b for the files, which land after the rules take plain slugs). Specs on the
4321 server that open `/writing/...` move their post parts to 4322 (the local content database behind
4321 is empty). See `plan.md`, "Test plan", for the list by layer.

**Evidence.** Inventory D (agent survey of `tests/`); `docs/testing.md` "Servers and the build layout"
and "Real content in tests"; seed contents: 17 published posts, `every-part`, `long-title`,
`text-only`, `fixture-post-01` to `13`, `built-in-blocks`; career step `02-second-role` relates
`every-part` and `text-only`; reading paths name posts by `{ kind: "post", entry: "<slug>" }`.

## R16. Constitution reading for this slice

**Finding.** No amendment is needed for the plan as written; one point is an interpretation Don should
confirm.

- Principle V's first rule ("A public page that shows content from the CMS is rendered by the Worker
  on request") covers the home page and About once they list posts from EmDash.
- The Transition section says "A page stays prerendered until the slice that moves its content." The
  plan reads "its content" as the CMS content the page shows: posts move in this slice, so the two
  pages that show posts move to on-demand now, while their own text stays in files (the "Content in
  files" bullet still governs that text). If Don reads the Transition bullet as "until the page's own
  file moves", the plan conflicts with it for these two pages, and the fix is a PATCH clarification
  through the `speckit-constitution` skill before this PR merges. This plan makes no amendment.
- Principle V's public-route list already names the feed, the sitemap, resized images and "the post
  text the questions API reads"; `/interactive/wayfinder/` is prerendered. Nothing new is server code.
- "One home for each collection": the PR deletes the posts collection's files, schema and validators.

## Astro Docs MCP

The Astro Docs MCP server was available and used for: route caching
(https://docs.astro.build/en/guides/caching/), the cache configuration reference
(https://docs.astro.build/en/reference/configuration-reference/#cache), the cache provider reference
(https://docs.astro.build/en/reference/cache-provider-reference/), and `astro:env` variable types
(https://docs.astro.build/en/guides/environment-variables/#variable-types: public server variables
"end up in your final server bundle", so the build-time `WORKERS_CI_BRANCH` noindex decision in
`src/components/Seo.astro` still holds for on-demand pages on a preview, whose build is its own).
