# Implementation Plan: Small content model removals (E3, with E1 stage 3)

**Branch**: `061-small-removals` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/061-small-removals/spec.md` (Clarifications of 2026-12-10).

## Summary

The site stops reading 12 content model fields and the seed baseline drops them and the four one-line Now
patterns; the model goes from 61 to 49 fields (career steps 14 to 10, Now 7 to 6, pages 10 to 8, projects 19 to
14; posts 7 and reading paths 4 unchanged). Pages take their description and share picture from the SEO panel,
then the site default; projects take the panel, then `problem`, then the site default, and the panel picture,
then the site default. The project list picture's alt is the picture's own. A retired project names its
replacement only through `replaced_by`. The career timeline draws no reflections. The home page's Now date and
the choice of Now entry come from EmDash's own `publishedAt` and `updatedAt`. Both taxonomies stay on both posts
and projects (Don, 10 December 2026). The code works with the old fields present and with them gone, so it
merges and deploys first; Don removes the fields from both databases afterwards with
`scripts/operations/model-change.ts remove-field` and clears four patterns in the admin, gated on a second,
uncached live reading.

## Technical Context

**Language/Version**: TypeScript (strict), Astro (current stable) with the Cloudflare adapter, Node 24 (`.nvmrc`).

**Primary Dependencies**: EmDash 1.7.0 (`getEmDashCollection`, `getEmDashEntry`, the seed format, `schema
remove-field`, the admin field editor).

**Storage**: D1 `dcc-web-content` (production) and `dcc-web-content-preview` (shared preview). No migration of
the site's own databases.

**Testing**: Vitest unit and component projects, the scripts project, Playwright seeded projects on the fixture
server (port 4321), the build tests.

**Target Platform**: One Cloudflare Worker (Workers Free).

**Project Type**: Web site with a CMS inside it.

**Performance Goals / Constraints**: No change to what a page reads or how it is cached. Every cache tag stays
as it is (FR-007). The performance budget is untouched.

**Scale/Scope**: About 10 source files, 2 seed files, the types file, about 20 test files and 3 docs.

No NEEDS CLARIFICATION remains.

## Principles touched

- **I. Tests.** Every behaviour change in FR-001 to FR-005 starts with a test that fails on the current code, at
  the cheapest layer (unit for readers and the timeline view, component for layouts and the Now section, seeded
  only where fixture content is what is checked). Every removed assertion is mapped below ("Test changes and
  coverage map"). The seed, round-trip, types and docs-field tests are the baseline's tests. Docs are not
  test-first. One fixture-only route is added for test data the seed format cannot hold; it is kept out of the
  production build by an existing test, extended first.
- **II. Human review.** Agents never use the admin and never run a model change; every step on a deployed
  database is Don's, written out in chat by the orchestrator before each one.
- **III. First-party before custom.** The Now date uses EmDash's own `updatedAt` system column, not a field.
  Removals use EmDash's `schema remove-field` through the committed routine. Pattern clearing uses EmDash's admin
  field editor. Types come from EmDash's generator (`model-change.ts types`). No custom code is added for any of
  them. Astro Docs MCP: no Astro choice is made (no new route, config or API); none needed.
- **IV. Architecture.** No route, binding, endpoint or cache rule changes. The fixture-only route lives in
  `tests/fixtures/server/` and is copied into the fixture site only.
- **V. Content in the CMS, code in Git.** The baseline (`seed/seed.json`) changes in this PR; Don changes the
  deployed model, preview first. Templates leave out what is missing (no Now date without a readable time, no
  replacement line without a usable reference).
- **VIII. Cost.** No new cost: $0 a month.
- **IX. Accessible.** An empty list-picture alt draws `alt=""` beside the title link (decorative), as today for a
  picture with no alt and no description. The axe checks on home, About, the projects list, a project story and a
  default page must stay green (FR-011).

## Design decisions

1. **Description and share picture (FR-001).** `PageView` loses `description` and `shareImage`; `ProjectView`
   loses `description` and `shareImage`. `PageLayout.astro` and `ProjectLayout.astro` drop the `getImage` path for
   the entry's own picture and keep only `readPanelImage`; without a usable panel image they pass no image and
   `Seo.astro` uses `site.defaultImage`. `resolveHeadMetadata` drops the `description` input: pages use
   `[]` (panel, then the site default), projects `[problem]`, posts `[summary]` unchanged. Rejected: keeping the
   fields in the view but unread (dead data, and SC-003's search would find them).
2. **List picture alt (FR-002).** `toProjectSummary` uses `list_image.alt` only; empty stays empty, and
   `ProjectRow` already draws that as decorative.
3. **Now (FR-003).** `newer()` orders by `publishedAt`, then `updatedAt`, then the later slug. `toView` takes the
   date from `data.updatedAt` (EmDash maps `updated_at` into `data` as a `Date`; `time()` already reads a `Date`).
   The view property is renamed from `updated` to `date` (`YYYY-MM-DD`, UTC day) so no Now code names the removed
   field; `Now.astro` keeps its `data-now-updated` hook and "Updated" text. Rejected: `publishedAt` for the date
   (Don chose `updatedAt`; a saved draft moving the date is accepted).
4. **Fixture times for Now.** The seed format cannot set `published_at` or `updated_at`, so on the fixture site
   all three Now entries would get the seeding time, and `now-older` (seeded after `now`) could win. A new
   fixture-only route, `tests/fixtures/server/now-times.ts` (`POST /now-times/`), sets fixed times on `ec_now`
   for `now` (2026-01-15T00:00:00Z), `now-older` (2025-06-01T00:00:00Z) and `now-draft` (2026-03-01T00:00:00Z),
   following `media-record.ts` and `seo-panel.ts`: copied by `scripts/build-fixture-site.ts`, called from
   `addFixtureRecords` in `tests/e2e/fixture-seed.setup.ts`, idempotent for a reused server, and added to the
   route list in `tests/build/production-build.test.ts` (test first). HN1 keeps its fixed "January 15, 2026".
   Rejected: loosening HN1 to "some date" (weakens a check); reordering the fixtures (the date would still be the
   seeding day).
5. **Career (FR-004).** `career.ts` reads `scope` only; `career-view.ts` drops the four labelled parts and the
   newest-step rule; the part list holds "Scope" alone.
6. **Replacement (FR-005).** `replacementOf` returns undefined when the picked reference is missing, unusable,
   a draft or the project itself.
7. **Seed and types (FR-008).** `seed/seed.json` edited by hand in EmDash's export shape (tab indent, field
   order kept): the 12 fields go, `validation.pattern` goes from `working_on`, `reading`, `mba_research`,
   `ai_experiments` (their `maxLength` 200 and `required` stay), taxonomies keep `["posts", "projects"]`.
   `node scripts/operations/model-change.ts types` regenerates `emdash-env.d.ts`. The round-trip test in
   `tests/scripts/model-change.test.ts` must still pass byte for byte; if the hand edit is not in export shape,
   fix the edit, never the test. Don's `baseline` run afterwards is optional, as in E2.
8. **Fixtures (FR-009).** `seed/fixtures.json` takes the same model parts and drops every value of a removed
   field. The fixture site keeps working: entries stay (no project added or removed, so the project lists and
   counts in the seeded specs are unchanged). Coverage FR-009 asks for: a page and a project with panel values
   (`fixture-no-alt-page`, `fixture-project-03`, from `seo-panel.ts`) and without (every other). A project with
   an empty `problem` cannot be seeded, because the model requires `problem`, so that case is covered by the unit
   and component tests (a view with `problem: ""`); `fixture-empty` stays the seeded empty entry. A retired project with a usable
   `replaced_by` (`retired`) and without (`retired-to-draft`, and `retired-named`, which keeps its entry but loses
   its name and address); list pictures with and without alt; three Now entries with fixed times (Decision 4);
   the B4 empty entries unchanged.
9. **Where Don's steps live (FR-015).** In `docs/writing.md`, a paragraph "Removing the E3 fields (Don only)"
   after "Editing Now, a reading path or a career step", in the shape E2 used (#288): commands in code blocks,
   real names, the preview alias URL. The PR body repeats them under its preview-checks heading. A docs
   follow-up after the production runs replaces the paragraph with a one-line "where the fields went" note.
10. **Row wording (FR-014).** In this PR, rows E1 and E3 say the code, baseline, fixtures and types are done in
    this PR, give the corrected counts, the stale claims and the fallback order, and name what is left: Don's
    preview and production `remove-field` runs and pattern clearing, and the second live reading. A small docs
    follow-up (a `chore/` PR, as `chore/e2-row-done` was for E2) records the runs, the second reading's result
    and the alt comparison, marks E1 and E3 done, and retires the steps paragraph. Rejected: holding the PR open
    until the production runs (the runs need the merged code live first).
11. **Preview runs before approval.** The spec's order table puts Don's preview `remove-field` runs and preview
    pattern clearing before he approves (step 2), as E2 did. This proves FR-006's second half (the new code with
    the fields gone) on a deployed site before production. Only the production runs wait for the second reading
    (FR-016, FR-018). Doing the preview runs after step 4 instead is equally safe; it only loses that early proof.
    Other open previews on the shared database run `main`'s code, whose readers treat a missing field as empty
    (`text()` gives "", `time()` gives undefined), so they draw a fallback, not an error.

## Rollout order and what must hold at each step

| # | Who | Step | What must be true |
|---|-----|------|-------------------|
| 0 | Orchestrator | First live reading, done (`/private/tmp/claude-501/s/813403945610/scratchpad/live-before.tsv`, `projects-alts-before.tsv`). | – |
| 1 | Agent | PR with code, seed, fixtures, types, tests and docs; auto-merge armed. | The code must work with the fields present (production and preview today) and absent (fixture site, after Don's runs). |
| 1a | CI | `verify`, including the preview deploy and its crawl. | **No Don step is needed before CI is green.** The crawl checks links, status and the noindex header, not descriptions, and the new code ignores the old fields, so it passes whether or not the preview database has panel descriptions or still has the fields. Posts the repository links to must be published on the preview, as for every PR (unchanged). |
| 2 | Don | On `https://br-061-small-removals-dcc-web.drc-dev.workers.dev`: preview checks; then the four preview runs and preview pattern clearing; check again; check `/work-with-me/`'s panel description in the production admin. | Panel descriptions on the preview are **not required**. If Don moved them only on production, preview pages show the site default and projects their `problem`, which is the new code behaving as designed, not a regression; the real comparison is step 4. |
| 3 | Don | Approves; merge on green `verify`; production deploys from `main`. | – |
| 4 | Orchestrator | Second live reading, uncached, compared with the first (FR-016, FR-017). | Each response provably fresh (cache status not `HIT`, or a cache-busting request the cache cannot answer, such as a unique query string, with the build or version visible if available). All 14 page and project addresses equal in meta description, og:description and og:image; every non-empty `/projects/` list alt unchanged (all six were empty before). Posts and listings compared and any difference reported. A mismatch stops the rollout; Don fixes the panel in the admin and the reading is retaken. |
| 5 | Don | Production backup, four production runs, production pattern clearing; then looks at the live pages. | Only after step 4 passes. |
| 6 | Agent | Docs follow-up PR (Decision 10). | After step 5. |

