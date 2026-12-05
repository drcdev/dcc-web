# Quickstart: validating slice 8 (posts from EmDash)

How to prove the slice works, locally and after the deploy, and the order in which Don moves the
posts. Contracts: `contracts/public-routes.md` (R, W, C, V, H rows) and `contracts/post-rendering.md`
(P, B, L, A, Q rows). Shapes: `data-model.md`.

## Prerequisites

- Node from `.nvmrc`; every heavy command runs as `bash scripts/run-guarded.sh <seconds> <cmd...>`
  (`CLAUDE.md`, "Local toolchain").
- No sibling worktree holding ports 4321 or 4322.
- Ask Don before a full `pnpm run verify` locally (memory: parallel gates crash his machine); the
  changed-paths tier for this branch is `full`.

## Local checks (agent)

1. Inner loop: `bash scripts/run-guarded.sh 600 pnpm run verify:quick` — lint, types, unit,
   component and Worker tests, and the build.
2. Build-layer proof of the on-demand home and About routes and the prune step (research R10):
   `bash scripts/run-guarded.sh 900 pnpm run test:build -- <the new build test file>`. Expected: the
   Worker bundles, and every `_astro/` image the server code names survives the production prune.
3. Seeded server: `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections`.
   Expected: the post, listing, topic, series, feed, sitemap, draft, preview-link, redirect,
   home and About rows pass against the seed.
4. Accessibility, visual and budget on the moved templates:
   `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=a11y --project=visual` and
   `bash scripts/run-guarded.sh 900 pnpm run test:budget`. Visual: only the shots this slice moves are
   refreshed (`.claude/skills/_shared/visual-baselines.md`), Linux baselines through `container`.
