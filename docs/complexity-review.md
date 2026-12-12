# Complexity and constitution review

Reviewed 8 December 2026, after the move of content into EmDash finished.

The rules, tests and tooling that carried the move are still in the repository, and most of the
weight is there, not in the site. This plan removes that weight, puts the saved effort into the
parts that support the CMS, and brings a full CI run from about ten minutes to about five.

| | Now | After the plan |
|---|---|---|
| Constitution | 347 lines, 11 principles | about 150 lines, 9 principles |
| Content model fields | 68 | 49 |
| Full CI run | 8–11 min | 4–5 min |
| Docs-only CI run | 2.2–2.9 min | under 1 min |
| Playwright tests at run time | 2,028 | about 1,300 |
| Tracked files | 1,614 | about 1,350 |

The "after" figures are estimates from reading the code and 30 recent CI runs. Nothing was built
or run for this review.

## What the review found

1. **The SEO panel is switched on and the site never reads it.** Posts, pages and projects all
   show EmDash's SEO panel in the admin. No template reads it, so a title, description, share
   image or noindex typed there does nothing. Four model fields (`description` and `share_image`
   on pages and on projects) exist only to do the panel's job.
2. **Pixel comparison is cheap to run and expensive to keep.** The visual project takes about 12
   seconds of a CI run. But 43 of 149 merged pull requests (29%) had to refresh baselines,
   including each of the last six content pull requests. It holds 164 PNGs (12 MB in the tree,
   240 MB in history) and needs a Linux container, a helper script, a shared skill file and its
   own section in `CLAUDE.md`.
3. **CI time goes to repetition, not coverage.** The accessibility project is 53% of browser
   time. The home page is scanned by axe 12 times in one run. The shared header and footer are
   tested once per template, 17 times. About 950 of the 2,028 Playwright tests come from that
   template matrix.
4. **More than half of the unit test code tests operations scripts.** 11,011 of 20,512 unit test
   lines cover setup-check, setup, backup and migration scripts. One restore-drill test file
   takes 48.6 seconds of a 50-second unit step. About 80 more cases check the wording of docs and
   skills, which is why a docs-only change still runs Vitest.
5. **44% of tracked files are per-change process records.** `specs/`, `.specify/chores` and
   `.specify/bugs` hold 706 files and 105,612 lines, and 43% of all commits touch nothing else.
   No test, build or check reads them. The checklists (184 files) and quickstarts (48 files) are
   never referenced again after they are written.
6. **The constitution repeats itself and has fallen behind.** The Access rule appears in five
   places, the contact API in six, the questions bucket in four. Three statements are no longer
   true: it describes prerendered pages (every route is now rendered on request), it mentions
   "both Workers", and it prescribes a Spec Kit flow that most merges do not follow (69 of the
   131 pipeline merges were chores).
7. **Widgets fit this site less well than menus, the SEO panel, sections and settings do.**
   EmDash 1.7.0 has five fixed component widgets and no way to register one of your own. A widget
   has no draft, preview or revision history. The built-in widget renderer draws a fixed `h3`
   title and the table block that already failed the site's content security policy.
8. **Migration tooling is still in the tree.** 655 lines of scripts and 1,028 lines of tests have
   no caller left. The setup check is 5,157 lines with 7,039 lines of tests, has no schedule, and
   is run only by the setup walkthrough skill.
9. **CMS support is the thin side.** Backups are run by hand and nothing reports the age of the
   last one. Purge on publish is never exercised before production. Nothing checks live content
   after a publish, which is now the only place content can break a page. A new route with no
   cache rule is silently left uncached.

## Decisions

Don settled these on 8 December 2026. Decisions 4 and 10 were made after reading an export of
production content (see "Checked against production").

