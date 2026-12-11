# Feature Specification: Small content model removals (E3, with E1 stage 3)

**Feature Branch**: `061-small-removals`

**Created**: 2026-12-10

**Status**: Draft

**Input**: Item E3 of `docs/complexity-review.md` ("Small removals"), with stage 3 of item E1 folded in (Don,
10 December 2026). E3's own removals: `list_image_description`; `updated` on Now (use the entry's own update
time); detach Tags from posts and Categories from projects; drop the style-only patterns the reader already
re-checks; the four career reflections (decision 4: `decision`, `changed`, `wish`, `next_move`); and
`replaced_by_name` and `replaced_by_url` on projects (decision 10; `replaced_by` stays). E1 stage 3: stop reading
`description` and `share_image` on pages and projects, so the SEO panel is the only source, then `problem` for a
project, then the site default, and remove those four fields in the same remove-field runs, one collection per
run. Rows E1 and E3 are updated with what was done.

## Context and fixed decisions

These are constraints, not open questions:

1. **Don moved the 14 descriptions** (8 pages, 6 projects) into the SEO panel on production on 9 December 2026
   (E1 stage 2). **The one career sentence** in `decision` (step "Manager, Enterprise Systems Development") is
   already moved, so the four reflection fields may be removed.
2. **The live reading before any code change exists.** The orchestrator recorded the meta description,
   og:description and og:image of every sitemap address on `https://www.doncoleman.ca` at the start of this run
   (`/private/tmp/claude-501/s/813403945610/scratchpad/live-before.tsv`, tab-separated: address, meta description,
   og:description, og:image; 27 addresses: 7 pages, `/projects/` and 6 projects, the rest posts and listings).
   Every page and project in it has og:image `https://www.doncoleman.ca/og-default.png`, the site default, so no
   live page or project draws a `share_image` today.
3. **Production responses are cached** (`cf-cache-status: HIT`). A reading taken from a cached copy shows the old
   code's output and proves nothing.
4. **Agents never sign in to the EmDash admin, never edit content and never run a model change** (constitution
   Principles II and V, `CLAUDE.md` "Content"). Every change to the preview or production content model is Don's,
   with `scripts/operations/model-change.ts remove-field` for field removals, one collection per run, preview
   database first, then production. Anything needing the admin is Don's step.
5. **Tests only where Principle I applies.** Docs are not test-first.
6. **No full local gate without Don's go-ahead.**

### What the tree does today (checked on `origin/main` at c06ab13c)

Field counts in `seed/seed.json`: career steps 14, Now 7, pages 10, posts 7, projects 19, reading paths 4 (61).

- **`description` and `share_image` (pages, projects).** `src/lib/cms/pages.ts` and `src/lib/cms/projects.ts`
  read both into the view. `PageLayout.astro` and `ProjectLayout.astro` use `shareImage` as the share picture
  when the panel image is unusable, and pass `description` (and `problem` for a project) to `resolveHeadMetadata`
  as the fallback after the panel description. Nothing else draws either field. Both `description` fields are
  required in the model.
- **`list_image_description` (projects).** `toProjectSummary` uses it as the list picture's alt text only when the
  picture's own alt text is empty. One fixture project fills it.
- **`updated` (Now).** Required. `src/lib/cms/now.ts` reads it twice: it orders the published Now entries
  (`updated`, then `publishedAt`, then `updatedAt`, then slug) and it gives the "Updated" date that
  `src/components/sections/Now.astro` draws on the home page. The reader already falls back to `updatedAt`, the
  entry's own update time, for ordering.
- **The four reflections (career steps).** `src/lib/cms/career.ts` reads `decision`, `changed`, `wish` and
  `next_move` with `scope`; `src/lib/content/career-view.ts` draws each as a labelled part ("Key decision",
  "What changed in how I worked", "What I wish I'd known", "The skill that led to the next move") and leaves
  `next_move` out on the newest step. Only `scope` stays.
- **`replaced_by_name` and `replaced_by_url` (projects).** `replacementOf` in `src/lib/cms/projects.ts` uses them
  only for a retired project whose `replaced_by` link is empty or unusable. Two fixture projects fill them; one
  holds a name over 60 characters.