## Don's steps (exact)

Run from the repository root of this worktree, in Don's own shell. Every shell starts with
`source ~/.nvm/nvm.sh && nvm use`. `EMDASH_PREVIEW_TOKEN` (preview Admin token) and `EMDASH_TOKEN` (production
Admin token) are already in his shell; the routine sends each only to its own site. The routine needs the Access
headers in `EMDASH_HEADERS` for whichever site it calls.

**Step 2, preview** (after CI is green, before approving):

1. Look at the branch preview: `/`, `/about/`, `/projects/`, a project story, `/contact/`. The Now block shows
   "Updated" with the entry's last-change date; the timeline shows scope and lists but no "Key decision", "What
   changed in how I worked", "What I wish I'd known" or "The skill that led to the next move"; pages and projects
   draw as before.
2. Undo point and Access headers for the preview:
   ```sh
   pnpm exec wrangler d1 time-travel info dcc-web-content-preview --env-file /dev/null
   cloudflared access login https://br-061-small-removals-dcc-web.drc-dev.workers.dev
   export EMDASH_HEADERS="cf-access-token: $(cloudflared access token -app=https://br-061-small-removals-dcc-web.drc-dev.workers.dev)"
   ```
3. The four preview runs, one collection per run:
   ```sh
   node scripts/operations/model-change.ts remove-field --to preview --preview-url https://br-061-small-removals-dcc-web.drc-dev.workers.dev projects description share_image list_image_description replaced_by_name replaced_by_url
   node scripts/operations/model-change.ts remove-field --to preview --preview-url https://br-061-small-removals-dcc-web.drc-dev.workers.dev pages description share_image
   node scripts/operations/model-change.ts remove-field --to preview --preview-url https://br-061-small-removals-dcc-web.drc-dev.workers.dev career_steps decision changed wish next_move
   node scripts/operations/model-change.ts remove-field --to preview --preview-url https://br-061-small-removals-dcc-web.drc-dev.workers.dev now updated
   ```
