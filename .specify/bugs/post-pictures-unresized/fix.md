# Bug Fix: Post body pictures unresized, sharing image not converted

- **Slug**: post-pictures-unresized
- **Fixed**: 2026-12-05
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

The sharing image now asks EmDash's image endpoint for `jpeg` (it accepts only webp, avif, jpeg, png). Body
pictures stored without a size get their width and height from EmDash's media record at render time, and the
migration tool now writes the size the upload returns onto body image blocks.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/layouts/PostLayout.astro` | modified | `format: "jpeg"`, comment names the reason |
| `src/lib/cms/body-images.ts` | modified | new `fillImageSizes(content, lookup)`; copies only width and height |
| `src/lib/cms/PostBody.astro` | modified | fills sizes via `Astro.locals.emdash.getMediaProvider("local").get` before `capWideImages` |
| `scripts/migrate-content/write.ts` | modified | upload type keeps `width`/`height`; body blocks carry them |
| `tests/component/post/PostLayout.test.ts` | updated | `jpg` mirror replaced by EmDash's `parseTransformParams` plus `f=jpeg` |
| `tests/unit/cms/body-images.test.ts` | added tests | `fillImageSizes` cases |
| `tests/component/post/PostBody.test.ts` | added test | wiring and size on the `<img>` |
| `tests/unit/migrate-content/write.test.ts` | added test | body block carries upload size |

## Tests Added or Updated

Each was red on an assertion before the fix (stub `fillImageSizes` returned the content unchanged).
- PostLayout P6: og:image passes `parseTransformParams` and is `jpeg`.
- body-images: fill, once per distinct ref, unchanged cases, no input mutation.
- PostBody: block with `_ref` and no size renders width 1280 / height 640, no inline style.
- write: body block gets width 640 / height 480.

## Local Verification

- Targeted vitest (4 files) under the guard: 67 passed. `pnpm run lint`: clean. `pnpm run typecheck`: 0 errors.
- Not run (orchestrator's gate): verify, build, Playwright.

## Deviations from Assessment

- Image-field values in the migration were not given sizes (the assessment called it optional symmetry; EmDash
  fills them on save). Only body blocks changed.
- No Astro feature usage changed, so no Astro docs citation.

## Follow-ups

- [PREVIEW-CHECK] A body picture on a post shows a `/_image` WebP `srcset` (after the content is published on the preview database).
- [PREVIEW-CHECK] A post's `og:image` returns `image/jpeg` well under 200 KB.
- Report upstream: EmDash silently serves the original for an unsupported `f` such as `jpg`.
