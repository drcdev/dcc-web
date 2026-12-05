# Bug Verification: Post body pictures unresized, sharing image not converted

- **Slug**: post-pictures-unresized
- **Tested**: 2026-12-05
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified (local; production symptoms are PREVIEW-CHECK)

## Summary

The fix holds locally. Reproducing tests go red when the fix is reverted and green with it. The render-time helper degrades safely (no provider, throw, no record, sized block, duplicate refs) and copies only width and height, so no inline style can result.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Targeted suites | `run-guarded.sh 600 pnpm exec vitest run tests/unit/cms tests/unit/migrate-content tests/component/post` | pass | 30 files, 309 tests |
| Revert proof, sharing image | `format: "jpeg"` -> `"jpg"` in PostLayout.astro | red as expected | P6 failed; restored |
| Revert proof, PostBody wiring | fillImageSizes call replaced by a plain copy | red as expected | PostBody sizing test failed; restored |
| Revert proof, helper | `fillImageSizes` returns unchanged copy | red as expected | 3 body-images tests failed; restored |
| Lint | `pnpm run lint` | pass | exit 0 |
| Typecheck | `pnpm run typecheck` | pass | exit 0 |
| Production reproduction | not possible locally | not-run | no deployed access |

## Code review notes

- Missing provider: lookup undefined, content copied unchanged. Lookup throwing (including synchronously in the wrapper), or no record or size: block unchanged (try/catch inside the helper).
- A block with both width and height is skipped before any lookup. Duplicate refs are de-duplicated through a Set, one lookup each.
- Only `width` and `height` are spread onto the block; no placeholder or style fields.
- Migration: size spread is `{}` when the upload returns no width or height, so the block is still `{...block, asset}`.

## Residual Risks

- Real EmDash media provider `get` shape and the production `/_image` srcset and `image/jpeg` og:image are unverified here (PREVIEW-CHECK items in fix.md).
- Each post render now costs one media lookup per distinct unsized body picture.

## Recommendation

Close locally; Don confirms the two preview checks.