| | Decision | Outcome |
|---|---|---|
| 1 | Pixel comparison | **Remove it all.** The visual project, both sets of baselines and the Linux container routine go, with the other display pinning (exact gaps, ratios, computed colours, class lists). Reflow at 320 px, contrast, target size, forced colours and reduced motion stay covered by functional and accessibility tests. |
| 2 | Widgets | **A small trial.** Three rich-text widgets: a footer note, the views note under posts and the Recent writing intro. Now stays a collection. Revisit when EmDash lets a site register its own component widget. |
| 3 | Site settings | **Move them into the CMS.** Site name, tagline, social links and the default share image. The amendment adds settings to what is authored in the CMS. The 500 page keeps a fallback in code. |
| 4 | Career reflections and project link labels | **Remove the four reflections; keep the two labels.** `changed`, `wish` and `next_move` are empty on all 7 career steps, and `decision` is filled on one; Don moves that sentence into the step's achievements or scope first. `demo_title` and `stand_in_label` carry custom wording on all three projects that have such a link. |
| 5 | Setup check | **Slim it.** Keep a small live check (hosts answer, Access is in front of the admin and previews, contact email is routed) and the test that holds the branch ruleset in step with CI. |
| 6 | Old specs, chores and bug records | **Keep them in the tree.** Add them to `.secretlintignore` so CI stops scanning them. The code comments that cite a spec number stay valid. |
| 7 | Pipelines | **One pipeline with a size switch.** Plan, implement, one fresh-eyes review, then the gate. A feature keeps specify and clarify. Checklist, analyze and converge go, so more rests on review and the gate. |
| 8 | Questions API and the `worker/` package | **Leave both alone.** Out of scope for this plan. Revisit after phase F. |
| 9 | Scheduled check of the live site | **Yes, weekly.** A scheduled job walks the live sitemap for broken links, accessibility failures and policy violations. It needs no secret. |
| 10 | `replaced_by_name` and `replaced_by_url` on projects | **Remove both.** They are empty on all 6 projects. The `replaced_by` link stays (Tempo points to Cadence). A replacement outside this site is named in the story's text. |

## The plan

Six phases, in the order that makes each later one cheaper. The rules change first so the rest is
allowed. CI and the pipeline come next so every following pull request costs less. Deletions come
before the model work, so the model work lands in a smaller codebase. About twenty pull requests
in all.

### A. Rules: one constitution amendment

One pull request, made with the speckit-constitution skill. It merges principles and narrows
test-first, so it is a major version: 6.0.0.

