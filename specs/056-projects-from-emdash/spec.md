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
3. **Given** a story body written with the four part headings at level 2 (as the migration writes them
   and the reusable section starts them; this is how the seeded `every-part` body is written, an
   authoring convention and not a rule anything checks, see Edge Cases), a comparison table with the
   chosen option in bold, a picture with alt text and a captioned diagram, **When** a visitor reads it
   in light and dark themes and with JavaScript off, **Then** the headings are drawn at level 2 as
   written, the table can be reached and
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
   remains and nothing refers to it (SC-008). "Refers" covers every tracked file: source, tests,
   configuration (`astro.config.mjs`, `wrangler.jsonc`, `tsconfig`), CI workflows, `package.json`
   scripts and documentation links.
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
  retired note is drawn without a replacement, and the page draws (lost rule 17). The note then neither
  names nor links the draft, and the replacement name field is not used in its place, so the note
  reveals nothing about an unpublished entry.
- A list picture or body picture has no alt text: it is drawn with `alt=""`, as decorative, so the page
  still passes the accessibility check (lost rules 19 and 33). A sharing picture is never drawn on the
  page; with no alt text its `og:image:alt` is the project's title (`Seo.astro` requires one, as for posts). Every migrated picture carries alt text, so an
  empty alt on a migrated picture is a migration fault Don repairs before publishing.
- A list picture is missing from the media library: the row is drawn without a picture.
- A body uses a level-1 heading, skips a heading level, has no comparison table, or bolds two options:
  the body is drawn as written (lost rules 20 and 32). "Four headings at level 2, in order" is what the
  migration writes and what the reusable section starts with, a convention for writing and not a rule:
  nothing checks it on save or at render. The accessibility consequence (a second level-1 heading or a
  skipped level fails the heading checks on that real story, which CI does not see) is accepted with
  lost rule 20. Don checks shape once for each of the six stories in the side-by-side read (SC-002),
  and for a new story in its preview before publishing.
- A project's address collides with a code route under `/projects/` (none exists today besides the
  index): the code route wins and the project is left out of every list: the Projects page, story
  navigation, Start here paths and the sitemap part.
- Don changes the address of a published project: the old address forwards permanently to the new one
  through the redirect EmDash records, and a Start here path or a retired note that names the old
  address follows it (FR-003). Story navigation and a picked replacement point at the entry, not its
  address, so they show the new address on the next draw (the rename purges the `projects` tag). A
  rename back to an earlier address: the address that now holds a published entry draws it, and the
  Start here resolver looks for a published entry before it reads the redirect table, so it never
  follows a forward away from a live story; a loop is left out after 3 steps.
- The Projects page has no published project: it shows the empty state it shows today.
- A purge fails, is rate-limited or misses a page: the page corrects itself within 6 minutes (FR-002).
- Don views a public page while signed in: EmDash adds its editing toolbar and marks the response
  private, so it is never cached for visitors.
- The content database is unavailable: cached pages keep serving until their lifetime ends, and a stale
  copy may be served only within the 1-minute stale window, never longer; after that a page that shows
  projects answers with the site's error page and a 5xx status, which is never cached.
- A diagram is placed in a body: it is drawn at its stored size as a picture with its fonts, whether or
  not the image service can resize it, and does not shift the layout. A diagram block stored without a
  size gets it from its media record (EmDash reads an SVG's size on upload); if neither holds a size,
  it is drawn at the column's width with no reserved height, which can shift the layout, and Don sees
  that in the preview before publishing.

## Requirements *(mandatory)*

### Functional Requirements

**Serving project stories**

- **FR-001**: The Projects page (`/projects/`) and every story page (`/projects/<address>/`) MUST read
  published projects from EmDash and keep their current addresses, order (newest date first), content
  and markup outside the body: the index rows, the theme filter and its threshold, the story header
  (apart from the build links it gains, FR-005), the reading-progress bar, the title transition between
  the index and a story, the invitation and the story navigation. The reading-progress bar, the title
  transition and the story navigation are carried over unchanged, with today's keyboard behaviour and
  today's reduced-motion handling (the transition and the bar do not animate when the reader asks for
  reduced motion).
