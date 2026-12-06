# Feature Specification: Serve project stories from EmDash

**Feature Branch**: `056-projects-from-emdash`

**Created**: 2026-12-05

**Status**: Draft

**Input**: GitHub issue #223, "Serve project stories from EmDash" (slice 10 of `docs/emdash-roadmap.md`).
Project stories are written in the EmDash admin and the site serves them from EmDash. A story is a
short form and one body (decision 15). The form holds the settings: the title, the problem line,
status, the pictures for the list and for sharing, the links and the invitation. Themes are assigned
as Tags, the list EmDash provides. A retired project names its replacement by picking it. The body is
standard prose: the four parts are ordinary headings, the Options comparison is an ordinary table with
the chosen option in bold, and pictures and diagrams are ordinary images (diagrams captioned). The six diagrams
are uploaded to the media library. A reusable section gives a new story the four headings and an empty
comparison table to start from. Nothing checks a story's shape any more, and the picture beside each
part and the ticked comparison table are lost; both are accepted. The project files, their validators,
fixtures, tests and author docs are deleted in the same pull request as the switch, along with the
components that draw a story's parts and comparison and the script that embeds fonts in diagrams.
Order: after #221 (merged). It can run before or after #222; it runs before it, on purpose.

## Context and fixed decisions

This slice applies decisions Don has already made in `docs/emdash-roadmap.md` ("Decisions", "Answers
and review findings", "Decision 15", "Slice 0 results", "What slice 6 found", "Slices 8 to 11", "What
slice 8 found") and in constitution 5.0.0. They are constraints here, not open questions:

- **Decision 2 and Principle V**: a public page that shows project content is rendered on request and
  served from the edge cache. Publishing purges the pages it changes, and every cached page also has a
  cache lifetime, so a page a purge missed corrects itself.
- **Decision 4, decision 14 and Principle III**: only Don publishes, and no agent holds a token. Don
  runs the migration against the preview and production databases himself and publishes each story.
- **Decision 9**: previews use the shared preview copy of content, never production's.
- **Decision 11, reversed by decision 15**: the six project diagrams are uploaded to the media library
  and placed in the story body like any other picture. The spike (question 9) found the media library
  refuses SVG except through an image field that allows it; the model's `diagram` field is that field.
- **Decision 12**: a project's themes are terms in EmDash's built-in Tags. Project pages read tags only
  and ignore categories.
- **Decision 15 and Principle VI**: a story body is rich text made of EmDash's built-in blocks, drawn by
  EmDash's own renderers and styled by site CSS. The table is drawn by the site's existing table
  renderer (the one exception, found in the spike and built in slice 6), as it is for posts. No custom
  block, plugin or other site renderer. A template may place a component beside a body, never inside
  one.
- **Accepted losses** (roadmap "Functionality that may be lost", rows 4, 16, 17 and 35): nothing checks
  a story's shape (four parts in order, one comparison table, one chosen option, yes, partly or no in
  every cell); the picture beside each part; the comparison's tick, tilde and cross marks, its "Chosen"
  label, its caption and its labelled keyboard-scrolling region drawn by the story's own component (the
  site's table renderer still gives a scrollable, labelled region, FR-011); the diagram size cap and the
  diagram font script, so a new diagram carries its own fonts or is uploaded as a plain picture, with no
  review.
- **Lost content rules** (`docs/content-model.md`, "Lost rules" 11 to 20, 32 and 33): this slice
  settles each one that names slice 10 (FR-013, FR-014).
- **Transition rules**: this pull request removes the projects collection's files, schema and
  validators (one home for each collection). Pages, menus, the site header and footer, the sitemap
  index, career steps, reading paths, Now and the assessment definition stay where they are on `main`
  today until their own slices (9 and 11). The backup restore that Principle VI requires before a
  public page reads from the CMS was done in slice 7.
- **Order of work** (roadmap "Slices 8 to 11", as slice 8 refined it): tests against the fixture seed
  first; then the new data path; then the preview run, with the stories published on the shared preview
  database so the preview crawl can pass; then the production run, repair and publish, with nothing
  public changing yet; then the switch-over merge, which deletes the files in the same pull request;
  then the address comparison. Edits to project stories are frozen between the production migration
  and the comparison. FR-024 makes these steps binding.
