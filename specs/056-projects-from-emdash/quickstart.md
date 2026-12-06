# Quickstart: validating slice 10 (project stories from EmDash)

How to prove the slice works, locally and after the deploy, and the order in which Don moves the six
stories. Contracts: `contracts/public-routes.md` (PR, PW, PC, PV, PH rows) and
`contracts/project-rendering.md` (PS, PB, PI, PH-S rows). Shapes: `data-model.md`. The binding order is
spec FR-024; this page is the working version.

## Prerequisites

- Node from `.nvmrc`; every heavy command runs as `bash scripts/run-guarded.sh <seconds> <cmd...>`
  (`CLAUDE.md`, "Local toolchain"). Whole suites stay with the orchestrator.
- No sibling worktree holding ports 4321 or 4322 (slice 9 may be running beside this one).
- Ask Don before a full `pnpm run verify` locally; the changed-paths tier for this branch is `full`.

## Local checks (agent)

1. Inner loop: `bash scripts/run-guarded.sh 600 pnpm run verify:quick`.
2. Build-layer proof that the on-demand project routes bundle with no `node:fs` and no Sätteri import
   (research R12): `bash scripts/run-guarded.sh 900 pnpm run test:build -- tests/build/on-demand-routes.test.ts`.
3. Seeded server: `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/projects-seeded.spec.ts tests/e2e/projects-preview-seeded.spec.ts tests/e2e/home-about-seeded.spec.ts`.
   Expected: every PR, PV, PC, PS, PB, PI and PH-S row passes, with requests that send no cookies.
4. Accessibility, visual and budget on the moved templates:
   `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=a11y --project=visual` and
   `bash scripts/run-guarded.sh 900 pnpm run test:budget`. Only the moved shots are refreshed (the Projects
   page rows, the story page with its new header, the retired header, the home page's Start here if it
   moves), Linux baselines through `container` (`.claude/skills/_shared/visual-baselines.md`).
5. Migration CLI dry run against `astro dev` with an empty local database, twice:
   `node scripts/migrate-content/cli.ts --collection projects --dev-bypass --content-root <dir>`, where
   `<dir>` is `src/content` of `git archive origin/main src/content/projects` unpacked into a temporary
   folder. Expected first run: 6 drafts (no `_template`), 7 media files uploaded (the 6 list pictures; each story's placed photo is its list picture, except Cadence's, which is a second file), each
   photo placed after its part's heading with width and height, themes as Tags, `tempo` linked to `cadence`,
   and a report listing 6 diagrams to upload (each with its part and description) and Focus Pocus's
   unplaced `packing-list.png`. Second run: nothing created.
