# Chore plan: long-stale-window (no issue)

## Goal

Raise the edge cache's fresh lifetime (`maxAge` in `CACHE_LIFETIME`, `src/config/cache.ts`) from 5 minutes
to 7 days (604,800 seconds) and its stale-while-revalidate window (`swr`) from 60 seconds to 30 days
(2,592,000 seconds). A visitor who arrives after the 7 fresh days then gets the stored copy at once while Cloudflare draws a fresh one in the background
(the behaviour Don knows as ISR in Next.js), instead of waiting for a full draw. Ad-hoc change, no issue.

## Acceptance

**Before (production, measured 2026-12-11 by the orchestrator with `curl`):** a request after the 5-minute
lifetime waits for a full draw: `cf-cache-status` MISS or EXPIRED, time to first byte 0.22 s to 1.13 s
across `/about/`, `/projects/`, `/writing/all/` and `/interactive/wayfinder/`. A HIT takes about 0.06 s.
The routes send `Cloudflare-CDN-Cache-Control: max-age=604800, stale-while-revalidate=60`.

**Mechanical criteria:**

1. `CACHE_LIFETIME` is `{ maxAge: 604800, swr: 2592000 }`, and every entry of `routeRules` in the built
   Astro config equals it (`tests/unit/site/astro-config.test.ts`, C1).
2. The seeded site's cached routes send `Cloudflare-CDN-Cache-Control` with `max-age=604800` and
   `stale-while-revalidate=2592000` (the three `*-seeded.spec.ts` lifetime assertions).
3. No text in `src/`, `docs/architecture.md` or `docs/operations.md` still says the stale window is one
   minute, or that an unpurged change shows "within 6 minutes": `grep -rn "one more minute\|1 minute of\|1-minute stale\|within 6 minutes\|after 6 minutes" src docs/architecture.md docs/operations.md`
   finds nothing.
4. The gate for the changed paths is green.
5. After the change is live (W3, `[PREVIEW-CHECK]`): a repeat request to a cached page returns
   `cf-cache-status: HIT`, and an edit Don publishes shows at once. UPDATING after the 7 days is not
   checkable soon.

## Scope

**In:** the `swr` value and the comment at the top of `src/config/cache.ts`; the tests that pin 60 s; the
lifetime sentences in `docs/architecture.md` (line 46) and `docs/operations.md` ("After a publish": lines
447-448, 471-473 and 483-484).

**Out:** the route list; the purge behaviour; `tests/unit/site/middleware.test.ts`
line 96, whose `stale-while-revalidate=60` is an input header fixture for the middleware's pass-through, not
a pin of the site's lifetime; historical records (`specs/`, `.specify/chores/`, `docs/complexity-review.md`
row F3, which describes the state at the time of the review).

**Follow-ups (PR body):** the three seeded specs could read the expected lifetime from `CACHE_LIFETIME`
instead of a literal, so a future change edits one test; not done here to keep the change to the value.

## Principles touched

- **I. Tests and the Release Gate.** Behaviour-changing config: W1 changes the unit test in
  `tests/unit/site/astro-config.test.ts` first and sees it fail against `swr: 60`, then changes the value.
  The seeded end-to-end assertions move with it, because they observe the header on the wire. The gate for
  the changed paths decides.
- **IV. Architecture.** "Every cached page has a cache lifetime, so a page a purge missed corrects itself"
  still holds: the fresh lifetime is now 7 days, so a page a purge missed corrects itself only after 7 days (then
  the first request after it is served the stale copy and starts a redraw). The docs say so (W2).
- **III. First-Party Before Custom.** The value goes through Astro's `routeRules` and the Cloudflare
  adapter's cache provider as now; Cloudflare documents asynchronous stale-while-revalidate
  (developers.cloudflare.com/cache/concepts/revalidation/) with no stated upper limit.
- **IX. Accessible, Fast and Private.** Improves speed for visitors arriving after the lifetime.
- **VIII. Cost Ceiling.** No new resource; background redraws replace foreground ones one for one.

## Work items

### W1: Stale window of 30 days, test first