4. Clear the four patterns in the preview admin,
   `https://br-061-small-removals-dcc-web.drc-dev.workers.dev/_emdash/admin`: **Content Types** → **Now** → the
   pencil button **Edit Working on field** → under **Validation**, empty the **Pattern (Regex)** box (leave
   **Maximum characters** at 200 and **Required** on) → **Update Field**. Repeat for **Edit Reading field**,
   **Edit MBA research field** and **Edit AI experiments field**.
5. Look at the branch preview pages again: nothing should change. In the preview admin, open a project, a page, a
   career step and the Now entry: the removed fields are gone; a line break in "Working on" saves.
6. In the production admin, `https://www.doncoleman.ca/_emdash/admin`, open Pages → "Work with me" (draft
   `/work-with-me/`) and check its SEO panel **Description** holds the text the old Description field held.

**Step 5, production** (only after the orchestrator reports the second reading matched):

```sh
bash scripts/operations/backup-content.sh
cloudflared access login https://www.doncoleman.ca/_emdash/admin
export EMDASH_HEADERS="cf-access-token: $(cloudflared access token -app=https://www.doncoleman.ca/_emdash/admin)"
node scripts/operations/model-change.ts remove-field --to production projects description share_image list_image_description replaced_by_name replaced_by_url
node scripts/operations/model-change.ts remove-field --to production pages description share_image
node scripts/operations/model-change.ts remove-field --to production career_steps decision changed wish next_move
node scripts/operations/model-change.ts remove-field --to production now updated
```

