# Bug Verification: Post body pictures served full size, sharing image not converted (round 2)

- **Slug**: post-pictures-unresized
- **Tested**: 2026-12-05
- **Assessment**: ./assessment.md (including "Re-assessment (2026-12-05)")
- **Fix**: ./fix.md (round 1 commit f25d059a, round 2 commit 50292677)
- **Result**: verified

## Summary

Round 1 mocked `locals.emdash.getMediaProvider`, which anonymous requests do not have, so its "verified" proved nothing for visitors. Round 2 reads sizes with `new MediaRepository(await getDb()).findById(id)`. A seeded end-to-end test makes a real anonymous request and sees width 1280 and height 640 on the body picture. With the lookup removed the same test fails on the width assertion, so the test would catch a regression. Production behaviour (real `/_image` srcset on the deployed host) is not exercised here; `localhost` is not an allowed image host.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| 1 Public entry points | read `node_modules/emdash/package.json` exports, `dist/index.mjs`, `src/loader.ts` | pass | `emdash/runtime` exports `getDb`; `emdash` exports `MediaRepository` (v1.7.0). `getDb` uses the request's ALS db or the module-level instance; no `locals.emdash` or session |
| 2 Anonymous e2e test, and red without fix | `playwright test --project=sections tests/e2e/posts-seeded.spec.ts` green 27/27; then `fillImageSizes(content, undefined)` in PostBody.astro: 1 failed (width `1280` expected, img had no width), 26 passed; file restored with `git checkout`, `git status --porcelain` empty | pass | Test uses the `request` fixture with `cookie: ""`, no token or Authorization header, no storageState in the project |
| 3 Fixture-only route | no `src/pages/media-record.ts`; `scripts/build-fixture-site.ts` copies it only in `prepareFixtureSite`; `tests/build/on-demand-routes.test.ts` asserts entry and file absent | pass | The test ran in the vitest batch, no production build needed |
| 4 Failure behaviour | read `fillImageSizes`, `readMediaSize` | pass | `await getDb()` and `findById` sit inside `readMediaSize`, which is called inside `fillImageSizes`' per-lookup try/catch, so a throw or rejection leaves the block as stored. No timeout on a hung read (see risks) |
| 5 Query count | read code | pass | One `findById` per distinct unsized image ref (`Set`); zero when no image is unsized or all are sized (`refOf` skips sized blocks). Top-level image blocks only |
| 6 No inline style | read `fillImageSizes`; `PostLayout.test.ts` and e2e "no drawn body has a style attribute" | pass | Only `width` and `height` are copied |
| 7 Migration tool, sharing image | read `write.ts`; `write.test.ts`; `PostLayout.test.ts` line 301 | pass | Size added only when both numbers are truthy, otherwise the block is unchanged; share image asks `jpeg` (`f=jpeg`) |
| 8 Other specs and fixture-post-11 | grep `fixture-post-11` in tests, scripts, src, seed | pass | Only posts-seeded.spec.ts, fixture-seed.setup.ts, media-record.ts and seed/fixtures.json; no visual, budget or a11y spec names it |
| Vitest | `run-guarded.sh 900 pnpm exec vitest run tests/unit/cms tests/unit/migrate-content tests/component/post tests/unit/site/no-content-reads.test.ts tests/build/on-demand-routes.test.ts` | pass | 32 files, 325 tests, RUN_EXIT=0 |
| Playwright | `--project=sections tests/e2e/posts-seeded.spec.ts` | pass | 27 passed, RUN_EXIT=0 |
| Lint / type-check | `pnpm run lint`; `pnpm run typecheck` | pass | both RUN_EXIT=0 |

## Residual Risks

- The real `/_image` srcset and byte sizes on an allowed host are a preview check, not covered here.
- A slow or hanging `getDb()` or `findById` has no timeout; only a throw is handled.
- Only top-level image blocks are filled; an image nested elsewhere would stay unsized.
- Existing posts get their sizes only at render; the cached page must be re-rendered after deploy.
- The full gate (verify) was not run by this phase.

## Recommendation

Close the bug once the orchestrator's gate is green and the preview check of a migrated post's picture sizes is done.