- [x] Change the C1 test in `tests/unit/site/astro-config.test.ts` (title and both `toEqual` values) to
  `{ maxAge: 604800, swr: 2592000 }`, run it under the guard and see it fail. Then set `maxAge: 604800` and `swr: 2592000` in
  `src/config/cache.ts` and rewrite its top comment: fresh for 7 days, then for up to 30 more days the stored
  copy is served at once while a fresh one is drawn in the background; the purge still makes a change show
  at once, and the lifetime bounds what a missed purge can cost at 7 days. Change
  the literals `max-age=300` to `max-age=604800` and `stale-while-revalidate=60` to `stale-while-revalidate=2592000` in
  `tests/e2e/posts-preview-seeded.spec.ts` (line 187), `tests/e2e/projects-seeded.spec.ts` (line 530) and
  `tests/e2e/home-about-seeded.spec.ts` (line 188).
- Files: `src/config/cache.ts`, `tests/unit/site/astro-config.test.ts`, the three seeded specs above.
- Test: existing, changed first, primary layer unit (`astro-config.test.ts`). The seeded Playwright
  assertions are a second layer that already exists and observes the emitted header; they must change in
  step or the gate goes red. Run the unit file, then `verify:quick`, under the guard; the seeded specs run in
  the gate (CI), because they need the 4322 fixture build.

### W2: Docs say the new window

- [ ] `docs/architecture.md` line 46-47: "cached at the edge for 7 days, plus 30 days of
  stale-while-revalidate: after the 7 days the stored copy is served at once while a fresh one is drawn
  in the background". `docs/operations.md` "After a publish": replace "a further 1 minute during which a stale
  copy may be served" (447-448) with the 30-day window; replace "shows within 6 minutes (the 5-minute
  lifetime plus the 1-minute stale window)" and the second "within 6 minutes" (471-473) with: shows only when the 7-day lifetime ends (the first request after it gets the stored copy and starts the
  redraw); a purge or a deploy shows it sooner;
  replace "after 6 minutes, publish it again" (483-484) with "publish it again (a missed purge is not self-correcting for up to 7 days)".
- Files: `docs/architecture.md`, `docs/operations.md`.
- Test: `no behaviour: n/a (documentation)`. Acceptance criterion 3's grep confirms no stale wording.

### W3: Confirm UPDATING on a live cached page [PREVIEW-CHECK]

- [ ] On the preview: `curl -sI <preview>/about/` shows `Cloudflare-CDN-Cache-Control: max-age=604800,
  stale-while-revalidate=2592000`. On production after the deploy: request a cached page twice with `curl -s -o /dev/null -D - -w '%{time_starttransfer}\n'` and confirm the repeat returns `cf-cache-status: HIT`; Don publishes an edit and confirms it shows at once.
- Files: none.
- Test: `no behaviour: n/a (live check; needs the edge cache, which no local or CI run has)`.

Where the check runs (Don's decision, 2026-12-11: production after merge). `docs/operations.md` (lines 37
and 486) says Worker Previews on `workers.dev` are never edge-cached, so the preview cannot return UPDATING
or HIT. Before approval, the preview check only confirms the header reads `stale-while-revalidate=2592000`.
The HIT and publish-shows-at-once checks run on production after the merge (UPDATING needs 7 days). The change is harmless if Cloudflare does not honour
the window for Worker responses (a request after 7 days waits for a draw).

## Risks

- **Cloudflare may not serve stale for cached Worker responses.** The Workers cache page does not state the
  UPDATING behaviour for them. If it does not, a request after the 7 days waits for a draw as today: no
  regression, no gain. W3 finds out.
- **A missed purge now leaves a page stale for up to 7 days with no self-correction.** Purges on publish,
  edit and unpublish are unchanged. A deploy starts from a cold cache because Cloudflare keys the Worker
  cache per version by default, so old HTML never outlives a deploy. Changes that purge nothing (media alt
  text, Tag label renames, restoring a revision) show only after a deploy or when the 7 days end; W2 says so.

## Decisions

- The middleware test's `stale-while-revalidate=60` input header stays: it is a fixture for pass-through,
  not the site's lifetime.
- Seeded specs keep a literal value (changed to 2592000) rather than reading `CACHE_LIFETIME`; the switch
  is a follow-up.
- `docs/complexity-review.md` row F3 and `specs/` are historical and left alone; `docs/testing.md` has no
  pin of the value.
- Three work items: value with tests and comment, docs, live check.
- Don chose on 2026-12-11 to run the UPDATING check on production after the merge; the preview check
  confirms only the header value.
- maxAge 7 days (604800), Don, 2026-12-11 (amendment during W1); the goal's "5 fresh minutes" and the 5-minute wording elsewhere are superseded.