Each production run asks for the database name: type `dcc-web-content`. Then clear the four patterns in
`https://www.doncoleman.ca/_emdash/admin` with the same labels as step 2.4, and look at `/`, `/about/`,
`/projects/` and a project story. A run that stops part-way is rerun with only the fields still present (the log
in `.cache/operations/` names each one removed). Optional, as in E2: a second backup and
`node scripts/operations/model-change.ts baseline ~/Backups/dcc-web/<UTC stamp the backup printed>`, which
should show no diff.

## Project Structure

### Documentation (this feature)

```text
specs/061-small-removals/
├── spec.md
├── plan.md      # this file; research, data model, quickstart and contracts are folded in
└── tasks.md     # next phase
```

### Source code touched

```text
src/lib/cms/pages.ts             # drop description, shareImage
src/lib/cms/projects.ts          # drop description, shareImage, list_image_description fallback, replaced_by_name/url
src/lib/cms/seo-panel.ts         # resolveHeadMetadata: pages [], projects [problem]
src/lib/cms/now.ts               # publishedAt/updatedAt order; date from updatedAt; view field `date`
src/lib/cms/career.ts            # scope only
src/lib/content/career-view.ts   # drop four parts and newest-step rule
src/layouts/PageLayout.astro     # panel image only
src/layouts/ProjectLayout.astro  # panel image only; fields { problem }
src/components/sections/Now.astro  # now.date
seed/seed.json, seed/fixtures.json, emdash-env.d.ts
tests/fixtures/server/now-times.ts (new), scripts/build-fixture-site.ts, tests/e2e/fixture-seed.setup.ts
docs/content-model.md, docs/writing.md, docs/complexity-review.md (rows E1, E3)
```

**Structure Decision**: existing layout; no new source directory.

## Test changes and coverage map