| | Change | Effect |
|---|---|---|
| A1 | Merge to nine principles: tests and the release gate; human review; first-party before custom; architecture; content in the CMS; privacy and secrets; Access and security; cost; accessible, fast and private. | Each rule is stated once. About 150 lines. |
| A2 | Say what tests are for: behaviour, accessibility and standards. No pixel comparison. Test-first applies to code and to configuration that changes behaviour, not to docs or skill wording. | Allows phases B and C. |
| A3 | Replace the per-plan Constitution Check table and the cite-the-docs-page rule with: the plan names any principle it touches. | 38 of 49 feature plans left the complexity table empty. |
| A4 | Correct what is no longer true: prerendered pages, "both Workers", the deleted roadmap reference, the Spec Kit phase list. Drop the finished one-time gates and the header essay with its carried TODOs. | The document matches the repository. |
| A5 | Add site settings and widget areas to what is authored in the CMS (decisions 2 and 3). Settle whether an agent may hold a draft-only account (issue #254), since the constitution and `CLAUDE.md` disagree today. | Allows phase E. |
| A6 | Move the per-endpoint detail (contact API, questions API, routes) to a short `docs/architecture.md`. | Implementation detail leaves the rules. |

### B. Tests and CI

Four pull requests. The job and project layout is pinned by `workflows.test.ts` and
`config-files.test.ts`, so each one edits those and `docs/testing.md` as well.

| | Change | Removes or saves |
|---|---|---|
| B1 | **Remove pixel and display pinning.** The visual project and its machinery; the `theme-tokens` and `content-card` specs; the gap, ratio and placement blocks in the blog, home, timeline, questions and contact specs; component tests that assert class lists or SVG markup; CSS source regex tests. Keep reflow, target size, contrast, forced colours and reduced motion. | 82 shots, 164 PNGs, about 180 other tests, the Linux baseline routine, and baseline refreshes on roughly three pull requests in ten. |
| B2 | **Collapse the template matrix.** One axe scan per address, width and theme, driven from the sitemap. Shell behaviour (skip link, menu, theme, no JavaScript) on three representative templates, plus one no-JavaScript read per template. Fold the two blog accessibility files and the four small project files into their parents. Trim the budget file to its 19 measurements and reuse the built fixture. | About 500 tests and 250 worker-seconds; about 1.5 min of wall time. |
| B3 | **CI mechanics.** Cache the Playwright browser (2 of 30 runs lost ten minutes installing it). Split the end-to-end job across two runners. Run the shell-script tests and setup-check tests only when their paths change. Once the doc-wording tests are gone, make the docs tier secretlint only. | About 3 min of wall time; unit step from 50 s to about 12 s; docs runs under 1 min. The ten-minute installs were the `apt` step, not the browser download, so the `e2e` job runs in Playwright's own container image and does not cache the browser. The setup-check tests stay in the always-run set (they take 0.4 s; Don, 8 December 2026). The docs tier is not cut to secretlint only: it keeps `test:unit`, because `tests/unit/site/docs-named-paths.test.ts` is the only check on `docs/` and unit tests read the skill files, and the unit step takes about 12 s (Don, 9 December 2026). B3 is done. |
| B4 | **Add the standards cover that is missing.** HTML validation and the policy-violation listener on every sitemap address. Validation of the served feed. One "everything optional is empty, every reference dangles" entry per collection in the fixtures, to hold templates to the tolerance rule. Turn on axe's best-practice rules and delete the hand-written heading and landmark tests they replace. | Adds about 20 s. Covers what a CMS can actually break. Done in #263: the served HTML of every scanned address passes `html-validate:standard` once per address in the `e2e` project; the served feed is checked against the RSS 2.0 rules; the fixtures gain an empty entry for posts, projects, career steps and each of the four page templates, with `fixture-path-empty` as the reading-path one and no Now entry (every Now field is required); axe runs `best-practice` everywhere and the hand-written heading and landmark tests it replaces are gone. The policy-violation listener already ran on every scanned address. One exception to axe's `heading-order` is recorded in #273. The measured gate time is in `docs/testing.md`. |

### C. Pipelines, docs and repository weight

Three pull requests, none of which touch the site.

| | Change | Removes or saves |
|---|---|---|
| C1 | **One pipeline with a size switch** (decision 7), built on a shared frame file. Commit only the spec and plan for a feature and the plan for anything smaller; the rest goes in the pull request body. Fix the tasks template so tests are required, and drop the four override sentences that work around it. Fix the stale lines: Fly.io, yarn detection, the hard-coded repository path that is wrong in a worktree, "the only pause is clarify". | About 900 lines of skill text become about 350. A feature drops from 15–17 subagents to about 6. Done in #264: one `/change` skill and a frame file in place of 961 lines. The skill optimises for the context size of each agent rather than the number of subagents, with one fresh subagent per work item or task phase. A feature commits 3 record files (`spec.md`, `plan.md`, `tasks.md`); a small change or bug commits 1. A feature and a bug keep Spec Kit's minimum steps (specify, clarify, plan, tasks, implement; assess, fix, test). The `speckit-*` skills stay as Spec Kit ships them; the tasks template moved to a project override that requires tests where Principle I applies, and the tasks prompt carries the same rule. |
| C2 | **Remove what nothing uses.** Four speckit skills no pipeline calls, the disabled hooks, the workflow file, the PowerShell and Python copies of the git scripts (1,942 lines) and the setup walkthrough skill. The old per-change records stay (decision 6) and go into `.secretlintignore`. | About 20 files. Secretlint stops scanning 110,000 lines on every run. Removals done in #265: 20 files and 2,910 lines gone, and the hooks in the git extension go from 18 to 9. #277 added the records to `.secretlintignore` (the scan reads 718 fewer files and 110,290 fewer lines) and a test that proves the scan reports a planted secret. The scan was never broken: secretlint 14 ships the recommended rules in its core, and the probe that said otherwise used values the rules exempt on purpose. |
| C3 | **Docs.** Cut the migration history from `content-model.md` (27% of it) and `operations.md`. Move the one section of `setup.md` still in use (edge protections) into `operations.md` and retire the other 1,000 lines. Delete the doc-wording tests, keeping only "every path and script a doc names exists". Trim `CLAUDE.md` to match. | About 1,300 lines of tests and 1,400 of docs. "Agents have no CMS account" is said once, not five times. Done in #266: the doc-wording tests are deleted, and the one check left is that every path and script a doc names exists (`tests/unit/site/docs-named-paths.test.ts`); `content-model.md` and `operations.md` lost their migration history, edge protections moved into `operations.md`, and `CLAUDE.md` "Content" is the one statement of the no-account rule. The setup runbook was left for D1, which retired it. |

### D. Code the migration left behind

Three pull requests. All low risk except D3's build change, which one production-mode build
proves.

| | Change | Removes or saves |
|---|---|---|
| D1 | **Delete migration-only tooling.** The address comparison (`reference.ts` and `cli.ts` in `scripts/site-check`) and the run-once scripts/setup/cms-resources.sh, which refuses any branch but one that has merged. Slim the setup check (decision 5). | About 2,350 lines of code and 3,000 of tests. Done in #282: the address comparison (reference.ts and cli.ts, with their three tests), the run-once CMS script with its test, the setup runbook, the DNS baseline and 16 of the 24 setup check items are gone. Net, 3,016 lines of code, 4,307 of tests, 900 of docs and 131 of data came out. The row's totals were off: the plain deletions were 655 lines of code and 1,028 of tests, and the setup check cut made up the rest. The row also did not name the setup check's folder, `scripts/setup-check/`, the runbook (1,022 lines, handed on by C3) or the DNS baseline. The setup check keeps eight checks, not the smaller list in decision 5. Decision 5's four are the hosts answer, Access in front of the previews and the admin, and contact email routing. The other four confirm the contact databases, Turnstile widget and secrets, the content database, the media bucket and the session store, so that the constitution's Principle IV bullet on one-time account setup stays true without an amendment. The facts still in force moved into `docs/operations.md`, "Live check". Left open: no kept check reads the Access service token that the constitution names, so that one claim is not confirmed by the check. |
| D2 | **Dead code and stale comments.** The `build-mode` module (imported only by its own test), unused config keys, six comments that describe files or behaviour that no longer exist. Stop the fixture build rewriting a source constant: seed eleven fixture projects so tests run the code that ships. | About 100 lines, and the one place tests and production run different code. Done in #283: the `build-mode` module and its test, the two `WORKERS_CI` entries of `env.schema`, `machineAccount` in `setup/config.json`, the dead `astro:env/server` mocks in two component tests, the dead `built` flag in the end-to-end templates, the fixture build's rewrite of the filter threshold and the unused `threshold` prop of `ProjectList.astro` are gone. The fixture seed now has twelve projects, eleven of them published, which is more than the threshold of 10. So the fixture build copies `src/` unchanged, a unit test checks that, and the tests run the code that ships. Net, 10 lines of code added and 62 removed, 83 lines of tests added and 165 removed, and 248 lines of seed added for the four new projects. The row was wrong in three places. The `build-mode` module was not imported only by its own test, because `site-origin.ts` used its type, which moved into `site-origin.ts`. The comments were not six: 22 sites described files or behaviour that no longer exist, and a 23rd came from the rewrite's own comment. The row named no config keys, and three were unused. Kept on purpose: `triggers.crons` in `wrangler.jsonc`, `updateSnapshots` in `playwright.config.ts`, the comments that cite a spec, and the prerender and `_headers` comments that belong to D3. |
| D3 | **Simplify what served prerendered pages.** Replace the `_headers` parser with a plain header object and one parity test. Shrink `src/lib/site-origin.ts`. Remove the prerender settings from `astro.config.mjs` and, if the build allows, the `sharp` dependency. Fold the four listing routes that share one preamble, and the two series routes that differ by one constant. | About 400 lines of code and 350 of tests. Done in #284: the header rules are a plain `HEADER_RULES` object in `src/lib/header-contract.ts`; the runtime parser of `public/_headers`, the `?raw` import of it into the Worker and the middleware's prerendered-response branch are gone, and one parity test writes the object out in `_headers` format and compares it with `public/_headers` byte for byte. `src/lib/site-origin.ts` went from 91 to 78 lines. `prerenderConflictBehavior`, `prerenderEnvironment: "node"` and the `cloudflare:workers` stub plugin are out of `astro.config.mjs`, the image service is stated as `"cloudflare-binding"`, and the stub moved to `tests/helpers/` for Vitest. The direct `sharp` dependency is removed. `readPostListing` in `src/lib/cms/post-listing.ts` holds the preamble of the four listing routes, which went from 172 to 104 lines (140 with the helper, 104 and 36). The production-mode build's `dist/client` was identical before and after the astro config change and again after the `sharp` removal (86 files, same checksums). Net, 121 lines of code added and 180 removed (59 fewer), 124 lines of tests added and 59 removed (65 more, from the parity test and the helper's six-test file). That falls short of the estimate of 400 and 350 because three of the five claims were partly stale. `public/_headers` stays, because the asset layer serves static files with it, and only the parser went; the object keeps all five rules because three of them can reach an on-demand response. `site-origin.ts` could only be trimmed, because two names had no caller outside the file and are no longer exported, and every other export has callers, and pages read `Astro.site` on request, which it sets at build. The two series routes stay two files: one `writing/[series]/[...page].astro` route would take over the post addresses `/writing/<slug>/` under Astro's route priority, and row E4 plans one series route. `sharp` is still installed, as an Astro optional dependency and through miniflare. The `export const prerender = false` lines in `src/pages` stay. Left open: a request for a missing file under `/_astro/` reaches the Worker, and its 404 gets the immutable one-year `Cache-Control` from the header contract (found by reading the code, not observed on the wire). |

### E. Content model and EmDash built-ins

Four or five pull requests. Each follows the same order: the code learns to read the built-in,
Don moves the values in the admin (14 descriptions, the home buttons, the contact note and one
career sentence), and the old fields are removed last. Don applies every model change, on the preview database first, with a script an agent
drafts and he runs.

| | Change | Fields | Notes |
|---|---|---|---|
| E0 | **A routine for model changes.** One guarded script that removes fields, regenerates types and exports the baseline. Settle the open question in `operations.md`: does the export reproduce `seed/seed.json` exactly? Make the three-way pin between seed, docs and types a generated check, not a hand-kept one. | – | No script exists today; the one-off ones were removed in slice 12. Done in #285: `scripts/operations/model-change.ts` has three commands. `types` writes `emdash-env.d.ts` from `seed/seed.json` with EmDash's own generator. `baseline <dump-dir>` loads a backup dump into a temporary SQLite database outside the repository, runs `emdash export-seed`, drops the content and rewrites the seed and the types. `remove-field` removes fields with EmDash's `schema remove-field`, on the preview or on production, checking every field is present before it removes any. The open question is answered: `export-seed` does not reproduce the old hand-shaped seed byte for byte. The model was the same (6 collections, 68 fields, same order); the differences were format conventions (tab indent and `meta`; collections, relations, taxonomies and menus in slug or name order; `commentsEnabled` left out when false; `validation.targetCollection` on reference fields; ids on taxonomies and menus; `maxChildrenPerParent`/`maxParentsPerChild` nulls; section `source: "theme"`; `defaultLocale`, `blockTypes` and `widgetAreas` added). An export from a database with content also writes settings, bylines, taxonomy terms, menu items, widgets and redirects, so `baseline` drops them. The export does reproduce itself, so `seed/seed.json` is now EmDash's export (18,741 bytes, was 23,725), pinned byte for byte by a round-trip test, and the model parts of `seed/fixtures.json` follow it. The types file was already equal to EmDash's generator output, and a byte comparison replaces three regex tests. Generated now: the seed (round trip) and the types. Still hand-kept: the field names in `docs/content-model.md`, checked against the seed. Net, 358 lines of script and 427 of script tests added, 40 lines of unit tests added and 47 removed, and the seed and fixtures changed by shape, not by content. This was a new routine, so the totals grew. The row was stale in one place: `emdash types` writes a different file from the committed `emdash-env.d.ts`, so the routine uses the generator directly. Left open: W6, Don's first `baseline` run on a real production dump, which should show no diff. `remove-field` was first tested only against a stub; its first real runs were E2 stage 3 on 10 December 2026 (preview, then production), and E3 ran it again on both databases on 11 December 2026. |
| E1 | **Read the SEO panel.** Title, description, share image, canonical and noindex come from the panel, with today's fallbacks. A noindex entry leaves the sitemap. Remove `description` and `share_image` from pages and projects. | −4 (61 to 49 with E3; realised in the repository in #290 and in both databases by Don's `remove-field` runs on 11 December 2026) | The alternative is to switch the panel off. Leaving it on and unread is the one wrong state. Stage 1 is done in #286: the site reads the panel for posts, pages and projects, and an entry with noindex, or with a canonical naming a different address, leaves the sitemap. A panel title changes the document title and share title only; robots can gain `noindex` from the panel but never lose the site's own for drafts and previews; a panel image is looked up through EmDash's `MediaRepository`, sized to a 1200 px JPEG, and falls back as if empty when it cannot be used. Fallbacks differ by collection: post, panel then `summary`; page, panel then the `description` field; project, panel then the `description` field then `problem`; each then the site default. Panel values come only from a single-entry read (confirmed against EmDash 1.7.0: `loadEntry` has them, `loadCollection` does not), so only pages needed a second read; posts and projects were already single-entry reads. The sitemap is built from list reads with no panel values, so it reads EmDash's `_emdash_seo` table once per render. That is a fourth private-table read, the kind F5 plans to remove, and a seeded sitemap test fails loudly if an upgrade changes the table. Tests seed panel values through the fixture-only route `tests/fixtures/server/seo-panel.ts`, because the seed format cannot hold them. Stage 3 is in the E3 change (#290): the code, seed baseline, fixtures and types no longer have `description` or `share_image` on pages and projects, the fields are removed there with the other E3 fields, and the fallback order is now page, panel then the site default; project, panel then `problem` then the site default; share picture, panel then the site default (posts keep `summary` and the feature picture). Stage 2 was done before it: the 14 descriptions were in the panel, the draft `/work-with-me/` page's description being the one to check in the admin. A live reading on 10 December 2026, before any code change, found every page and project already drew the site default share image, so no `share_image` value was drawn. Don checked the draft "Work with me" page's SEO panel description in the production admin before the production runs. The second live reading (11 December 2026, 04:42 UTC, after the #290 deploy and before any production removal; all 27 sitemap addresses fresh, cache status MISS) was identical to the first, and the third (12 December 2026, 00:53 UTC, after the production removals) found all 27 addresses 200, fresh and identical to the first. The `description` and `share_image` fields are removed from pages and projects in the preview and production databases (Don's runs, 11 December 2026). The row was stale in three places: the fallbacks differ by collection, not one rule; only pages needed the second read; and `docs/writing.md` and `docs/content-model.md` said a page's description is drawn on the page, which no template does. The row also left out that posts have the panel on and are read from it. E1 is done. |
| E2 | **Pages from 17 fields to 10.** The two home buttons become a third menu (label, address and order are built in). The contact note becomes the contact page's own body, which that template never draws today. `intro_name` already falls back to the title; `intro_tagline` folds into the bio or site settings. | −7 (17 to 10, realised in the repository in #288 and in both databases by Don's two `remove-field` runs on 2026-12-10) | A menu has no draft. Two validation patterns go with the link fields. Stage 1 is done in #287: the home page draws its buttons from a third menu, `home-buttons` (first two usable links, the same address rule as the old fields), and the contact page draws its own body, each falling back to the old fields while the new places are empty; the home page carries the `emdash:menu:home-buttons` cache tag. The row was stale in four places: 17 to 10, not 8, because the 8 counted `description` and `share_image`, whose removal is folded into E3 (E1); the menu reader must keep the address rule; the cache tag is on the home page only; and the tagline was to move to the bio (Don's decision, 2026-12-09), while site settings belong to E5. Stage 2 was done by Don on production on 2026-12-09: the `home-buttons` menu with two links, the contact note moved into the Contact body, the home title set to "Don Coleman". The tagline was dropped rather than moved to the bio. The two address fields (`intro_link_url`, `intro_second_link_url`) could not be emptied, because their save rule rejects an empty value, and still hold `/contact/` and `/writing/`; that does not matter, because `remove-field` drops their columns with the values (old revisions keep them in the `revisions` table, harmless). Stage 3's code change is in #288: the fallbacks, the tagline line and the seven fields are gone from the reader, templates, seed baseline, fixtures and types, the seed baseline holds 10 `pages` fields, and both link patterns are gone. Don then ran `scripts/operations/model-change.ts remove-field` for the seven old `pages` fields on the preview database before approving #288 and on production after the merge, both on 2026-12-10. The live home and contact pages were read afterwards and draw as before (one h1 "Don Coleman", the two buttons, the contact note from the body). Don chose not to run the final check, a second backup and `model-change.ts baseline`, so the seed was not compared with production after the removal. The pages collection has 10 fields in the repository and in both databases. E2 is done. |
| E3 | **Small removals.** `list_image_description` (the image carries its own alt text). `updated` on Now (use the entry's own update time). Detach Tags from posts and Categories from projects: each shows a picker the site never reads. Drop the style-only patterns that the reader already re-checks. Remove the four career reflections (decision 4) and `replaced_by_name` and `replaced_by_url` (decision 10). | −8 (−12 with E1: 61 fields to 49; projects 19 to 14, pages 10 to 8, career steps 14 to 10, Now 7 to 6; realised in the repository in #290 and in both databases on 11 December 2026) | Done in the repository in #290: the code, seed baseline, fixtures and types. Posts (7 fields) and reading paths (4) stay as they are. Not done, by Don's decision of 10 December 2026: detaching Tags and Categories; both stay on posts and projects. The row was stale in five places: the pattern item named no fields (only the four one-line Now patterns qualify, and a pattern is cleared in the admin, not by `remove-field`); the detach has no command and no admin screen in EmDash 1.7.0; the counts left out Now (7 to 6) and pages (10 to 8); E1's −4 was not realised; and the "Updated" date's source was not named. The Now date now comes from the entry's own update time (`updatedAt`), so a saved unpublished draft moves it, which Don accepted. Two quiet changes: the wayfinder page passes its text as an SEO description (output unchanged), and fixture retired project `retired-named` now points `replaced_by` at `fixture-project-04`. Don approved #290 before the preview runs, so the four preview `remove-field` runs (one per collection) and the clearing of the four Now patterns in the preview admin came after the merge instead of before approval; that is equally safe, because the code ignores the fields either way. The second live reading (11 December 2026, 04:42 UTC, after the deploy and before any production removal) was identical to the first, and the six list-picture alts on `/projects/` were still empty. Don then ran the four production `remove-field` runs and cleared the four patterns in the production admin, and reported both rounds done and looking good on 11 December 2026. The third live reading (12 December 2026, 00:53 UTC) found all 27 addresses 200, fresh and identical to the first, and the six alts still empty. Tags and Categories stay attached to posts and projects. No post-removal `baseline` comparison of a production backup against the seed was run (it was optional), so the seed was not compared with production after the removal. E3 is done. |
| E4 | **Topics from the CMS.** A topic's name and description come from the Category term, so renaming one in the admin works. Colour and series picture stay in code, because a term has no custom fields. One series route in place of two. | – | Done in part in the pull request for specification 062: a topic's name and description now come from its Category term, so a rename in the admin shows at once on the pills, topic and series pages and the series banner, and the two series routes are one, `src/routes/writing-series.astro`, injected once per id in `seriesIds` by a `series-pages` integration in `astro.config.mjs` (with `seriesRoutePattern` in `src/config/topics.ts` and the cache entries built from the same list). No model change: the term's built-in label and description carry the wording, and colour, series flag and series picture stay in code. The row was stale in four places. A new series needed more than code in four places: its entry in `src/config/topics.ts`, a picture and its entry in `src/config/series-images.ts`, its own route file, its entry in `src/config/cache.ts`, and hand edits to `SeriesIntro.astro` and `RecentWriting.astro`, with `SeriesBanner.astro` assuming exactly two series (the route file and the cache entry are gone from that list). A rename changed nothing for free-form topics too, whose shown label came from the address, so `docs/content-model.md` was wrong to say the label saved in the admin. A term does have a built-in description, which is where the description moved. And production labels were made by the migration as title-cased addresses (`Agentic Ai`), so reading them as they are would have changed visible names on deploy. Don chose on 11 December 2026 that a label exactly equal to the automatic one counts as not yet edited and the site keeps the name from code, so nothing visible changes on deploy and editing the label alone switches the name; a label deliberately set identical to the automatic one keeps the code name until stage 3. Stage 2 was done by Don in the admin, preview and then production. Stage 3 is in the change for specification 063 (pull request number not yet known): `src/config/topics.ts` holds only each controlled topic's id, colour and series flag (plus the series picture and order where they live), and `defaultTermLabel`, `topicLabel`, `Topic.name`, `Topic.description` and `TopicRef.label` are gone. A topic exists only if its Category term does; its name is the term's label as stored (a label of only spaces shows the address) and its description is the term's description as stored, left out when blank. An address with no term gets no pill, series marker, card or link, its topic or series page answers not found, and the sitemap, which now reads the Category terms and carries the `emdash:taxonomy:category` cache tag, leaves it out. Don decided on 11 December 2026: "Only use categories/tags stored in the CMS and display them exactly as they are. I have ensured all categories have a label, slug, and description." Stage 2, his edits to the Category terms on the preview database and on production, was done on 11 December 2026. By his choice no check of production ran before merge. Not done, outside E4: the hard-coded series lists in `SeriesIntro.astro` and `RecentWriting.astro`, and `SeriesBanner.astro`'s assumption of exactly two series. E4 is done. On 11 December 2026 specification 064 reduced `src/config/topics.ts` to the two series, so every other Category is a plain topic in mist, and the pill row is built from the published posts. |
| E5 | **Sections, settings and the widget trial.** More starter sections for the things written most (today there is one, the project story). Site settings for name, tagline, social links and default share image. Then the small widget trial from decision 2, read in `src/lib/cms` so the page is tagged for purge. | – | Sections are copied in on insert; they are a writing aid, not a live include. Part 1 is done in PR #296 (specification 065): `seed/seed.json` holds a second starter section, Comparison (a lead paragraph, an empty comparison table and a closing line), next to Project story. Don creates it in the admin's Sections screen, on the preview and then on production; a command to do that was built and removed as too much machinery for one section. Part 2 stage 1 is done in PR #301 (specification 066): the shell reads the site name, tagline, GitHub and LinkedIn usernames and default share image from the admin's settings, each falling back on its own to the code value, and Don types the values in by hand. Part 3 stage 1 is done in PR #302 (specification 067): the footer note, the views note under a post and the Recent writing intro on the home page are read from three EmDash widget areas, each falling back to its code text (nothing for the footer note), and Don creates the areas by hand in the admin. Part 3 stage 2 is done in PR #NNN: the views note and the Recent writing intro have no code text, so an empty or missing widget draws nothing, as the footer note does (the term-built sentence and its hard-coded series list in `RecentWriting.astro` went with it), and the unused `copyrightName` is gone from `src/config/site.ts`. The site-settings fallback in code stays for good, because the 500 page draws those values when the settings read fails; that is a closed decision, not open work. Left open only: decision 2's revisit when EmDash lets a site register its own component widget, which waits on an EmDash release and is not scheduled. E5 is done. |

Fields that stay because nothing built in does the job: the page `path` (EmDash's address pattern
cannot express `/` or a nested address), post `date` and `updated`, `intro_photo` and
`intro_bio`, `content_after`, the project links and their labels, the `replaced_by` link, the
`diagram` slot, and the reading path items (a relation targets one collection, and a path mixes posts and projects).

### F. CMS support

Where the saved effort goes. Each item is a gap found in the review, roughly in order of what a
failure would cost.

| | Change | Why |
|---|---|---|
| F1 | **Scheduled backup, and a report of its age.** Options to choose from: a Cron Trigger in the Worker that copies to R2, or a scheduled job with a narrow backup-only token. Either way something says when the last good backup is older than a week. | 810 lines of backup script and 1,098 of tests exist, and nothing runs them on a schedule. |
| F2 | **Weekly check of the live site** (decision 9): links, axe and policy violations over the live sitemap. | Content now changes without a deploy or a CI run. |
| F3 | **Cache and purge.** A test that fails when a route has no cache rule. A test on the seeded site that a publish asks for a purge with the right tags. Longer lifetimes for the feed, sitemap and robots file. Write down what does not purge (restoring a revision, editing media) in `docs/writing.md`. | A broken tag shows only as a stale live page. The five-minute lifetime is the only safety net. |
| F4 | **Fail soft when the database is down.** The 404 and error pages should draw without reading menus. | Every page reads D1 for its menus, so an outage turns every miss into a 500. |
| F5 | **Stop reading EmDash's private tables.** Three modules query `_emdash_*` tables directly. Use the public reference option where one exists, and cover the other two with a test that fails loudly on an EmDash upgrade. | Upgrade risk on every EmDash release. |
| F6 | **Media and preview content.** Handle a picture with no stored size. Move the PDFs in `public/files` into the media library. Make refreshing the preview database one command, since the preview crawl depends on it. | Small; each removes a manual step or a silent failure. |

## What stays as it is

Nothing in the plan loosens these. Where a phase edits a file near one of them, the guard test
stays.

- The `main` ruleset: Don's approval as code owner, the required `verify` check, no bypass, pull
  requests from the agents account. The test that holds the ruleset in step with CI stays.
- CI as the gate, the fail-closed change tiers, and the rule that a check is never weakened to
  get a change through. Removing pixel tests is its own reviewed change under an amended rule,
  not a way through the gate.
- Access in front of the admin and every preview. Previews never bind a production resource.
- Only Don publishes. Agents hold no publishing credential.
- Contact data: stored nowhere, one fixed destination, nothing logged. The secrets rules, the
  hashed content security policy and the header parity test.
- The $13 ceiling and the bounded questions bucket.
- WCAG 2.2 AA through the accessibility project, and the performance budget in the gate.
- Backups, the restore procedure, and the memory guard for heavy runs.

## Not yet verified

These came from reading code, not from running it. Each is checked in the phase that depends on
it.

- Whether the SEO panel's values arrive on a list query as well as a single-entry read (E1).
  Settled in E1: they do not (EmDash 1.7.0: `loadEntry` has them, `loadCollection` does not), so a page takes a second, single-entry read, and the sitemap reads `_emdash_seo` itself.
- Whether EmDash's seed export reproduces `seed/seed.json` exactly. It also writes settings and
  widget content, which the current "model only" test would reject (E0).
  Settled in E0: it did not reproduce the old hand-shaped seed (format conventions only), and an export with content adds settings, terms, menu items, widgets and redirects, which `baseline` drops. The seed is now the export, pinned by a round-trip test. The comparison with a production dump is still Don's (W6).
- Whether `sharp` and the prerender settings can go without changing the production build (D3).
  Settled in D3: both went and the production-mode `dist/client` was identical. A preview check of image delivery on Workers Builds is still Don's, because production builds have differed from previews before.
- The CI savings. They are estimates from job logs, and the two-runner split in B3 is the largest
  single one. B3's split is measured in its own PR; the figures are in `docs/testing.md`, "Measured gate time".
- Whether anything has been typed into the SEO panel. The production export shows no SEO values
  on any entry, which means either none were entered or the export leaves them out.

## Checked against production

From an EmDash export of production taken on 8 December 2026: 28 live entries (7 career steps,
8 pages, 4 posts, 6 projects, 2 reading paths, 1 Now).

- `share_image` is empty on all 8 pages and all 6 projects, so E1 has only descriptions to move:
  8 on pages and 6 on projects.
- `list_image_description` is empty on all 6 projects.
- Posts carry only Categories and projects carry only Tags, as the code reads them. Detaching the
  unused picker from each loses nothing.
- All 4 posts have a `date` in 2025 and were published in the CMS in December 2026. The post
  `date` field stays, whatever the admin allows for backdating.
- The home `intro_*` fields and `contact_note` are each filled on one page only.
- The site title and tagline are already set in EmDash's site settings.
- `diagram` is empty on all 6 projects. It stays as the one slot that lets an SVG into the media
  library.