- **Slice 9 has not landed** (see Assumptions): nothing in this spec depends on pages, menus or the
  sitemap coming from EmDash.

## Clarifications

### Session 2026-12-05

- Q: Where should a project's demo, stand-in and source links appear on its story page? → A: In the
  header. They sit under the problem line; the story header's tests and visual baselines change with it
  (FR-004, FR-005).
- Q: How should the admin show the problem-line rule? → A: In the field label (Recommended). A small
  model change Don applies on the preview database first, then production, with the committed baseline
  updated to match (FR-016).
- Q: During the migration, who puts each story's photos and screenshots into the body next to their
  part? → A: Migration places them (Recommended). The script inserts each photo after the heading of its
  part and Don checks it in the side-by-side read; the six diagrams are still uploaded by hand (FR-021).
- Q: Should photos and screenshots in a project story have a visible caption? → A: No caption, as today
  (Recommended). Photos keep their alt text and show no caption; diagrams keep their description as a
  caption (FR-012).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A visitor finds and reads every project story as before (Priority: P1)

A visitor opens the Projects page, filters it by theme where the filter is shown, and opens a story,
or reaches a story from the home page's Start here paths, a link in a post, a search result or an old
shared link. Each story opens at the same address as before, with its header (title, problem line, the
demo, stand-in and source links now placed under the problem line, status label, theme pills and, for a
retired project, the note naming its replacement), the story text with its four part headings, the
Options comparison as a table, the photos and screenshots (no visible caption, as today), the diagrams
with their captions, the closing invitation and the links to the previous and next story. It reads well
in both themes and with JavaScript off.

**Why this priority**: this is the public face of the portfolio. If an address breaks or a story reads
badly, the move has cost visitors something.

**Independent Test**: on the site serving seeded projects, open the Projects page and every seeded
story, and check what each shows against the fixture content; after the switch, compare every project
address on production against the stored reference set.

**Acceptance Scenarios**:

1. **Given** a published project, **When** a visitor opens `/projects/<address>/`, **Then** the page
   shows its title as the only level-1 heading, the problem line, the build links under it, the status
   label, one pill per theme, the body, the invitation (its own sentence or the standard one) and the previous and
   next story links, in the order the Projects page lists the stories.
2. **Given** the Projects page, **When** a visitor opens `/projects/`, **Then** it lists every
   published project newest first by its date, each row with its title, problem line, status, themes and
   list picture, and shows the theme filter only when more projects are listed than the site's filter
   threshold, as today.
3. **Given** a story body with the four part headings, a comparison table with the chosen option in
   bold, a picture with alt text and a captioned diagram, **When** a visitor reads it in light and dark
   themes and with JavaScript off, **Then** the headings sit at level 2, the table can be reached and
   scrolled sideways by keyboard and is labelled, the chosen option is bold, the picture carries its alt
   text and shows no caption, the diagram shows its caption and draws its own text, and the page has no
   content-security-policy violation and no accessibility failure.
4. **Given** a retired project that names a replacement on the site, **When** a visitor opens it,
   **Then** the retired note links to the replacement's story; **Given** a replacement given by name
   only, **Then** the note names it, linked only when an https address is set.
5. **Given** the home page's Start here paths, which name projects by address, **When** they list a
   project, **Then** they show the published project from EmDash with its current title, follow a
   project whose address has changed, and leave out a project that is missing or unpublished rather
   than failing.
6. **Given** any project address listed in the last sitemap built from files, **When** it is requested
   after the switch, **Then** it answers as it did before (FR-025).

---

### User Story 2 - Don writes, previews and publishes a project story in the admin (Priority: P1)

Don creates a project in the admin, fills the short form, picks its themes from Tags, starts the body
from the reusable section with the four headings and an empty comparison table, writes the story, places
pictures and diagrams from the media library, saves a draft, opens a signed preview link to see it on the
real site, and publishes it. Within a short time the story, the Projects page, its neighbours' story
links and the home page show it. When he edits or unpublishes a story, those pages follow.

**Why this priority**: easier writing is the reason for the move. If Don cannot write and publish a
story without a pull request, the slice has not delivered its value.

**Independent Test**: on a preview with the shared preview content, create a draft project from the
reusable section, open its signed preview link, publish it, and check the story, the Projects page and
its neighbours; then unpublish it and check it is gone from all of them.

