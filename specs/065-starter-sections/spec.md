# Feature Specification: Starter sections

**Feature Branch**: `065-starter-sections`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: "Starter sections (E5 part 1 of 3): add more reusable EmDash sections for the things Don writes most, copied in on insert as a writing aid." Source: the E5 row of `docs/complexity-review.md` ("More starter sections for the things written most (today there is one, the project story)"; note: "Sections are copied in on insert; they are a writing aid, not a live include").

## Scope

This is part 1 of 3 of item E5 in the simplification plan (`docs/complexity-review.md`).

- **In scope**: more starter sections in the EmDash Sections library, the means for Don to put them into the
  preview and production content databases, and the docs that describe them.
- **Out of scope**: part 2, site settings in the CMS (name, tagline, social links, default share image,
  decision 3), and part 3, the widget trial (decision 2). Each is a later pull request. No change to how any
  public page is drawn, no change to the existing `project-story` section, and no change to any collection or
  field.

## Clarifications

### Session 2026-12-12

- Don, after the pull request was open: the `add-sections` command is too much machinery for one
  section. It was removed with its tests (FR-005 to FR-007 and the operator steps that use it no longer
  apply; `plan.md` and `tasks.md` phases 2 and 4 are superseded). The seed and fixture entry and the docs
  stay. Don creates the section in the admin's Sections screen, on the preview and then on production.

### Session 2026-12-11

- Q: Which new starter sections should be added to the editor's Sections library, next to the existing
  "Project story" section? → A: One new section, **Comparison** (`comparison`): an empty lead paragraph; a
  table with header row "Option | Criterion 1 | Criterion 2 | Criterion 3" and two empty body rows; an empty
  closing paragraph for why the chosen option won; no heading. No post outline.

## What the tree shows today

Checked against `origin/main` at `fed31fc1` on 2026-12-11.

- A section is a row in EmDash's own `_emdash_sections` table in the content database. The editor's Sections
  library (the section button) lists them, and inserting one copies its blocks into the body. Nothing links the
  entry back to the section afterwards.
- `seed/seed.json` holds one section, `project-story` (title "Project story", source `theme`): level-2 headings
  Problem, Options, Build, Lessons, an empty paragraph under each, and an empty comparison table with a header
  row after Options. `seed/fixtures.json` holds the same section. Unit tests in `tests/unit/content-model/` pin
  its shape (`project-story-section.ts`) and that the seed holds exactly one section (`seed.test.ts`).