- **FR-002**: These pages MUST be rendered on request and served from the edge cache by the same rule
  slice 8 set for posts: each page that shows project content (the Projects page, every story page, the
  home page, and the part of the sitemap that lists projects) carries one shared project cache tag that
  EmDash purges whenever a project is published, edited, unpublished, deleted, restored, renamed or given
  different tags; each is kept at most 5 minutes and may be served stale for 1 more minute. The home page
  keeps the posts tag it already carries, so a purge of either tag clears it; the route cache is the
  only way any of these pages is stored. The site writes no purge code of its own.
  - **Source for the purge.** EmDash calls its route-cache purge with the collection tag and the entry id
    from its publish, unpublish, update, delete, restore and discard-draft routes and from its term
    routes (research R3, citing `emdash/src/cache/route-cache.ts` and slice 8's research R2), and the
    spike saw a publish purge a cached page at once on Workers Cache (roadmap, spike question 13). A
    rename is an update, and the old address's page carried the `projects` tag, so it is purged too.
  - **What purges nothing** (roadmap, decision 2 notes and row 20): restoring an earlier revision,
    changing a picture's alt text or caption in the media library, and a purge refused by Cloudflare's
    purge rate limit (5 a minute, burst 25, per account, on any plan), which fails silently and is not
    retried. Each of these shows within the 6-minute lifetime fallback, as slice 8's FR-002b says for
    posts.
  - **Not provable before production**: caching does not run locally or on a preview (previews are never
    edge-cached). The seeded tests check the cache headers and tags; Don's step 9 check (FR-024) confirms
    on production that a publish and an unpublish purge the story, the Projects page, a neighbour, the
    home page and the sitemap.
- **FR-002a**: A draft preview, a not-found or error response from these routes, a page drawn for a
  signed-in editor, the admin and `/api/*` MUST never be stored in the shared cache. The rule is carried
  by headers: a not-found or error response carries `Cloudflare-CDN-Cache-Control: no-store` and no
  `Cache-Tag`; a draft preview carries `Cache-Control: private, no-store, no-transform` (FR-018) and no
  `Cache-Tag`; a page for a signed-in editor is marked private by EmDash; the admin and `/api/*` are
  outside the route cache. Cache keys, tags and purge calls hold addresses, entry ids and fixed names
  only, never anything about a visitor, and no visitor response varies on a cookie or request header or
  carries `Set-Cookie`; the seeded tests check the `Cache-Tag`, `Vary` and `Set-Cookie` headers of every
  visitor response from these routes.
- **FR-002b**: Drawing an uncached Projects page or story MUST use a fixed number of database queries
  that does not grow with the number of projects, under the Workers Free limit of 50 a request. The index
  and the story navigation read all published projects in one query, and the unit test of the project
  reader checks that 100 projects are read in one list query; that test is the standing check. The
  target is at most 10 queries for a story or the Projects page, EmDash's own middleware reads included.
  It has not been measured yet: the implementation measures it once, with EmDash's query log
  (`EMDASH_QUERY_LOG=1`) on an uncached, cookie-less request to the seeded server for `/projects/` and
  `/projects/every-part/`, and records the two counts in research R1, the pull request body and "What
  slice 10 found". A count above 10 is first reduced in site code where the site's own reads cause it;
  if EmDash's own reads keep it above 10, the measured count replaces the target in R1 and the pull
  request says so for Don's review. A count of 50 or more fails the slice. Sized for up to 100 published projects; the sizing is about queries only.
  The page weight is held by the performance budget (SC-006): the first row's list picture loads early
  and the rest load lazily, so added rows add markup but no picture bytes at load.
  - **CPU.** CPU time over Free's 10 ms on a cache miss is the risk Don accepted (decision 6), and no new
    limit is set here. The roadmap's spike measured an uncached post page at 17 to 34 ms of CPU on first
    hits and 6 to 8 ms warm, and Cloudflare refused none ("Slice 0 results", question 3); a story is drawn
    the same way, with one list read and one entry read. The trigger for Workers Paid is slice 8's
    (its SC-009, Principle VIII): Don moves the Worker when Cloudflare refuses requests for CPU or
    queries, or when the daily request count stays near the Free allowance of 100,000, and that pull
    request states the new cost.
- **FR-003**: The home page's Start here paths (still files until slice 11) MUST show each named
  project's current published title from EmDash, follow a renamed project through the redirect EmDash
  records (at most 3 steps, as slice 8's FR-003b does for posts), and leave out a project that is
  unpublished or cannot be found, drawing the rest of the page. A test MUST cover the rename.
- **FR-003a**: When Don changes the address of a published project, the old address MUST forward
  permanently (301) to the new one using the redirect EmDash records, with a test. Every line of
  `public/_redirects` keeps being served by the static layer as today.
- **FR-004**: The story header MUST show the title, problem line, the build links under the problem line
  (FR-005), status label, theme pills from the project's Tags only (categories ignored), a draft notice on a draft preview only, and for a retired
  project the retired note with its replacement by FR-014. The markup follows that order, so the reading
  order matches the visual order. The title is the page's only level-1 heading, and nothing else in the
  header is a heading.
- **FR-005**: The build links MUST be drawn by the template from the form's demo, stand-in and source
  fields, with today's wording (the open-demo link, the stand-in link with its "not a live demo" note,
  the source-code link), and nothing when none is set. They can no longer sit inside the Build part of
  the body, so they sit in the story header, directly under the problem line. The header changes, so its
  tests and its visual baselines (the story page at each size and theme) change with it in this pull
  request, and the header stays within FR-008's accessibility and performance rules.
  - **Names.** Each link's visible text is its accessible name and names the project: "Open the {demo
    title or title} demo", "{stand-in label or "{title} on drc.dev"}" and "Source code for {title}"
    (contract PS3). The stand-in's "This is not a live demo." is visible text in the same list item,
    straight after its link, so it is read with it; it is not hidden in an attribute.
  - **Focus and size.** The links come after the problem line in focus order, show the site's focus
    outline, and meet WCAG 2.2's target size (at least 24 by 24 CSS px, or the spacing exception) at 320
    and 1280 CSS px wide; today's link style already sets a 44 px minimum height.
  - **Address scheme.** The model's field rules already refuse a demo address outside https on drc.dev
    and a stand-in or source address that is not https. The template also leaves out a link whose
    address is not an absolute https address, so no other scheme (such as `javascript:`) is ever drawn.
