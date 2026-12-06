# Quickstart: validating slice 9 (pages, menus and site chrome from EmDash)

How to prove the slice works, locally and after the deploy, and the order of the switch. Contracts:
`contracts/public-routes.md` (G, GW, GC, GM, GI, GA rows) and `contracts/page-rendering.md` (T, S rows).
Shapes: `data-model.md`. The binding order is spec FR-020; this page is the working version.

## Prerequisites

- Node from `.nvmrc`; every heavy command runs as `bash scripts/run-guarded.sh <seconds> <cmd...>`
  (`CLAUDE.md`, "Local toolchain"). Whole suites stay with the orchestrator; ask Don before a full local
  `pnpm run verify`.
- No sibling worktree holding ports 4321 or 4322.
- `node_modules/.astro/data-store.json` is reused unless `src/content.config.ts` changes; this slice
  changes it (the pages and landing collections go), so the first build after that rebuilds the store.

## Local checks (agent)

1. Build layer: `bash scripts/run-guarded.sh 900 pnpm run test:build -- tests/build/on-demand-routes.test.ts`.
   Expected: the catch-all, 404, assessment, sitemap and robots chunks reach no Sätteri module and no `fs`
   import except the one renderer allowance slice 10 pinned; no `.html` page in `dist/client` (GW3); the
   fixture-only routes absent from the production build.
2. Seeded server, cookie-less:
   `bash scripts/run-guarded.sh 1500 pnpm exec playwright test --project=fixture-seed --project=sections tests/e2e/pages-seeded.spec.ts tests/e2e/pages-preview-seeded.spec.ts tests/e2e/chrome-seeded.spec.ts`.
   Expected: every G, GC, GM, GI and T row passes.
3. Accessibility, visual and budget: `--project=a11y`, `--project=visual`, `pnpm run test:budget` under the
   guard. Expected: every visual baseline byte-identical except the deleted `sections-*` (research R14). A
   diff anywhere else is a regression to fix.
4. Query count, once (not a test): the seeded server under `wrangler dev` with `EMDASH_QUERY_LOG=1`, one
   uncached cookie-less request each to `/privacy/fixture-app/`, `/`, `/about/`, `/nope/` and
   `/sitemap.xml`; read `dbCount` from the `[emdash-stream-end]` line. Target at most 15 a page, hard
   limit 50; recorded in research R4 and the PR.
5. Migration dry run against `astro dev` with an empty local database, twice:
   `node scripts/migrate-content/cli.ts --collection pages --dev-bypass --content-root <dir>`, where `<dir>`
   is `src/content` from `git archive origin/main src/content/pages` unpacked into a temporary folder.
   First run: 8 page drafts (7 live pages and Work with me), 5 pictures uploaded with width and height
   (About's feature picture and three Recognition pictures, the home photo), header 5 items and footer 3
   items, the home body empty, About in two parts with three image-then-text entries, Work with me with no
   component, Contact's note in `contact_note`; the report gives each page's counts of paragraphs, headings,
   list items, links and pictures, file against entry, with every difference named by its FR-012 change.
   Second run: nothing created.
6. Model step against the same local database, after putting the old rule back with a `PUT` that sends the
   whole stored `validation`: `node scripts/operations/page-model.ts --dev-bypass`. Expected: the rule
   changes, reads back equal to `seed/seed.json`; a second run reports it already set.

## Scenarios (what each proves)

| Scenario | Where | Expected | Rows |
|---|---|---|---|
| Each seeded published page, no cookies | 4322 | its template, tags `pages` + menus + id, canonical | G1–G3, GC2, T1–T5, T10–T13 |
| `/privacy/fixture-app/` | 4322 | nested page 200 | G1 |
| `/fixture-draft-page/` | 4322 | 404, absent from menus and sitemap | G6, GM2 |
| Preview link for the draft (fixture `preview-link` with `collection=pages`) | 4322 | draft drawn, notice, `noindex`, `no-store` | G4, T7 |
| `/about/nothing/`, an unknown address | 4322 | 404 with the seeded menus, `no-store` | G5, G6 |
| `/fixture-home-text/` | 4322 | body between intro and Now; one button | T11 |
| `/sitemap.xml` | 4322 | every expected address, no draft | G9, GC3 |
| `/sitemap-index.xml` and two others; `/sitemap-pages.xml` | 4322 | 301 to `/sitemap.xml`; 404 | G10 |
| `/robots.txt` | 4322 | allow, `Sitemap:` on the served host, no `Disallow` | G11 |
| Every `_redirects` source | 4322 | same status and destination | G12 |
| Preview environment | unit (middleware) | `X-Robots-Tag: noindex` on every response | GI1 |
| Production environment | 4322 (unset) | no signal on a published page | GI2 |

## Don's order of work (FR-020)

Agents do steps 1, 2, the capture, the comparison and the watching. Don runs the scripts, publishes and
approves. The scripts write their own logs under `.cache/operations/`; Don records nothing.

1. **Tests first**, then **2. data path**: the agent opens the PR (from `drc-agents`) once the branch is
   green, so its preview exists. Auto-merge is armed only after the final push (step 6).
3. **Preview round.** Don runs `bash scripts/operations/backup-content.sh` (backup A), then
   `EMDASH_PREVIEW_URL=<branch preview alias> bash scripts/operations/migrate-pages.sh` in a terminal: it
   prints the `main` commit it reads, runs the model step and the migration on the preview database, and
   pauses. Don reads the pages on the branch preview and publishes every page except Work with me in the
   preview admin. The agent re-runs `verify`; its crawl must be green and its page count must include the
   seven page addresses (compared with the count before publishing; research R15).
4. **Production round.** Don answers the pause; the script runs the model step and the migration on
   production from the same commit. Page and menu edits are frozen from here until step 8 passes.
5. **Read and publish.** Don reads each production draft against its live page and publishes it.
6. **Reference and backup.** The agent captures the reference from production
   (`scripts/site-check` `capture --out specs/055-pages-from-emdash/reference --redirects <file>`, where
   `<file>` is `git show <that main commit>:public/_redirects` written under `.cache/`, since the branch
   no longer holds the file), commits it with the `main` commit it was taken against, and arms auto-merge. Don runs the backup script again (backup B).
7. **Merge.** Don ticks the three `[PREVIEW-CHECK]` items (FR-022) and approves:
   - the contact form sends a message from the preview;
   - a draft page opens through its signed preview link from the admin;
   - a menu change made in the preview admin shows on the preview.
8. **Compare.** After the deploy the agent runs `compare --accept sitemap-move` against production and
   posts the result on the PR. Don then submits `https://www.doncoleman.ca/sitemap.xml` in Search Console
   once (FR-016a).
9. **Live check** (after the merge, does not hold it): Don publishes a scratch page, adds it to the footer
   menu, then unpublishes it and removes the link. The agent watches the public addresses with GET
   requests and posts how long each of the four changes took. Pass: every change within 6 minutes; one
   slower than 1 minute is named as a purge that did not work. A failure is fixed forward in a new issue;
   if the check stops midway Don still unpublishes the page and removes the link, and the watch confirms
   both are gone.

**Rollback.** Before the merge: delete the drafts or restore backup A, and run again. After the merge:
revert the PR (page files, landing files, `public/_redirects` and the sitemap routes come back); during
the freeze nothing changed in the admin, and a later revert is made the same day as the failure, so an agent
copies at most that day's published page or menu changes from the public site into the files (spec FR-023).