5. Migration CLI dry run (research R14 step A): against `astro dev` with an empty local database,
   `node scripts/migrate-content/cli.ts --collection posts --dev-bypass --content-root <dir>` twice, where
   `<dir>` is the `src/content` folder of an extract of `main` in git (`git archive origin/main src/content/posts`
   unpacked into a temporary folder; the branch no longer holds the files, and Don's script reads `main` the same way). Expected: four drafts
   and their pictures the first time, nothing the second time, the sample post skipped, and a report
   listing the Wayfinder's dropped components and the one code caption.

## Scenarios (what each proves)

| Scenario | Where | Expected | Rows |
|---|---|---|---|
| Open each seeded post | 4322 | every part of the post page, cache headers with `posts` and the id tag | R1, P1–P11, C2–C4 |
| Listing, all-posts pages 1 and 2, page 3 | 4322 | 12 a page, order, page 3 is 404 | R2, R3, L1 |
| Series and topic pages, an unknown topic | 4322 | right posts, unknown 404 | R4, R5, P9 |
| Feed and sitemap | 4322 | published only, every listing page and post, no draft | R6, R10, R11, V1 |
| Draft address without a link | 4322 | 404; absent from every list | V1 |
| Signed preview link from the fixture-only page | 4322 | draft drawn, `noindex`, no panel, `no-store`; altered token → 404 | V2, V3, C5 |
| Old fixture address | 4322 | 301 to the new address | R13 |
| Home and About | 4322 | Start here and the career step show the renamed post under its new address and title; the missing and draft slugs left out | R8, R9, L4 |
| Question source of a published post, a draft and with `_preview` | 4322 | 200 / 404 / published text only | R7, Q1–Q3 |
| Questions panel journey (stubbed API) | 4322 | as today | P10 |
| Assessment page journey and result link | 4322 | result, one post link, sheet address | R12, A1–A6 |
| Built-in blocks in both themes | 4322 | styled, contrast passes, no CSP violation | B1–B4, H2 |
| `/writing/topics/drift/` | unit (config) and production | the `_redirects` 301 | R14, W1 |

## Order of work (no gap on production)

From `docs/emdash-roadmap.md` "Slices 8 to 11". Agents never run a content script against a deployed
site and hold no token (decision 14, `docs/operations.md`).

The binding version of this order, with what starts and ends each step, is spec FR-024a.

1. **Agent:** tests against the fixture seed (committed failing), then the new data path, on this
   branch.
2. **Don, backup A:** `bash scripts/operations/backup-content.sh` (dump, Time Travel bookmark, media
   copy into `dcc-web-media-backup`), before any migration run (FR-024c). He comments the time and
   bookmark on the PR.
3. **Don, round 1 (one guarded script):** run the migration CLI with `--collection posts` (reading the
   post files from `main` in git: the script prints the commit it read, and both rounds use it) against the
   shared preview database with `EMDASH_PREVIEW_TOKEN`; read each draft on this branch's preview;
   after reading each draft, make the same hand repairs there as on production (or enough that a
   reviewer can read the post) and **publish the four posts in the preview admin**, then re-run the
   failed `verify` job on the PR until the preview crawl passes (`gh run rerun <run id> --failed`, or
   "Re-run failed jobs" on the PR's checks). The crawl gates the merge, and the project stories and
   the assessment page link to these posts. The shared preview database serves every later pull
   request's preview once this merges, so the four posts stay published there. Then run the migration
   against production with `EMDASH_TOKEN`. Both runs create drafts only and print a report,
   whose summary line goes in the PR. The agent writes the script; Don runs it in a real terminal (it
   pauses for typed answers), with each site's Cloudflare Access headers in `EMDASH_PREVIEW_HEADERS`
   and `EMDASH_HEADERS` (`docs/operations.md`, "Getting the script through Cloudflare Access"). **Post
   edits are frozen from the production run until step 8 passes (FR-024b).**
4. **Don, in the admin:** hand repairs from the report (the Wayfinder's five Practical Application
   paragraphs and its link to `/interactive/wayfinder/`, the two figures as captioned images, the one
   code caption as a file name, category labels, any picture the CLI did not upload). The agent
   records each post's reading time on production in the PR first. Don reads each migrated draft side
   by side with production's file version (SC-002) on this branch's preview, which reads the shared
   preview database, and in the production admin's editor.
5. **Don:** publishes the four posts on production. Nothing public changes: production's post pages
   are still built from files.
6. **Agent, reference (public GETs only):** capture the reference set from production with the
   site-check `capture` mode into `specs/054-posts-from-emdash/reference/` (`sitemap-index.xml`, each
   child sitemap it names, and `answers-before.tsv` with status, `Location` and content kind for every
   sitemap address, every `public/_redirects` source, `/writing/rss.xml`, `/sitemap-index.xml`,
   `/robots.txt` and `/writing/sample-everything/`), and commit it to the PR. Recapture if anything
   else deploys to production before the merge. **Don, backup B** (as step 2).
7. **Don:** approves the PR once the ready-to-merge conditions in FR-024a step 7 hold and the
   `[PREVIEW-CHECK]` items are ticked; auto-merge lands it; CI deploys.
8. **Agent, after the deploy has finished (public GETs only):** run the site-check `compare` mode
   against production with `reference/`; record the result for each address in the PR (FR-025,
   FR-025a, SC-001). Any mismatch: fix forward the same day, or revert if a post address is
   not-found and cannot be fixed that day.
9. **Don:** opens a signed preview link on production for a scratch draft (checking it has no
   analytics beacon and no questions panel), checks that a visitor request to the same address
   afterwards, and one after he has viewed a public page signed in, gets the visitor's page (FR-002a),
   sees `Cf-Cache-Status: HIT` on a second visitor request, takes the scratch post from draft to live
   in under 10 minutes (SC-003), checks a publish shows on the post, listing, home and
   About within a minute, times the first uncached view of a post against 2.5 s (SC-006), and
   unpublishes it. He notes the Worker's daily request count in the dashboard after the first week
   (research R2 cost finding). He reports the result as a PR comment or a new issue.

## Preview checks for the PR body

The full list is every `[PREVIEW-CHECK]` task in `tasks.md`; these are the ones on the branch preview.

- `[PREVIEW-CHECK]` A publish, edit and unpublish in the preview admin show on the post page, listings, home,
  About, feed and sitemap on the next request (previews are never cached; the cache timing is Don's
  production check, step 9).
- `[PREVIEW-CHECK]` Each migrated post on this branch's preview reads well in both themes (code with
  file names, tables, captioned pictures), against the file version (SC-002).
- `[PREVIEW-CHECK]` Reading time of each migrated post is within one minute of production's today
  (FR-005), against the figures the agent recorded in the PR body before the migration.
- `[PREVIEW-CHECK]` The Wayfinder post links to `/interactive/wayfinder/`, and the assessment page
  works and links back.
- `[PREVIEW-CHECK]` A signed preview link from the preview admin shows a draft without the questions
  panel.

## Rollback

Spec FR-024d is the binding version. In short: before the merge, delete the drafts or restore
backup A with Time Travel and run the migration again. After the merge, revert the merge in a normal
PR (roadmap "Rollback"): the revert restores the post files and the prerendered pages, and the
EmDash entries stay, unread. Posts created or changed in the admin after the switch must be copied
back to files by hand in that revert PR. After slice 9 merges, slice 8 cannot be reverted alone. A
post damaged in the admin comes back from EmDash's trash or revisions, or from Time Travel (7 days on
Workers Free) or the latest dump, with media from `dcc-web-media-backup` (`docs/operations.md`); Don
runs every restore.
