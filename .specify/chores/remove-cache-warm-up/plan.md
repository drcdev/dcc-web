# Chore plan: remove-cache-warm-up (no issue)

## Goal

Back out the post-deploy cache warm-up that PR #297 added, and keep that PR's other half, the 5-minute fresh
period (`CACHE_LIFETIME = { maxAge: 300, swr: 2592000 }` in `src/config/cache.ts`, its tests and its docs),
exactly as it is. Ad-hoc change, no issue; Don decided it on 2026-12-12.

Why: the warm-up ran on the first production deploy after #297 (build log:
`Cache warm-up: 27 addresses, 27 stored, 0 failed.`), yet all eight pages then requested for the first time from
Vancouver returned `cf-cache-status: MISS` at 0.2 s to 1.1 s. Stored copies are kept per Cloudflare location, a
visitor can arrive at any of many locations, and one build machine cannot cover them. The warm-up costs 30 seconds
per deploy for no gain. Don: not worth trying to cover.

## Acceptance

**Before (`origin/main` at 99b4149b):** `git grep -niI warm -- scripts src tests docs/architecture.md docs/operations.md docs/content-model.md`
finds the warm-up in `scripts/deploy/warm.ts`, `scripts/deploy/production.ts`,
`tests/unit/site/deploy-warm.test.ts`, `tests/unit/site/deploy-production.test.ts`, `docs/architecture.md` (line 49)
and `docs/operations.md` (lines 136-141 and 483). The only other hit is the "Warm orange accent" comment in
`src/styles/global.css`, which is not about the cache and stays.

1. The grep above finds nothing about the cache warm-up (the `global.css` colour comment is the only hit).
2. `git diff 09475ffe^ HEAD -- scripts/deploy/production.ts tests/unit/site/deploy-production.test.ts` is empty.
3. `scripts/deploy/warm.ts` and `tests/unit/site/deploy-warm.test.ts` no longer exist.
4. `git diff origin/main HEAD -- src/config/cache.ts` is empty (`CACHE_LIFETIME` unchanged), and the docs still
   describe the 5-minute fresh period and the 30-day stale window.
5. The docs still say plainly that a deploy starts from an empty cache, so the first visit to each page after a
   deploy is a full draw; no doc claims that one request fills the cache for visitors everywhere.
6. The gate for the changed paths is green.
7. After the merge, the production build log has no `Cache warm-up:` line and the deploy succeeds (W2).

## Scope

- **In:** delete the warm-up module and its test; return the production deploy script and its test to their
  state before `09475ffe`; remove the warm-up sentences from `docs/architecture.md` and `docs/operations.md`.
- **Out:** the 5-minute fresh period and everything PR #297 changed for it (config, seeded specs, the 5-minute
  wording in all three docs, including `docs/content-model.md`, which has no warm-up wording and is not touched).
  The old records `.specify/chores/short-fresh-warm-cache/plan.md` and `.specify/chores/long-stale-window/plan.md`
  are history and stay as written.
- **Follow-ups (PR body):** issue #298 ("Warm the cache for pages a publish purges") rests on the same idea (one
  request fills the cache for everyone); it is Don's to close or keep.

## Principles touched

- **I. Tests and the Release Gate:** this removes code together with the tests that covered only that code, so
  there is nothing to write test-first and no coverage to move. Coverage mapping:
  - `tests/unit/site/deploy-warm.test.ts` (whole file): covered only `scripts/deploy/warm.ts` (sitemap read, one
    GET per address, concurrency limit of 4, host filter, failure counting), which is deleted. Destination: none;
    the behaviour no longer exists.
  - `tests/unit/site/deploy-production.test.ts`, the `describe("deployThenWarm")` block (four tests: a failed
    step never warms; waits, warms once and logs counts; skipped line when the sitemap fails; exit 0 when the
    warm-up throws): covered only `deployThenWarm`, which is deleted. Destination: none. The return of
    `runSteps`'s exit code, which `deployThenWarm` wrapped, is restored as `main` returning `runSteps(steps)`
    directly, as before `09475ffe`.
  - The tests that existed before `09475ffe` for `productionDeploySteps` (branch refusal, Worker name check,
    migrations then deploy) stay unchanged and must pass.
- **IV. Architecture:** `docs/architecture.md` loses the claim that the deploy fills the cache before visitors
  arrive; it keeps the cache lifetime and purge description.
- **VIII. Cost Ceiling:** removes 27+ requests and 30 seconds of build time per production deploy; no new cost.

## Work items

### W1: Remove the warm-up code, its tests and its docs

- [ ] Delete the warm-up and restore the deploy script, then remove the warm-up wording from the docs.
  - Files:
    - delete `scripts/deploy/warm.ts` and `tests/unit/site/deploy-warm.test.ts`;
    - `git checkout 09475ffe^ -- scripts/deploy/production.ts tests/unit/site/deploy-production.test.ts`
      (no later commit touched either file, so this is the exact pre-warm-up state, with a synchronous `main`);
    - `docs/architecture.md` line 47-49: drop the sentence "After each production deploy, the deploy script
      requests every address in the sitemap once, so the new version's empty cache is filled before visitors
      arrive (`scripts/deploy/warm.ts`)." Keep the 5-minute and 30-day wording. Add in its place one plain
      sentence: a deploy starts with an empty cache (Cloudflare keys the Worker cache per Worker version), so the
      first visit to each page after a deploy is a full draw. Re-wrap the paragraph to the file's line width.
    - `docs/operations.md`, Workers Builds section (lines 136-141): delete the whole warm-up paragraph.
    - `docs/operations.md`, "After a publish", the code-or-files item (line 483): drop "The deploy then warms the
      cache: it requests the sitemap's pages once (see Workers Builds)." and end the item with: the first visit
      to each page after the deploy is a full draw. Keep the empty-cache sentence as it is.
  - Test: existing. Run `tests/unit/site/deploy-production.test.ts` under the guard (the pre-`09475ffe` tests
    pass), then `pnpm run verify:quick` under the guard. Docs: `no behaviour: n/a (wording only)`.
  - Done when acceptance 1-5 hold.

### W2: Production deploy log has no warm-up line [PREVIEW-CHECK]

- [ ] After the merge, open the `dcc-web` Workers Builds production build for the merge commit: the deploy
  succeeds and the log has no `Cache warm-up:` or `Cache warm-up skipped:` line.
  - Test: `no behaviour: n/a (live build log, readable only after the merge)`.

## Risks

- **Over-removal of the 5-minute wording.** Commit `18d1b4ca` mixed both halves; W1 removes only the sentences
  quoted above, and acceptance 4 checks `src/config/cache.ts` and the 5-minute wording survive.
- **Top-level `await` reverted.** `main` goes back to synchronous `process.exitCode = main()`, which is how the
  script ran in production before #297; `deploy:production` (`node scripts/deploy/production.ts`) is unchanged.
- **`FALLBACK_ORIGIN` import dropped from the deploy script.** It stays exported from `src/lib/site-origin.ts`
  for its other users; lint flags nothing because the import goes with the code that used it.