- **FR-006**: The invitation MUST show the project's own sentence, or today's standard sentence when the
  field is empty.
- **FR-007**: The story navigation MUST link the previous and next published story in the order the
  Projects page lists them, and leave out a link at either end.
- **FR-008**: Every page this slice draws on request (the Projects page, story pages, a draft preview,
  and the not-found and error pages they answer with) MUST keep the strict content security policy
  (hashes, no `'unsafe-inline'`), the header contract, a canonical link to its own address on
  `www.doncoleman.ca` with no query string (a draft preview's canonical is the story's public address),
  the performance budget (SC-006) and WCAG 2.2 AA (SC-005), and stay readable with JavaScript off. The
  theme filter keeps working as the island it is today: with JavaScript off its controls stay hidden and
  every row is listed. The table region scrolls by keyboard with no script (a focusable region that
  overflows), so it works with JavaScript off too.
- **FR-009**: Pictures MUST be resized on request within the free image-transform allowance, drawn
  with their stored width and height:
  - The list picture on the Projects page at the widths it uses today (480 and 800 px, `sizes`
    `(min-width: 64rem) 32rem, 100vw`), the first row's loaded early and the rest lazily.
  - Body pictures at EmDash's widths with `sizes` naming the story column, loaded lazily, as slice 8
    and the #244 fix set for post bodies. No body picture is loaded early: a story's largest paint is
    its header text, and the first body picture sits below the header.
  - The sharing picture: a 1200 px wide JPEG of the sharing picture, requested as `jpeg` (the #244
    finding), its height following the picture's shape and its quality the image service's default,
    as for posts; a project with none uses the site's default sharing image, as today. The page does
    not depend on it: if the transformation fails, only a shared link's preview card loses its picture.
  - Diagrams (SVG) are drawn at their stored size as pictures (`<img>` from their media address) that
    scale with the column, and the page does not depend on the image service resizing them. A diagram
    is never inlined into the page as SVG markup, so a script or style inside the file never runs in the
    page; opened directly from the media route it is a sandboxed download (spike question 9).

  The six stories hold 6 list pictures and 12 body pictures (6 photos or screenshots placed by the
  migration and 6 diagrams). Focus Pocus's `packing-list.png` names no part and is never shown today,
  so it is reported by the migration and not placed. Only the list pictures and photos are transformed
  (about 7 widths each, under 100 transformations once); a diagram is never transformed (research R7).
  This is well inside 5,000 transformations a month.

**Bodies**

