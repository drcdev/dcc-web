# Bug Assessment: Post body pictures served full size, sharing image not converted

- **Slug**: post-pictures-unresized
- **Created**: 2026-12-05
- **Source**: https://github.com/drcdev/dcc-web/issues/244 (text passed in by the `/squash` orchestrator; host `github.com`, allowlisted, not re-fetched because the full issue text was supplied)
- **Verdict**: valid (both symptoms reproduced on production, root causes confirmed in the installed code)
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
- `src/layouts/PostLayout.astro:53` — `getImage({ src: mediaSource(...), width: 1200, height, format: "jpg" })`.
  Astro accepts `jpg`, so `getImage` happily writes `f=jpg` into the URL. The only `format: "jpg"` in `src/`;
  the two `format: "png"` calls (`src/components/page/PageEntry.astro:39`, `src/pages/projects/[slug].astro:61`)
  use build-time local images through the stock path and `png` is on EmDash's list anyway.
- `tests/component/post/PostLayout.test.ts:295` — `expect(url.searchParams.get("f")).toBe("jpg")` locks the bug in.

Body pictures:

- `scripts/migrate-content/write.ts:194-204` — body image blocks are written as
  `{ ...block, asset: { url: item.url, _ref: item.id } }`, with no `width`/`height`.
- `scripts/migrate-content/write.ts:31-35, 142-152` — `mediaUpload` is typed `{ id, url }`. The server
  (`node_modules/emdash/src/astro/routes/api/media.ts:257-312`) runs `enrichImageMetadata`, stores
  `width`/`height` on the media record and returns them in `item` (also on the `deduplicated` path); the
  script's type throws them away.
- `node_modules/emdash/src/emdash-runtime.ts:~7340-7440` — on content create/update EmDash runs
  `normalizeMediaValue` (`src/media/normalize.ts`) on **image fields** (fills `width`, `height`, `storageKey`,
  LQIP from `provider.get(id)`), which is why `feature_image` has sizes although the migration also wrote it
  without them. Image blocks inside a **Portable Text** field are not normalized (only
  `linkPortableTextFileUrls` runs), so they stay as written.
- `node_modules/emdash/src/components/Image.astro:84-195` — `resolveImageMedia(node)` takes `width`/`height`
  from the block, else `asset.width`/`asset.height`; the optimizer (`getImage` → `/_image` srcset) is only used
  `if (renderWidth && renderHeight)`. Otherwise it renders the raw media URL.
- `src/lib/cms/PostBody.astro:22` — `<PortableText value={numberTables(capWideImages(content))} ...>`; EmDash's
  own `Image.astro` draws image blocks. This is the render-time hook point.
- `src/lib/cms/body-images.ts` (`capWideImages`) — already reads `node.width ?? node.asset.width`; it does
  nothing for these blocks because neither is set.
- `node_modules/emdash/src/astro/types.ts:696` — `locals.emdash.getMediaProvider(providerId)` is EmDash's public
  per-request accessor; the `local` provider's `get(id)` (`src/media/local-runtime.ts`) is one primary-key
  `SELECT` on `media` (`MediaRepository.findById`) and returns `width`/`height`.

## Root Cause Hypothesis

**Sharing image (high confidence).** EmDash installs its own `/_image` endpoint for the Cloudflare adapter
(`@emdash-cms/cloudflare/image-endpoint`). For EmDash media it validates `f` against `webp | avif | jpeg | png`
and, on any validation failure, serves the original file with no error. Astro's `getImage` accepts and emits
`f=jpg`, and `PostLayout.astro` asks for `jpg`, so every post's sharing image is the original. The adapter's own
endpoint, which does accept `jpg`, only handles non-EmDash sources, so reading the adapter source alone hides the
cause. `jpeg` works not by luck but because it is on EmDash's allowed list. This is also an EmDash gap (it should
accept Astro's `jpg` alias or fail loudly); worth an upstream report, but the site fix does not depend on it.

**Body pictures (high confidence).** The migration wrote Portable Text image blocks without `width`/`height`.
EmDash fills sizes on save only for image *fields*, not for image blocks inside Portable Text, and its `Image.astro`
renders the raw media URL when it does not know both sizes. The media records themselves do hold the sizes
(EmDash's upload route enriches them, and the lead pictures, uploaded by the same script and normalized from the
same records, render with correct sizes).

