# Chore plan: short-fresh-warm-cache (no issue)

## Goal

Two parts, both approved by Don on 2026-12-12. Ad-hoc change, no issue.

A. Set the edge cache's fresh period back to 5 minutes and keep the 30-day stale window:
`CACHE_LIFETIME = { maxAge: 300, swr: 2592000 }` in `src/config/cache.ts` (it has been `{ maxAge: 604800, swr: 2592000 }` since PR #295).
A fresh hit and a stale hit are equally fast for a visitor, so the 7-day fresh period only saved background
redraws and removed self-correction. With 5 minutes, a copy is fresh for 5 minutes, then served at once for up to
30 more days while a fresh copy is drawn in the background. A page left stale by a missed purge corrects itself on
the first visit after the 5 minutes, and that one visitor sees the old copy.

B. Warm the cache after each production deploy. Cloudflare keys the Worker cache per Worker version, so each
deploy starts with nothing stored, and the first visitor to each page waits for a full draw. Once
`wrangler deploy` of `main` has returned, the production deploy script requests every address in `/sitemap.xml`
once, a few at a time. Cloudflare's Workers cache has two tiers and "the first request for a given cache key
anywhere on Earth populates the upper tier", so one request per page serves visitors everywhere.

## Acceptance

**Before (production, measured by the orchestrator with `curl` on 2026-12-12):** an uncached draw takes 0.2 s to
1.6 s to first byte (12 requests), a HIT about 0.05 s. After the deploy at 06:43 UTC, all six pages checked
returned `cf-cache-status: MISS` on their first request, at 0.48 s to 1.53 s. Routes send
`Cloudflare-CDN-Cache-Control: max-age=604800, stale-while-revalidate=2592000`.

**Mechanical criteria:**

1. `CACHE_LIFETIME` is `{ maxAge: 300, swr: 2592000 }`, and every entry of `routeRules` equals it
   (`tests/unit/site/astro-config.test.ts`, C1).
2. The seeded site's cached routes send `max-age=300` and `stale-while-revalidate=2592000` (the three
   `*-seeded.spec.ts` lifetime assertions), and their titles say 5 minutes with 30 days stale.
3. `grep -rn "604800\|7 days\|7-day\|seven days" src tests scripts docs/architecture.md docs/operations.md docs/content-model.md`
   finds nothing.
4. A unit test with a stubbed `fetch` shows the warm-up reads `/sitemap.xml`, requests each listed production
   address (plus `/`) exactly once with GET, never more than 4 at a time, skips any address on another host,
   counts timeouts and errors as failed without throwing, and reports the counts.
5. A unit test shows the deploy script warms only after every Wrangler step succeeded, and that its exit code
   is the deploy's own whatever the warm-up does (a throwing or failing warm-up still exits 0).
6. The gate for the changed paths is green.
7. After the merge, on production (W5, `[PREVIEW-CHECK]`): once the Workers Builds deploy of the merge commit
   has finished (its log ends with the warm-up's count line), a first request to several pages returns
   `cf-cache-status: HIT`; and a request to a page stored more than 5 minutes earlier returns
   `cf-cache-status: UPDATING` with a time to first byte near the HIT figure (about 0.05 s), and the next
   request returns HIT.

## Scope

**In:** the `maxAge` value and every place PR #295 changed to say 7 days (`git show 39678fdc^2 --stat` and
`git diff fed31fc1 39678fdc`): `src/config/cache.ts` (value and comment), `src/pages/500.astro` (comment),
`tests/unit/site/astro-config.test.ts` (C1), `tests/e2e/home-about-seeded.spec.ts`,
`tests/e2e/posts-preview-seeded.spec.ts`, `tests/e2e/projects-seeded.spec.ts`, `docs/architecture.md`,
`docs/operations.md`, `docs/content-model.md`. A new warm-up module `scripts/deploy/warm.ts`, its call from
`scripts/deploy/production.ts`, their unit tests, and a sentence each in `docs/operations.md` (Workers Builds)
and `docs/architecture.md` (the cache paragraph).