- **Taxonomies.** The seed attaches both Categories (`category`) and Tags (`tag`) to posts and projects (the seed
  added projects to EmDash's defaults; `docs/content-model.md` "Taxonomies"). The site reads Categories only for
  posts (`src/lib/cms/topics.ts`, `posts.ts`) and Tags only for projects (`themesOf` in `projects.ts`). In the
  fixtures no post has a Tag and no project has a Category. Detaching means Tags on projects only and Categories
  on posts only.
- **Validation patterns.** The seed carries patterns on: career `start` and `end` (month format; `start` is
  re-checked by the timeline, which drops a step whose start is not a month); the four one-line Now fields
  `working_on`, `reading`, `mba_research`, `ai_experiments` (`^[^\r\n]+$`; the Now reader's `line()` joins line
  breaks into one line, so it re-checks them); `pages.path` (structural, re-checked); project `problem` (one
  sentence ending in `.`, `?` or `!`; not re-checked) and reading path `description` (one sentence ending in a full
  stop; not re-checked); the URL patterns on `demo_url` (a `drc.dev` address), `stand_in_url`, `source_url` and
  `replaced_by_url` (https; the reader re-checks https). Only the four Now patterns are both style-only and
  re-checked by the reader.
- **How each change is applied to a deployed model.** `remove-field` removes fields only. Neither it nor EmDash's
  CLI (`schema` has `add-field` and `remove-field`; `taxonomy` lists and adds terms) can change a taxonomy's
  collections or a field's pattern. EmDash 1.7.0's admin API has a taxonomy update route that accepts
  `collections` and a field update route, which the admin uses.
- **Files that name the removed fields**: `seed/seed.json`, `seed/fixtures.json`, `emdash-env.d.ts`, the readers
  and layouts above, the tests (`tests/unit/content-model/seed.test.ts`, `fixture-seed.test.ts`,
  `tests/unit/cms/{now,career,pages,projects}.test.ts`, `tests/unit/content/career-view.test.ts`,
  `tests/component/sections/CareerTimeline.test.ts`, `tests/component/Seo.test.ts`,
  `tests/component/project/ProjectLayout.test.ts`, and any seeded or end-to-end spec the plan finds), and the docs
  (`docs/content-model.md`, `docs/writing.md`, rows E1 and E3 of `docs/complexity-review.md`).

### Where rows E1 and E3 are stale against the tree

1. **"Drop the style-only patterns that the reader already re-checks"** names no fields. Only the four one-line Now
   patterns qualify. `problem` and the reading path `description` are style-only but not re-checked, the month
   and URL patterns are not style-only, and the two E2 link patterns are already gone. And a pattern is not
   removed by `remove-field`: it is a field edit.
2. **"Detach Tags from posts and Categories from projects"** is not a field removal and has no command in
   `model-change.ts` or EmDash's CLI. It is a taxonomy edit, and the seed baseline's taxonomy lists change with it.
3. **E3's counts** are right for career steps (14 to 10) and projects (19 to 14 with E1), but the row leaves out
   Now (7 to 6) and pages (10 to 8, from E1). E3's own −8 plus E1's −4 is −12: the model goes from 61 fields to 49.
4. **E1's −4 is "not yet realised"**; this change realises it, and E1's fallback order after it is: page, panel
   then the site default; project, panel then `problem` then the site default; share picture, panel then the site
   default.
5. **E3 says nothing of the "Updated" date's source on the home page**: today it is the hand-set `updated` field,
   and after the change it is the entry's own update time, which can differ from today's date.

### The order of steps

The code change is safe to deploy while the old fields still exist: it simply stops reading them. The removals
come after.

| # | Who | When | Step |
|---|-----|------|------|
| 0 | Orchestrator | Done, before any code change | The first live reading (Context 2). |
| 1 | Agent | – | Opens the pull request: readers, layouts, seed (by hand), types, fixtures, tests, docs. Auto-merge armed. |
| 2 | Don | Before approving | On this branch's preview, which reads the shared preview database with the new code, checks that pages and projects show their panel descriptions. Then runs the four preview `remove-field` runs and the preview taxonomy and pattern edits. |
| 3 | Don | – | Approves; the pull request merges on a green `verify` and production deploys. |
| 4 | Orchestrator | After the deploy, before any production removal | The second live reading, uncached (FR-016). It must match the first for every page and project. A mismatch stops the rollout. |
| 5 | Don | After step 4 passes | Production backup, then the four production `remove-field` runs, one collection per run, and the production taxonomy and pattern edits. |

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Search engines and share previews see the same text (Priority: P1)

Someone shares a page or a project, or a search engine reads it, after the change has deployed. The meta
description, og:description and og:image are the same as before the change, because they now come from the SEO
panel, where Don moved them.

**Why this priority**: This is the one change visitors and search engines could notice. A panel value Don missed
was hidden by the old fallback and would show only now.

**Independent Test**: Component tests draw a page and a project with a filled old field and an empty panel, and
see the old field ignored. The live comparison (step 4) checks the real content.

**Acceptance Scenarios**:

1. **Given** a page with a panel description, **When** it is drawn, **Then** the meta description and
   og:description are the panel's. **Given** a page with no panel description, **Then** they are the site
   default, whatever its `description` field holds.
2. **Given** a project with no panel description, **When** it is drawn, **Then** the description is its `problem`,
   or the site default when `problem` is empty, whatever its `description` field holds.
3. **Given** a page or project with no usable panel image, **When** it is drawn, **Then** og:image is the site
   default, whatever its `share_image` field holds.
4. **Given** the deployed code, **When** the second live reading is taken uncached, **Then** every page and
   project matches the first reading in all three values.

---

### User Story 2 - Pages draw the same without the removed fields (Priority: P1)

A visitor opens the home page, the About timeline and the projects list and stories. Nothing breaks and nothing
drawn depends on a removed field.

**Why this priority**: Principle V: a template must not fail on content it cannot use, and the removed fields
must not leave gaps.

**Independent Test**: Unit and component tests on the readers and templates, and the seeded-site tests on the
fixture site with the fields gone from the seed.

**Acceptance Scenarios**:

1. **Given** a published Now entry, **When** the home page is drawn, **Then** the "Updated" date is the UTC day of
   the entry's own update time, and with no readable update time no "Updated" line is drawn.
2. **Given** a career step, **When** the timeline is drawn, **Then** it shows scope and the lists, and no
   "Key decision", "What changed in how I worked", "What I wish I'd known" or "The skill that led to the next
   move" part.
3. **Given** a project whose list picture has alt text, **When** the projects list is drawn, **Then** the
   picture's alt is that text; **Given** a list picture with empty alt text, **Then** the picture is drawn with an
   empty alt, as a decorative picture beside the project's title link.
4. **Given** a retired project with a usable `replaced_by` link, **When** it is drawn, **Then** it names that
   project with a link; **Given** a retired project with none, **Then** no replacement line is drawn.

---

### User Story 3 - Don's admin shows only what the site uses (Priority: P2)

Don opens a post, a project, a career step, the Now entry and a page in the admin. The removed fields are gone,
a post has no Tags picker, a project has no Categories picker, and the four Now one-line fields no longer reject
a line break.

**Why this priority**: That is the point of E3: fewer fields and pickers the site never reads.

**Independent Test**: Read the admin after Don's runs, on the preview and then production.

**Acceptance Scenarios**:

1. **Given** Don's preview runs are done, **When** he opens each collection in the preview admin, **Then** the
   12 fields are gone and the pickers are detached.
2. **Given** the second live reading passed, **When** Don runs the production steps, **Then** the same holds on
   production and the live pages look as before.

---

### User Story 4 - The baseline and the records match (Priority: P3)

A future agent reading `seed/seed.json`, `docs/content-model.md`, `docs/writing.md` or rows E1 and E3 sees the
model as it is and knows what this change did.

**Independent Test**: The seed, round-trip, types, fixture-model and doc path tests pass.

**Acceptance Scenarios**:

1. **Given** the change, **When** the seed tests run, **Then** career steps have 10 fields, Now 6, pages 8, posts
   7, projects 14 and reading paths 4, Categories are attached to posts only, Tags to projects only, and the four
   Now one-line fields carry no pattern.

### Edge Cases

- **A panel value Don missed.** The second reading differs for that address; the rollout stops before any
  production removal. Don fills the panel in the admin (no deploy needed), and the reading is taken again. The old
  field still holds the value, so nothing is lost.
- **The second reading hits a cached copy.** A cached copy can predate the deploy. The reading must prove each
  response was rendered by the new code (FR-016), or it does not count.
- **A page or project outside the sitemap** (a hidden page, a noindex entry) is not in either reading. Don said
  there are 8 pages with descriptions; the sitemap lists 7. The plan names the eighth if the tree or the fixture
  shows it, and Don checks it on the preview (step 2).
- **A list picture whose alt is empty but whose `list_image_description` holds text on production.** After the
  change its alt is empty. FR-017 catches it before the removal.
- **The Now update time moves when Don edits the entry.** That is the intent: the date is when the entry last
  changed. The plan checks against EmDash 1.7.0 whether saving a draft of a published entry changes the
  published entry's update time; if it does, the reader uses the time of the last publish instead, so a draft
  never changes the live date.
- **Terms already picked on the side being detached** (a Tag on a post, a Category on a project, on production).
  The site never reads them, so nothing visible changes. What EmDash does with them on detach is Don's to see in
  the admin; no term is deleted by this change.
- **A `remove-field` run stops partway.** Nothing reads the fields, so the site is unaffected. Don reruns with only
  the fields still present (the log in `.cache/operations/` names each one removed).
- **A preview reset** (`content:pull --to preview --reset`) after step 2 brings the old fields back on the
  preview. Harmless; step 2 can be repeated.

## Requirements *(mandatory)*

### Functional Requirements

**The site (agent, in the pull request)**

- **FR-001**: The page and project readers MUST no longer read `description` or `share_image`. A page's
  description MUST come from the SEO panel, then the site default. A project's MUST come from the panel, then
  `problem`, then the site default. The share picture of both MUST come from a usable panel image, then the site
  default. Posts are unchanged.
- **FR-002**: The project reader MUST no longer read `list_image_description`. The list picture's alt MUST be the
  picture's own alt text, and empty when that is empty.
- **FR-003**: The Now reader MUST no longer read `updated`. The "Updated" date MUST be the UTC day of the entry's
  own update time (see Edge Cases for drafts), and newest-first ordering MUST use the publish time, then the update
  time, then the slug. With no readable time, no "Updated" line is drawn.
- **FR-004**: The career reader and timeline MUST no longer read or draw `decision`, `changed`, `wish` or
  `next_move`, and the rule that hides `next_move` on the newest step goes with them.
- **FR-005**: The project reader MUST no longer read `replaced_by_name` or `replaced_by_url`. A retired project
  names its replacement only through a usable `replaced_by` link.
- **FR-006**: Every change in FR-001 to FR-005 MUST be safe to deploy while the old fields still exist in the
  database: a value in a removed field MUST change nothing that is drawn, and its absence MUST break nothing.
- **FR-007**: Every other page and template, and every cache tag, MUST draw and behave as today.

**Baseline, types and fixtures (agent)**

- **FR-008**: `seed/seed.json` MUST drop the 12 fields (projects: `description`, `share_image`,
  `list_image_description`, `replaced_by_name`, `replaced_by_url`; pages: `description`, `share_image`; career
  steps: `decision`, `changed`, `wish`, `next_move`; Now: `updated`), attach `category` to `posts` only and `tag`
  to `projects` only, and drop the pattern from `working_on`, `reading`, `mba_research` and `ai_experiments`.
  Nothing else changes, and the round-trip test MUST still pass byte for byte. `emdash-env.d.ts` MUST be
  regenerated with `node scripts/operations/model-change.ts types` and pass its byte test.
- **FR-009**: `seed/fixtures.json` MUST hold the same model and set none of the removed fields. The fixture site
  MUST keep entries that exercise: a page and a project with and without panel values; a project with an empty
  `problem` and no panel description; a retired project with and without a usable `replaced_by`; a list picture
  with and without alt text; several Now entries whose order and date come from their own times; and the empty
  entry per collection from B4.

**Tests (agent)**

- **FR-010**: Following Principle I, each behaviour change in FR-001 to FR-005 MUST start with a test that fails
  on the current code, at the cheapest layer that observes it (unit for readers and the timeline view, component
  for the layouts and the Now section, seeded-site only where the fixture content is what is checked). The plan
  maps every removed assertion to where its behaviour is now covered, or states that the behaviour itself is gone.
- **FR-011**: The automated accessibility checks MUST still pass on every touched template (home, About, projects
  list, project story, default page): WCAG 2.2 AA, with no image missing an alt attribute and no empty part
  heading.

**Docs (agent)**

- **FR-012**: `docs/content-model.md` MUST list the fields as in FR-008, the taxonomies as attached after the
  change, the Now date's source, the description and share picture order of FR-001, and that the four Now one-line
  fields accept a line break the site joins. Until Don's runs are done, the old fields may still show in the admin
  but are not read; the doc MUST say so in one sentence naming the steps.
- **FR-013**: `docs/writing.md` MUST match: no `share_image` fallback in the SEO panel section, no `updated` in the
  Now instructions, no reflection fields, no replacement-name fields, and list picture alt text set on the picture
  itself.
- **FR-014**: Row E3 of `docs/complexity-review.md` MUST record what was done: the fields, taxonomies and patterns
  removed in the code and baseline, the counts per collection (career steps 14 to 10, Now 7 to 6, pages 10 to 8,
  projects 19 to 14), the places the row was stale (Context, "Where rows E1 and E3 are stale"), the two live
  readings and their result, and that the deployed model matches once Don's runs are done. Row E1 MUST record
  that stage 3 was done here and its −4 realised, with the fallback order of FR-001.
- **FR-015**: The docs MUST give Don's steps in one place (`docs/operations.md` or `docs/writing.md`, the plan
  chooses), with full commands and real collection, field and database names: the backup, the four
  `remove-field` runs per database (one collection per run, preview with `--preview-url`, production after the
  second reading), and the taxonomy and pattern edits with the admin labels to use. The pull request body MUST
  repeat them under its preview-checks heading.