**Acceptance Scenarios**:

1. **Given** a new project in the admin, **When** Don inserts the reusable section into its body,
   **Then** the body gets four level-2 headings (Problem, Options, Build, Lessons) and an empty
   comparison table with a header row, ready to fill.
2. **Given** the problem line field, **When** Don types into it, **Then** the rule (one sentence, at
   most 140 characters, ending in a full stop, question mark or exclamation mark) is written in the
   field's label, visible before he saves (FR-016).
3. **Given** a saved draft, **When** Don opens its signed preview link, **Then** the story is drawn by
   the site's own story template with the draft's content, marked as a draft, not indexed and not kept
   in the shared cache.
4. **Given** a draft, **When** anyone requests its address without a valid preview link, **Then** the
   site answers as for an address that does not exist, and the draft appears on no list, in no story
   navigation, on no Start here path and in no sitemap.
5. **Given** a newly published, edited or unpublished project, **When** a visitor loads its story, the
   Projects page, the neighbouring stories or the home page afterwards, **Then** they show the change
   within 1 minute when the purge succeeds and within 6 minutes in every case (FR-002, SC-004).
6. **Given** a retired project, **When** Don picks its replacement in the form, **Then** the picker
   offers only projects, and the story's retired note links to the one he picked.

---

### User Story 3 - The codebase loses the file-based project machinery (Priority: P2)

After the switch the repository holds no project files or pictures, no project schema or rules, no
project validators, no file-based project fixtures, no project author guide, none of the components that
draw a story's parts or comparison, and no diagram font script or diagram size tests. The tests that
covered them are deleted or rewritten against the fixture seed.

**Why this priority**: a smaller codebase is the other half of the move's purpose, and the constitution
requires that no collection is served from two places.

**Independent Test**: search the repository after the merge for the removed files, components, script
and any reference to the old projects collection; run the full release gate.

**Acceptance Scenarios**:

1. **Given** the merged switch, **When** the repository is searched, **Then** nothing in FR-027
   remains and nothing refers to it (SC-008).
2. **Given** the release gate, **When** it runs, **Then** every check passes, with project behaviour
   tested against the fixture seed.

---

### Edge Cases

- A project has no tags, the same tag twice, or more than four tags: it shows no theme pill, each theme
  once, or every theme, respectively, and the Projects page filter lists each theme in use once; it
  never fails (lost rules 11 and 12).
- A project has both a demo address and a stand-in address: the demo link is drawn and the stand-in is
  left out (lost rule 13).
- A project that is not retired has a replacement set: the replacement is ignored (lost rule 14). A
  retired project has both a picked replacement and a replacement name: the picked project wins (lost
  rule 15). A replacement address is set with no replacement name: the address is ignored (lost rule 16).
- A retired project's picked replacement is a draft, missing, in the trash, or the project itself: the
  retired note is drawn without a replacement, and the page draws (lost rule 17).
- A list picture, sharing picture or body picture has no alt text: the picture is drawn as decorative,
  so the page still passes the accessibility check (lost rules 19 and 33). Every migrated picture
  carries alt text, so an empty alt on a migrated picture is a migration fault Don repairs before
  publishing.
- A list picture is missing from the media library: the row is drawn without a picture.
- A body uses a level-1 heading, skips a heading level, has no comparison table, or bolds two options:
  the body is drawn as written (lost rules 20 and 32). Don checks shape in the side-by-side read.
- A project's address collides with a code route under `/projects/` (none exists today besides the
  index): the code route wins and the project is left out of every list.
- Don changes the address of a published project: the old address forwards permanently to the new one
  through the redirect EmDash records, and a Start here path or a retired note that names the old
  address follows it (FR-003).
- The Projects page has no published project: it shows the empty state it shows today.
- A purge fails, is rate-limited or misses a page: the page corrects itself within 6 minutes (FR-002).
- Don views a public page while signed in: EmDash adds its editing toolbar and marks the response
  private, so it is never cached for visitors.
- The content database is unavailable: cached pages keep serving until their lifetime ends; after that
  a page that shows projects answers with the site's error page and a 5xx status, which is never
  cached.