6. Model step against the same local database: `node scripts/operations/project-model.ts --dev-bypass`
   (or through the round script's test stub). A fresh local database already carries the new label and the
   section from the seed (the section as a theme-provided one, which the API refuses to delete), so first
   put the old label "Problem" back with a `PUT` that sends the stored validation. Expected: the label
   changes and the pattern and limit read back unchanged; the section is reported present; a second run
   reports the label already set and changes nothing. The section's creation path is checked by the unit
   test, and its `POST` body by a one-off create and delete of a scratch section.

## Scenarios (what each proves)

| Scenario | Where | Expected | Rows |
|---|---|---|---|
| Open each seeded published story, no cookies | 4322 | header order, build links, body, invitation, navigation; `projects` and id tags | PR1, PS1–PS10, PB1–PB8, PC2, PC3 |
| `every-setting` (demo and stand-in) | 4322 | demo drawn, stand-in left out | PS3 |
| `retired`, `retired-named`, `retired-to-draft` | 4322 | linked replacement; named with https link; note with no replacement | PS4 |
| `/projects/` | 4322 | 6 rows newest first, filter per the fixture threshold | PR2, PI1–PI4 |
| `/projects/draft/` and a list search | 4322 | 404; absent from index, navigation, sitemap, Start here | PV1 |
| Signed preview link (fixture page) for `draft`; altered token | 4322 | draft drawn, `noindex`, `no-store`; 404 | PV2, PV3, PC4 |
| `/projects/fixture-old-project/` | 4322 | 301 to `/projects/minimal/` | PR6 |
| Home with `fixture-path-two` | 4322 | Start here names `minimal` under its current title via the rename | PR3, PH-S1, PH-S2 |
| `/sitemap-writing.xml` | 4322 | lists `/projects/` and the 6 published projects, no draft | PR4 |
| `run_worker_first`, `CACHE_ROUTES` | unit (config) | PW1, PC1 | PW1, PC1 |
| `/projects/tempo/privacy` | production after deploy | 301 to `/privacy/tempo/` | PR7 |

## Order of work (no gap on production)

Agents never run a content script against a deployed site and hold no token (decision 14).

1. **Agent:** tests against the fixture seed, committed failing; then the new data path and templates. The
   seeded tests and the gate pass on the branch apart from the preview crawl (FR-024 steps 1 and 2).
2. **Don, backup A:** `bash scripts/operations/backup-content.sh` before any run (FR-023). The script
   records what it made in its log; nothing is written into the PR by hand. (The round script below logs
   its lines the same way.)
3. **Don, preview round (`scripts/operations/migrate-projects.sh`, round 1):** in a real terminal, with
   `EMDASH_PREVIEW_URL` (this branch's preview alias), `EMDASH_PREVIEW_TOKEN`, `EMDASH_PREVIEW_HEADERS`,
   `EMDASH_TOKEN` and `EMDASH_HEADERS` set (`docs/operations.md`, "Getting the script through Cloudflare
   Access"). The script prints the commit of `main` it reads, then on the preview: applies the
   problem-line label (reads back the rule), creates the `project-story` section if absent, runs the
   migration, and prints one line for each. Don then, in the preview admin: uploads the six diagrams
   through each story's `diagram` field and places each in its Build part with its description as the
   caption (the report lists them), corrects theme labels, and publishes the six stories. The agent then
   re-runs the PR's failed `verify` job until the preview crawl passes (`gh run rerun <run id> --failed`). The stories
   stay published there. The script asks for a typed `yes` before each round and pauses before production,
   and writes its lines to `.cache/operations/migrate-projects-<time>.log`. If Don answers anything but
   `yes` at that pause, or `main` has moved, he runs `bash scripts/operations/migrate-projects.sh
   --production-only` later (naming the preview round's commit if `main` moved), as `docs/operations.md`
   says.
4. **Don, production round (round 2 of the same run):** the same label, section and migration on
   `https://www.doncoleman.ca`, from the same commit, after its own typed `yes`. If it did not run in the
   same sitting, `--production-only` runs it (step 3). **Project edits are frozen from here until step 8
   passes (FR-024a).**
5. **Don, repair, read and publish:** the same diagram uploads and label fixes in the production admin;
   reads each draft side by side with the live file version (SC-002) through its signed preview link,
   against the accepted differences the agent wrote in the PR body for each story; publishes the six.
   Nothing public changes yet.
6. **Agent, reference (public GETs only):** `scripts/site-check` `capture` into
   `specs/056-projects-from-emdash/reference/` (`sitemap-index.xml`, each child sitemap, and
   `answers-before.tsv` for every project address and `/projects/` in the sitemap, every
   `public/_redirects` line, the sitemap index, `robots.txt` and `/`); committed to the PR with the `main`
   commit it was taken against. Before Don approves, the agent compares that commit with `main`'s head
   and recaptures if `main` has moved (each merge deploys). The reference commit is the PR's final push;
   the agent arms auto-merge (`gh pr merge --auto --merge`) only after it. **Don, backup B.**
7. **Don:** approves once the stories are published on production, the reference is committed, both
   backups are taken and the `[PREVIEW-CHECK]` items are ticked; auto-merge lands it.
8. **Agent, after the deploy:** `scripts/site-check` `compare` against production; the result goes on the
   merged PR as a comment and into "What slice 10 found" through a docs-only follow-up PR (FR-030). A
   mismatch is fixed forward the same day or the merge is reverted. The freeze ends when it passes.
9. **Don, production check:** a signed preview link for a scratch draft project, a publish that shows on
   the story, the Projects page, a neighbour, the home page and the sitemap within a minute, a second
   visitor request that is a cache hit, then unpublishing it; any failure as a PR comment or an issue.

## Preview checks for the PR body

- `[PREVIEW-CHECK]` Each migrated story on this branch's preview reads well in both themes against its
  file version: four headings, the comparison table with the chosen option bold, the photo in Problem,
  the diagram in Build with its caption and its own text, build links under the problem line, and
  `tempo`'s retired note linking to `cadence` (SC-002).
- `[PREVIEW-CHECK]` Signed out, a story's photo is a `/_image` WebP `srcset` with `width` and `height`, and
  a diagram draws (its text visible) from its SVG.
- `[PREVIEW-CHECK]` In the preview admin, inserting the `project-story` section into a new project's body
  gives the four headings and the empty table; the Problem field's label states the rule (SC-003).
- `[PREVIEW-CHECK]` A signed preview link for a draft project shows the draft notice; publishing and
  unpublishing it shows and hides it on the story, the Projects page and its neighbours.

Don's own steps (backups, rounds, repairs and publishing, approval, the post-merge production check) are
listed in the PR body under their own heading, not as preview checks.

## Rollback

Spec FR-024b. After the preview run: delete the preview drafts or roll the preview database back with
Time Travel. Before the merge: delete the drafts, or restore production to backup A (B once the six are
published) with Time Travel. After the merge: revert the merge in a normal PR (files, components and
built pages come back; the entries stay in the content database but nothing reads or serves them, so the
files are the collection's one home again, and Don leaves project entries alone while reverted), copying
back by hand any story changed in the admin since. After slice 9 merges, slice 10 cannot
be reverted alone. The label change and the section can stay in both databases after a revert: the old
code does not read them.