**Rollout (constraints on the orchestrator and Don)**

- **FR-016**: After the code that stops reading the old fields is live on production, and before any
  production remove-field run, the orchestrator MUST take the second reading of every sitemap address
  (address, meta description, og:description, og:image), with responses that are provably fresh renders of the
  deployed code, not cached copies (for example, a cache status that is not `HIT` on each response, or a request
  the cache cannot answer). It MUST match the first reading for every page and project. Any mismatch, or a
  response that cannot be shown to be fresh, stops the rollout, and the PR or a follow-up records it. Posts and
  listings are compared too, and a difference there is reported, since this change must not touch them.
- **FR-017**: Before the merge, the orchestrator MUST record the alt text of every list picture on the live
  `/projects/` page (read-only). After the deploy, as part of the second reading, every alt that was non-empty
  MUST be unchanged. An alt that became empty stops the rollout until Don sets the picture's own alt text.
- **FR-018**: Every model change MUST be made by Don, preview database first, then production after FR-016 and
  FR-017 pass, with a production backup immediately before. Field removals MUST use
  `scripts/operations/model-change.ts remove-field`, one collection per run (projects, pages, career steps,
  Now). The taxonomy detach and the four pattern removals are made by Don in the admin, or with a guarded
  command the plan adds to `model-change.ts` if the admin cannot do it. No agent runs any of them.