## Proposed Remediation

**Preferred**:

1. *Sharing image.* Change `format: "jpg"` to `format: "jpeg"` in `src/layouts/PostLayout.astro`, with a comment
   naming the reason (EmDash's endpoint accepts only `webp | avif | jpeg | png` and serves the original for any
   other value). First-party: Astro's `getImage` plus EmDash's endpoint; no custom code.
2. *Body pictures on the live posts, at render time.* Before `capWideImages` in `src/lib/cms/PostBody.astro`, fill
   `width` and `height` on each top-level `image` block that has an `asset._ref` and lacks either size, from
   EmDash's own media record: `Astro.locals.emdash?.getMediaProvider("local")?.get(ref)`. Put the logic in a pure,
   testable helper in `src/lib/cms/body-images.ts` (for example `fillImageSizes(content, lookup)`), which:
   collects the distinct refs that need a size, looks them up in parallel (`Promise.all`), copies only `width`
   and `height` (never `blurhash`/`dominantColor`: `Image.astro` would turn those into an inline `style`
   placeholder, which the strict CSP forbids), and returns the block unchanged when there is no provider, no
   record, no size or the lookup throws (Principle VI: never fail on content it cannot use). Blocks that
   already carry sizes, and blocks with no `_ref` (the seed's `/fixture-media/...` pictures), cause no lookup.
   EmDash's `Image.astro` then takes its own optimizer path (`/_image` WebP srcset, `sizes` from `capWideImages`'
   1280 px cap), exactly like the lead picture. This repairs the three live posts with no data edit and no
   hand-run step, and it keeps working for any later picture an editor adds without sizes.
3. *Migration tool.* In `scripts/migrate-content/write.ts`, widen the `mediaUpload` return type to
   `{ id; url; width?; height? }` (what EmDash's route already returns), keep it in the `uploads` map, and write
   `width`/`height` on each body image block next to `asset` (and on image-field values too, for symmetry;
   EmDash would fill those itself on save). EmDash measures the picture on upload, so the script needs no
   `sharp` call. If an older server ever returns no sizes, the block is written without them and the
   render-time step still covers it.

**Request cost of step 2.** One extra D1 query per distinct body picture without stored sizes, run in parallel,
each a single-row primary-key `SELECT` on `media`: 2 for Focus Pocus, 1 for Ghost themes, 2 for Wayfinder, 0 for
every other post (and 0 for posts written by the fixed migration or picked in the admin, which store sizes). It
runs only when a post page is rendered, which happens on an edge-cache miss (5-minute lifetime, purged on
publish); cached views run no Worker code (Principle V). CPU is a few object copies and the `getImage` URL
building EmDash already does for the lead picture: well inside 10 ms. Subrequests/queries stay far below 50.

**Why custom code (Principle IV).** First-party options considered:
- EmDash's save-time `normalizeMediaValue`: does not touch Portable Text image blocks, and would only help after
  a re-save, which the owner does not want and which the migration's "already exists" skip prevents.
- Re-picking each picture in the EmDash admin: a hand-run repair step, ruled out.
- EmDash's exported `normalizeMediaValue(value, getProvider)` at render time: first-party, but it also copies
  LQIP fields (CSP risk above) and needs a block ↔ media-value conversion; it is a reasonable alternative if the
  fix phase prefers it and strips LQIP afterwards.
- A single batched query (`WHERE id IN (...)`) through `locals.emdash.db`: EmDash exposes no public batched
  media lookup, so this would couple the site to EmDash's internal `media` table. Rejected for at most two
  parallel primary-key reads.
So the custom part is only the small glue that copies two numbers from EmDash's own public provider onto the
block before EmDash's own renderer draws it; the renderer, the optimizer and the endpoint stay first-party.

**Alternatives**:
- Do the size fill in `src/lib/cms/posts.ts` (`getPostBySlug`) instead of `PostBody.astro`: keeps the component
  synchronous, but posts.ts has no `Astro.locals`, so the provider would have to be passed in; also fills sizes
  for preview renders the same way. Equivalent cost; choose whichever the fix phase finds cleaner.
- Fix only the migration and leave the live posts: does not meet the issue.

**Files likely to change**:
- `src/layouts/PostLayout.astro`
- `src/lib/cms/PostBody.astro`
- `src/lib/cms/body-images.ts`
- `scripts/migrate-content/write.ts`
- `tests/component/post/PostLayout.test.ts`
- `tests/component/post/PostBody.test.ts`
- `tests/unit/cms/body-images.test.ts`
- `tests/unit/migrate-content/write.test.ts`

**Tests to add or update** (one primary layer each, the cheapest that observes the symptom):
- *Sharing image — component* (`tests/component/post/PostLayout.test.ts`, P6): replace the `toBe("jpg")` mirror
  with an invariant: the `og:image` URL's query passes EmDash's own `parseTransformParams` (or
  `isTransformFormat`) from `emdash/media/image-endpoint` and its format is a JPEG. Fails today (`jpg` is
  rejected). No e2e needed: the seeded posts' feature images are `provider: "external"` with no stored size, so
  the seeded server never builds this URL. Production behaviour is a `[PREVIEW-CHECK]`.
- *Body pictures — unit* (`tests/unit/cms/body-images.test.ts`): the fill helper with an inline lookup: a block
  with `_ref` and no size gets the record's `width`/`height`; a block with sizes, one without `_ref`, a missing
  record and a throwing lookup are left unchanged; each distinct ref is looked up once; LQIP fields are not copied.
- *Body pictures — component* (`tests/component/post/PostBody.test.ts`): render a block with `_ref` and no size,
  passing `locals: { emdash: { getMediaProvider } }` to the container; the `<img>` gets the record's size (and the
  1280 cap). Fails today (no `width` attribute). The Container API has no image-service path, so the `/_image`
  srcset itself is a `[PREVIEW-CHECK]` (as T130 already is). This second layer is justified because only the
  component shows the helper is actually wired into `PostBody` and that EmDash's `Image.astro` takes the sizes.
