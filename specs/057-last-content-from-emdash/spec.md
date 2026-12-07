# Feature Specification: Serve career steps, reading paths and Now from EmDash, and remove file content

**Feature Branch**: `057-last-content-from-emdash`

**Created**: 2026-12-06

**Status**: Draft

**Input**: GitHub issue #224, "Move career steps, reading paths and Now to EmDash, and remove file
content" (slice 11 of `docs/emdash-roadmap.md`; the pull request closes #224). Career steps, reading
paths and the Now entry are edited in the EmDash admin and served from EmDash. The self-assessment
definition stays in the repository as a typed data module. After this slice no content is read from
files: `src/content/`, the content configuration, the MDX and Markdown integrations and the
fixture-site builder are removed. Order: after #222 and #223 (both merged: slice 9 as PR #249, slice
10 as PR #247).

## Context and fixed decisions

This slice applies decisions Don has already made in `docs/emdash-roadmap.md` ("Decisions",
"Decision 15", "Slices 8 to 11", "Slice 8 status", "What slice 10 found", "What slice 9 found",
"Test simplification") and in constitution 5.0.0. They are constraints here, not open questions:

- **Principle VI**: career steps, reading paths and the Now entry are authored content and live in
  EmDash. The self-assessment is a feature definition and stays in Git, as a typed data module.
- **Decision 2 and Principle V**: the home page (Now and Start here) and the About page (the career
  timeline) are already drawn on request and cached at the edge (slices 8 and 9). This slice changes
  where those sections read from, not how the pages are served.
- **Decision 4, decision 14 and Principle III**: only Don publishes, and no agent holds a token. Don
  runs the migration against the preview and production databases himself and publishes each entry.
- **Decision 9**: previews use the shared preview copy of content, never production's.
- **The content model already exists.** `seed/seed.json` and `docs/content-model.md` define the
  `career_steps`, `reading_paths` and `now` collections and the `career_posts` relation (slice 5),
  and `seed/fixtures.json` already holds fixture entries for all three (3 career steps, 2 reading
  paths, 1 Now). The migration CLI from slice 6 already maps all three collections. This slice adds
  no field unless a requirement below needs it.