- **FR-019**: No agent edits content. A missing panel value, or a missing alt text, is fixed by Don in the admin.

### Key Entities

- **Projects**: 14 fields after the change. Description from the panel, then `problem`; share picture from the
  panel; replacement from `replaced_by`; themes from Tags.
- **Pages**: 8 fields. Description and share picture from the panel only.
- **Career steps**: 10 fields; `scope` is the one reflection-like part left.
- **Now**: 6 fields; its date is the entry's own update time.
- **Categories / Tags**: Categories on posts (topics), Tags on projects (themes).
- **The two live readings**: before and after the code change; the second gates the production removals.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The committed baseline holds 49 fields (61 before): career steps 10, Now 6, pages 8, posts 7,
  projects 14, reading paths 4. Each deployed database matches once Don's runs are done.
- **SC-002**: The second live reading matches the first for all 14 page and project addresses (7 pages,
  `/projects/` and 6 projects) in all three values, and every non-empty list picture alt on `/projects/` is
  unchanged.
- **SC-003**: A search of `src/`, `tests/`, `seed/` and `emdash-env.d.ts` finds none of the 12 removed field names
  on the collections they leave (`updated` stays on posts; `description` stays on reading paths). Docs name them
  only in rows E1 and E3 and in Don's step commands.
- **SC-004**: The touched templates pass the automated WCAG 2.2 AA checks, and the full gate passes in CI.

## Assumptions

- Judgment call: "the style-only patterns the reader already re-checks" are the four one-line Now patterns, the
  only ones that are both. `problem` and the reading path `description` keep their patterns (style-only but not
  re-checked); removing them would be a separate decision for Don.
- Judgment call: an empty list picture alt is drawn as `alt=""`, since the project title beside it is the link
  text, and FR-017 guards the live content. The row's own reason ("the image carries its own alt text") stands.
- Judgment call: the seed is edited by hand and `types` run, as E2 did; Don's later `baseline` run is the check,
  and is optional, as in E2.
- The second reading is taken by the orchestrator, read-only, like the first; it needs no secret.
- No recurring cost (Principle VIII), endpoint, binding or migration (Principle IV) changes; no personal data is
  involved (Principle VI).
- Accessibility: every public page touched MUST meet WCAG 2.2 AA (Principle IX).
