# Bug Assessment: Post body pictures served full size, sharing image not converted

- **Slug**: post-pictures-unresized
- **Created**: 2026-12-05
- **Re-assessed**: 2026-12-05, after the test phase. The render-time part of the first fix reads sizes through
  `Astro.locals.emdash.getMediaProvider`, which anonymous visitors never have, so the body-picture root cause
  analysis, remediation and test design below are revised. The sharing-image part and the migration-tool part
  stand unchanged. See "Re-assessment (2026-12-05)" first.
- **Source**: https://github.com/drcdev/dcc-web/issues/244 (text passed in by the `/squash` orchestrator; host `github.com`, allowlisted, not re-fetched because the full issue text was supplied)
- **Verdict**: valid (both symptoms reproduced on production, root causes confirmed in the installed code; the first
  body-picture fix is ineffective for anonymous visitors, confirmed in EmDash 1.7.0's source)
- **Severity**: medium

## Report (verbatim or summarized)

> **Post pictures are served full size, and the sharing image is not converted**
>
> Pictures inside a post body are sent as the full-size original file, with no smaller versions for small
> screens. Three posts are affected, with 0.6 to 1.1 MB of body pictures each. The cause is that the migration
> wrote those pictures into the posts without their width and height, and EmDash only resizes a picture when it
> knows both. A post's lead picture and the listing cards are resized correctly.
>
> The sharing image, the one a link preview shows, is also sent as the original file, 2.2 MB for one post. The
> page asks for it in a format name the image service does not recognise, so it sends the original back.
>
> Body pictures should be resized like the lead picture, and the sharing image should be a small JPEG. The
> migration tool should record each picture's width and height, so the project and page migrations in later
> slices do not repeat this.

## Symptom

1. On three live posts every picture inside the body is an `<img src="/_emdash/api/media/file/<key>">` with no
   `width`, `height` or `srcset`, so every screen downloads the original (84 KB to 1.09 MB per picture).
   Expected: a resized WebP `srcset` through `/_image`, like the lead picture.
2. Every post's `og:image` is `/_image?href=<media>&w=1200&h=<h>&f=jpg`, and the endpoint answers with the
   untouched original (2,185,485 bytes of PNG for the Focus Pocus post). Expected: a 1200 px JPEG (the same
   address with `f=jpeg` returns a 71,638-byte `image/jpeg`).

## Reproduction

Reproduced on 2026-12-05 with 14 public GET/HEAD requests to https://www.doncoleman.ca (User-Agent
`site-check/1.0`):

