# Quickstart: validating slice 11 (career steps, reading paths and Now from EmDash; file content removed)

How to prove the slice works, locally and after the deploy, and the order in which Don moves the ten
entries. Contracts: `contracts/home-about-sections.md` (SC, HN, HS, HC, HA, SA rows) and
`contracts/removal-and-tooling.md` (RM, PB, PW, MR, RS rows). Shapes: `data-model.md`. The binding order is
spec FR-021; this page is the working version.

## Prerequisites

- Node from `.nvmrc`; every heavy command runs as `bash scripts/run-guarded.sh <seconds> <cmd...>`
  (`CLAUDE.md`, "Local toolchain"). Whole suites stay with the orchestrator.
- No sibling worktree holding port 4321 (after the port move, this branch's server is on 4321; before it,
  on 4321 and 4322).
- Ask Don before a full `pnpm run verify` locally; the changed-paths tier for this branch is `full`.

## Local checks (agent)

1. Inner loop: the test files a task names, under the guard (for example
   `bash scripts/run-guarded.sh 600 pnpm exec vitest run --project unit tests/unit/cms`). `verify:quick` and other
   whole-suite runs are the orchestrator's.
2. Unit tests of the readers, the assessment module and the absence checks:
   `bash scripts/run-guarded.sh 600 pnpm exec vitest run --project unit tests/unit/cms tests/unit/assessment tests/unit/site/file-content-removed.test.ts`.
3. Production build output (FR-024a): `bash scripts/run-guarded.sh 900 pnpm exec vitest run --project build tests/build/production-build.test.ts`.
   Expected: PB1 to PB3 pass; before the icon change PB2 names the six icon files (research R9).
4. Seeded server (one server, 4321 after the port step):
   `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/home-about-seeded.spec.ts tests/e2e/career-timeline.spec.ts tests/e2e/self-assessment.spec.ts`.
   Expected: every SC, HN, HS, HC and SA row passes with cookie-less requests.
5. Accessibility, visual and budget (orchestrator; whole projects): `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=a11y --project=visual`
   and `bash scripts/run-guarded.sh 900 pnpm run test:budget`. Only `home-now-start-here-*` and
   `career-timeline-*` may be refreshed, Linux through `container` (`.claude/skills/_shared/visual-baselines.md`).
6. Query counts (FR-002a, once): run the seeded server under `wrangler dev` with `EMDASH_QUERY_LOG=1`, request
   `/` and `/about/` once each with no cookie, count the logged queries, record them in `research.md` R5,
   the PR body and the roadmap.
7. Migration CLI dry run against `astro dev` with an empty local database, twice:
   `node scripts/migrate-content/cli.ts --collection career_steps --collection reading_paths --collection now --dev-bypass --content-root <dir>`,
   where `<dir>` is `src/content` of `git archive origin/main src/content/career src/content/reading-paths src/content/now`
   unpacked into a temporary folder. Expected first run: 7 + 2 + 1 drafts; related posts reported missing
   (`relation`) and path items reported missing (`path-item`), because the local database holds no real post
   or project; the Now entry with `open_to` "I'm open to … leaders." and label "Get in touch". Second run:
   nothing created.
8. Absence (SC-007, SC-011): the RM rows run in the unit suite; also
   `git grep -n "4322" -- ':!specs' ':!.specify' ':!docs/emdash-roadmap.md'` prints nothing but binaries,
   and `git grep -n "4322" -- docs/emdash-roadmap.md` prints only lines inside its "Slice 0 results" and
   "Slice N status" sections (spec FR-027).

## Scenarios

| Scenario | Where | Rows |
|---|---|---|
| Home page Now: one of several, draft hidden, "open to" line | seeded 4321 | HN1, HN2, SC4 |
| Start here: four paths, shared position, rename, missing, repeat, draft | seeded 4321 | HS1–HS4 |
| About timeline: newest not present, related posts, http award, categories, JS off | seeded 4321 | HC1–HC5 |
| Self-assessment page and an old result link | seeded 4321 | SA3, SA4 |
| Tags and lifetime on `/` and `/about/` | seeded 4321 | SC1, SC2 |
| A Now edit on production | production, Don | FR-021 step 9 |

## Order of work (no gap on production)

Agents never run a content script against a deployed site and hold no token (decision 14).

