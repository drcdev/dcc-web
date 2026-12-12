# Chore plan: long-stale-window (no issue)

## Goal

Raise the edge cache's stale-while-revalidate window (`swr` in `CACHE_LIFETIME`, `src/config/cache.ts`)
from 60 seconds to 30 days (2,592,000 seconds), keeping `maxAge: 300`. A visitor who arrives after the
5 fresh minutes then gets the stored copy at once while Cloudflare draws a fresh one in the background
(the behaviour Don knows as ISR in Next.js), instead of waiting for a full draw. Ad-hoc change, no issue.

## Acceptance

**Before (production, measured 2026-12-11 by the orchestrator with `curl`):** a request after the 5-minute
lifetime waits for a full draw: `cf-cache-status` MISS or EXPIRED, time to first byte 0.22 s to 1.13 s
across `/about/`, `/projects/`, `/writing/all/` and `/interactive/wayfinder/`. A HIT takes about 0.06 s.
The routes send `Cloudflare-CDN-Cache-Control: max-age=300, stale-while-revalidate=60`.

**Mechanical criteria:**

1. `CACHE_LIFETIME` is `{ maxAge: 300, swr: 2592000 }`, and every entry of `routeRules` in the built
   Astro config equals it (`tests/unit/site/astro-config.test.ts`, C1).
2. The seeded site's cached routes send `Cloudflare-CDN-Cache-Control` with `max-age=300` and
   `stale-while-revalidate=2592000` (the three `*-seeded.spec.ts` lifetime assertions).
3. No text in `src/`, `docs/architecture.md` or `docs/operations.md` still says the stale window is one
   minute, or that an unpurged change shows "within 6 minutes": `grep -rn "one more minute\|1 minute of\|1-minute stale\|within 6 minutes\|after 6 minutes" src docs/architecture.md docs/operations.md`
   finds nothing.
4. The gate for the changed paths is green.
5. After the change is live, a request to a cached page more than 5 minutes after it was stored returns
   `cf-cache-status: UPDATING` with a time to first byte close to a HIT (about 0.06 s, well under the
   0.22 s to 1.13 s before), and a request shortly after returns HIT (W3, `[PREVIEW-CHECK]`).

## Scope

**In:** the `swr` value and the comment at the top of `src/config/cache.ts`; the tests that pin 60 s; the
lifetime sentences in `docs/architecture.md` (line 46) and `docs/operations.md` ("After a publish": lines
447-448, 471-473 and 483-484).

**Out:** `maxAge` (stays 300); the route list; the purge behaviour; `tests/unit/site/middleware.test.ts`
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
  still holds: the fresh lifetime is still 5 minutes, and the first request after it starts a redraw. What
  changes is that this first request is served the stale copy, so a missed purge corrects itself from the
  second request after the 5 minutes instead of the first. The docs say so (W2).
- **III. First-Party Before Custom.** The value goes through Astro's `routeRules` and the Cloudflare
  adapter's cache provider as now; Cloudflare documents asynchronous stale-while-revalidate
  (developers.cloudflare.com/cache/concepts/revalidation/) with no stated upper limit.
- **IX. Accessible, Fast and Private.** Improves speed for visitors arriving after the lifetime.
- **VIII. Cost Ceiling.** No new resource; background redraws replace foreground ones one for one.

## Work items

### W1: Stale window of 30 days, test first

- [ ] Change the C1 test in `tests/unit/site/astro-config.test.ts` (title and both `toEqual` values) to
  `{ maxAge: 300, swr: 2592000 }`, run it under the guard and see it fail. Then set `swr: 2592000` in
  `src/config/cache.ts` and rewrite its top comment: fresh for 5 minutes, then for up to 30 days the stored
  copy is served at once while a fresh one is drawn in the background; the purge still makes a change show
  at once, and the lifetime bounds what a missed purge costs to one stale view after the 5 minutes. Change
  the literal `stale-while-revalidate=60` to `stale-while-revalidate=2592000` in
  `tests/e2e/posts-preview-seeded.spec.ts` (line 187), `tests/e2e/projects-seeded.spec.ts` (line 530) and
  `tests/e2e/home-about-seeded.spec.ts` (line 188).