**Out:** the stale window (stays 30 days); the route list and purge behaviour; the preview deploy (previews are
never edge-cached); warming addresses not in the sitemap (the feed, `robots.txt`); historical records (`specs/`,
`.specify/chores/`, `docs/complexity-review.md`); `tests/unit/site/middleware.test.ts`, whose
`stale-while-revalidate=60` is an input fixture.

**Follow-ups (PR body):** warm the pages a publish purges (they stay cold until their first visit); find out why
an uncached draw can take up to 1.6 s; have the three seeded specs read `CACHE_LIFETIME` instead of a literal
(carried over from PR #295).

## Principles touched

- **I. Tests and the Release Gate.** Part A is behaviour-changing config: W1 changes C1 first and sees it fail.
  Part B is deployment-script code: W2 and W3 write their unit tests first with a stubbed `fetch` and a stubbed
  step runner, and see them fail. Primary layer unit for both. The warm-up runs after the deploy, so it can
  neither fail a deploy nor block a merge; a failed warm-up only means a slow first visit.
- **III. First-Party Before Custom.** Cloudflare has no first-party "prefetch into cache after deploy" feature
  for Workers (Cache Reserve and Tiered Cache store what was requested; they do not request it). The warm-up is
  a short script in the deploy command Workers Builds already runs, using Node's built-in `fetch` and the site's
  own sitemap. No package, no new workflow.
- **IV. Architecture.** "Every cached page has a cache lifetime, so a page a purge missed corrects itself"
  holds more strongly: the correction now comes on the first visit after 5 minutes. Deployment stays with
  Workers Builds from `main`; the warm-up only reads public pages.
- **VII. Access and Security.** The warm-up sends GET requests to public addresses on the production host only,
  with no credentials, token or cookie, and drops any sitemap address on another host.
- **VIII. Cost Ceiling.** No new resource. About one request per public page per deploy (well inside the
  Workers Free request allowance) and under a minute of Workers Builds time per production deploy, inside its
  free build minutes. Expected monthly cost: $0. The 5-minute fresh period brings back background redraws for
  visited pages, at most one per page per 5 minutes; at this site's traffic that is far inside the free
  allowance.
- **IX. Accessible, Fast and Private.** The first visitor after a deploy gets a stored copy instead of a draw
  of up to 1.6 s.

## Work items

### W1: Fresh period of 5 minutes, test first

- [x] Change C1 in `tests/unit/site/astro-config.test.ts` (title "one lifetime of 5 minutes with 30 days
  stale-while-revalidate" and both `toEqual` values to `{ maxAge: 300, swr: 2592000 }`), run it under the
  guard and see it fail. Then set `maxAge: 300` in `src/config/cache.ts` and rewrite its top comment: a copy is
  fresh for 5 minutes, then for up to 30 more days it is served at once while a fresh one is drawn in the
  background; EmDash's purge makes a change show at once, and a page a missed purge left stale corrects itself
  on the first visit after the 5 minutes (that visitor gets the old copy). In `src/pages/500.astro` line 13,
  "cached for 7 days" becomes "cached for five minutes". In the three seeded specs, `max-age=604800` becomes
  `max-age=300` (`home-about-seeded.spec.ts` 187, `posts-preview-seeded.spec.ts` 186,
  `projects-seeded.spec.ts` 529) and the titles say "five minutes" where they say "seven days"
  (`posts-preview-seeded.spec.ts` 179, `projects-seeded.spec.ts` 522) and "5 minutes with 30 days stale" where
  they say "7 days with 30 days stale" (`home-about-seeded.spec.ts` 193, 202). The
  `stale-while-revalidate=2592000` lines stay.
- Files: `src/config/cache.ts`, `src/pages/500.astro`, `tests/unit/site/astro-config.test.ts`, the three seeded
  specs above.
- Test: existing, changed first, primary layer unit (`astro-config.test.ts`). The seeded Playwright assertions
  are an existing second layer that observes the emitted header and must move in step; they run in the gate
  (they need the 4322 fixture build).

### W2: Warm-up module, test first

- [ ] Write `tests/unit/site/deploy-warm.test.ts` first (primary layer unit, stubbed `fetch`, no network), see
  it fail, then write `scripts/deploy/warm.ts`. The module exports:
  - `sitemapAddresses(xml: string, origin: string): string[]`: every `<loc>` value, `&amp;` unescaped, kept only
    when its origin equals `origin` (https, same host), with `origin + "/"` added, de-duplicated, in sitemap
    order.
  - `warmCache(options): Promise<{ total: number; ok: number; failed: number; sitemapOk: boolean }>` with
    `origin`, `fetch` (defaults to the global), `concurrency` (default 4), `timeoutMs` (default 15000) and
    `userAgent` (default the plain `cache-warm/1`). It GETs `origin + "/sitemap.xml"`; if that fails or is not
    2xx it returns `sitemapOk: false` and zero counts without throwing. Otherwise it GETs each address with
    `AbortSignal.timeout(timeoutMs)`, at most `concurrency` in flight, reads and discards each body, and counts a
    2xx as ok and any other status, timeout or thrown error as failed. It never throws.
  Tests: the stub records calls; assert the sitemap is read first; each same-host address (and `/`) requested
  once with method GET and the user agent; an address on another host is never requested; the in-flight count
  never exceeds the concurrency (a stub that holds responses on a deferred and tracks the peak); a 500, a
  rejection and a timeout (stub that never resolves, short `timeoutMs`) each count as failed and the function
  resolves; a failed sitemap returns `sitemapOk: false` with no further requests.
- Files: `scripts/deploy/warm.ts`, `tests/unit/site/deploy-warm.test.ts`.
- Test: new-first, primary layer unit.

### W3: Run the warm-up after a production deploy, test first

- [ ] In `tests/unit/site/deploy-production.test.ts`, add tests first for a new exported
  `deployThenWarm(steps, deps): Promise<number>` in `scripts/deploy/production.ts`, where `deps` holds
  `runSteps`, `warm` (returns the counts), `wait(ms)` and `log`. See them fail, then write it and make `main`
  async and call it with the real `runSteps`, `warmCache({ origin: FALLBACK_ORIGIN })` (the production address
  from `src/lib/site-origin.ts`), a 30-second `wait` and `process.stdout.write`. Behaviour: run the steps; if
  they return non-zero, return that code and never warm; otherwise wait 30 s (so the new version has reached
  Cloudflare's network), call `warm`, log one line such as
  `Cache warm-up: 42 addresses, 42 stored, 0 failed.` (or `Cache warm-up skipped: the sitemap did not load.`),
  and return 0. A `warm` that throws or rejects is caught, logged in one plain line without the error's stack,
  and still returns 0. Tests: a failed step returns its code and `warm` is not called; a successful deploy calls
  `wait` then `warm` once and returns 0; a rejecting `warm` returns 0 and logs; a warm with failures returns 0.
  The existing `productionDeploySteps` tests stay as they are. Update the header comment of `production.ts` to
  name the warm-up.
- Files: `scripts/deploy/production.ts`, `tests/unit/site/deploy-production.test.ts`.
- Test: new-first, primary layer unit.

### W4: Docs say 5 minutes and the warm-up

- [ ] Rewrite each sentence PR #295 changed (`git diff fed31fc1 39678fdc -- docs`) to the 5-minute period:
  - `docs/architecture.md` 46-48: cached at the edge for 5 minutes, plus 30 days of stale-while-revalidate:
    after the 5 minutes the stored copy is served at once while a fresh one is drawn in the background. Add:
    after each production deploy, the deploy script requests every sitemap address once, so the new version's
    empty cache is filled before visitors arrive (`scripts/deploy/warm.ts`).
  - `docs/content-model.md` 300-301: if a purge is missed, the menu change shows on the first visit after 5
    minutes (that visit still gets the old copy); drop "take up to 7 days, so save the menu again".
  - `docs/operations.md` "After a publish": the opening (fresh for 5 minutes, then up to 30 days served at once
    while a fresh copy is drawn); the purge-nothing item (alt text and Tag renames show on the request after the
    background redraw that the first visit after 5 minutes starts; drop "only when the 7 days end"); the
    revision and media item ("until its 7-day cache lifetime ends or the next deploy" becomes "until the first
    visit after 5 minutes has drawn a fresh copy"); the purge-rate item (a missed purge corrects itself on the
    first visit after 5 minutes; publishing again makes it show at once). In "Workers Builds", add that
    `deploy:production`, once Wrangler's deploy has returned, waits 30 s and then requests every address in
    `/sitemap.xml` once (four at a time, GET, production host only), logs the counts, and never fails the
    deploy; a failed warm-up means only a slower first visit. Add to the deploy item under "After a publish"
    that the deploy warms the sitemap's pages.
- Files: `docs/architecture.md`, `docs/content-model.md`, `docs/operations.md`.
- Test: `no behaviour: n/a (documentation)`. Acceptance criterion 3's grep confirms no 7-day wording.

### W5: Confirm HIT after the deploy and UPDATING after 5 minutes on production [PREVIEW-CHECK]

- [ ] Before approval, on the preview: `curl -sI <preview>/about/` (with the Access service token) shows
  `Cloudflare-CDN-Cache-Control: max-age=300, stale-while-revalidate=2592000`. After the merge, on production:
  wait for the "Workers Builds: dcc-web" check on the merge commit to finish and its log to show the
  `Cache warm-up:` line; then request `/`, `/about/`, `/projects/`, `/writing/all/` and
  `/interactive/wayfinder/` once each with
  `curl -s -o /dev/null -D - -w '%{time_starttransfer}\n'` and confirm `cf-cache-status: HIT` on the first
  request. More than 5 minutes after the warm-up, request one page and confirm `cf-cache-status: UPDATING`
  with a time to first byte near 0.05 s, then request it again and confirm HIT.
- Files: none.
- Test: `no behaviour: n/a (live check; needs the production edge cache and the Workers Builds deploy, which no
  local or CI run has)`. Previews on `workers.dev` are never edge-cached, so only the header is checkable before
  the merge.

## Risks

- **Purge after publish leaves the purged pages cold.** A publish purges its tags, and each purged page waits
  for a full draw on its first visit. Not in scope; follow-up.
- **An uncached draw takes up to 1.6 s, unexplained.** The warm-up hides it after a deploy, not after a purge or
  eviction. Follow-up.
- **The warm-up may reach an edge still on the old version.** `wrangler deploy` returns once the version is
  deployed, but it reaches Cloudflare's network over a few seconds. The 30-second wait covers that; a request
  that still lands on the old version only warms a cache no visitor will read, and that page is drawn on its
  first visit as today.
- **Cloudflare may challenge requests from the build machine.** If the zone's bot protection blocks a plain
  client from Cloudflare's build network, every request counts as failed and the log line says so. No
  regression: pages are drawn on first visit as today. W5's log check finds out.
- **Upper-tier reach is Cloudflare's stated behaviour, not measured here.** If a visitor far from the build
  machine still sees MISS, the warm-up helps only the nearby region. W5 checks from Don's location.
- **More background redraws.** A visited page is redrawn in the background at most once per 5 minutes, which
  reads the database; at this site's traffic that stays far inside the D1 and Workers free allowances.

## Decisions

- **Warm-up mechanism: a step at the end of `scripts/deploy/production.ts`.** It runs in the Workers Builds
  deploy command right after `wrangler deploy` returns, so it knows the new version is deployed, needs no
  trigger, token or second workflow, and already has a tested home. A GitHub Actions workflow on the Workers
  Builds check run would add a second workflow, depend on another app's check-run event reaching Actions, and
  start later, for no gain. Not a genuine fork for Don; no `[NEEDS DECISION]`.
- The warm-up never changes the deploy's exit code and is skipped when any Wrangler step fails.
- Polite defaults: 4 requests at a time, 15-second timeout each, GET only, user agent `cache-warm/1`, the
  production origin from `FALLBACK_ORIGIN`, addresses on other hosts dropped. The home page `/` is always
  warmed even if the sitemap does not list it; `/sitemap.xml` is warmed by being read.
- A 30-second wait after the deploy before warming, injectable so tests do not wait.
- The sitemap is a single `urlset` (`src/lib/cms/sitemap.ts`), not an index; the per-collection route only
  redirects or 404s, so the warm-up reads one file.
- Seeded specs keep literal values (now `300`); switching them to `CACHE_LIFETIME` stays a follow-up.
- Five work items: value with tests and comments, warm-up module, deploy-script call, docs, live check.
