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
   `node scripts/migrate-content/cli.ts --collection posts --dev-bypass` twice. Expected: four drafts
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

1. **Agent:** tests against the fixture seed, then the new data path, on this branch.
2. **Agent:** before the merge, save the last static sitemap from production:
   `curl -s https://www.doncoleman.ca/sitemap-0.xml` → `specs/054-posts-from-emdash/last-static-sitemap.xml`
   (public addresses only), committed with the PR.
3. **Don, round 1 (one guarded script):** run the migration CLI with `--collection posts` against the
   shared preview database with `EMDASH_PREVIEW_TOKEN`, then against production with `EMDASH_TOKEN`.
   Both create drafts only and print a report. The agent writes the script; Don runs it with `!`.
4. **Don, in the admin:** hand repairs from the report (the Wayfinder's five Practical Application
   paragraphs and its link to `/interactive/wayfinder/`, the two figures as captioned images, the one
   code caption as a file name, category labels). He checks each migrated draft on this branch's
   preview, which reads the shared preview database, and in the production admin's editor.
5. **Don:** publishes the four posts on production. Nothing public changes: production's post pages
   are still built from files. **Post edits are frozen from here until the merge.**
6. **Don:** approves the PR after the `[PREVIEW-CHECK]` items; auto-merge lands it; CI deploys.
7. **Agent, after the deploy (public GETs only):** compare every address in
   `last-static-sitemap.xml` and every line of `public/_redirects` against production with the
   site-check crawler; record status and destination for each in the PR (FR-025, SC-001).
8. **Don:** opens a signed preview link on production for a scratch draft, checks a publish shows
   on the post, listing, home and About within a minute, and unpublishes it. He notes the Worker's
   daily request count in the dashboard after the first week (research R2 cost finding).

## Preview checks for the PR body

- `[PREVIEW-CHECK]` Each migrated post on this branch's preview reads well in both themes (code with
  file names, tables, captioned pictures), against the file version (SC-002).
- `[PREVIEW-CHECK]` Reading time of each migrated post is within one minute of production's today
  (FR-005).
- `[PREVIEW-CHECK]` The Wayfinder post links to `/interactive/wayfinder/`, and the assessment page
  works and links back.
- `[PREVIEW-CHECK]` A signed preview link from the preview admin shows a draft without the questions
  panel.

## Rollback

Revert the merge (roadmap "Rollback"): the revert restores the post files and the prerendered pages.
Edits made in the admin after the switch would need copying back by hand. The EmDash entries stay.
