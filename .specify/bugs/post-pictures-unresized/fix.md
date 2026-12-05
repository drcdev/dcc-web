# Bug Fix: Post body pictures served full size, sharing image not converted

- **Slug**: post-pictures-unresized
- **Fixed**: 2026-12-05 (round 1 f25d059a; round 2 this commit)
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Round 1 asked for a JPEG sharing image (`format: "jpeg"`), made the migration tool record each picture's size and
added `fillImageSizes` / `capWideImages` for body pictures stored without a size. Its lookup read
`Astro.locals.emdash.getMediaProvider`, which anonymous visitors never have, so it did nothing for them. Round 2 reads
the size through `new MediaRepository(await getDb()).findById(id)` (`src/lib/cms/media-sizes.ts`), which works on an
anonymous request, and replaces the mocked component test with a seeded end-to-end test through the real middleware.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/layouts/PostLayout.astro` | modified (round 1) | `getImage` asks for `jpeg`, a format EmDash's image endpoint accepts |
| `scripts/migrate-content/write.ts` | modified (round 1) | keeps the upload's width and height and writes them on body blocks |
| `src/lib/cms/body-images.ts` | added (round 1) | pure `fillImageSizes` and `capWideImages` |
| `src/lib/cms/media-sizes.ts` | added (round 2) | `readMediaSize(id)`: `MediaRepository#findById` on `getDb()` |
| `src/lib/cms/PostBody.astro` | modified | `fillImageSizes(content, readMediaSize)`; no provider |
| `seed/fixtures.json` | modified | `fixture-post-11` gets one image block naming `fixture-unsized-picture`, no size |
| `tests/fixtures/server/media-record.ts` | added | fixture-only `POST /media-record/`: inserts that media row, 2400 x 1200, or does nothing |
| `scripts/build-fixture-site.ts` | modified | copies the route into the fixture site only |
| `tests/e2e/fixture-seed.setup.ts` | modified | calls the route after seeding and on the 409 path |
| `tests/build/on-demand-routes.test.ts` | modified | the route is absent from the production build and present in the fixture build |
| `docs/testing.md` | modified | "Seed images" note |

## Tests Added or Updated

- `tests/e2e/posts-seeded.spec.ts` "B #244 an anonymous request ..." (seeded e2e, primary): a cookie-less request
  to `/writing/fixture-post-11/` has the body `<img>` at `width="1280"` `height="640"`. Red before the lookup change on
  `Expected pattern: /\swidth="1280"/` against an `<img>` with no width or height; green after.
- `tests/unit/cms/body-images.test.ts` (unit, second layer, unchanged): thrown lookup, missing record, one lookup per
  distinct ref, no mutation; not cheap to produce on the seeded server.
- `tests/component/post/PostBody.test.ts`: removed the case that mocked `getMediaProvider` (it proved nothing); the
  two width cases stay.
- `tests/build/on-demand-routes.test.ts`: the new route follows the `preview-link` guard.
- PostLayout P6 and the migration write unit test: unchanged from round 1.

## Local Verification

- Playwright `--project=sections tests/e2e/posts-seeded.spec.ts` (red run first, then all 27 green).
- Vitest: fixture-seed, PostBody, body-images, no-content-reads, on-demand-routes: pass. `pnpm run lint` and
  `pnpm run typecheck`: clean.
- Not run (orchestrator): the whole unit suite, verify gate, full Playwright.

## Deviations from Assessment

None. The fixture post is `fixture-post-11`: no visual, budget or accessibility spec names it (only listing cards,
which draw its feature image, and the generic seeded listing checks).

## Follow-ups

- `[PREVIEW-CHECK]` signed out: a body picture on a migrated post is a `/_image` WebP `srcset` with `width` and `height`.
- Upstream reports worth filing: EmDash's silent fallback to the original on an unsupported `f`, and the missing
  media provider on anonymous requests.