- **The model's shapes are fixed** (`docs/content-model.md`): a career step's related posts are picked
  through the `career_posts` relation; a reading path's items are a kind (post or project) and that
  entry's address, typed as text, because a path mixes posts and projects in an order that matters
  and a reference field points at one collection only (the roadmap's phrase "relations to posts and
  projects" is read as this); Now's "open to" line is two fields, the sentence and the link label,
  and the template makes the link to `/contact/` itself.
- **Lost content rules** (`docs/content-model.md`, "Lost rules" 21 to 31): this slice settles each
  one that names slice 11 (FR-010 to FR-013).
- **Transition rules**: this pull request removes the three collections' files, schemas and
  validators (one home for each collection). After it no collection is left in files, which is the
  condition the constitution's "Transition to the CMS" section names for its own removal; the same
  pull request makes that amendment (FR-030).
  The backup restore Principle VI requires was done in slice 7.
- **Order of work** (roadmap "Slices 8 to 11", as slices 8 to 10 refined it): tests against the
  fixture seed first; then the new data path; then the preview run, with the entries published on
  the shared preview database; then the production run, repair and publish, with nothing public
  changing yet; then the switch-over merge, which deletes the files in the same pull request; then
  the address comparison. Edits to career steps, reading paths and Now are frozen between the
  production migration and the comparison. FR-021 makes these steps binding.
- **The seeded server stays, as the only Playwright server.** The build that serves the seeded
  Playwright server (`pnpm run build:fixtures`) stays; only its steps that copy file fixtures into
  `src/content/` go. The fixture-site builder this slice removes is the file-based harness the `build`
  Vitest project uses (`tests/build/fixture-site.ts`). This slice retires the other server and moves
  the seeded server to port 4321 (FR-027).
- **Nothing new to sign in with or write through.** This slice adds no admin role, account, token,
  route, binding, Access application or write path. The only writes to a content database are Don's
  migration rounds and his own repairs and publishing in the admin (FR-018 to FR-021).

## Clarifications

### Session 2026-12-06

- Q: Should this slice shut down the second Playwright test server on port 4321 and move the specs
  that still use it to the seeded server on port 4322, or leave that to slice 12? → A: Don's words:
  "Retire it here, but also ensure the remaining server reclaims the default/original port".
  Interpretation (not Don's words): the default and original port is 4321. It is Astro's default
  port, and the first test server used it from the bootstrap commit (`16fe2684`, 2026-09-28); 4322
  was added the next day for the fixture site (`f03f246e`). So the seeded build moves from 4322 to
  4321, and nothing in the repository refers to 4322 afterwards (FR-027, SC-011).
- Q: Should the constitution amendment that removes the "Transition to the CMS" section and the
  content-in-files wording in Principles I and IV go in this slice's pull request or in a separate
  one right after it merges? → A: Same pull request, through the speckit-constitution skill (FR-030).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A visitor sees Now, Start here and the career timeline as before (Priority: P1)

A visitor opens the home page and reads the Now section (the date of the last update, four labelled
topics and the "open to" line with its link to the contact page) and the Start here paths (each with
its title, one-sentence description and the posts and projects on it, in order). They open About
and read the career timeline, filter it by category, and follow a related post from a step. Everything
reads as it does today, in both themes and with JavaScript off.

**Why this priority**: these are the home page's and About page's main sections. If they break, go
missing or read badly, the move has cost visitors something.

**Independent Test**: on the site serving seeded content, open the home page and the About page and
check Now, Start here and the timeline against the fixture entries; after the switch, compare the home
and About addresses on production against the stored reference set.

**Acceptance Scenarios**:

1. **Given** one published Now entry, **When** a visitor opens `/`, **Then** the Now section shows
   "Updated" with the entry's date, the four topics with today's labels (Working on, Reading, MBA
   research, AI experiments) in today's order, and the "open to" sentence followed by a link to
   `/contact/` whose text is the entry's link label.
2. **Given** published reading paths, **When** a visitor opens `/`, **Then** Start here shows at most
   four paths ordered by position, each with its title and description and its items in the order
   written, each item linking to its published post or project with its current title (and reading
   time, as today).
3. **Given** published career steps, **When** a visitor opens `/about/`, **Then** the timeline shows
   every published step newest first by start month, the newest as the current role, with each
   step's role, organization, dates, scope and the optional parts it has (decision, what changed,
   wish, next move, achievements, leadership, awards, related posts), and the category filter works
   as today (with JavaScript on) and the full timeline shows with JavaScript off.
4. **Given** the home page and About page, **When** they are read in light and dark themes, at 390 px
   and 1280 px, **Then** they pass the accessibility checks with no content-security-policy violation.
5. **Given** the home and About addresses listed in the reference set, **When** they are requested
   after the switch, **Then** they answer as before (FR-022).

---

### User Story 2 - Don edits Now, a reading path or a career step in the admin (Priority: P1)

Don updates the Now entry when his reading changes, adds a post to a reading path, or adds a new
career step, in the admin, without a pull request. He saves a draft, publishes it, and within a short
time the home page or the About page shows the change.

**Why this priority**: easier editing is the reason for the move. Today a one-line Now edit needs a
branch, a pull request and a CI run.

**Independent Test**: on a preview with the shared preview content, edit the Now entry, a reading path
and a career step, publish each, and check the home and About pages; then unpublish a reading path and
a career step and check they are gone.

**Acceptance Scenarios**:

1. **Given** the Now entry, **When** Don changes a topic and publishes, **Then** the home page shows
   the new text within 1 minute when the purge succeeds and within 6 minutes in every case (FR-002).
2. **Given** a reading path, **When** Don adds, removes or reorders an item and publishes, **Then**
   Start here shows the change within the same times.
3. **Given** a new career step, **When** Don publishes it, **Then** the About page's timeline shows it
   in date order within the same times; **When** he unpublishes it, **Then** it is gone.
4. **Given** a draft career step, reading path or Now entry, **When** a visitor opens the home or
   About page, **Then** the draft is not shown anywhere.
5. **Given** a Now topic of more than 200 characters or with a line break, a reading path description
   that is not one sentence ending in a full stop, a position outside 1 to 4, more than five items, or
   a start month not written `YYYY-MM`, **When** Don saves, **Then** the admin refuses it (the field
   rules already in the model).

---

### User Story 3 - The self-assessment works as before, from a data module (Priority: P2)

A visitor opens the self-assessment page, answers the fifteen statements, sees their result, and
shares or opens a result link. The questions, scoring, wording, the link to its post and the format
of the result link are unchanged, so a result link shared before this slice still opens the same
result.

**Why this priority**: the assessment is a working feature that only changes where its definition is
stored. Nothing a visitor sees may change.

**Independent Test**: on the seeded server, open the assessment page, answer every statement, check
the result, and open a result link made before the change; run the data module's unit test.

**Acceptance Scenarios**:

1. **Given** the assessment page, **When** a visitor opens it, **Then** it shows the same title,
   introduction, scale, five shifts and fifteen statements as before, and links to the Wayfinder post.
2. **Given** a result link made before this slice, **When** it is opened after, **Then** it shows the
   same result, because the statement-set version is unchanged (FR-015).
3. **Given** an edit to the definition that breaks one of its rules (FR-016), **When** the release
   gate runs, **Then** a check fails and names the rule.

---

### User Story 4 - The repository holds no content files (Priority: P2)

After the switch the repository holds no `src/content/` folder, no content collection configuration,
no MDX, Markdown-processor or sitemap integration, no file-based fixture harness for build tests, no
content-derived test helper, no image-folder check and no draft-asset pruning. The tests that covered
them are deleted or rewritten against the fixture seed, and Playwright runs one server, the seeded
one, on port 4321. The constitution no longer describes content in files.

**Why this priority**: removing the file machinery is the other half of the move's purpose, and the
constitution requires that no collection is served from two places.

**Independent Test**: search the repository after the merge for the removed folders, packages and
modules and any reference to them; run the full release gate.

**Acceptance Scenarios**:

1. **Given** the merged switch, **When** the repository is searched, **Then** nothing in FR-024 and
   FR-025 remains and nothing refers to it (SC-007).
2. **Given** the release gate, **When** it runs, **Then** every check passes, with career, reading path
   and Now behaviour tested against the fixture seed.
3. **Given** the Playwright configuration, **When** it is read, **Then** it has one web server, the
   seeded build on port 4321, and no tracked file names port 4322 (FR-027, SC-011).
4. **Given** the constitution after the merge, **When** it is read, **Then** it has no "Transition to
   the CMS" section and no wording about content still in files (FR-030).

---

### Edge Cases

- **No published Now entry**: the home page leaves out the Now section and draws the rest (lost
  rule 29). **Several published Now entries**: the section shows one, the entry with the latest
  `updated` date, and ties go to the most recently published; the others are ignored.
- **Now `updated` in the future**: shown as written (lost rule 30; Don's care when editing).
- **Now link label empty or the "open to" sentence empty**: both fields are required on save, so this
  cannot be saved; a template that meets one empty anyway leaves out the "open to" line rather than
  drawing a link with no text.
- **No published reading path**: Start here is left out, as today with no paths.
- **More than four published paths, or two at one position** (lost rule 28): the page shows at most
  four, ordered by position, then by title; the rest are ignored.
- **A reading path item names a post or project that is missing, a draft, or unknown kind**: the item
  is left out (lost rule 26). **A renamed post or project**: followed through the redirect EmDash
  records, at most 3 steps, as slices 8 and 10 do. **The same item twice in a path**: shown once, at
  its first place (lost rule 27). **A path whose every item is left out**: the path is left out.
- **No published career step**: the timeline section shows nothing, as today with no files.
- **The newest step does not end `present`, or has a next move** (lost rule 25): the page is drawn;
  the newest step is still the current role and its next move is left out. No error.
- **A step whose end is before its start** (lost rule 21): drawn as written.
- **An award link that is not `https://`** (lost rule 23): the award is shown without a link: its name
  and year are plain text, with no `<a>` element and nothing styled or announced as a link.
- **A related post that is a draft, missing, or picked twice** (lost rule 24): it is left out, or
  shown once.
- **An achievement, leadership item or award name over 200 characters** (lost rule 22): drawn as
  written.
- **Don's title outside About.** A test that checks real content files for Don's job title outside the
  About page goes with the files. Keeping the title only on About becomes Don's care when editing.
- **The content database is unavailable**: cached pages keep serving until their lifetime ends; after
  that the home and About pages answer with the site's error page and a 5xx status, never cached, as
  slices 8 to 10 set.
- **A signed-in editor views the home or About page**: EmDash marks the response private and it is
  never cached for visitors. A cached response a visitor receives is always one drawn for a request
  with no session, so it never holds a draft or anything shown only to a signed-in editor (FR-003).

## Requirements *(mandatory)*

### Functional Requirements

**Serving**

- **FR-001**: The home page's Now and Start here sections and the About page's career timeline MUST
  read published entries from EmDash and keep their current markup, wording, labels, order, styles
  and behaviour (the timeline's category filter and its JavaScript-off fallback included).
- **FR-001a**: Accessibility (WCAG 2.2 AA, Principle X). Changing the source MUST NOT change what
  assistive technology meets in the Now, Start here and career timeline sections (the category filter,
  related posts and awards included) or on the assessment page (its form, result, result link and
  printable sheet):
  - **Structure.** The heading levels, landmarks, lists, `<time>` elements and link text of each
    section stay as today. A section that is left out (no Now, no path, no step) is left out whole,
    heading included, so the page has no empty heading or landmark and the remaining heading levels
    are unchanged.
  - **Keyboard and focus.** The category filter, every reading path item link, related post link and
    award link, and the assessment's answers, result link, copy and print controls stay reachable and
    operable by keyboard in today's focus order, with today's visible focus style.
  - **Contrast, forced colours, motion, reflow and target size.** This slice changes no CSS of these
    sections or of the assessment page, so contrast in both themes, forced-colours rendering, the
    reduced-motion behaviour and reflow at 320 px stay as today. Editor-authored text of any length
    (lost rule 22) wraps inside its column with no horizontal scrolling at 320 px. Filter controls and
    assessment answers keep a target of at least 24 by 24 CSS pixels (WCAG 2.5.8).
  - **How it is checked.** Automatically: axe (the site's Playwright integration) with the tags
    `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22a` and `wcag22aa`, on `/`, `/about/` and
    `/interactive/wayfinder/` at 390 px and 1280 px in light and dark themes on the seeded server; a
    content-security-policy violation on any of the three pages fails the same run (SC-005). Markup
    parity is held by component tests of the three sections on the new inputs. The empty cases (no
    Now, no path, no step) cannot occur on the seeded server, which always has published entries, so
    they are held by component tests that check the section and its heading are absent. What axe
    cannot judge (reading order, link text in context, focus order, forced colours, reflow) is held
    by the unchanged markup and CSS and by the existing forced-colours, reflow and motion specs where
    they cover these pages; for real entries, which no test reads, Don judges it in his side-by-side
    read (SC-002) and on the preview (`[PREVIEW-CHECK]`).
  - **Seeded and real content.** The checks run on fixture entries, never on Don's real entries. The
    gap is accepted: real entries use the same fields and templates, and Don's read covers them.
- **FR-002**: The pages that show these entries MUST stay rendered on request and cached at the edge by
  the rule slices 8 to 10 set: each carries the cache tag EmDash purges when an entry of the collection
  it shows is published, edited, unpublished, deleted or restored (the home page: Now and reading
  paths, beside the tags it already carries; About: career steps, beside its own), is kept at most 5
  minutes and may be served stale for 1 more minute. The site writes no purge code of its own. What
  purges nothing (restoring a revision, a refused purge) shows within the 6-minute lifetime.
- **FR-002a**: Drawing an uncached home or About page MUST use a fixed number of database queries that
  does not grow with the number of entries, under Workers Free's 50 a request. Each collection is read
  in one list query; the items of all reading paths and the related posts of all career steps are
  resolved in one query each. The slice 9 counts (home 12, About 11, limit 15) are the baseline; the
  implementation measures both pages once with EmDash's query log on the seeded server and records the
  counts in research, the pull request body and the roadmap. A count above 15 is first reduced in site
  code; a count of 50 or more fails the slice.
- **FR-003**: A draft or unpublished career step, reading path or Now entry MUST never be shown to a
  visitor, on any page.

**Now**

- **FR-004**: The Now section MUST show one entry by the rule in Edge Cases, its `updated` date as
  "Updated" with today's date format inside a `<time>` element whose `datetime` attribute is the
  machine-readable `YYYY-MM-DD` day (as today), the four topics with today's labels and order, and the "open to"
  sentence followed by a link to `/contact/` with the entry's link label as its text. The link address
  is fixed in the template, never taken from content.
- **FR-005**: With no published Now entry, the home page MUST leave out the Now section and draw the
  rest.

**Reading paths**

- **FR-006**: Start here MUST show at most four published paths by the rule in Edge Cases, each item
  resolved to its published post or project by address, following a rename, and leaving out what it
  cannot resolve (Edge Cases). The resolution of posts and projects is the one slices 8 and 10 built;
  only the source of the paths changes.

**Career steps**

- **FR-007**: The timeline MUST order published steps newest first by start month, ties by entry in a
  fixed, stable order, with the newest as the current role, and show each step's fields as today.
- **FR-008**: A step's related posts MUST come from the `career_posts` relation, shown in the order
  picked, each once, leaving out a draft or missing post.
- **FR-009**: The timeline's categories (Leadership, Recognition, Volunteer) MUST be derived from the
  entry fields as they are from file fields today (`leadership`, `awards`, `volunteer`).

**Lost rules** (`docs/content-model.md`, "Lost rules")

- **FR-010**: Rules 21, 22 and 30 are the Editor's: drawn as written, no check.
- **FR-011**: Rules 23, 24, 25 are the Template's for career steps, as Edge Cases says, each with a
  test on the seeded server or a unit test of the reader.
- **FR-012**: Rules 26, 27 and 28 are the Template's for reading paths, as Edge Cases says, each with a
  test.
- **FR-013**: Rule 29 is the Template's for Now (none or several), with a test for each case; rule 31
  is replaced by the two fields.
- **FR-013a**: `docs/content-model.md` MUST mark rules 21 to 31 as settled in slice 11 and say what
  covers each, and its intro and the three collection sections MUST say the collections are filled.

**Self-assessment**

- **FR-014**: The self-assessment definition MUST move from `src/content/assessments/wayfinder.yaml` to
  a typed data module in the repository, with the same title, introduction, post address, scale, shift
  ids, names, From and To lines, practical application text and statements, word for word.
- **FR-015**: The assessment page, its scoring, its printable sheet and its result link MUST be
  unchanged for a visitor. The statement-set version computed from the definition MUST equal the
  version before the move, and a test MUST hold it to that value.
- **FR-016**: The rules the collection schema enforced (non-empty text, lower-case shift ids, the post
  address shape, exactly five scale labels from "Rarely" to "Almost always", all different, exactly five
  shifts with unique ids, exactly three statements each, no unknown key) MUST be enforced by the type
  and by a unit test on the data module, so an edit that breaks one fails the release gate.
- **FR-017**: The assessment definition stays a pull-request change (Principle VI, feature
  definitions); it is not moved to EmDash.

**Migration**

- **FR-018**: The 7 career steps, 2 reading paths and 1 Now entry MUST be moved by the existing
  migration CLI through a round script for Don like `migrate-projects.sh`, reading the files from a
  named `main` commit, with the same target guards (a branch preview alias, or
  `https://www.doncoleman.ca` only, with a typed pause before production), arriving as drafts. The
  script prints and logs a summary with no token, header value or preview link, and Don is not asked
  to copy anything into the pull request.
- **FR-018a**: The migration MUST split the Now body into the "open to" sentence and the link label,
  keep each reading path's item order and kinds, link each career step's posts through the
  `career_posts` relation, and report any item, post or award link it cannot carry over. The Now split
  takes a body whose last sentence ends in one Markdown link to `/contact/`: the text before the link
  becomes the sentence and the link text the label. A body of any other shape (no link, a link
  elsewhere, more than one link, text after the link) is reported (`now-link`), the whole body is kept
  as the sentence with the label left empty, and Don fills the two fields in the admin before he
  publishes. Reading path items and related posts are resolved against the posts and projects already
  on the target database (slices 8 and 10 moved and published them on both); a target that is missing
  there is reported, never silently dropped, and Don repairs or removes it before he publishes.
- **FR-019**: Don MUST be able to read each migrated draft through the admin, repair it and publish it
  before the switch merges; nothing public changes until the merge. Don compares each entry with its
  file version (SC-002): the basis is the live home and About pages (still drawn from the files) beside
  the same pages on the preview, which read the published preview entries, plus the CLI report lines.
  The outcome is recorded by his approval of the pull request; he writes no note of the read.
- **FR-019a**: Running a round again against the same database MUST create nothing that already
  exists: an entry whose slug is already in the collection is skipped and listed as skipped, so a
  second run creates nothing. If a round stops part way (a network or API error), the script exits
  non-zero, its log lists what was created before the error, and running it again creates only the
  rest. Neither case publishes anything.
- **FR-020**: Don MUST take backup A of production before the first migration run and backup B after
  the entries are published on production and before he approves, as slices 8 to 10 do
  (`docs/operations.md`, "Backups"); the backup script records each itself.
- **FR-021**: The switch MUST follow these steps in order, as slice 10's FR-024: (1) tests first,
  seen to fail; (2) data path built, gate green apart from the preview crawl; (3) preview run: backup
  A, migration against the shared preview database, Don publishes there, preview crawl re-run; (4)
  production run, freeze starts; (5) repair, read and publish on production; (6) reference set
  captured from production and committed, backup B, recapture if `main` moved; (7) merge after Don's
  approval and ticked `[PREVIEW-CHECK]` items, auto-merge armed after the final push; (8) address
  comparison after the deploy, freeze ends when it passes; (9) Don's production check of one Now edit
  showing on the home page. Only Don runs steps 3 to 5, the backups, the approval and step 9; an agent
  runs 1, 2, the step 6 capture, the arming of auto-merge in step 7 and step 8. Steps 1 and 2 are
  repository work; steps 6 and 8 send public GET requests only. No agent step holds a content token or
  writes to a content database (decisions 4 and 14). Going back follows FR-021b.

  Each step starts only when the one before it has ended as follows:

  | Step | May start when |
  |---|---|
  | 1 | the plan and tasks are committed |
  | 2 | the step 1 tests are committed in their own commit(s) before the code they cover, and a guarded run (`scripts/run-guarded.sh`) has shown them failing; the task notes record the failing run's `RUN_EXIT=` line and the failing test names |
  | 3 | every check of the gate passes on the branch except the preview crawl, which needs the entries |
  | 4 | the preview entries are published and the preview crawl passes |
  | 5 | the production round has printed its summary with no unreported error |
  | 6 | all ten entries are published on production |
  | 7 | the reference is committed against `main`'s current head, backup B is taken, every `[PREVIEW-CHECK]` item is ticked |
  | 8 | the merge has deployed to production |
  | 9 | the comparison has passed |

  "`main` moved" in step 6 means any commit on `main` newer than the one the capture recorded (each
  merge to `main` deploys); before Don approves, the agent compares the two and recaptures on any
  difference.
- **FR-021a**: Career steps, reading paths and Now are frozen from the moment Don starts the
  production round (step 4) until the agent posts a passing comparison (step 8). Don keeps the freeze;
  no tool enforces it. Frozen means: no change to those three collections' files on `main`, and no
  edit, publish, unpublish or delete of their entries in the production admin apart from the step 5
  repairs. A change that cannot wait (an urgent Now edit) is made before the merge in both places the
  same day, as a content pull request to the file and the same edit to the entry, and that entry is
  read again; because `main` moved, the reference is recaptured. After the merge the file no longer
  matters, and an urgent edit is made in the admin only. If the freeze is broken some other way (an
  entry or file changed in one place only), the changed entry is brought back in line with its file
  (edited, or deleted and migrated again from a named commit) and read again before the merge, and
  the reference is recaptured if `main` moved.
- **FR-021b**: Going back MUST be possible at each stage, as slice 10's FR-024b, for this slice's
  content:
  - **After the preview round (step 3).** Nothing public depends on the preview. Delete the preview
    drafts and run the round again, or roll the preview database back with Time Travel.
  - **After the production round, before the merge (steps 4 to 7).** Nothing public reads the three
    collections from EmDash yet. Delete the drafts or entries in the admin, or restore production to
    backup A (backup B once the ten are published) for a wider mistake, and run the round again.
    Holding the pull request back changes nothing public.
  - **After the merge (steps 8 and 9).** Revert the merge with a normal pull request through the
    release gate. The revert restores, from Git, the content files, `src/content.config.ts`, the
    readers, the removed packages and their lockfile entries, the pruning step, the build harness, the
    tests, the second Playwright server and port 4322, and the constitution as it was before the
    amendment (5.0.0, with its Transition section), because they were all removed in the one merge.
    Nothing is restored by hand except content: any Now, path or step changed in the admin since the
    switch is copied back into its file in the revert pull request. The entries stay in the content
    database, but no page reads them, so the files are again the collections' one home. While
    reverted, Don does not edit or publish these entries.
  - **After slice 12 merges.** Reverting this slice alone is no longer supported.
- **FR-022**: After the merge, every address in the reference set MUST answer as before. The set is
  captured from production in step 6: every address `/sitemap.xml` lists (the home page, About and the
  assessment page among them), `/sitemap.xml` itself, `robots.txt`, every redirect source in
  `src/config/redirects.ts` and the retired sample post's 404, the same shape as slice 9's set. Each
  MUST answer: the same status, the same `Location` for a redirect and the same kind
  of content. "Kind of content" is as slice 8's FR-025a defines it: a page stays a page (an HTML
  response), the sitemap stays a sitemap (XML), `robots.txt` stays plain text; each address is
  requested exactly as listed, with no cookie; cache headers, markup and picture addresses may differ
  by design. The reference is stored in `specs/057-last-content-from-emdash/reference/` and holds only
  public answers (addresses, statuses, `Location` values, content kinds and the public sitemap), no
  header that carries a token or cookie. Addresses that appear after the capture (a post Don publishes
  meanwhile) are not compared. Don does not unpublish or rename a post, page or project between the
  capture and the comparison; if he must, the reference is recaptured before the merge, or, after the
  merge, the comparison result names that row as his change. The comparison passes only when every
  other address matches (SC-001). On a mismatch Don decides: the agent proposes a fix-forward pull
  request the same day, and if no fix has merged by the end of that day (Don's local time), or the
  home, About or assessment page answers not-found or an error and cannot be fixed that day, the merge
  is reverted (FR-021b).

**Removal**

- **FR-023**: Before the switch can merge, nothing that remains may need a content file: the readers
  (`getNow`, `getReadingPaths`, `getCareerTimeline`, the assessment lookup), the fixture-site build's
  copy steps for reading paths, career steps and Now, the CI changed-paths rules that name content
  files, and every test helper that reads `src/content/` lose their file parts. The content files are
  deleted last, so any remaining reader fails the build or a test.
- **FR-024**: The same pull request MUST delete `src/content/` (the three collections' files, the
  assessment YAML and the collection rule modules), `src/content.config.ts`, the content-error helpers
  and file-format checks that only content files used, the `@astrojs/mdx`,
  `@astrojs/markdown-satteri`, `satteri` and `@astrojs/sitemap` packages and every configuration entry
  that names them (`astro.config.mjs`, `pnpm-lock.yaml` as pnpm rewrites it, workspace settings in
  `pnpm-workspace.yaml`, and any TypeScript, ESLint or editor setting), the image-folder check, the
  draft-asset pruning step, the file-based
  fixture harness for build tests (`tests/build/fixture-site.ts`) with the build tests that only it
  serves, `tests/helpers/content.ts`, the file fixtures under `tests/fixtures/{career,reading-paths,now,
  assessments}`, the real-content guard tests that only read content files (for example the
  job-title, launch-path and career-launch tests), and the tests that only covered what is deleted. A
  file not named here is deleted when nothing that remains imports it or names its path, and kept
  otherwise; the task records the search for each.
  - **Sätteri.** `satteri` and `@astrojs/markdown-satteri` go because the check was made: no source
    file imports either, `emdash` and the other kept integrations do not depend on them, and Astro
    carries its own copy (research R7). The implementation repeats the check with `pnpm why` before
    removing them; if a kept package then depends on one, that package stays and the pull request
    says why.
  - **The search for an unnamed file.** For each candidate file, a `git grep` over tracked files
    (outside `specs/` and `.specify/`) for its path and for every import specifier that resolves to it.
    No hit outside the files being deleted → deleted; any hit → kept. The task lists each file with its
    result.
  - **"Tests that only covered what is deleted".** A test file is deleted when every test in it has
    a deleted file, module, package, configuration entry or content path as its subject (it imports
    only deleted modules, or reads only deleted paths). A file with any test of something that remains
    is trimmed to that test, not deleted. The plan's test plan maps every deleted test file to the
    requirement it covered and to where that coverage now lives, or says the behaviour no longer
    exists; that table is the coverage record, and no count of tests before and after is required.
  - **Guards accepted as lost.** The job-title, launch-path and career-launch tests checked Don's real
    files (the job title only on About, every launch path naming a real published post, the career
    files ready for launch). With no content in the repository there is nothing for them to read; they
    become conventions in `docs/operations.md`, and Don's read before publishing replaces them. A
    production check of the job title is follow-up work.
  - **Bodies.** Removing MDX and the Markdown processor changes no post, page or project body: bodies
    are EmDash rich text drawn by EmDash's renderers (Principle VI), and the seeded body specs stay
    green unchanged.
- **FR-024a**: Removing draft-asset pruning MUST NOT put an asset in the production build that a
  visitor could fetch and that nothing uses, and MUST NOT remove anything the server code needs
  (slice 9 found the step deleting fonts). A build test checks the production output for both, on a
  build made in production mode (as Workers Builds builds `main`), not preview mode, because the
  pruning step ran only in production mode and its earlier mistakes showed only there:
  - **Unused.** Every file in the build's hashed client asset folder (`dist/client/_astro/`), of any
    file type, is used: named by another client file or by the server code, where a server-code
    mention that only declares an inlined SVG component (whose file no page requests) does not count.
    Any other file there fails the test.
  - **Needed.** Every hashed asset address the server code names exists in the client output. Named
    regression cases: the eight font faces (slice 9) and the EmDash admin's entry scripts and styles
    (the prune step once deleted them, PR #234); a request to the admin in a production-mode build
    still loads them.
  - No build-size target is set beyond the existing performance budget (SC-005).
- **FR-024b**: The six icons the site draws from SVG files (GitHub, LinkedIn, mail, menu, moon, sun)
  MUST become site components that draw the same inline `<svg>` markup, so the production build emits
  no SVG file that nothing requests (FR-024a). Parity is exact: for every place an icon is used, the
  rendered `<svg>` element has the same attributes and values (`viewBox`, `width`, `height`, `class`,
  `fill`, `stroke` and the like, and `aria-hidden="true"` as today) and the same child markup,
  character for character after collapsing whitespace between tags. The expected markup is captured
  from the build before the change and held by a component test. All six are decorative: each is
  `aria-hidden` inside a link, button or text that carries the accessible name, and none gains a
  `role`, `title`, `focusable` or label. No visual baseline may move because of the icons; a moved
  shot is a defect to fix, not to refresh. Keeping Astro's SVG components and accepting six unused
  files was considered and rejected because it breaks FR-024a.
- **FR-025**: The migration CLI and the round scripts (`scripts/migrate-content/`,
  `scripts/operations/migrate-*.sh`) MUST stay, since they read files from a named `main` commit, until
  slice 12 deletes them.
- **FR-026**: Content-coupled tests MUST be rewritten against the fixture seed on the seeded server
  (port 4321 after FR-027) with fixed expectations, never values derived from content files or real
  entries. The seed gains only what a test needs and lacks. Every Template case in Edge Cases is
  covered, in the seed or, where a seed cannot hold it, by a unit test of the reader:
  - **Now:** several published entries (the older ignored) and a newer draft (never shown), in the
    seed; no published entry, and two with the same `updated`, in unit tests.
  - **Reading paths:** a path with a renamed, a missing, a draft and a repeated item; a path whose
    every item is left out; a fifth path and two paths at one position; a draft path, in the seed; an
    unknown kind and a redirect loop in unit tests (the admin cannot save an unknown kind).
  - **Career steps:** a related post that is a draft and one picked twice; a non-https award link; a
    newest step that is not `present` and has a next move; an older step with a next move; a draft
    step, in the seed.
  Seed additions change only the three collections, so no other spec's counts, order or pagination
  of posts, pages or projects move; the counts the home, About and timeline specs assert change once
  and are rewritten with fixed values in the same task, and the full gate is the check that nothing
  else moved. Visual baselines are refreshed only for shots this slice moves: a shot moves when its
  visual test fails after the change and the failing area is the Now, Start here or career timeline
  section, whose seeded content changes. Any other failing shot (the icons, the port move, the
  assessment page) is a defect to fix, not a refresh. When it is unclear which applies, the pull
  request names the shot and Don decides in his review. Every other baseline waits for slice 12.
- **FR-027**: This slice MUST retire the Playwright server that today runs on port 4321 with an
  empty database (it has held no page since slice 9) and move every spec that still uses it to the
  seeded server. The seeded server then MUST move from port 4322 to port 4321, the default and
  original port (Clarifications). Afterwards the Playwright configuration has exactly one web server
  entry, the seeded build on port 4321, and its base address is that server. The server is built by
  `pnpm run build:fixtures` (the site built with the fixture seed bundled, with no step that copies
  files into `src/content/`) and served by `wrangler dev` on 4321. The specs that used the empty
  server each get a replacement on the one server:
  - the header-contract spec, which checked a static file on 4321 against a page on 4322, compares a
    static file the asset layer answers and the probe page, both on 4321;
  - the admin spec keeps its refusal checks (data routes refused, no admin page, unserved `/_emdash/`
    addresses not found) on the seeded server; its "sent to first-time setup" case cannot happen on a
    set-up database and is dropped with a comment giving the reason;
  - the accessibility scans of empty listings move to listings that are empty on the seeded server (a
    category or series with no published post, added to the seed if none exists), so the empty-state
    markup is still scanned;
  - the specs that only used the empty server's address (menu, no-JavaScript, shell, contact, theme
    tokens) change only their address.
  Every reference to port 4322 (the Playwright configuration, package scripts, test files and helpers,
  `docs/testing.md`, `docs/emdash-roadmap.md` outside its dated history, `CLAUDE.md` and the skill
  files) is changed to 4321 or removed (SC-011). The roadmap's dated history is its "Slice 0 results"
  and "Slice N status" sections, which record what was true then and are not edited; every other
  mention there (the slice plans, "Test simplification") is brought up to date. The CI workflow
  (`.github/workflows/ci.yml`) names neither port today and reaches the server only through the
  Playwright configuration; if a CI step named a port it would be changed in the same way. A sibling
  worktree serving on 4321 makes this branch's local Playwright runs fail with refused connections;
  when one does, the Playwright step is run in CI instead, and no port is changed to avoid it.
- **FR-028**: The CI content-only tier MUST classify no path once `src/content/` is gone; its rules
  that name content files go from `scripts/ci/changed-paths.ts`, so a path under the old `src/content/`
  is classed `full` like any other. The tier's name, the `test:build:content` script (left running the
  kept build tests) and the CI steps that check for the tier stay. Retiring the tier itself and
  simplifying the CI tiers stays with slice 12.

**Documentation and constitution**

- **FR-029**: `docs/content-model.md`, `docs/operations.md` (how to edit Now, a reading path and a
  career step, and the conventions that are no longer checks, such as keeping Don's job title on About
  only), `docs/testing.md` where it names removed helpers, and the wording in `CLAUDE.md` and the
  `/content` skill that this slice makes false MUST be corrected. The `/content` skill has nothing left
  to edit after this slice; it says so, and its retirement stays with slice 13. The statements that
  become false, per document:
  - `docs/content-model.md`: that the three collections are empty and their lost rules open (FR-013a);
    that a renamed reading-path item is not followed; "What stays in code" without the assessment module.
  - `docs/operations.md`: any step that edits Now, a reading path or a career step as a file; it gains
    how to edit each in the admin and the conventions that are no longer checks (Don's job title on
    About only, one current role, at most four paths, one Now entry, `updated` not in the future).
  - `docs/testing.md`: two Playwright servers and port 4322; the removed harness, content helper, file
    fixtures and image-folder check.
  - `docs/design-source.md`: its rows for `src/content.config.ts` and `src/content/collections/`.
  - `CLAUDE.md`: that `/content` handles edits under `src/content/`.
  - `.claude/skills/content/SKILL.md`: that it edits files under `src/content/`.
  - `.claude/skills/_shared/visual-baselines.md`: two servers, "the fixture site".
- **FR-030**: This slice's pull request MUST amend the constitution through the speckit-constitution
  skill: it removes the "Transition to the CMS" section and the content-in-files wording in
  Principles I and IV ("the schemas of content still in files" and "schema tests for content still in
  files" in I; "for content still in files, content collections with schemas and the official MDX and
  sitemap integrations" in IV), and the matching sentence in Principle III ("Content still in files
  changes by pull request, as above"), as the
  constitution's own follow-up says to do "when no content is left in files (roadmap slice 11)". It
  merges with the switch-over, so the constitution never describes content in files that no longer
  exist. Removing the Transition section makes open issue #243 (a wording fix to that section's
  prerendering sentence) moot; the pull request says so and closes it.
  - **Scope boundary.** The amendment also removes the Sync Impact Report's follow-up TODO that asked
    for it, and writes a new Sync Impact Report. No other wording of any principle or section changes;
    anything else found wrong is noted as follow-up work, not fixed in passing.
  - **Version: PATCH, 5.0.0 → 5.0.1.** The constitution's Governance section defines MAJOR as removing
    or redefining a principle, MINOR as adding a principle or materially expanding one, and PATCH as
    wording and clarifications. No principle is removed, retitled or redefined: the Transition section
    is not a principle, and its own last line says it is removed when no content is left in files.
    The removed principle wording names only content in files, of which none is left, so no plan that
    met 5.0.0 fails 5.0.1 and none that failed it passes. That makes it a wording change, PATCH. (An
    earlier phase of this slice called the amendment major; that described its weight for review, not
    its category under Governance.) The skill is given this bump as input; if its own analysis reaches a
    different category it stops and the pull request puts the question to Don rather than choosing.
  - **Made by the skill, and shown to be.** The new Sync Impact Report at the top of the constitution
    says it was made with the speckit-constitution skill, as 5.0.0's does; a hand edit is not allowed.
    The skill's consistency pass reads `.specify/templates/{plan,spec,tasks}-template.md`, `CLAUDE.md`,
    `.claude/skills/` and `docs/emdash-roadmap.md` ("Constitution amendment", "Slice 11") for text that
    cites the removed wording; what FR-029 covers is fixed in this pull request, the rest is listed as
    slice 13 follow-up in the report.
  - **The condition, shown at amendment time.** The amendment is made after the content files are
    deleted on the branch, so the commit that makes it already has no `src/content/` and no
    `src/content.config.ts`, which the absence test (SC-007) checks. Each Transition rule has also
    reached its end: previews are served from the production Worker behind Access (slice 2), the
    adapter is in place and moved pages render on request (slices 4 and 8 to 10), the restore was done
    (slice 7), and no collection is left in files (this slice).
  - **Closing #243.** The agent puts `Closes #243` in the pull request body with the one-line reason,
    so GitHub closes it when the switch merges.
  - **Going back.** Reverting the merge reverts the amendment with it (FR-021b), so the constitution
    describes the files again exactly when they are back.
- **FR-031**: `docs/emdash-roadmap.md` MUST gain a "Slice 11 status" section with the results, the
  measured query counts and the address comparison; the comparison's result arrives in a docs-only
  follow-up pull request because the switch has merged by then.

### Key Entities

- **Career step**: an entry in `career_steps`: role, organization, start and end month, scope,
  optional decision, what changed, wish, next move, achievements, leadership, awards (name, year,
  link), related posts (the `career_posts` relation) and the volunteer flag, in a draft or published
  state. Not a page of its own.
- **Reading path**: an entry in `reading_paths`: title, one-sentence description, position 1 to 4, and
  one to five items, each a kind (post or project) and an address.
- **Now entry**: an entry in `now`: the updated date, four one-line topics, the "open to" sentence and
  its link label.
- **Self-assessment definition**: a typed data module in the repository holding the Wayfinder
  assessment: title, introduction, post address, five-point scale and five shifts of three statements.
- **Reference set**: the answers captured from production before the merge, stored in
  `specs/057-last-content-from-emdash/reference/`, the fixed reference for the address comparison.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the addresses in the stored reference set answer after the switch as before.
- **SC-002**: All 7 career steps, 2 reading paths and the Now entry are published from EmDash, and
  Don's side-by-side read of the home and About pages against the file version finds no lost topic,
  path, item, step, field, award, link or related post.
- **SC-003**: Don can change a Now topic and see it on the live home page in under 2 minutes of admin
  work, with no pull request.
- **SC-004**: A published change to any of the three collections appears on the page that shows it
  within 1 minute when the purge succeeds and within 6 minutes in every case.
- **SC-005**: The home, About and assessment pages pass the automated accessibility checks (WCAG 2.2
  AA) at 390 px and 1280 px, in both themes, with zero content-security-policy violations, on the
  seeded server, and meet the performance budget on mobile as today.
- **SC-006**: A result link made before the switch opens the same result after it (the statement-set
  version is unchanged).
- **SC-007**: After the merge a search of every tracked file outside `specs/`, `.specify/` and the
  roadmap's history finds no `src/content/`, `content.config`, `astro:content` collection read
  (`getCollection`, `getEntry`, `render` from it), `@astrojs/mdx`, `@astrojs/markdown-satteri`,
  `@astrojs/sitemap`, `pruneDraftAssets`, `tests/build/fixture-site`, `tests/helpers/content` or the
  removed fixture folders, apart from tests that assert their absence and the migration tooling that
  must name the old paths to read them from `main` (FR-025); and the release gate passes. The search
  covers `docs/`, `CLAUDE.md` and the skill files too: prose that records the removal speaks of
  "content files" without naming the removed paths.
- **SC-008**: Zero draft entries of the three collections reach a visitor, shown on the seeded server
  with cookie-less requests to `/` and `/about/`: the draft Now entry, the draft reading path, the
  draft career step, a draft post named as a reading path item and as a related post, and a draft
  project named as a reading path item each appear nowhere in the HTML.
- **SC-009**: The monthly running cost added by this slice is $0 (Workers Free, decision 6): an
  uncached home or About render stays under 50 queries (FR-002a), a cached view runs no Worker code,
  and the added rows and purges stay inside the D1 and Workers Free daily allowances.
- **SC-010**: The release gate is no slower than before this slice. Baseline: the median wall time of
  the CI `verify` workflow's last three green runs on `main` before the branch's first push. After:
  the PR's last green `verify` run. It passes when the after time is no more than 10% above the
  baseline (run-to-run noise); both figures are recorded in research and the pull request. No local
  full gate is run for this measure.
- **SC-011**: After the merge the Playwright configuration declares exactly one web server, the seeded
  build on port 4321, and a search of every tracked file outside `specs/`, `.specify/`, binary files
  and the roadmap's dated history finds no `4322`.

## Assumptions

- The real content is 7 career step files, 2 reading path files (`building-with-ai-agents`,
  `leading-change-in-healthcare`), one Now file and one assessment file, as on `main` at `7de8432c`.
- The model in `seed/seed.json` needs no field change for this slice; if the plan finds one is needed,
  Don applies it preview first and the committed baseline follows (Principle VIII).
- Posts and projects are already in EmDash, so reading path items and related posts resolve against
  entries that exist on both databases.
- The home and About pages are already drawn on request with EmDash pages and menus (slice 9), so no
  page changes how it is served.
- `seed/fixtures.json` already holds fixture career steps, reading paths and a Now entry.
- The self-assessment page is already a code route at `/interactive/wayfinder/` (slice 8).
- EmDash itself does not need the MDX or Markdown-processor integrations; if the plan finds it does,
  that package stays and the plan says why.
- The `build` Vitest project keeps the build tests that run the real build without the file harness
  (for example the on-demand routes test); deleting the project is slice 12's.
- Moving the seeded server from port 4322 to 4321 changes no page a visual shot shows, so it moves
  no baseline on its own; only the shots FR-026 names are refreshed.
- The existing accessibility specs stay valid after the test rewrite, changing only their address:
  the site-wide scan covers `/` and `/about/`, the career timeline scan covers the timeline with every
  step opened, and the self-assessment scan covers `/interactive/wayfinder/` with its result shown.
  The plan's test plan names the file for each.

## Follow-up work (out of scope)

- Test suite consolidation: deleting the `build` Vitest project, simplifying the CI tiers,
  regenerating every visual baseline once and rewriting `docs/testing.md` (slice 12).
- Deleting the migration CLI and round scripts (slice 12).
- The writing guide, retiring the `/content` skill, the pipeline skill updates and `CLAUDE.md`'s
  rewrite (slice 13).
- A check that Don's job title appears only on About, now that it is a convention.
- Open question for Don: the `/content` skill. This slice keeps its file and rewrites it to say there is nothing left to edit and where the work goes (FR-029); `CLAUDE.md` says the same and the `_shared/` files still list it among the pipelines that include them. Slice 13 decides whether to delete the skill and drop those mentions.
- Found in Phase 11: `.vitest/json/output.json`, a generated test report, had been committed by mistake. Phase 12 untracks it and adds `.vitest/` to `.gitignore`.
- A scheduled crawl of production to check real content, which CI no longer sees (roadmap row 30).
- The open slice 9 and 10 items (Search Console, the six diagrams, the redirect `X-Robots-Tag` check).
- A browser scan of the empty-listing state ("There are no posts on this topic yet.", the series and all-posts messages). Decision (Phase 10, T052): the empty state is reachable on the real site (a configured topic or series with no published post draws it, `src/pages/writing/topics/[topic]/[...page].astro`, `src/components/post/SeriesPage.astro`), but every configured topic and both series hold published posts in the seed, so seeding an empty one would remove posts and move the seeded counts and the shots until slice 12 regenerates the baselines. The state is covered instead at the component layer by `tests/component/cms/empty-listings.test.ts`, which renders the landing, all-posts, topic and series routes with no matching post and asserts the landmark, the single h1, heading order, the title, the message and the text of the link to all posts. Not covered any more: colour contrast, target size and focus visibility of the empty pages in a browser (the same classes are scanned on the populated pages). A browser scan of a seeded empty topic can be added in slice 12 with the baseline regeneration.