1. `/writing/all/` lists four posts. Fetch each post page.
2. Body pictures (no `srcset`, no size attributes):

   | Post | Body pictures (original bytes) | Total |
   |---|---|---|
   | `building-focus-pocus-…` | `…HEECSV….png` 84,052; `…HEF0C1….png` 493,349 | 0.58 MB |
   | `self-contained-development-for-ghost-themes` | `…HEKF7X….png` 1,093,139 | 1.09 MB |
   | `the-systems-leadership-wayfinder-…` | `…HETFQW….jpg` 356,269; `…HEV3NF….jpg` 369,521 | 0.73 MB |
   | `starting-something-new` | none | — |

   In the same pages the lead picture and the cards are `/_image?...&f=webp` with `width`/`height` and a `srcset`.
   (The orchestrator's note says four posts are stored; only three have body pictures.)
3. Sharing image, Focus Pocus post: `og:image` =
   `/_image?href=https%3A%2F%2Fwww.doncoleman.ca%2F_emdash%2Fapi%2Fmedia%2Ffile%2F01M93HEDP1JJT2QN893NYQ6JV1.png&w=1200&h=800&f=jpg`.

   | Request | Status | Type | Bytes | `ETag` | `cf-cache-status` |
   |---|---|---|---|---|---|
   | `f=jpg` (as the page asks) | 200 | `image/png` | 2,185,485 | `W/"2185485-1796489033789"` (no transform suffix) | BYPASS |
   | `f=jpeg` | 200 | `image/jpeg` | 71,638 | `W/"2185485-1796489033789-w=1200&h=800&f=jpeg"` | MISS |
   | Ghost post, JPEG source, `f=jpg` | 200 | `image/jpeg` | 48,615 (the 2000 px original) | no suffix | BYPASS |

   Both `f=jpg` responses also carry `Content-Disposition: inline` and `Cache-Control: public, max-age=0,
   must-revalidate`: the exact header set of EmDash's "serve the original" fallback (below), not of the
   Cloudflare adapter's endpoints. `jpg` fails for every source, not only PNG.

No new production requests were made in the re-assessment; the production pages are unchanged (the fix is not
merged).

## Re-assessment (2026-12-05)

Checked against EmDash 1.7.0's installed source (`node_modules/emdash/src/`), not taken on trust from the
orchestrator's note.

**Why the first body-picture fix does nothing for visitors (confirmed).**

- `src/astro/middleware.ts:949-1028`: when `isAnonymousPublicPage(...)` is true (no EmDash route, no edit cookie,
  no preview token, no session, no playground; lines 805-817), `locals.emdash` is set to a deliberately partial
  object: `handlePublicPluginApiRoute`, `getPublicPluginRouteMeta`, `collectPageMetadata`,
  `collectPageFragments`, `getPublicMediaUrl`, `storage`. There is no `getMediaProvider`. The full handler object
  with `getMediaProvider: runtime.getMediaProvider.bind(runtime)` (line 1267) is only built on the other branch
  (signed-in, preview, EmDash routes).
- So in `src/lib/cms/PostBody.astro` `provider` is `undefined` for every ordinary visitor (and for the edge cache,
  which stores what an anonymous request rendered), `fillImageSizes(content, undefined)` returns the content
  unchanged, and body pictures stay full size. Only a signed-in editor would see resized pictures.
- The component test passed because it handed the Container API `locals: { emdash: { getMediaProvider } }`
  (`tests/component/post/PostBody.test.ts:38-43`), a shape an anonymous request never has.
- EmDash's module-level loader is no way round it: `getMediaProvider` from `emdash/runtime`
  (`src/media/provider-loader.ts`) calls `entry.createProvider({})`, and the local provider's
  `createMediaProvider` (`src/media/local-runtime.ts:47-52`) starts `if (!db) throw new Error("Local media provider
  requires database connection")`. EmDash's own `Image.astro` (line 133) only calls that loader for non-local
  providers for this reason.
- Confirmed correct from the first assessment: the local provider's `get(id)` (`local-runtime.ts:95-120`) is
  `new MediaRepository(db).findById(id)` and returns `width`/`height`; the migration writes the media id as
  `asset._ref`.

**Where the lead picture's size comes from (it is not filled on read).** `feature_image` has sizes because EmDash
fills image *fields* when the entry is **saved** (`src/emdash-runtime.ts:7320-7375`, `normalizeImageValue` /
`normalizeMediaValue` through `this.getMediaProvider`), and the stored JSON then carries them. Nothing on the read
path fills sizes: the loader (`src/loader.ts`, `normalizeLocalMediaValue`, ~line 553) only derives `id`/`src` for
local media values, and the only `media` join on read is for byline avatars. So there is no read-time EmDash code
path to reuse, and **the post read the site already does cannot carry the sizes**: `getEmDashEntry` returns the
Portable Text exactly as stored. An extra read is unavoidable for the render-time route.

**A render-time source that works for anonymous requests, through public exports.**

- `getDb` from `emdash/runtime` (`src/runtime.ts`, `src/loader.ts:1726`) returns the request-scoped Kysely
  instance from EmDash's request context. On the anonymous branch the middleware builds that context with
  `db: anonScoped.db` (`middleware.ts:1070-1110`; D1 read-replica aware), and EmDash itself documents that
  public pages read site settings and menus through `getDb()` (comment at lines 953-959). The site already uses
  it on public pages: `src/lib/cms/redirects.ts` and the fixture route `tests/fixtures/server/preview-link.ts`.
- `MediaRepository` is exported from the main `emdash` entry (`src/index.ts:25`, `dist/index.d.mts`), next to
  `ContentRepository` and friends. `findById(id): Promise<MediaItem | null>` (`src/database/repositories/media.ts:422`)
  is one primary-key `SELECT` on `media`, and `MediaItem.width`/`height` are `number | null`. This is exactly what
  the local provider's `get(id)` does internally, without the provider wrapper that anonymous requests lack.
- So `new MediaRepository(await getDb()).findById(ref)` is a supported, exported pair that works on an anonymous
  public page in production (Workers + D1). It does not name a table, unlike `redirects.ts`.
- Not chosen: a single batched `selectFrom("media").where("id", "in", refs)` through `getDb()`. One query instead
  of N, but it names EmDash's internal table and columns; `MediaRepository` has no batched by-id read
  (`findIdsByStorageKeys` returns ids only). With N at most 2 today, the public repository wins. If a future post
  ever had many unsized pictures this could be revisited, but every new picture now carries its size (the fixed
  migration and EmDash's admin picker both store it), so N does not grow.

**Extra D1 reads per uncached post render**: one single-row primary-key read per distinct body picture that has an
`asset._ref` and lacks a size, run in parallel: 2 (Focus Pocus), 1 (Ghost themes), 2 (Wayfinder), 0 for every
other post. They run only on an edge-cache miss (Principle V: cached views run no Worker code). Well inside Workers
Free's 50 queries per request and 10 ms CPU (two small row decodes and object copies).

**Coupling risk and how an upgrade break is caught.** The site depends on `getDb()` returning the live connection
on anonymous pages and on `MediaRepository#findById` returning `width`/`height`. A renamed or removed export or a
changed signature fails `pnpm run typecheck`. A behaviour change (for example `getDb` no longer usable on anonymous
renders, or sizes moving elsewhere) is caught by the seeded end-to-end test below, which runs the real middleware
and a real local D1 on an anonymous request. Failures at run time degrade to today's behaviour (the lookup is
wrapped; Principle VI), never to an error page.

**The one-off data repair, weighed honestly.** A repair would rewrite the three posts' stored body blocks with
sizes: a new mode in `scripts/migrate-content/` (the normal mode skips entries that exist) that reads each post
through EmDash's API, looks up each block's media record and updates the entry. For: no runtime code, no runtime
coupling, zero extra reads. Against: it changes published entries, which an agent may not do (Principle III), so
Don must run it himself with a token, against production and again against the shared preview database; each
update creates a revision and may bump the posts' updated date and purge their pages; it is a hand-run step of the
kind Don has asked not to be given, for a gain of at most two cached-miss reads. It also leaves any future
unsized block (any path that writes a block without a size) unrepaired. **Recommendation: the render-time route**
with `getDb` + `MediaRepository`. It is not chosen for being less work (it needs a new fixture harness, below); it
is chosen because it fixes the live posts with no hand-run step and no edit to published content, at a cost that
stays inside the Free plan and the edge cache.

**Can the seeded 4322 server reproduce the bug? Yes, with one fixture-only helper.**

- The seed alone cannot hold the bug state, and this is a hard limit of EmDash 1.7.0's seed format, not just the
  current seed: (1) a `$media` reference inside an image block's `asset` is resolved by `resolveMedia`
  (`src/seed/apply.ts:2431`), which measures the file and returns `width`/`height`, and `resolveValue`
  (`apply.ts:2350-2365`) merges `sanitizeGalleryImages` over the block, which copies them onto it
  (`src/content/converters/gallery.ts:33-46,81-82`), so a seeded `$media` block is always sized; (2) the seed has
  no top-level media section, and every media row it can create (`$media`, a byline `avatar`) gets a ULID made at
  apply time (`MediaRepository.create`, `media.ts:151`), so no other block can name it; (3) `$ref:` maps only
  content-entry seed ids (`apply.ts:1016-1130`). Also, `$media.file` on a Worker has no file system and `$media.url`
  refuses `localhost`, which is why the seed uses `/fixture-media/...` statics today.
- What the seed *can* hold: a plain image block with a fixed `asset._ref` (for example `"fixture-unsized-picture"`)
  and `asset.url` pointing at an existing `/fixture-media/...` PNG, with no `width`/`height`. Portable Text blocks
  without `$media` are stored verbatim.
- The missing piece is one `media` row with that fixed id and a known size. A content write through EmDash's API
  is not available on 4322 (no session; the dev bypass is `astro dev` only, `routes/api/auth/dev-bypass.ts:41`). The
  repository already has the pattern for this: fixture-only server routes copied into the fixture site only
  (`tests/fixtures/server/preview-link.ts`, `getDb()` from `emdash/runtime`, guarded out of production by
  `tests/build/on-demand-routes.test.ts`). A fixture-only `POST` route inserts the row idempotently (insert, or do
  nothing on an existing id), and `tests/e2e/fixture-seed.setup.ts` calls it after `seedComplete` and on its 409
  "already seeded" path.
- Then an anonymous Playwright `request.get` of that post on 4322 runs the real EmDash middleware, the real
  `PostBody`, EmDash's own `Image.astro` and a real local D1. With a 2400 × 1200 record the body `<img>` must carry
  `width="1280"` and `height="640"` (the size fill, then `capWideImages`' 1280 cap). It has no `width` today, and it
  has none with the first fix either (no `getMediaProvider` on that request), so this test reproduces the bug and
  would have caught the first fix.
- What 4322 cannot show: the `/_image` `srcset`. `localhost` is not an allowed image host, so EmDash's
  `canOptimizeImage` (`src/media/responsive.ts:173`) returns false and `Image.astro` draws a plain `<img>` with
  `width`/`height` (`Image.astro:250-262`) (`docs/testing.md`, "What each server holds"). That the sized block then
  gets a WebP `srcset` in production is EmDash's own code path, already proven by the lead picture, and stays a
  `[PREVIEW-CHECK]`.
- The coupling in the helper route (an insert into EmDash's `media` table with a fixed id; `MediaRepository.create`
  cannot take an id) is test-only and fails loudly in the setup project if EmDash changes the table.

## Suspected Code Paths

Sharing image:

- `astro.config.mjs` — `adapter: cloudflare({ imageService: { build: "compile", runtime: "cloudflare-binding" } })`.
  The adapter (`node_modules/@astrojs/cloudflare/dist/utils/image-config.js`) would route `/_image` to its own
  `image-transform-endpoint`, whose `transformStream` maps both `jpg` and `jpeg` (this is why the explore notes
  could not reproduce it). **But EmDash replaces `image.endpoint`** with its own endpoint, and that is what serves
  `/_image` in production.
- `node_modules/@emdash-cms/cloudflare/dist/image-endpoint.mjs` `GET` — for an `href` on
  `/_emdash/api/media/file/<key>` it reads the bytes from R2 and calls `parseTransformParams(url.searchParams)`;
  `if (!images || !parsed.ok) return serveOriginal(source);`. Only non-EmDash sources are delegated to the
  adapter's stock endpoint (`GET$1`).
- `node_modules/emdash/dist/media/image-endpoint.mjs` (source `src/media/image-endpoint.ts`) —
  `ALLOWED_TRANSFORM_FORMATS = ["webp", "avif", "jpeg", "png"]`; `parseTransformParams` returns
  `{ ok: false, message: "Unsupported 'f' (format): jpg" }` for `jpg`, so the endpoint silently streams the
  original with `originalMediaHeaders` (`max-age=0, must-revalidate`, `Content-Disposition: inline`, ETag with no
  fingerprint): matches production byte for byte.
- `src/layouts/PostLayout.astro:53` — `getImage({ ..., format: "jpg" })` before the fix. Fixed in f25d059a.

Body pictures:

- `scripts/migrate-content/write.ts` — body image blocks were written as `{ ...block, asset: { url, _ref } }` with
  no `width`/`height`, and the upload type dropped the sizes EmDash returns. Fixed in f25d059a.
- `node_modules/emdash/src/emdash-runtime.ts:7320-7375` — sizes are filled on **save**, for image *fields* only;
  Portable Text image blocks only get `linkPortableTextFileUrls`.
- `node_modules/emdash/src/loader.ts` — no size fill on read.
- `node_modules/emdash/src/components/Image.astro:84-195` — optimizer path only `if (renderWidth && renderHeight)`.
- `node_modules/emdash/src/astro/middleware.ts:949-1028` vs `1196-1292` — anonymous `locals.emdash` has no
  `getMediaProvider`; only the full branch does.
- `src/lib/cms/PostBody.astro:19-21` (as fixed in f25d059a) — reads `Astro.locals.emdash?.getMediaProvider?.("local")`:
  the wrong source; **this is what must change**.
- `src/lib/cms/body-images.ts` — `fillImageSizes(content, lookup)` (pure, lookup injected) and `capWideImages`:
  correct and reusable as they are.
- `node_modules/emdash/src/runtime.ts` (`getDb`), `src/index.ts:25` (`MediaRepository`),
  `src/database/repositories/media.ts:422` (`findById`) — the public route for the lookup.

## Root Cause Hypothesis

**Sharing image (high confidence, unchanged).** EmDash installs its own `/_image` endpoint for the Cloudflare
adapter. For EmDash media it validates `f` against `webp | avif | jpeg | png` and, on any validation failure, serves
the original file with no error. Astro's `getImage` accepts and emits `f=jpg`, and `PostLayout.astro` asked for
`jpg`. Worth an upstream report; the site fix does not depend on it.

**Body pictures (high confidence, unchanged).** The migration wrote Portable Text image blocks without
`width`/`height`. EmDash fills sizes on save only for image fields, never on read, and its `Image.astro` renders the
raw media URL when it does not know both sizes. The media records do hold the sizes.

**Why the first fix fails (high confidence, new).** It took the sizes from `locals.emdash.getMediaProvider`, which
EmDash 1.7.0 attaches only to signed-in, preview and EmDash-route requests. Anonymous public page requests (every
visitor, and every response the edge cache stores) get a partial `locals.emdash` without it, so the fill never runs
for them. The component test mocked the accessor, so it could not see this.

## Proposed Remediation

**Preferred**:

1. *Sharing image* — **stands as committed** in f25d059a (`format: "jpeg"` in `src/layouts/PostLayout.astro`,
   PostLayout P6 test against EmDash's `parseTransformParams`).
2. *Migration tool* — **stands as committed** (`scripts/migrate-content/write.ts` keeps the upload's
   `width`/`height` and writes them on body blocks; its unit test).
3. *Body pictures at render time* — **change the lookup source only.**
   - New `src/lib/cms/media-sizes.ts` (EmDash may only be imported from `src/lib/cms/`): an exported
     `readMediaSize(id)` that does `new MediaRepository(await getDb()).findById(id)` (`MediaRepository` from
     `emdash`, `getDb` from `emdash/runtime`) and returns `{ width, height }` with `null` mapped to `undefined`.
     Keep it out of `body-images.ts` so that file stays pure and its unit tests load no EmDash runtime. A comment
     names why the provider is not used (absent on anonymous requests; the module-level loader throws for the
     local provider without a database).
   - `src/lib/cms/PostBody.astro`: replace the `Astro.locals.emdash?.getMediaProvider?.("local")` lines with
     `await fillImageSizes(content, readMediaSize)`. Everything else in the component stays.
   - `fillImageSizes` and `capWideImages` stay as committed: distinct refs, parallel lookups, only
     `width`/`height` copied (CSP), any missing record/size or thrown lookup leaves the block as it was. In
     Container API component tests `getDb()` throws outside a request context; the helper's `try` turns that into
     "unchanged", so no mock is needed there.

**Why custom code (Principle IV).** First-party options considered, in order:
- EmDash's save-time `normalizeMediaValue`: covers image fields only, and only on a save; a re-save of published
  posts is a hand-run edit of published content (see the repair, above).
- EmDash's own read path: fills nothing; the loader returns Portable Text as stored.
- `locals.emdash.getMediaProvider` (the first fix): EmDash's own accessor, but absent on anonymous requests.
- `getMediaProvider` from `emdash/runtime`: EmDash's own loader, but the local provider throws without a database.
- Re-picking each picture in the admin: a hand-run repair, ruled out.
- What remains first-party: EmDash's exported `getDb` and `MediaRepository#findById` (the same call the local
  provider makes), EmDash's `Image.astro`, Astro's `getImage` and the `/_image` endpoint. The site's custom part is
  only the glue that copies two numbers onto the block before EmDash's renderer draws it. No Astro feature choice
  changes, so no Astro docs lookup is needed for this fix.

**Alternatives**:
- One-off data repair (Don-run script that rewrites the three posts' blocks): rejected above (hand-run edit of
  published content on two databases, revisions and date bumps, no cover for future unsized blocks).
- One batched `media` query through `getDb()`: fewer reads, but names EmDash's internal table; not needed at N ≤ 2.

**Files likely to change** (next fix phase):
- `src/lib/cms/media-sizes.ts` (new) and `src/lib/cms/PostBody.astro`
- `tests/component/post/PostBody.test.ts` — **remove** the mocked-`getMediaProvider` case (line 38 on); keep the
  two existing width cases
- `seed/fixtures.json` — one body image block in one fixture post (see below)
- `tests/fixtures/server/<name>.ts` (new fixture-only route) and `scripts/build-fixture-site.ts` (copy it)
- `tests/e2e/fixture-seed.setup.ts` — call the route after seeding and on the 409 path
- `tests/build/on-demand-routes.test.ts` — the new route stays out of production builds, like `preview-link`
- a new test in an existing seeded e2e spec (for example `tests/e2e/posts-seeded.spec.ts`)
- `docs/testing.md` — the "Seed images" note (the seed now holds one block naming a media record that the setup
  step creates)

Unchanged from f25d059a: `src/layouts/PostLayout.astro`, `tests/component/post/PostLayout.test.ts`,
`src/lib/cms/body-images.ts`, `tests/unit/cms/body-images.test.ts`, `scripts/migrate-content/write.ts`,
`tests/unit/migrate-content/write.test.ts`.

**Tests to add or update** (one primary layer each):
- *Body pictures, anonymous request — seeded e2e on 4322 (primary, the reproducing test).* Seed: in one fixture
  post that no visual shot, budget or accessibility page names (for example `fixture-post-11`; not `every-part`,
  `built-in-blocks`, `text-only`, `fixture-post-02/05/13`), add an image block with `alt`,
  `asset: { _ref: "<fixed id>", url: "/fixture-media/<existing png>" }` and no `width`/`height`. Setup: the
  fixture-only route inserts a `media` row with that id, a 2400 × 1200 size and the PNG's storage key or file name.
  Test: an anonymous `request.get` of the post (no cookies) and the body `<img>` has `width="1280"` and
  `height="640"`. Red today and red against f25d059a's `PostBody`; green once the lookup uses `getDb`. Layer reason:
  only the real middleware shows what an anonymous request's `locals` and database access are, which is the very
  thing the first fix got wrong; a browser is not needed, a request is enough.
- *`fillImageSizes` — unit (second layer, stays as committed).* Reason: the failure modes (thrown lookup, missing
  record, one lookup per distinct ref, no LQIP copied, no mutation) cannot be produced cheaply on the seeded server.
- *Sharing image — component* (PostLayout P6, as committed). Production `image/jpeg` is a `[PREVIEW-CHECK]`.
- *Migration — unit* (as committed).
- No component test for the lookup: any version of it would have to mock `emdash/runtime` or `locals`, which is the
  mistake being corrected.
- `[PREVIEW-CHECK]` (Don, on the preview once the three posts are published on the shared preview database): a
  body picture on a migrated post is a `/_image` WebP `srcset` with `width`/`height`, viewed signed out (a private
  window), since a signed-in view takes the other middleware branch.

## Risks & Considerations

- **Visual baselines: no change.** The seed change is confined to a post that no visual shot draws
  (`tests/e2e/visual.spec.ts` shoots `every-part`, the listings, `drift`, `/built-in-blocks/` and
  `/writing/built-in-blocks/`). A body picture does not appear on listing cards. The snapshotted built-in-blocks
  image has no `asset._ref`, so the fill skips it and issues no query. A diff would mean the change reached a
  block it should skip.
- **Seed side effects.** Seeded specs and component tests that count the seed's pictures (`docs/testing.md`,
  "Changing the seed") must be checked; run `tests/unit/content-model/fixture-seed.test.ts` (validateSeed plus the
  field check) after the edit. The block's `alt` keeps axe green if the post is ever scanned.
- **Setup idempotence.** The route must succeed on a reused, already-seeded server (insert or do nothing), and must
  never be built into production or the preview deploy.
- **CSP**: copy only `width`/`height` (unchanged).
- **Database reads**: up to two single-row D1 reads per uncached render of the three migrated posts, 0 elsewhere.
- **Signed-in checks mislead.** Any check made while signed in to EmDash takes the full middleware branch; the
  preview check must be done signed out.
- **Edge cache, link previews, upstream** — as before: cached pages refresh within their lifetime or on purge;
  platforms keep old scraped images until re-scrape; EmDash's silent fallback on an unsupported `f` and the missing
  provider on anonymous requests are both worth upstream reports, not filed here.

## Open Questions

None. Judgment calls made in automated mode during the re-assessment: the render-time route with `getDb` +
`MediaRepository#findById` over a one-off data repair (no hand-run edit of published content) and over a batched
raw query (no table coupling in production code); the lookup goes in a new `src/lib/cms/media-sizes.ts` so
`body-images.ts` stays pure; the reproducing test is a seeded e2e on 4322 made possible by a fixture-only route that
inserts one media row with a fixed id, because EmDash's seed format cannot express an unsized block naming a media
record; the fixture post is the fix phase's choice among posts no snapshot, budget or a11y check names.