- Files: `src/config/cache.ts`, `tests/unit/site/astro-config.test.ts`, the three seeded specs above.
- Test: existing, changed first, primary layer unit (`astro-config.test.ts`). The seeded Playwright
  assertions are a second layer that already exists and observes the emitted header; they must change in
  step or the gate goes red. Run the unit file, then `verify:quick`, under the guard; the seeded specs run in
  the gate (CI), because they need the 4322 fixture build.

### W2: Docs say the new window

- [ ] `docs/architecture.md` line 46-47: "cached at the edge for 5 minutes, plus 30 days of
  stale-while-revalidate: after the 5 minutes the stored copy is served at once while a fresh one is drawn
  in the background". `docs/operations.md` "After a publish": replace "a further 1 minute during which a stale
  copy may be served" (447-448) with the 30-day window; replace "shows within 6 minutes (the 5-minute
  lifetime plus the 1-minute stale window)" and the second "within 6 minutes" (471-473) with: shows on the
  second request made after the 5-minute lifetime (the first gets the stored copy and starts the redraw);
  replace "after 6 minutes, publish it again" (483-484) with "after 5 minutes and a reload".
- Files: `docs/architecture.md`, `docs/operations.md`.
- Test: `no behaviour: n/a (documentation)`. Acceptance criterion 3's grep confirms no stale wording.

### W3: Confirm UPDATING on a live cached page [PREVIEW-CHECK]

- [ ] On the preview: `curl -sI <preview>/about/` shows `Cloudflare-CDN-Cache-Control: max-age=300,
  stale-while-revalidate=2592000`. On production after the deploy: request a cached page, wait more than 5
  minutes, request it again with `curl -s -o /dev/null -D - -w '%{time_starttransfer}\n'` and confirm
  `cf-cache-status: UPDATING` and a time to first byte near 0.06 s; request once more and confirm HIT.
- Files: none.
- Test: `no behaviour: n/a (live check; needs the edge cache, which no local or CI run has)`.

[NEEDS DECISION] Where the UPDATING check runs. `docs/operations.md` (lines 37 and 486) says Worker
Previews on `workers.dev` are never edge-cached, so the preview cannot return UPDATING or HIT at all.
Options:
1. (Recommended) Check the header value on the preview before approval, and the UPDATING behaviour on
   production after the merge (W3 as written). The change is harmless if Cloudflare does not honour the
   window for Worker responses (a request after 5 minutes waits for a draw, as today), so a post-merge
   check costs nothing to fail.
2. Check UPDATING on the preview as originally asked, accepting it will show no cache status and prove
   nothing.

## Risks

- **Cloudflare may not serve stale for cached Worker responses.** The Workers cache page does not state the
  UPDATING behaviour for them. If it does not, a request after 5 minutes waits for a draw as today: no
  regression, no gain. W3 finds out.
- **A missed purge now costs one stale view after the 5 minutes**, and for a page nobody requests for weeks
  that view can show a copy up to 30 days old (if Cloudflare has not evicted it). Purges on publish, edit
  and unpublish are unchanged, and a deploy still starts with an empty cache. Changes that purge nothing
  (media alt text, Tag label renames, restoring a revision) show on the second request after 5 minutes
  rather than within 6 minutes; W2 says so.
- **The seeded specs run only in the gate.** An implement subagent cannot easily run them locally; CI is the
  gate for them.

## Decisions

- The middleware test's `stale-while-revalidate=60` input header stays: it is a fixture for pass-through,
  not the site's lifetime.
- Seeded specs keep a literal value (changed to 2592000) rather than reading `CACHE_LIFETIME`; the switch
  is a follow-up.
- `docs/complexity-review.md` row F3 and `specs/` are historical and left alone; `docs/testing.md` has no
  pin of the value.
- Three work items: value with tests and comment, docs, live check.