1. **Agent:** tests against the fixture seed, committed failing (FR-021 step 1); the new readers, the
   template changes, the assessment module; then the port move as its own commit; then the removals, the
   content files last (FR-023). The gate passes apart from the preview crawl (step 2). The constitution
   amendment is made with the `speckit-constitution` skill in this PR.
2. **Don, backup A:** `bash scripts/operations/backup-content.sh` before any run (FR-020). The script
   records what it made in its own log.
3. **Don, preview round:** in a real terminal, with `EMDASH_PREVIEW_URL` (this branch's preview alias),
   `EMDASH_PREVIEW_TOKEN`, `EMDASH_PREVIEW_HEADERS`, `EMDASH_TOKEN` and `EMDASH_HEADERS` set
   (`docs/operations.md`, "Getting the script through Cloudflare Access"):
   `EMDASH_PREVIEW_URL=https://<alias>-dcc-web.<subdomain>.workers.dev bash scripts/operations/migrate-home-about.sh`.
   It prints the `main` commit it reads, asks for `yes`, writes the 10 drafts to the shared preview database,
   prints the summary and anything to fix by hand, and logs to `.cache/operations/migrate-home-about-<time>.log`.
   Don repairs, reads and publishes the 7 steps, 2 paths and the Now entry in the preview admin. The agent
   then re-runs the PR's failed `verify` job until the preview crawl passes (`gh run rerun <run id> --failed`).
4. **Don, production round (same run, after the pause and its own `yes`):** the same 10 drafts on
   `https://www.doncoleman.ca`, from the same commit. If not in the same sitting:
   `bash scripts/operations/migrate-home-about.sh --production-only` (naming the preview round's commit if
   `main` moved). **Edits to career steps, reading paths and Now are frozen from here until step 8 passes.**
5. **Don, repair, read and publish on production:** each draft against the live home and About pages
   (SC-002) and the accepted differences the agent lists in the PR body (the Now line's full stop and
   apostrophe, research R4). Nothing public changes yet.
6. **Agent, reference (public GETs only):**
   `node scripts/site-check/cli.ts capture --base https://www.doncoleman.ca --sitemap /sitemap.xml --redirects-config --out specs/057-last-content-from-emdash/reference`,
   committed with the `main` commit it was taken against; recaptured if `main` moves before approval. The
   reference commit is the PR's final push; auto-merge is armed only after it. **Don, backup B.**
7. **Don:** approves once the entries are published on production, the reference is committed, both backups
   are taken and the `[PREVIEW-CHECK]` items are ticked; auto-merge lands it.
8. **Agent, after the deploy:**
   `node scripts/site-check/cli.ts compare --base https://www.doncoleman.ca --reference specs/057-last-content-from-emdash/reference`;
   the result on the merged PR and in "Slice 11 status" through a docs-only follow-up PR (FR-031). A mismatch:
   Don chooses a same-day fix-forward or a revert. The freeze ends when it passes.
9. **Don, production check:** change one Now topic in the admin, publish, and see it on `/` within a minute
   (6 at most); a second request is a cache hit.

## Preview checks for the PR body

- `[PREVIEW-CHECK]` On this branch's preview, the home page's Now and Start here and the About timeline read
  as on production today, in both themes (SC-002), with the accepted differences listed.
- `[PREVIEW-CHECK]` Publishing a change to a Now topic, a reading path and a career step in the preview admin
  shows on the preview within a minute; unpublishing a path and a step removes them.
- `[PREVIEW-CHECK]` The self-assessment page and a result link made on production today open the same result
  on the preview.

Don's own steps (backups, rounds, repairs and publishing, approval, the post-merge production check) are
listed in the PR body under their own heading, not as preview checks.

## Rollback

Spec FR-021b. After the preview round: delete the preview drafts or roll the preview database back
with Time Travel. Before the merge: delete the drafts, or restore production to backup A (B once published).
After the merge: revert the merge in a normal PR (files, readers, packages and lockfile, pruning, harness,
tests and the 4322 server come back from Git; the entries stay in the content database but nothing reads
them), copying back by hand any Now, path or step changed in the admin since, and the constitution amendment
reverts with it (5.0.0 again). After slice 12 merges, reverting this slice alone is not supported. Slices 8
to 10 do not depend on this slice. The freeze and its exceptions (an urgent Now edit, a broken freeze) are
spec FR-021a.