- The seed applies only to a fresh database (`docs/operations.md`, "Changing the content model on
  production"). EmDash's seed apply creates a section that is absent and skips one that exists. On the live
  databases the `project-story` section was created by a one-off script in slice 10 (since removed), which
  created it through EmDash's sections API only when absent and never updated one.
- `seed/seed.json` is EmDash's own export with the content removed, pinned by a round-trip test, and
  `scripts/operations/model-change.ts baseline` rewrites it from a production dump. A section that exists only
  in the seed and not in production would be dropped by the next `baseline` run, so a new section must also
  be put into the live databases.
- EmDash's CLI has no sections command. Its admin API has `GET`/`POST /_emdash/api/sections` and
  `GET`/`PUT`/`DELETE /_emdash/api/sections/<slug>`, needing the `sections:read` or `sections:manage`
  permission. `model-change.ts` has no sections command today.
- The writing guide (`docs/writing.md`) prescribes one recurring structure: the four-part project story, with
  the Options part as "a short paragraph, the comparison table, then a line saying why the chosen option won",
  cells reading Yes, Partly or No and the chosen option's name in bold. For posts it prescribes only that
  headings start at level 2; there is no prescribed post shape and no series-post shape. Pages, Now, reading
  paths and career steps are either one-off pages or field forms with no body structure to start from.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start a recurring structure from the Sections library (Priority: P1)

Don is writing a post (or a project story) in the admin and needs a structure the writing guide already
prescribes. He opens the Sections library from the editor, finds the starter section by its title, inserts it,
and fills in the copied blocks. The entry holds its own copy; later changes to the section do not touch it.

**Why this priority**: This is the whole point of E5 part 1: less retyping of structure Don writes often.

**Independent Test**: On a fresh local database seeded from the committed seed, the Sections library lists the
new sections with their titles, and each one's stored blocks match the skeleton in this spec.

**Acceptance Scenarios**:

1. **Given** a database seeded from `seed/seed.json`, **When** the sections are listed, **Then** the
   `project-story` section and each new starter section agreed in FR-001 are present, and nothing else.
2. **Given** a new starter section, **When** its blocks are read, **Then** they are only EmDash built-in
   blocks, headings (if any) are level 2, text placeholders are empty, and a table has a header row and empty
   body cells.
3. **Given** a published entry whose body began from a starter section, **When** the section is later changed
   or deleted, **Then** the entry's body is unchanged.

---

### User Story 2 - Don puts the sections into the preview and production databases (Priority: P1)

Don runs one committed, guarded command against the shared preview database, checks the Sections library in
the preview admin, then runs it against production. The command creates each seed section that is missing,
leaves every existing section untouched, and says what it created and what it skipped.

**Why this priority**: Without this the sections exist only for fresh databases, and the next `baseline` run
would drop them from the seed.

**Independent Test**: Against a local stub of EmDash's sections API, the command creates only the missing
sections, makes no update or delete call, and a second run creates nothing.

**Acceptance Scenarios**:

1. **Given** a database that has `project-story` and none of the new sections, **When** Don runs the command
   for that database, **Then** each new section is created, `project-story` is skipped, and the output names
   both.
2. **Given** the command has already run, **When** Don runs it again, **Then** it creates nothing and reports
   every section as already present.
3. **Given** a section with the same slug that Don has changed in the admin, **When** the command runs,
   **Then** it leaves Don's version alone and reports it as present.
4. **Given** a check-only run, **When** Don runs it, **Then** it lists which seed sections are missing and
   changes nothing.
5. **Given** no target or an unknown target, **When** the command runs, **Then** it stops with a plain
   message before any request.

---

### User Story 3 - The docs say which sections exist and when to use them (Priority: P2)

Don reads the writing guide to see which starter sections exist, what each one gives, and when to insert it.
The content model page lists the sections in the stored model; the simplification plan records that E5 part 1
is done and parts 2 and 3 are open.

**Why this priority**: The sections are a writing aid; Don must know they are there.

**Independent Test**: Read the three docs and the operations page; each names the same sections and the steps
match the command.

**Acceptance Scenarios**:

1. **Given** the merged change, **When** Don reads `docs/writing.md`, **Then** each starter section is named
   with what it gives and where to use it, next to the existing Project story note.
2. **Given** the merged change, **When** Don reads the E5 row in `docs/complexity-review.md`, **Then** it says
   part 1 (starter sections) is done in this pull request and parts 2 (site settings) and 3 (the widget trial)
   are still open.

### Edge Cases

- Don creates a section with the same slug by hand before running the command: it is reported as present and
  not changed. If its content differs from the seed, the next `baseline` run shows the difference as a diff in
  review rather than overwriting either side.
- The command fails part way (network, Access, permission): sections already created stay; re-running creates
  only the rest. It never retries a failed write on its own.
- The code is deployed before Don applies the sections, or long after: nothing on the site reads sections, so
  pages draw the same either way.
- A preview token used against production, or the reverse: the command uses the preview token only for the
  preview and the production token only for production, as `remove-field` does.
- A section inserted into a Contact page body: its level-2 headings break that template's "level 3 or none"
  convention. This is a convention, not a check; the writing guide says which section suits which entry.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The committed seed MUST hold exactly one new starter section in addition to the unchanged
  `project-story` section: **Comparison** (`comparison`), for a post or a story, in this order: an empty lead
  paragraph; the built-in table with a header row "Option | Criterion 1 | Criterion 2 | Criterion 3" and two
  empty body rows; an empty closing paragraph for why the chosen option won. It has no heading, so it fits
  under any level-2 heading. No other section (such as a post outline) is added, because the writing guide
  prescribes no other recurring structure.
- **FR-002**: Each new section MUST use only EmDash's built-in blocks, start any heading at level 2, hold empty
  text placeholders (no sample prose), and give a table a header row with empty body cells. Each MUST have a
  plain-language title and a one-sentence description so the Sections library shows what it is for.
- **FR-003**: `seed/fixtures.json` MUST hold the same sections as `seed/seed.json`, identical, so the seeded test
  site matches a fresh database.
- **FR-004**: `seed/seed.json` MUST stay in EmDash's export format, so the existing round-trip test still
  passes and a later `baseline` run from production (after Don applies the sections) shows no section diff.
- **FR-005**: A committed, Don-run command MUST create, in a named target database (the shared preview or
  production), each seed section whose slug is absent there, through EmDash's own sections API. It MUST NOT
  update or delete any section, MUST report each section as created or already present, and MUST be safe to
  re-run.
- **FR-006**: The command MUST offer a check-only mode that lists missing sections and changes nothing.
- **FR-007**: The command MUST use the preview token only for the preview target and the production token only
  for production, refuse to run with no target or an unknown one, and never print a token.
- **FR-008**: Nothing a visitor sees MUST change: no template, component, style, route or query reads sections,
  and no public page's markup changes.
- **FR-009**: The change MUST be safe to deploy before or after Don applies the sections to either database.
- **FR-010**: The docs MUST be updated: `docs/writing.md` (each section, what it gives, which entries it suits),
  `docs/content-model.md` (the sections in the stored model), `docs/operations.md` (the apply steps, with the
  routine for model changes), and the E5 row in `docs/complexity-review.md` (part 1 done in this pull request;
  parts 2 and 3 still open).
- **FR-011**: The pull request body MUST list the Don-run operator steps below, in order, written out in full.
- **FR-012**: Accessibility: every public page stays at WCAG 2.2 AA. A body started from a starter section
  must be able to meet it once filled: headings start at level 2 and skip none, and a table has a header row
  (the site draws tables as a labelled, keyboard-focusable scroll region). The existing accessibility checks
  on every template stay as they are.

### Operator steps (Don runs these; agents never sign in to the admin)

1. After the pull request merges (or before; order does not matter, FR-009), take a backup of the preview
   content database as `docs/operations.md`, "Backups", describes.
2. Run the command in check-only mode against the preview, then for real against the preview.
3. In the preview admin, open an entry's editor, open the Sections library, and confirm each new section is
   listed and inserts as described. Do not publish the test entry.
4. Take a backup of the production content database.
5. Run the command in check-only mode against production, then for real against production.
6. Optionally, run `model-change.ts baseline` on a fresh production dump; it should show no change to
   `seed/seed.json`.

### Key Entities

- **Section**: a named, reusable run of body blocks in the content database (slug, title, description,
  optional keywords, content). Copied into a body on insert; not a live include.
- **Seed**: the committed model baseline (`seed/seed.json`) and its fixture twin (`seed/fixtures.json`); the
  source of the sections the command creates.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After Don's steps, the Sections library on both the preview and production admin lists
  `project-story` plus every section agreed in FR-001, and no duplicates.
- **SC-002**: Starting an entry from a starter section takes one insert, against retyping each heading and the
  table by hand.
- **SC-003**: Zero changes to any public page's markup, measured by the existing page and template tests
  passing unchanged.
- **SC-004**: A second run of the command creates zero sections.
- **SC-005**: A `baseline` run from production after Don's steps shows zero difference in the seed's sections.

## Assumptions

- "The things written most" are posts and project stories; pages, Now, reading paths and career steps are
  one-off pages or field forms with no repeated body structure.
- A section the command creates carries the seed's `source` value so the next export matches the seed; the plan
  confirms what EmDash's API records.
- The command belongs with the model-change routine (`scripts/operations/model-change.ts`), following its
  guarded, preview-then-production pattern; the plan may place it elsewhere if that is simpler.
- Creating sections through the admin by hand is a fallback Don may use instead of the command; the docs
  describe the command as the routine.
- No recurring cost is added (Principle VIII).