- **FR-010**: A story body MUST be drawn by EmDash's built-in renderers, with the table drawn by the
  site's existing table renderer. No other site renderer, custom block or plugin is added. If another
  built-in block fails the content security policy or the accessibility check, it is fixed in site CSS
  where CSS can fix it; otherwise that block alone gets a site renderer and the plan records why.
  - **What the policy requires of a drawn body.** The body's markup carries no `style` attribute, no
    inline script and no `on*` attribute (contract PB7); that is why the built-in table, which writes an
    inline `min-width` style, is drawn by the site's table renderer. The only inline style or script on
    a story page is what the site already has (the title transition's style and the filter island), each
    allowed by a hash the build produces, as on today's pages.
  - **Who decides on a failing block.** The agent implementing the slice finds it (the seeded CSP and
    accessibility tests fail), tries site CSS first, and records a new site renderer in the plan's
    Complexity Tracking with the failure it fixes; Don accepts or refuses it in the pull request review.
- **FR-011**: The comparison table MUST be drawn inside a region that can be reached and scrolled
  sideways by keyboard and is labelled, with header cells marked, as post tables are: the region's name
  is "Table 1", "Table 2" and so on in body order (the site's table renderer numbers them), and header
  cells are `th`. The chosen option is the row whose option name is bold; each answer is a word (Yes,
  Partly, No). Site CSS styles bold text in a table so the chosen row is distinguishable in both themes
  and in forced colours without relying on colour: by font weight, which forced colours keep.
  - **For a screen reader**, the bold is a `strong` element, so the emphasis is in the markup (WCAG
    1.3.1), but screen readers do not announce it by default. The spoken "Chosen" label went with the
    comparison's own component, part of the accepted loss of its marks and label (roadmap row 35); a
    story's prose may name its choice, and nothing requires it.
  - **Answer words.** With the tick, tilde and cross marks gone, the words carry the meaning on their
    own, as text. The words are the writing convention the migration keeps from the files and the
    writing section in `docs/operations.md` describes; nothing checks them (lost rule 20). The
    reusable section's table has empty cells, so it holds no answer words until Don writes them.
- **FR-012**: Site CSS MUST style the story body's headings, paragraphs, lists, table, pictures,
  captioned diagrams and links in both themes to the same contrast rules slice 8 set for posts (4.5:1
  text, 3:1 large text and meaningful borders, the dark-theme caption fix included), and at 320 CSS px
  wide the page never scrolls sideways apart from a table's own region. Photos and screenshots carry alt
  text and show no visible caption, as today. A diagram carries alt text and a caption that holds the
  words saying what the diagram shows (today's diagram description), so the diagram's meaning is
  available as text.
  - **Contrast, element by element, in both themes.** 4.5:1 for body text, links, captions, the problem
    line, the build links and their note, the status label, theme pills and the retired note; 3:1 for
    large text, table borders, the table region's focus outline and other focus outlines. The chosen row
    is told apart by weight, not colour.
  - **Reflow.** The 320 px rule covers the story header too: the build links and a retired note with a
    long replacement name wrap rather than push the page sideways.
  - **Diagram semantics.** A diagram is a `figure` holding its `img` and a visible `figcaption`. The alt
    text is short and names what the picture is (as the files' diagram alt text does today); the caption
    carries the description. The alt does not repeat the caption, so a screen reader does not read the
    same words twice.
  - **Text inside a diagram.** The six diagrams are uploaded as the SVG files they are, each with the Inter
    subset `pnpm run fonts:diagrams` already embedded in it (PR #80), so their text draws with no font
    from the page and looks as it does today. A diagram draws with its own colours and background in
    both themes, as today; text inside it is part of the picture, which forced colours do not change.
    Its meaning does not depend on that text, because the caption carries it as page text that meets
    the 4.5:1 rule above.

**Form, defensive templates and lost rules**

- **FR-013**: A template MUST NOT fail on a missing or unusable value: it leaves out what it cannot use
  and draws the rest, by the rules in Edge Cases. This settles lost rules 11, 13, 14, 15, 16 and 19
  (template), 32 and 33 (editor, with a missing alt drawn as decorative), and 20 (accepted, with the
  reusable section). `docs/content-model.md` records each.
- **FR-014**: A retired project's replacement MUST come from the form's replacement picker (a relation
  to one other project) or, for a replacement not on the site, from the replacement name with an
  optional https address. The retired note links the picked project's story when it is published, and
  is drawn without a replacement otherwise (lost rule 17). The note is one plain paragraph with no role
  or live region, read in place after the theme pills, in four forms (contract PS4): "Retired. I no
  longer use or maintain this project." followed by " It was replaced by {name}." with the name linked
  to the picked story; the same with the name linked to the https address; the same with the name
  unlinked when there is no address; or the first sentence alone when no replacement resolves. A link's
  text is the replacement's name. A replacement address that is not https is left out, as in lost rule
  16 (the model's field rule already refuses one).
- **FR-015**: A reusable section in EmDash's section library MUST hold the four level-2 headings
  (Problem, Options, Build, Lessons) and an empty comparison table (an "Option" column, criterion
  columns and one empty row), so a new story starts from the usual shape. It MUST exist on production
  and on the shared preview database, and in the committed seed so a new database and the fixture
  server get it. The `_template` project file and its diagram are retired; the section replaces them.
  Don creates it on the two live databases by running the committed round script (FR-021), which
  creates it only when it is absent and never changes an existing one; no agent creates or changes it
  (Principles III and VIII).
- **FR-016**: The problem line keeps its rule (required, one sentence, at most 140 characters, ending in
  `.`, `?` or `!`), and the writer MUST be able to see the rule beside the field before saving, since the
  admin's refusal says only "Problem does not match the required format". EmDash 1.7.0 offers no help
  text for a content field; it shows the field's label and a character count against the 140 limit. So
  the rule is written into the field's label (for example "Problem: one sentence, at most 140
  characters, ending in . ? or !"). This is a model change: Don applies it (Principle VIII) to the shared
  preview database first, then production, and this pull request updates the committed baseline and the
  fixture seed to match. The field rule itself is unchanged.
  - **How it is applied and checked.** Don's round script (FR-021) makes the change, never an agent. In
    each round it reads the field, sends the new label with the stored rule unchanged, reads the field
    back, and stops with a clear message unless the label is the committed one and the 140-character
    limit and the pattern are exactly as before (research R8). It does nothing when the label is already
    set, so a round can be run again. If the two databases ever differ from the committed baseline (a
    round stopped, or the label was edited by hand), Don runs that database's round again before he
    approves the merge (FR-024 step 7); the committed baseline is the reference both must match.
  - The label is admin interface, outside Principle X like the rest of EmDash's admin; the accessibility
    standard and its checks apply to public pages only.

**Drafts and previews**

- **FR-017**: A visitor MUST never see an unpublished project, or learn that one exists: not at its
  address, on the Projects page, in story navigation, on a Start here path, in a retired note or in the
  sitemap. A draft's address, an unknown address and an expired or altered preview link answer 404 with
  the same not-found page: the same status, the same body and the same set of headers, cache headers
  included, which the seeded tests compare. Response time is not required to match; at most it hints
  that a guessed address belongs to a draft, which is accepted. The other places a draft could show are
  closed too: renaming a draft records no forward (EmDash records one only for a published entry), a
  draft's id never appears in a visitor response's `Cache-Tag`, and the not-found and error pages name
  no entry.
- **FR-018**: Don MUST be able to open a signed preview link for a draft project and see it drawn by
  the site's story template, by the same rules slice 8's FR-015 sets for posts: EmDash makes and checks
  the link (it names one entry, lasts 1 hour unless Don asks for longer, at most 7 days, and is
  withdrawn only by changing EmDash's preview signing secret); the response carries a `noindex` robots
  meta tag and `Cache-Control: private, no-store, no-transform` with the header contract, whose
  `Referrer-Policy: strict-origin-when-cross-origin` keeps the token out of links followed to other
  sites, and `no-transform` keeps Cloudflare's analytics beacon off the page; site code never logs a
  preview address. A project page has no questions panel, so slice 8's rule about it has nothing to
  apply to. The draft notice is the site's existing one (`DraftNotice`, as pages and posts use): visible
  text starting with "Draft.", so the state is given in words and not by colour alone, with text and
  border colours that meet 4.5:1 and 3:1 in both themes, drawn in the header before the body so it is
  read first.
- **FR-019**: Every branch preview stays not indexed and shows the shared preview copy of content,
  behind Cloudflare Access. This slice adds public routes only outside `/_emdash/` and changes no Access
  application. That is checked by the route tests (the on-request route list names only the project
  routes, and no file is added under `/_emdash/`) and by the plan, which lists no Cloudflare account
  change. The slice collects, stores and logs nothing about visitors and adds no personal data, so the
  privacy policy does not change (Principle VII).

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
  - **Field map.** Every frontmatter field has a target or a stated end: `title`, `problem`,
    `description`, `status` (to `project_status`), `date`, `visual` (to `list_image` with its alt text,
    and `list_image_description` when it has a description), `demo` (`demo_url`, `demo_title`),
    `standIn` (`stand_in_url`, `stand_in_label`), `source` (`source_url`), `invitation`, `replacedBy`
    (the `replaced_by` relation for a project on the site, or `replaced_by_name` and `replaced_by_url`),
    `themes` (Tags), `visuals` (photos placed in the body, diagrams reported for Don), and `draft` (a
    draft file, which is only `_template`, is skipped). None of the six has a sharing picture.
  - **Placing photos.** Each raster picture in `visuals` goes straight after the `##` heading of the part
    it names, before that part's text. Several photos for one part go in the order `visuals` lists them.
    A photo whose part has no heading in the body, or that names no part (Focus Pocus's
    `packing-list.png`, which the file version never shows), is not placed and is a report line. An SVG
    is never placed; it is a report line with its part and description, Don's repair list.
  - **Tables.** The Markdown table becomes one table block with its first row as the header row, every
    row and cell kept, bold and links inside cells kept, and empty cells kept empty. Column alignment is
    not carried; none of the six tables sets one.
  - **Tags.** Each theme becomes a Tag by its name as the file writes it; a Tag with the same slug is
    reused, so a theme shared by two stories is one Tag. "Today's theme names" are the labels the live
    site shows on pills and in the filter today; where a created Tag's label differs from that, Don
    corrects the label in the admin, never the slug.
  - **Replacement.** The relation is written to the picked entry's id, found by slug in the same run. An
    entry waits for the entries it points at, so `tempo` resolves to `cadence` whatever order the files
    are read in; a target that is not found is a report line and the relation is left out for Don to
    pick in the admin.
  - **Pictures, measured.** Each of the 6 list pictures and 6 placed photos is uploaded with its alt
    text, width and height; one that lacks any of the three is a report line, and the unit test checks
    each for a placed photo. A diagram gets its size from EmDash on upload, and Don sets its alt text and
    caption. Alt text comes from the files' `alt` as it is today, already reviewed in earlier pull
    requests; Don reads it again in the side-by-side read, and nothing checks its quality automatically.
  - **Failures and re-runs.** A failed upload, Tag or entry is a report line naming the project and the
    step, and the summary line's error count is not zero; the run carries on with the other projects. A
    round is done when the error count is zero or each line is repaired. A re-run skips a project whose
    address exists, so a partly migrated project (entry made, picture missing) is repaired by hand in
    the admin from its report line, or its draft is deleted and the round run again. A picture already
    in the library is reused, so a re-run uploads no duplicate.
  - **Tokens.** Don's round script uses the same tokens slice 8 settled (`docs/operations.md`): each
    site's own Admin token, `EMDASH_PREVIEW_TOKEN` for the preview round and `EMDASH_TOKEN` for
    production, with each round's Access headers (`EMDASH_PREVIEW_HEADERS`, `EMDASH_HEADERS`). Admin
    is needed because the label change and the section use EmDash's schema and sections permissions.
    Each round is given only its own token and headers, which are sent to that site and nowhere else.
    They live only in Don's shell for the run, are redacted from everything the script prints or logs,
    and are never committed. This slice creates no token. They stay Don's standing tokens for later
    rounds (slices 9 and 11), and he may revoke either in its admin at any time; no agent holds or sees
    one (decision 14).
  - **Target guards.** The script uses the guards it shares with `migrate-posts.sh`: the preview round's
    address must be a branch preview alias and is refused if it looks like a version address (8 hex
    characters before `-dcc-web`), the production round's address is `https://www.doncoleman.ca` only,
    and the script pauses for Don's typed answer before production.
  - **What it prints.** The summary lines (commit read, label read back, section result, migration
    totals and report) hold no token, header value, preview link or preview address beyond the branch
    alias. The script prints them and writes the same lines to its own log under `.cache/operations/`,
    as `backup-content.sh` does; Don is not asked to copy them into the pull request.
- **FR-022**: Don MUST be able to read each migrated draft through its signed preview link, repair it
  and publish it before the switch merges, and nothing public changes until the merge. The read checks
  each story's shape once, since nothing else will: four part headings at level 2 in order, one
  comparison table, one bold option, every placed photo and diagram (SC-002).
- **FR-023**: Don MUST take a full backup (`docs/operations.md`, "Backups") before the first migration
  run and again after the six stories are published on production and before he approves the merge.
  Both backups (A and B, as slice 8 names them) are of **production**: its content database (a dump to
  Don's machine and a Time Travel bookmark) and its media bucket (a copy into the backup bucket). The
  shared preview database is not backed up by them; it is undone by D1 Time Travel or refilled from
  production with `pnpm content:pull`. A restore before the production run needs nothing; after the
  production run and before the six are published it uses A; after they are published it uses B.
  `backup-content.sh` records each backup's time and bookmark itself in its log under
  `.cache/operations/`; nothing is copied into the pull request by hand. Restorability was proven by
  slice 7's drill and is not proven again here.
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
     reference is captured again. The capture records the `main` commit it was taken against; before
     Don approves, the agent compares that with `main`'s current head, and any newer commit on `main`
     (each merge to `main` deploys) means a fresh capture.
  7. **Merge.** Don approves once the stories are published, the reference is committed, both backups
     are taken and the `[PREVIEW-CHECK]` items are ticked; auto-merge lands it.
  8. **Comparison.** After the deploy, the reference set is compared against production (FR-025); the
     freeze ends when it passes.
  9. **Don's production check.** Don checks a signed preview link and a publish on production and
     reports any failure as a comment or an issue.

  Only Don runs steps 3, 4, 5, the backups, the approval and step 9, and that includes the problem-line
  label change and the section creation, which are part of his rounds. An agent runs steps 1 and 2, the
  step 6 capture and the step 8 comparison, which send public GET requests only. No agent runs anything
  against a deployed database, holds a content token, changes the model or publishes. Scripts record
  what is needed: the round and backup scripts in their own logs, the reference set as committed files,
  and the comparison result, which the agent posts. Don is not asked to write or paste records.
  Auto-merge is armed only after the pull request's final push, which is the step 6 reference commit (or
  a later recapture); the step 8 comparison result reaches `docs/emdash-roadmap.md` (FR-030) in a
  separate docs-only pull request, because the switch has merged by then.
- **FR-024a**: Project stories are frozen from step 4 until the comparison passes: no project file
  changes on `main` and no project entry changes in the admin apart from the step 5 repairs. A change
  that cannot wait is made in both places the same day and that story is read again. Neither copy wins:
  both carry the same change, and the read confirms they match. The freeze is a rule Don keeps as the
  only author; no tool locks the files or the entries.
- **FR-024b**: Going back MUST be possible as slice 8's FR-024d describes, at each stage:
  - **After the preview run.** Nothing public depends on the preview. Delete the preview drafts and run
    the round again, or roll the preview database back with Time Travel.
  - **After the production run, before the merge.** Nothing public depends on EmDash. Delete the drafts
    in the admin, or restore production to backup A (B once the six are published) for a wider mistake,
    and run the round again. Holding the pull request back changes nothing public.
  - **After the merge.** Revert it with a normal pull request through the release gate. The revert
    restores the project files, schema, validators, components and built pages, and the site stops
    reading projects from EmDash. The entries stay in the content database, but no page, list, sitemap
    or route reads or serves them, so the files are again the collection's one home and the
    Transition section's rule ("No collection is served from both places") holds. While reverted, Don
    does not edit or publish project entries, because nothing would show them. Any story created or
    changed in the admin since the switch is copied back into files by hand in the revert pull request.
    Switching again later treats the files as the source: a story changed in files while reverted is
    brought into its entry (edited, or deleted and migrated again) and read again before that merge.
  - **After slice 9 merges.** Reverting this slice alone is no longer supported.
- **FR-025**: After the merge, every address in the last sitemap built from files that is a project
  address or `/projects/`, every line of `public/_redirects`, the sitemap index, `robots.txt` and the
  home page MUST answer as before: the same status, the same `Location` for a redirect, and the same
  kind of content. "Kind of content" is as slice 8's FR-025a defines it: a page stays a page (an HTML
  response), the sitemap stays a sitemap, `robots.txt` stays text; each address is requested exactly as
  listed, and cache headers, markup and picture addresses may differ by design. The reference is
  captured from production in step 6 and stored as files in
  `specs/056-projects-from-emdash/reference/`. The comparison is run against production after the deploy
  and its result recorded in the pull request; it passes only when every address matches. On a mismatch
  Don decides: the agent proposes a fix-forward pull request the same day, and if no fix has merged by
  the end of that day, or a story address answers not-found and cannot be fixed that day, the merge is
  reverted (FR-024b).

**Removal**

- **FR-026**: Before the switch can merge, nothing that remains may need a project file: the build
  steps that read project files (the sitemap's built part, the fixture site build, the asset-pruning
  step, the CI changed-paths check, the draft-pages helper and the content-derived test helpers) lose
  their project parts, as do `astro.config.mjs` (the parts plugin and the draft-asset pruning's project
  part) and the reading-path rule, and the cross-file checks that named projects (a reading path naming
  a project file, a replacement naming a project file) are removed. The Start here paths stay in files
  until slice 11: their rule takes a project as a plain address, and a project that is missing or not
  published is left out when the page is drawn (FR-003). The list is shown to be complete
  mechanically: the project files are deleted last (FR-027), so any remaining reader fails the build or
  a test in the release gate, and the SC-008 search finds no remaining reference.
- **FR-027**: The same pull request MUST delete the project files and their pictures (the `_template`
  file and its diagram included), the projects collection schema and project rules
  (`validateProjectStory`, `checkOptions`, `checkReplacements`), the `project-parts` Markdown plugin
  and the parts helpers, `ProjectPart`, `PartPicture`, `OptionsTable`, the `visuals` setting, the
  file-based project fixtures (`tests/fixtures/projects/`), the tests that only covered them,
  `docs/projects.md` and its guard tests, `pnpm run fonts:diagrams` with its script and the diagram
  size-cap tests. A file not named here is deleted when everything that uses it is deleted in this pull
  request, and kept when a page, post, reading path or remaining test still uses it. The procedure is a
  search: once the named files are gone, a file is deleted when no remaining tracked file outside
  `specs/` and `.specify/` imports it or names its path, and kept otherwise; the task records the search
  for each such file. The project files are deleted last, once the code that read them is gone.
  - **Kept, though the removal touches them**: the site's table renderer (`BlockTable`), `contentError`
    and the content error helpers, the address and image validators (they lose only their project
    parts), `scripts/fonts/subset-inter.ts` and the Inter subsets it makes for pages and sharing images,
    the components the new pages still draw (index rows, filter, header, pills, status, navigation,
    invitation), and `scripts/migrate-content/` with the round scripts, which read the project files
    from `main` and stay until slice 12.
  - **Diagram text and fonts after `fonts:diagrams` goes.** The script only embedded Inter glyphs into
    SVG diagrams under `src/content/`, and the seven it touches are all project diagrams (the six stories'
    and `_template`'s); no post or page diagram uses it, since posts left the files in slice 8. The six
    story diagrams keep the subsets already embedded in them (each file is 10 to 11 KB, under the 16 KB
    cap the earlier fonts work set) and are uploaded unchanged, so their text draws as today (FR-012).
    The size cap and its tests (`tests/unit/site/diagram-fonts.test.ts`, `tests/e2e/diagram-fonts.spec.ts`)
    go with the script, because no diagram file is left in the repository for them to check; the cap
    and the embedding rule of the earlier fonts work (PR #80) stop applying to new diagrams, the accepted
    loss in Context, with a follow-up listed. The site's own Inter subsets and their budget are
    unchanged.
- **FR-028**: Content-coupled project tests MUST be rewritten against the fixture seed on the seeded
  test server (port 4322), with fixed expectations; the plan's test plan maps each old test to its
  replacement or names it as deleted with the code it covered. The seed gains only what a test needs
  and lacks: at least the reusable section, a story body with the four headings, a comparison table, a
  picture with alt text and no caption and a captioned diagram, build links in the header, a project
  with both a demo and a stand-in address, the problem-line field with the rule in its label, a retired
  project with a picked replacement, one with a named replacement and one whose picked replacement is
  a draft, a project that is not retired with a replacement name set, a renamed project with its
  forward, a project with no tags, and a picture with no alt text (`data-model.md` section 7). A
  collision with a code route under `/projects/` cannot be seeded, since no such route exists; the
  reader's rule that leaves out a slug a code route owns is covered by its unit test. The real-content
  server (port 4321) no longer opens a project address: a 4321 test that follows links from posts or the
  home page skips `/projects/` addresses, which the seeded server and the preview crawl cover. Visual
  baselines are refreshed only for what this slice moves: `story-template-*`, `retired-story-header-*`
  and `project-row-*`, and `home-now-start-here-*` only if its visual test fails after the change (its
  diff passes the threshold); every other baseline waits for slice 12.
- **FR-029**: `docs/content-model.md` MUST record that projects are filled, how each lost rule in FR-013
  is covered, and that the problem-line rule is shown in the field's label (FR-016). Until slice 13 writes the writing guide,
  `docs/operations.md` gains "Writing and publishing a project story" (the form, the reusable section,
  uploading a diagram through the `diagram` field, publishing). It carries over what still applies from
  `docs/projects.md`, which is deleted: the four parts at level 2 in order, the comparison table with
  words (Yes, Partly, No) and the chosen option in bold, alt text on every picture, a caption on every
  diagram, and that a new diagram must carry its own fonts or be a PNG. These are conventions for
  writing, not checks. This slice corrects only the wording in
  `CLAUDE.md` and the `/content` skill that it makes false (project stories are no longer files under
  `src/content/`).
- **FR-030**: `docs/emdash-roadmap.md` MUST gain a "What slice 10 found" section recording the slice's
  results, that it ran before slice 9, the measured query counts (FR-002b), and the address
  comparison's result. The comparison runs after the merge, so its result is added in a docs-only
  follow-up pull request opened from `drc-agents` with auto-merge armed.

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
  The accepted differences for each story are written in the pull request body by the agent before the
  read. A thing is
  lost when a paragraph, heading, list item, link, table row or picture on the file version's page is
  missing from the draft or worded differently; any difference not on the written list is repaired
  before publishing. The read also confirms the shape FR-022 lists.
- **SC-003**: Don can take a new project story from an empty entry, through the reusable section, to
  live in under 15 minutes of admin work, with no pull request, and see it on a signed preview link
  before publishing.
- **SC-004**: A published change (publish, edit or unpublish) appears on the story, the Projects page,
  the neighbouring stories, the home page and the sitemap within 1 minute when the purge succeeds, and
  within 6 minutes in every case.
- **SC-005**: The Projects page, every seeded story page and the not-found page pass the automated
  accessibility checks (WCAG 2.2 AA) at 390 px and 1280 px wide, in both themes, with zero content
  security policy violations, on the seeded server. The checker is axe through the site's `a11y`
  Playwright project with the WCAG 2.0, 2.1 and 2.2 A and AA rule tags, as for every template today; the
  pages are the Projects page, every seeded published story (the retired variants included), a draft
  preview of the seeded draft, and the not-found page; a CSP violation is any `securitypolicyviolation`
  event the page raises while loading.
- **SC-006**: The Projects page and the story page each meet the performance budget on mobile: largest
  contentful paint at most 2.5 s, layout shift under 0.1, at most 10 KB of JavaScript and at most 150 KB
  in total, measured in CI on the seeded server as today. The story page is measured on the seeded
  `every-part`, which has the shape of a real story (one photo, one comparison table, one diagram with
  its embedded fonts); every real story has one photo and one diagram, so it stands in for them. The
  header's build links are text and add no request. Real stories are no longer in CI; Don's preview
  checks look at them, and a scheduled production crawl is follow-up work.
- **SC-007**: No draft project is reachable by a visitor: zero drafts on the Projects page, in story
  navigation, on Start here paths, in retired notes or in the sitemap.
- **SC-008**: After the merge a search outside `specs/`, `.specify/` and the roadmap's history finds no
  `src/content/projects`, `getCollection("projects")`, `docs/projects.md`, `ProjectPart`,
  `PartPicture`, `OptionsTable`, `validateProjectStory`, `checkOptions`, `checkReplacements`,
  `project-parts`, `tests/fixtures/projects`, `embed-diagram-fonts` or `fonts:diagrams`, and the
  release gate passes. The search covers every tracked file (source, tests, configuration, CI
  workflows, `package.json` and docs). Also outside it, and only these: `docs/emdash-roadmap.md` (the
  whole file, which records the plan and what each slice found); `docs/content-model.md`'s record of the
  lost rules, which may name the removed rules; **tests that assert the old thing is absent** (they must
  name what they look for, for example `tests/unit/site/file-based-projects-removed.test.ts`, and the
  absence checks in the `astro-config`, `fixture-site*` and `changed-paths` tests); and **migration
  tooling that must name the old paths to read them from `main`**: `scripts/migrate-content/` with the
  round scripts and their tests, and `slugFromPath` in `src/lib/content/addresses.ts`, which only that
  tooling calls, all until slice 12 deletes them. No other file is exempt: documentation, skills, source,
  configuration and other tests carry none of the terms. `visuals` is not a
  search term, because the migration still reads that frontmatter key.
- **SC-009**: The monthly running cost added by this slice is $0 (the site stays on Workers Free,
  decision 6). That holds with the image transformations of FR-009 (under 100 once, inside 5,000 a month)
  and the requests after cache misses (research R16: a few hundred project page views a month, against
  100,000 requests a day). It stops being true only if the Worker moves to Workers Paid ($5 a month,
  inside the $13 ceiling) by the trigger in FR-002b.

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
  (Yes, Partly, No) and the chosen option in bold, so the body converts as written. Each story has one
  photo in `visuals` naming its part (all six in Problem), so the migration places 6 photos; Focus
  Pocus's `packing-list.png` names no part, is never shown today, and is reported, not placed (research
  R11). The hand repairs are uploading and placing the six diagrams (all in Build), the migration
  report's lines, and correcting theme labels.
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
  part). That is one purge call by tag, not one per page, so a publish uses one of the account's 5
  purges a minute (burst 25); a refused purge is covered by the lifetime (FR-002).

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
- Checked in Phase 8: the constitution's "Transition to the CMS" section and the rest of the constitution
  read correctly after this slice (they speak of collections that have not moved, not of projects by
  name), so no amendment is needed. `.claude/skills/content/SKILL.md` now says project stories are
  admin entries and not a `/content` edit; the full rewrite of the pipeline skills stays with slice 13.
- Test-name and comment wording in older docs that still says "project files" for history (the roadmap)
  is left as a record and is exempt from SC-008.