- A diagram is placed in a body: it is drawn at its stored size as a picture with its fonts, whether or
  not the image service can resize it, and does not shift the layout.

## Requirements *(mandatory)*

### Functional Requirements

**Serving project stories**

- **FR-001**: The Projects page (`/projects/`) and every story page (`/projects/<address>/`) MUST read
  published projects from EmDash and keep their current addresses, order (newest date first), content
  and markup outside the body: the index rows, the theme filter and its threshold, the story header
  (apart from the build links it gains, FR-005), the reading-progress bar, the title transition between
  the index and a story, the invitation and the story navigation.
- **FR-002**: These pages MUST be rendered on request and served from the edge cache by the same rule
  slice 8 set for posts: each page that shows project content (the Projects page, every story page, the
  home page, and the part of the sitemap that lists projects) carries one shared project cache tag that
  EmDash purges whenever a project is published, edited, unpublished, deleted, restored, renamed or given
  different tags; each is kept at most 5 minutes and may be served stale for 1 more minute. The home page
  keeps the posts tag it already carries. The site writes no purge code of its own.
- **FR-002a**: A draft preview, a not-found or error response from these routes, a page drawn for a
  signed-in editor, the admin and `/api/*` MUST never be stored in the shared cache. Cache keys, tags and
  purge calls hold addresses, entry ids and fixed names only, never anything about a visitor.
- **FR-002b**: Drawing an uncached Projects page or story MUST use a fixed number of database queries
  that does not grow with the number of projects, under the Workers Free limit of 50 a request (the
  index and the story navigation read all published projects in one query). Sized for up to 100
  published projects.
- **FR-003**: The home page's Start here paths (still files until slice 11) MUST show each named
  project's current published title from EmDash, follow a renamed project through the redirect EmDash
  records (at most 3 steps, as slice 8's FR-003b does for posts), and leave out a project that is
  unpublished or cannot be found, drawing the rest of the page. A test MUST cover the rename.
- **FR-003a**: When Don changes the address of a published project, the old address MUST forward
  permanently (301) to the new one using the redirect EmDash records, with a test. Every line of
  `public/_redirects` keeps being served by the static layer as today.
- **FR-004**: The story header MUST show the title, problem line, the build links under the problem line
  (FR-005), status label, theme pills from the project's Tags only (categories ignored), a draft notice on a draft preview only, and for a retired
  project the retired note with its replacement by FR-014.
- **FR-005**: The build links MUST be drawn by the template from the form's demo, stand-in and source
  fields, with today's wording (the open-demo link, the stand-in link with its "not a live demo" note,
  the source-code link), and nothing when none is set. They can no longer sit inside the Build part of
  the body, so they sit in the story header, directly under the problem line. The header changes, so its
  tests and its visual baselines (the story page at each size and theme) change with it in this pull
  request, and the header stays within FR-008's accessibility and performance rules.
- **FR-006**: The invitation MUST show the project's own sentence, or today's standard sentence when the
  field is empty.
- **FR-007**: The story navigation MUST link the previous and next published story in the order the
  Projects page lists them, and leave out a link at either end.
- **FR-008**: Every page this slice draws on request (the Projects page, story pages, a draft preview,
  and the not-found and error pages they answer with) MUST keep the strict content security policy
  (hashes, no `'unsafe-inline'`), the header contract, a canonical link to its own address on
  `www.doncoleman.ca` with no query string (a draft preview's canonical is the story's public address),
  the performance budget (SC-006) and WCAG 2.2 AA (SC-005), and stay readable with JavaScript off. The
  theme filter keeps working as the island it is today.
- **FR-009**: Pictures MUST be resized on request within the free image-transform allowance, drawn
  with their stored width and height:
  - The list picture on the Projects page at the widths it uses today, the first row's loaded early.
  - Body pictures at EmDash's widths with `sizes` naming the story column, loaded lazily, as slice 8
    and the #244 fix set for post bodies.
  - The sharing picture: a 1200 px wide JPEG of the sharing picture, requested as `jpeg` (the #244
    finding); a project with none uses the site's default sharing image, as today.
  - Diagrams (SVG) are drawn at their stored size as pictures that scale with the column, and the page
    does not depend on the image service resizing them.

  The six stories hold 6 list pictures and 13 body pictures (7 photos or screenshots and 6 diagrams),
  well inside 5,000 transformations a month.