New-first (each fails on today's code):

| Behaviour | Test (layer) |
|---|---|
| Page view ignores `description` and `share_image` | `tests/unit/cms/pages.test.ts` (unit): an entry with both set gives a view with neither. |
| Project view ignores `description`, `share_image`; list alt ignores `list_image_description` | `tests/unit/cms/projects.test.ts` (unit): alt is `""` when the picture's alt is empty and the field is set. |
| Retired project with only `replaced_by_name`/`replaced_by_url` names no replacement | `tests/unit/cms/projects.test.ts` (unit). |
| Head: page with empty panel gets the site default; project with empty panel gets `problem`, then the site default; no panel image gives og-default | `tests/unit/cms/seo-panel.test.ts` (unit) for `resolveHeadMetadata`; `tests/component/PageLayout.test.ts` and `tests/component/project/ProjectLayout.test.ts` (component) for og:image falling to the site default. |
| Now order by `publishedAt`, `updatedAt`, slug; date is the UTC day of `updatedAt`; unreadable gives no date | `tests/unit/cms/now.test.ts` (unit); `tests/component/sections/Now.test.ts` (component) for `date`. |
| Career reader and view draw no reflection even when data holds them | `tests/unit/cms/career.test.ts`, `tests/unit/content/career-view.test.ts` (unit); `tests/component/sections/CareerTimeline.test.ts` (component): the terms list is `["Scope"]`. |
| Baseline: counts 10/6/8/7/14/4, no Now pattern, both taxonomies on both collections | `tests/unit/content-model/seed.test.ts` (unit); `fixture-seed.test.ts`; `types.test.ts`; `tests/scripts/model-change.test.ts` round trip. |
| Fixture-only route stays out of production | `tests/build/production-build.test.ts` (build): add `now-times` to the route list. |

Removed or rewritten assertions and where their behaviour now is:

| Removed / rewritten | Now covered by, or behaviour gone |
|---|---|
| `pages.test.ts` share_image → `shareImage` (49–63) | Gone (field not read); replaced by the "ignores" test. |
| `projects.test.ts` list_image_description fallback (88) | Gone; replaced by the alt-is-empty test. |
| `projects.test.ts` share_image tests (133–142) | Gone; panel image tests in `ProjectLayout.test.ts` and `share-image` cover the picture. |
| `projects.test.ts` replaced_by_name/url (171–186) | Gone; reference cases stay; new "name only gives none" test. |
| `ProjectLayout.test.ts` shareImage cases (49–66, 107–111) | Gone; panel image used / unusable panel falls to site default stays. |
| `Seo.test.ts` page `shareImage` (225) | Gone; panel image cases in `PageLayout.test.ts` and `seo-seeded.spec.ts`. |
| `seo-panel.test.ts` page/project `description` fallback | Rewritten: page → site default, project → `problem`. |
| `now.test.ts` `updated` order and day (52–107) | Rewritten on `publishedAt`/`updatedAt`. |
| `Now.test.ts` `updated` prop | Renamed to `date`. |
| `career.test.ts` next_move (43–44), `career-view.test.ts` reflections and newest rule (52–74), `CareerTimeline.test.ts` labels (42–95) | Gone; replaced by the "no reflections" tests. |
| `fixture-seed.test.ts` share_image empties (56–57, 130), replaced_by_name (380–387), Now `updated` (435–439), next_move (499–505) | Gone with the fields; Now times move to the route (Decision 4). |
| `seed.test.ts` page field list (209), `replaced_by_url` pattern (228), reflection list (244), Now `updated` (294) | Rewritten to the new lists. |
| e2e `pages-seeded.spec.ts` T3 (83–85) page description from the field | Rewritten: the work-with-me fixture page draws `site.defaultDescription` ("Writing, projects and consulting from Don Coleman."); panel description is `seo-seeded.spec.ts` (184). |
| e2e `career-timeline.spec.ts` HC2 next-move half | Gone; the current-role half stays; "no reflection parts" is the component test. |
| e2e `projects-seeded.spec.ts` PS4 `retired-named` (161–170) | Rewritten: a retired project with no picked replacement says it is retired and names none (no link). The long-name wrapping check goes with the field. |
| e2e `projects-seeded.spec.ts` PS4 `minimal` (182–186) | Stays, minus the "not contain the replacement name" line. |
| e2e `home-about-seeded.spec.ts` HN1 | Unchanged; times come from the route. Comment updated. |

FR-011: `tests/e2e/a11y.spec.ts` and `career-timeline.a11y.spec.ts` run unchanged on the touched templates.

Gate: the change touches `src/`, so the tier is full. The orchestrator asks Don before a full local run or lets
CI be the gate.

## Validation scenarios (for the PR body)

1. Fixture site: a page with no panel description has `<meta name="description">` = the site default; the
   fixture page with a panel description has the panel's.
2. A project with no panel description has its `problem` as the description; with no usable panel image,
   og:image is `/og-default.png`.
3. `/projects/`: a list picture with empty alt is drawn with `alt=""`.
4. A retired project with a usable `replaced_by` links it; one without draws the retired lead only.
5. Home: Now shows "Updated January 15, 2026" from the fixture `updatedAt`; `now-older` and the draft never show.
6. About: no step shows any of the four reflection labels.
7. Seed tests: 49 fields; both taxonomies on both collections; no pattern on the four Now one-line fields;
   `emdash-env.d.ts` matches the generator byte for byte; the seed round trip is byte for byte.
8. Live (after merge): the second uncached reading equals `live-before.tsv` for all 14 page and project
   addresses; non-empty `/projects/` alts unchanged.

## Contract notes (for the PR body)

- Public HTML head: for pages and projects, description and og:image now come only from the SEO panel (then
  `problem` for a project, then the site defaults). Posts unchanged.
- `NowView.updated` is renamed `date`; its value is the UTC day of the entry's `updatedAt`. A saved, unpublished
  draft moves it once the cached home page is redrawn (Don accepted).
- `PageView` and `ProjectView` lose `description` and `shareImage`.
- Content model baseline: 61 to 49 fields; four Now patterns removed; taxonomies unchanged.
- Fixture site: new fixture-only `POST /now-times/`, never in the production or preview-deploy build.
- No change to endpoints, bindings, cache tags or cost.

## Docs (FR-012 to FR-015)

- `docs/content-model.md`: field tables per FR-008 (pages, projects, career steps, Now); Now date from
  `updatedAt` (a saved draft moves it); the description and share picture order of FR-001; the four Now
  one-line fields accept a line break, which the site joins into one line; the old-collections mapping line
  ("`image` is `share_image`") updated; one sentence that until Don's runs the old fields may still show in the
  admin but are not read, naming the steps paragraph in `docs/writing.md`. The docs-field test
  (`tests/unit/content-model/description.test.ts`) checks the tables against the seed.
- `docs/writing.md`: SEO panel section (no `description` or `share_image` fallback); project story steps (no
  list picture description; alt set on the picture itself; no replacement name/address); Now (no `updated`;
  the date is when the entry last changed); career step (no reflections); conventions list (drop "`updated` is
  not in the future"); the steps paragraph (Decision 9).
- `docs/complexity-review.md`: rows E1 and E3 per Decision 10. E3: what was done; the taxonomy detach not done
  (Don, 10 December 2026); the five stale places (spec "Where rows E1 and E3 are stale"); counts career steps 14
  to 10, Now 7 to 6, pages 10 to 8, projects 19 to 14, −12 in all, 61 to 49; the Now date's new source. E1:
  stage 3 done here, its −4 realised in the repository, the fallback order of FR-001; the runs left.
- No other doc names a removed field (searched `docs/`, `.claude/`, `CLAUDE.md`).

## Requirement coverage

| FR | Where |
|---|---|
| FR-001 | Decision 1; tests table |
| FR-002 | Decision 2 |
| FR-003 | Decisions 3, 4 |
| FR-004 | Decision 5 |
| FR-005 | Decision 6 |
| FR-006 | Decision 11; Rollout 1, 1a |
| FR-007 | Technical Context; no cache-tag change |
| FR-008 | Decision 7 |
| FR-009 | Decision 8 |
| FR-010 | Test changes and coverage map |
| FR-011 | Principles IX; coverage map |
| FR-012, FR-013 | Docs |
| FR-014 | Decision 10; Docs |
| FR-015 | Decision 9; Don's steps |
| FR-016, FR-017 | Rollout 4 |
| FR-018 | Rollout 2, 5; Don's steps |
| FR-019 | Principles II; Rollout 4 |

## Risks

- **A panel value Don missed** shows only after the deploy; step 4 catches it before any production removal, and
  the old field still holds the value.
- **The hand-edited seed drifts from export shape** and the round-trip test fails; fix the edit.
- **The admin's Update Field keeps the old pattern** (server merge). Don's step 2.5 check (a line break saves)
  shows it on the preview first; if it fails, stop and report, no code workaround.
- **A cached reading** passes falsely; step 4 must prove freshness per response.
- **Fixture route column names** (`ec_now`, `published_at`, `updated_at`) are EmDash internals; the seeded HN1
  fails loudly if they change.