- *Migration — unit* (`tests/unit/migrate-content/write.test.ts:112-135`): the mocked `mediaUpload` returns
  `width`/`height`; assert the body block carries them.
- *Seed*: no change. The seeded pictures are static `/fixture-media/...` files, not EmDash media records, and
  EmDash's seed `$media` path stores sizes itself, so the seed cannot faithfully hold "a media record referenced
  by a block without sizes". The regression is covered by the unit and component tests plus the preview check.

## Risks & Considerations

- **Visual baselines: no change expected.** The only snapshotted body picture (`built-in-blocks-post` and the
  built-in-blocks page) has no `asset._ref`, so the fill step skips it; fixture feature images have no stored
  size, so the sharing-image path is not exercised on the fixture site. No baseline refresh should be needed; a
  diff would mean the helper touched a block it should skip.
- **CSP**: copy only `width`/`height`. Copying `blurhash`/`dominantColor` would make `Image.astro` emit an inline
  `style` attribute. Astro's `layout="constrained"` on the optimizer path is already used by the lead picture on
  production, so no new CSP surface.
- **Database reads**: up to two extra single-row D1 reads per uncached post render today; zero once pictures
  carry sizes. Lookup failures must degrade to today's behaviour, never to an error page.
- **Edge cache**: already-cached post pages keep the old markup until their 5-minute lifetime or a purge;
  the old `f=jpg` sharing URLs are `max-age=0` and not route-cached, so nothing stale lingers.
- **Link previews**: platforms that already scraped the 2.2 MB image keep their copy until they re-scrape.
- **Upstream**: EmDash silently serves the original for an unsupported `f`. Worth reporting upstream (accept
  `jpg`, or answer 400) so another `getImage({ format: "jpg" })` does not regress silently; out of scope here.
- **Preview checks** (`[PREVIEW-CHECK]`, for Don on the preview after the content is published on the shared
  preview database): a body picture on a post shows a `/_image` WebP `srcset`; the post's `og:image` returns
  `image/jpeg` well under 200 KB.

## Open Questions

None. Judgment calls made in automated mode: the render-time fill lives in `PostBody.astro` (alternative noted);
per-picture provider lookups instead of a raw batched query (Principle IV); no seed change; the upstream EmDash
report is suggested, not filed.