**Bodies**

- **FR-010**: A story body MUST be drawn by EmDash's built-in renderers, with the table drawn by the
  site's existing table renderer. No other site renderer, custom block or plugin is added. If another
  built-in block fails the content security policy or the accessibility check, it is fixed in site CSS
  where CSS can fix it; otherwise that block alone gets a site renderer and the plan records why.
- **FR-011**: The comparison table MUST be drawn inside a region that can be reached and scrolled
  sideways by keyboard and is labelled, with header cells marked, as post tables are. The chosen option
  is the row whose option name is bold; each answer is a word (Yes, Partly, No). Site CSS styles bold
  text in a table so the chosen row is distinguishable in both themes and in forced colours without
  relying on colour.
- **FR-012**: Site CSS MUST style the story body's headings, paragraphs, lists, table, pictures,
  captioned diagrams and links in both themes to the same contrast rules slice 8 set for posts (4.5:1
  text, 3:1 large text and meaningful borders, the dark-theme caption fix included), and at 320 CSS px
  wide the page never scrolls sideways apart from a table's own region. Photos and screenshots carry alt
  text and show no visible caption, as today. A diagram carries alt text and a caption that holds the
  words saying what the diagram shows (today's diagram description), so the diagram's meaning is
  available as text.

**Form, defensive templates and lost rules**

- **FR-013**: A template MUST NOT fail on a missing or unusable value: it leaves out what it cannot use
  and draws the rest, by the rules in Edge Cases. This settles lost rules 11, 13, 14, 15, 16 and 19
  (template), 32 and 33 (editor, with a missing alt drawn as decorative), and 20 (accepted, with the
  reusable section). `docs/content-model.md` records each.
- **FR-014**: A retired project's replacement MUST come from the form's replacement picker (a relation
  to one other project) or, for a replacement not on the site, from the replacement name with an
  optional https address. The retired note links the picked project's story when it is published, and
  is drawn without a replacement otherwise (lost rule 17).
- **FR-015**: A reusable section in EmDash's section library MUST hold the four level-2 headings
  (Problem, Options, Build, Lessons) and an empty comparison table (an "Option" column, criterion
  columns and one empty row), so a new story starts from the usual shape. It MUST exist on production
  and on the shared preview database, and in the committed seed so a new database and the fixture
  server get it. The `_template` project file and its diagram are retired; the section replaces them.
- **FR-016**: The problem line keeps its rule (required, one sentence, at most 140 characters, ending in
  `.`, `?` or `!`), and the writer MUST be able to see the rule beside the field before saving, since the
  admin's refusal says only "Problem does not match the required format". EmDash 1.7.0 offers no help
  text for a content field; it shows the field's label and a character count against the 140 limit. So
  the rule is written into the field's label (for example "Problem: one sentence, at most 140
  characters, ending in . ? or !"). This is a model change: Don applies it (Principle VIII) to the shared
  preview database first, then production, and this pull request updates the committed baseline and the
  fixture seed to match. The field rule itself is unchanged.

**Drafts and previews**

- **FR-017**: A visitor MUST never see an unpublished project, or learn that one exists: not at its
  address, on the Projects page, in story navigation, on a Start here path, in a retired note or in the
  sitemap. A draft's address, an unknown address and an expired or altered preview link answer 404 with
  the same not-found page.
- **FR-018**: Don MUST be able to open a signed preview link for a draft project and see it drawn by
  the site's story template, by the same rules slice 8's FR-015 sets for posts: EmDash makes and checks
  the link; the response carries a `noindex` robots meta tag and `Cache-Control: private, no-store,
  no-transform` with the header contract; site code never logs a preview address. The draft notice
  meets WCAG 2.2 AA.
- **FR-019**: Every branch preview stays not indexed and shows the shared preview copy of content,
  behind Cloudflare Access. This slice adds public routes only outside `/_emdash/` and changes no Access
  application.

**Sitemap**

- **FR-020**: Every published project address and `/projects/` MUST stay listed in the sitemap after the
  switch. Until slice 9 moves the sitemap to EmDash, the sitemap index keeps its address and
  `robots.txt` keeps naming it; project addresses leave the built pages' sitemap and are listed in a
  sitemap part drawn on request (slice 8's writing sitemap or one more child of the index), addresses
  only, cached and purged by FR-002, never listing a draft, and answering an error status that is not
  cached if it cannot read the projects.

**Migration and switch-over**

- **FR-021**: The six real project stories MUST be migrated as drafts by the slice 6 migration CLI,
  which Don runs, reading the project files from `main` in git (a `git archive` of one printed commit),
  not from this branch, the same way slice 8's `migrate-posts.sh` does, in the preview round and again
  in the production round. It MUST be safe to re-run (it skips any project whose address exists). For
  each story it MUST carry the form fields (title, problem, description, status, date, list picture and
  its description, links, invitation, replacement), create or reuse the Tags for its themes, and write
  the body as built-in blocks with the four part headings and the comparison table as written.
  Pictures are uploaded with alt text and stored width and height (the #244 fix). The migration MUST
  insert each photo or screenshot from a story's `visuals` into the body after the heading of the part
  it sat beside, with its alt text and no caption; Don only checks the placing in the side-by-side read.
  The six SVG diagrams
  are uploaded by Don through the `diagram` field and placed in the body in the repair step, each with
  its description as its caption. Theme labels are corrected in the admin to today's theme names.
- **FR-022**: Don MUST be able to read each migrated draft through its signed preview link, repair it
  and publish it before the switch merges, and nothing public changes until the merge.
- **FR-023**: Don MUST take a full backup (`docs/operations.md`, "Backups") before the first migration
  run and again after the six stories are published on production and before he approves the merge.
- **FR-024**: The switch MUST follow these steps in order, each starting only when the one before has
  ended:
  1. **Tests first.** The tests against the fixture seed are written and seen to fail.
  2. **Data path.** The new templates and routes are built; the seeded tests and the release gate pass
     on the branch, apart from the preview crawl.
  3. **Preview run.** Don takes the first backup, applies the problem-line label change (FR-016) and the reusable
     section (FR-015) to the shared preview database, runs the migration against it, repairs and
     publishes the six stories in the preview admin, and the pull request's preview crawl passes on a
     re-run. The stories stay published there, because every later preview reads that database and the
     home page's Start here paths and the posts link to them.
  4. **Production run.** Don applies the same label change and section to production and runs the
     migration against it, reading the same commit. The edit freeze starts here.
  5. **Repair, read and publish.** Don repairs each story, reads it side by side against production's
     file version (SC-002), and publishes the six stories on production.
  6. **Reference and backup.** The reference set (FR-025) is captured from production and committed,
     and Don takes the second backup. If anything else deploys to production before the merge, the
     reference is captured again.
  7. **Merge.** Don approves once the stories are published, the reference is committed, both backups
     are taken and the `[PREVIEW-CHECK]` items are ticked; auto-merge lands it.
  8. **Comparison.** After the deploy, the reference set is compared against production (FR-025); the
     freeze ends when it passes.
  9. **Don's production check.** Don checks a signed preview link and a publish on production and
     reports any failure as a comment or an issue.

  Only Don runs steps 3, 4, 5, the backups, the approval and step 9. Scripts record what the pull
  request needs (migration summary lines, the reference set, the comparison result); Don is not asked to
  write records by hand.
- **FR-024a**: Project stories are frozen from step 4 until the comparison passes: no project file
  changes on `main` and no project entry changes in the admin apart from the step 5 repairs. A change
  that cannot wait is made in both places the same day and that story is read again.
- **FR-024b**: Going back MUST be possible as slice 8's FR-024d describes: before the merge, delete the
  drafts or restore to the first backup; after the merge, revert it with a normal pull request (the
  revert restores files, components and built pages, and the entries stay unread in EmDash), copying
  back by hand any story changed in the admin since; after slice 9 merges, reverting this slice alone is
  no longer supported.
- **FR-025**: After the merge, every address in the last sitemap built from files that is a project
  address or `/projects/`, every line of `public/_redirects`, the sitemap index, `robots.txt` and the
  home page MUST answer as before: the same status, the same `Location` for a redirect, and the same
  kind of content. The reference is captured from production in step 6 and stored as files in
  `specs/056-projects-from-emdash/reference/`. The comparison is run against production after the deploy
  and its result recorded in the pull request; it passes only when every address matches, and a mismatch
  is fixed forward the same day or the merge is reverted.

**Removal**

- **FR-026**: Before the switch can merge, nothing that remains may need a project file: the build
  steps that read project files (the sitemap's built part, the fixture site build, the asset-pruning
  step, the CI changed-paths check, the draft-pages helper and the content-derived test helpers) lose
  their project parts, and the cross-file checks that named projects (a reading path naming a project
  file, a replacement naming a project file) are removed.
- **FR-027**: The same pull request MUST delete the project files and their pictures (the `_template`
  file and its diagram included), the projects collection schema and project rules
  (`validateProjectStory`, `checkOptions`, `checkReplacements`), the `project-parts` Markdown plugin
  and the parts helpers, `ProjectPart`, `PartPicture`, `OptionsTable`, the `visuals` setting, the
  file-based project fixtures (`tests/fixtures/projects/`), the tests that only covered them,
  `docs/projects.md` and its guard tests, `pnpm run fonts:diagrams` with its script and the diagram
  size-cap tests. A file not named here is deleted when everything that uses it is deleted in this pull
  request, and kept when a page, post, reading path or remaining test still uses it. The project files
  are deleted last, once the code that read them is gone.
- **FR-028**: Content-coupled project tests MUST be rewritten against the fixture seed on the seeded
  test server (port 4322), with fixed expectations; the plan's test plan maps each old test to its
  replacement or names it as deleted with the code it covered. The seed gains only what a test needs
  and lacks: at least the reusable section, a story body with the four headings, a comparison table, a
  picture with alt text and no caption and a captioned diagram, build links in the header, the
  problem-line field with the rule in its label, a retired project with a picked replacement and one with a
  named replacement, a renamed project with its forward, a project with no tags, and a picture with no
  alt text. The real-content server (port 4321) no longer opens a project address. Visual baselines are
  refreshed only for what this slice moves (the Projects page, the story page with its changed header,
  the home page if it moves); every other baseline waits for slice 12.
- **FR-029**: `docs/content-model.md` MUST record that projects are filled, how each lost rule in FR-013
  is covered, and that the problem-line rule is shown in the field's label (FR-016). Until slice 13 writes the writing guide,
  `docs/operations.md` gains "Writing and publishing a project story" (the form, the reusable section,
  uploading a diagram through the `diagram` field, publishing). This slice corrects only the wording in
  `CLAUDE.md` and the `/content` skill that it makes false (project stories are no longer files under
  `src/content/`).
- **FR-030**: `docs/emdash-roadmap.md` MUST gain a "What slice 10 found" section recording the slice's
  results, that it ran before slice 9, and the address comparison's result.

### Key Entities

- **Project**: an entry in EmDash's `projects` collection: title, problem line, description, status
  (`project_status`), date, list picture and its description, sharing picture, demo, stand-in and
  source links with their labels, invitation, replacement (picked project, or name and address),
  diagram upload field, rich-text body, its Tags (themes) and its draft or published state. Its slug is
  its address under `/projects/`.
- **Tag**: a term in EmDash's built-in Tags. Its label is the theme's name shown on pills and in the
  filter. Project pages ignore categories.
- **Project replacement**: the relation from a retired project to the one project that replaced it.
- **Reusable section**: the library entry holding the four headings and the empty comparison table.
- **Last static sitemap and reference set**: the sitemap and recorded answers captured from production
  before the merge, stored in `specs/056-projects-from-emdash/reference/`, as the fixed reference for
  the address comparison.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the addresses in the stored reference set (FR-025) answer after the switch as
  before: the same status, and the same destination for a redirect.
- **SC-002**: All six real stories are published from EmDash, and Don's side-by-side read of each
  against its file version finds no lost paragraph, heading, list, link, table row or picture, apart
  from the accepted losses (the picture beside each part, the comparison's marks, label and caption)
  and the build links' move from the Build part to the header.
  The accepted differences for each story are written in the pull request before the read.
- **SC-003**: Don can take a new project story from an empty entry, through the reusable section, to
  live in under 15 minutes of admin work, with no pull request, and see it on a signed preview link
  before publishing.
- **SC-004**: A published change (publish, edit or unpublish) appears on the story, the Projects page,
  the neighbouring stories, the home page and the sitemap within 1 minute when the purge succeeds, and
  within 6 minutes in every case.
- **SC-005**: The Projects page, every seeded story page and the not-found page pass the automated
  accessibility checks (WCAG 2.2 AA) at 390 px and 1280 px wide, in both themes, with zero content
  security policy violations, on the seeded server.
- **SC-006**: The Projects page and the story page each meet the performance budget on mobile: largest
  contentful paint at most 2.5 s, layout shift under 0.1, at most 10 KB of JavaScript and at most 150 KB
  in total, measured in CI on the seeded server as today.
- **SC-007**: No draft project is reachable by a visitor: zero drafts on the Projects page, in story
  navigation, on Start here paths, in retired notes or in the sitemap.
- **SC-008**: After the merge a search outside `specs/`, `.specify/` and the roadmap's history finds no
  `src/content/projects`, `getCollection("projects")`, `docs/projects.md`, `ProjectPart`,
  `PartPicture`, `OptionsTable`, `validateProjectStory`, `checkOptions`, `project-parts` or
  `fonts:diagrams`, and the release gate passes.
- **SC-009**: The monthly running cost added by this slice is $0 (the site stays on Workers Free,
  decision 6).

## Assumptions

- **Slice 9 has not landed.** This slice runs ahead of slice 9 (#222) on purpose: Don chose it so that
  project pages are already drawn on request when slice 9 moves the menus to EmDash, with no temporary
  menu copy and no constitution exception. When this slice lands, pages, the header and footer menus,
  the sitemap index, `robots.txt` and the home page's own text still come from files as on `main` today.
  Project pages drawn on request read the menus from files the same way the home and About pages do
  since slice 8. Nothing here depends on anything slice 9 delivers.
- The six real projects are `cadence`, `doncoleman-ca`, `drcdev-github-io`, `flux`, `focus-pocus` and
  `tempo`; all are published today, two are retired (`tempo` names `cadence` as its replacement), and
  none has its own sharing picture. `_template` is never published.
- Each story's Markdown already uses `##` headings for the four parts and a Markdown table with words
  (Yes, Partly, No) and the chosen option in bold, so the body converts as written. Each photo in `visuals`
  names the part it sits beside, so the migration places it; the hand repairs are uploading and placing
  the six diagrams, the migration report's lines, and correcting theme labels.
- The migration CLI from slice 6, with the #244 fix that records picture sizes, is used, plus a script
  for Don like `migrate-posts.sh` that reads the files from `main`. It reports SVGs and does not upload
  them, so diagrams are uploaded by hand through the `diagram` field (spike question 9).
- The diagrams are uploaded as the SVG files they are today, carrying their own Inter glyphs. An SVG is
  served from the media route as a download with a sandbox policy, so opened directly it runs no script.
- The model already has every form field this slice needs (`docs/content-model.md`, "Project stories"),
  with the problem line's rule as a field rule; the only model change this slice makes is FR-016's
  problem-line label, plus the reusable section. Don applies both, preview first.
- The fixture seed already holds five fixture projects from slice 6 (`draft`, `every-part`,
  `every-setting`, `minimal`, `retired`); this slice extends it only as FR-028 lists.
- The preview crawl follows links from the home page and posts to the project stories, so it passes only
  once the stories are published on the shared preview database (slice 8's finding).
- The cache lifetime (5 minutes, 1 minute stale) and request-count notes are slice 8's; each publish of
  a project purges about 9 pages (the six stories, the Projects page, the home page and the sitemap
  part).

## Follow-up work (out of scope)

- Pages, menus, the site chrome, the sitemap's move to EmDash and the old-site redirects (slice 9).
  Slice 9 replaces this slice's request-time project list in the sitemap.
- Career steps, reading paths (including the Start here paths' project items), Now and the assessment
  definition (slice 11).
- The writing guide, the retirement of the `/content` skill and the pipeline skill updates (slice 13).
- Regenerating every visual baseline once (slice 12).
- A way to restore the picture beside each part or the ticked comparison, if Don wants them back
  (decision 15, "custom functionality is revisited in a later update").
- A check on a new diagram's size or fonts, now that the script and the cap are gone.
- A scheduled crawl of production to check real content, which CI no longer sees (roadmap row 30).
