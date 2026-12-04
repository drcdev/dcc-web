# Feature Specification: Serve posts from EmDash

**Feature Branch**: `054-posts-from-emdash`

**Created**: 2026-12-03

**Status**: Draft

**Input**: GitHub issue #221, "Serve posts from EmDash" (slice 8 of `docs/emdash-roadmap.md`).
Posts are written, previewed and published in the EmDash admin, and the site serves them from
EmDash. Every post address, the writing listing, the series and topic pages, pagination, related
posts, the RSS feed and the questions panel work as they do today. Topics are assigned in the admin
as Categories, with their colours and series settings still in code. A draft can be checked on the
real site through a signed preview link before Don publishes it. A post body is standard prose and
EmDash's built-in blocks, drawn by EmDash's own renderers and styled by the site (decision 15). The
Wayfinder post becomes plain prose with its five Practical Application paragraphs written in, the
self-assessment moves to a page of its own, and the sample post is retired. The post files, their
validators, fixtures, tests and author docs are deleted in the same pull request as the switch,
with the components that draw a post body today. Done when every address in the last static
sitemap and every old redirect answers as before. Order: after #219 and #220 (both merged). This
merge is the point of no easy return.

## Context and fixed decisions

This slice applies decisions Don has already made in `docs/emdash-roadmap.md` ("Decisions",
"Answers and review findings", "Decision 15", "Slice 0 results", "Slices 8 to 11") and in
constitution 5.0.0. They are constraints here, not open questions:

- **Decision 2 and Principle V**: a public page that shows post content is rendered on request and
  served from the edge cache. Publishing purges the pages it changes, and every cached page also
  has a cache lifetime, so a page a purge missed corrects itself.
- **Decision 4 and Principle III**: only Don publishes. No agent holds a token (decision 14), so Don
  runs the migration script against production himself and publishes each post in the admin.
- **Decision 9**: previews use the shared preview copy of content, never production's.
- **Decision 12**: a post's topics are terms in EmDash's built-in Categories. Topic colours,
  descriptions and series flags stay in `src/config/topics.ts`. Post pages read categories only and
  ignore tags. Public addresses such as `/writing/topics/<topic>/` do not change.
- **Decision 15 and Principle VI**: a post body is rich text made of EmDash's built-in blocks,
  drawn by EmDash's own renderers and styled by site CSS. No custom block, plugin or site renderer,
  with one exception: a built-in block that fails the strict content security policy or the
  accessibility checks gets a renderer of the site's own. The spike found that only the table
  fails (it writes a `style` attribute), and slice 6 already built the site's table renderer for
  the fixture page. Code blocks and captioned images use EmDash's renderers. The isolated HTML
  block is not used.
- **Accepted losses** (roadmap "Functionality that may be lost", rows 12 to 15, 21, 36 to 38):
  syntax highlighting, the code copy button, code captions other than file names, heading ids and
  every link to a heading, inline HTML such as `<kbd>` and footnotes, every component placed in a
  body today, and build-time resizing of images. Images are resized on request within the free
  transform allowance.
- **Lost content rules** (`docs/content-model.md`, "Lost rules" 1 to 5): a post's topics are not
  checked on save. The template copes (see FR-012).
- **Transition rules**: this pull request removes the posts collection's files, schema and
  validators (one home for each collection). Pages, projects, career steps, reading paths, Now and
  the assessment definition stay in files until their own slices (9 to 11). Every page stays
  built ahead of time until its slice, except the home page and the About page, which show post
  lists and links and so are drawn on request from this slice (FR-003, FR-003a). The backup restore
  that Principle VI requires before any public page reads from the CMS was done in slice 7.
- **Order of work** (roadmap "Slices 8 to 11"): tests against the fixture seed first; then the new
  data path; then Don runs the migration against production, checks each draft and publishes it,
  with nothing public changing yet; then the switch-over merge, which deletes the files in the same
  pull request; then the address comparison. Edits to posts are frozen between the migration and
  the merge.

## Clarifications

### Session 2026-12-03

- Q: Which web address should the self-assessment's own page have? → A: `/interactive/wayfinder/`.
  `/interactive/` is the path where the site's interactive custom components will be consolidated;
  moving any other component there is follow-up work, not part of this slice.
- Q: What happens when someone opens a result link shared before the move (the Wayfinder post's
  address with a `#result=…` fragment)? → A: Accept the loss (roadmap row 36): the link opens the
  post and shows no result. No post carries a forwarding script. New result links point at
  `/interactive/wayfinder/`.
- Q: How do posts stay in the sitemap until slice 9 moves it to EmDash? → A: The sitemap keeps its
  current address and adds the published posts when it is requested.
- Q: The home page shows post lists (Recent writing and the Start here reading paths) but its own
  content stays in files until slice 9; how does it get the current published posts? → A: The
  home page switches now to being drawn on request, cached and purged when Don publishes. Every
  other page still in files stays built ahead of time until slice 9 (round 3 adds the About page
  to the pages drawn on request; see below).
- Q: When Don changes the address of a published post in the admin, should the old address
  forward? → A: Yes. The site follows the redirect EmDash records, so the old address forwards
  permanently to the new one, with a test.
- Q: What replaces the assessment result's per-mindset "Read <mindset>" links and the section
  addresses on the printable sheet, now that the post's headings have no jump targets? → A: They
  are removed. The result carries one "Read the Wayfinder post" link, and the printable sheet
  carries the post's address.
- Q: What does the assessment page at `/interactive/wayfinder/` show around the assessment, and is
  it in the menus? → A: A title, a short introduction written in the page's code and a link to the
  Wayfinder post, then the assessment. It is reached from the post and has no menu entry.
- Q: What does a draft's signed preview show where the questions panel normally sits? → A: The
  panel is left out of a draft preview, and nothing calls the questions service.
- Q: The About page's career timeline has one step that links the four real posts, with titles
  taken from the post files that the switch deletes; what should that step show after the
  switch? → A: The About page is drawn on request like the home page: cached, and purged when Don
  publishes. The step lists its post links with their current published titles from EmDash; a
  changed title shows within the cache lifetime, and an unpublished post drops off the list.
- Q: When a post named by a home page reading path or the About career step has its address
  changed in the admin, what should the list do? → A: Follow the rename. The list follows the
  redirect EmDash recorded and keeps the link, with the new address and current title, so no file
  needs to change. A renamed post is not a missing post.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A reader finds and reads every post as before (Priority: P1)

A reader opens a post from a search result, an old shared link, the writing listing, a series or
topic page, the home page, a reading path, the About page's career timeline or the RSS feed. The post opens at the same address as
before, with the same title, date, summary, feature picture, topics, reading time, author card,
views note, related posts and questions panel. Its text, code, tables and pictures read well in
both themes and with JavaScript off.

**Why this priority**: this is the whole public face of the writing. If any address breaks or a
post reads badly, the move has cost readers something. Nothing else in the slice matters if this
fails.

**Independent Test**: on a site serving seeded posts, open every post address, every listing,
series, topic and paginated page and the feed, and compare what each shows with the same content
served from files today.

**Acceptance Scenarios**:

1. **Given** a published post, **When** a reader opens `/writing/<address>/`, **Then** the post
   shows its title, date, updated date if set, summary, feature picture with its alt text and
   caption, topic pills with their colours, series marker, reading time, body, author card, views
   note and up to three related posts, as it does today.
2. **Given** the writing landing page, **When** a reader opens `/writing/`, **Then** it shows the
   featured and latest posts and the series lead as today, and `/writing/all/`,
   `/writing/drift/`, `/writing/convergence/` and `/writing/topics/<topic>/` list the right posts
   newest first, twelve to a page, with working pagination.
3. **Given** the RSS feed at its current address, **When** a feed reader fetches it, **Then** it
   lists every published post with title, address, date and summary, and no draft.
4. **Given** a post body with a code block, a table and a captioned picture, **When** a reader
   opens the post in light and dark themes and with JavaScript off, **Then** the code shows its
   file name where one was set, the table can be scrolled by keyboard and is labelled, the picture
   shows its caption, and the page has no content-security-policy violation and no accessibility
   failure.
5. **Given** any address listed in the last static sitemap or in `public/_redirects`, **When** it
   is requested after the switch, **Then** it answers as it did before (the same page or the same
   redirect), apart from the sample post, which is a draft today and is not in the sitemap.
6. **Given** the home page's Recent writing and Start here reading paths, and the About page's
   career step that links posts, **When** they list or link posts, **Then** they show the
   published posts from EmDash with their current titles, follow a post whose address has changed
   to its new address, and leave out any post that is missing or unpublished rather than failing.
7. **Given** a published post whose address Don has changed in the admin, **When** a reader opens
   the old address, **Then** it forwards permanently to the post's new address, using the redirect
   EmDash recorded.

---

### User Story 2 - Don writes, previews and publishes a post in the admin (Priority: P1)

Don writes a post in the admin, picks its topics from Categories, adds pictures from the media
library, saves it as a draft, opens a signed preview link to see it on the real site as a reader will
(without the questions panel, which works only on published posts), and publishes it. Within a
short time the post, the listings that include it, its topic and series pages, the home page, the
About page (where its career step links the post) and the feed show it. When he edits or unpublishes a post, those pages
follow.

**Why this priority**: easier writing is the reason for the whole move (roadmap "Summary"). If Don
cannot preview and publish without a pull request, the slice has not delivered its value.

**Independent Test**: on a preview with the shared preview content, create a draft, open its signed
preview link, publish it, and check the post page, the listings and the feed; then unpublish it and
check it is gone from all of them.

**Acceptance Scenarios**:

1. **Given** a saved draft, **When** Don opens its signed preview link, **Then** the post is drawn
   by the site's own post template with the draft's content, without the questions panel, and the
   response tells search engines not to index it and is not kept in the shared cache. Nothing calls
   the questions service.
2. **Given** a draft, **When** anyone requests its address without a valid preview link, **Then**
   the site answers as for an address that does not exist, and the draft appears in no listing,
   feed, related-posts list or questions panel.
3. **Given** a newly published post, **When** a reader opens the post, the listings, its topic
   and series pages, the home page's recent writing or the feed, **Then** the post appears there no
   later than the pages' cache lifetime, and usually at once.
4. **Given** a published post that Don edits and republishes, or unpublishes, **When** a reader
   loads its pages afterwards, including the home page and the About page where they link it,
   **Then** they show the change (a new title, or the link gone) no later than the cache lifetime.
5. **Given** a post with a category whose slug has an entry in the topic settings, **When** it is
   shown, **Then** the pill uses that topic's name and colour and the post appears on that topic's
   page (or the series page, for Drift and Convergence). **Given** a category with no entry in the
   topic settings, **Then** it shows as a free-form topic, as the site already supports.

---

### User Story 3 - A reader takes the self-assessment on its own page (Priority: P2)

A reader of the Wayfinder post reaches the five Practical Application paragraphs as ordinary text,
and follows a plain link in the post to the self-assessment, which now has its own page with a
title, a short introduction and a link back to the post. The assessment keeps its questions,
scoring and result link format. A result link made on the new page opens that page and shows the
result, with one link to read the Wayfinder post in place of the per-mindset section links.

**Why this priority**: decision 15 removes every component from bodies, so the assessment cannot
stay inside the post. It is one feature on one post, so it follows the posts themselves.

**Independent Test**: open the assessment's page, answer the statements, copy the result link, open
it in a new window, and see the same result; open the Wayfinder post and follow its link to the
assessment.

**Acceptance Scenarios**:

1. **Given** the assessment's own page, **When** a reader answers every statement, **Then** the
   page shows the same result, chart and copyable result link as the in-post assessment does
   today, and works without JavaScript to the same extent it does today, except that the result
   has one "Read the Wayfinder post" link in place of the per-mindset "Read <mindset>" links, and
   the printable sheet shows the post's address in place of each section's address.
2. **Given** a result link made on the new page, **When** it is opened, **Then** the new page shows
   that result.
3. **Given** the Wayfinder post, **When** a reader reads it, **Then** each of the five shifts is
   followed by its Practical Application paragraph as ordinary text, and the post links to the
   assessment's page in prose. The post's title card no longer carries an assessment link.
4. **Given** a result link shared before the move (the Wayfinder post's address followed by
   `#result=…`), **When** it is opened, **Then** the Wayfinder post opens and shows no result
   (FR-020).
5. **Given** the assessment's own page, **When** a reader opens it, **Then** it shows a title, a
   short introduction and a link to the Wayfinder post above the assessment, and no header or
   footer menu links to it.

---

### User Story 4 - The codebase loses the file-based post machinery (Priority: P2)

After the switch, the repository holds no post files, no post schema or validators, no post
fixtures as files, no post author guide, and none of the components that draw a post body today.
The tests that covered them are deleted or rewritten against the fixture seed.

**Why this priority**: a smaller codebase is the other half of the move's purpose, and the
constitution requires that no collection is served from two places.

**Independent Test**: search the repository after the merge for the removed files and components
and for any reference to the old posts collection; run the full release gate.

**Acceptance Scenarios**:

1. **Given** the merged switch, **When** the repository is searched, **Then** no post Markdown or
   MDX file, posts collection schema or rule file, post image folder, file-based post fixture,
   `docs/posts.md`, or body component listed in FR-027 remains, and nothing refers to them.
2. **Given** the release gate, **When** it runs, **Then** every check passes, with post behaviour
   tested against the fixture seed.

---

### User Story 5 - The questions panel keeps working on EmDash posts (Priority: P3)

A reader of any published post opens the questions panel and gets critical-thinking questions about
that post, as today. The questions are made from the post's published text, never from text a
caller sends, and never for a draft.

**Why this priority**: it is an existing feature that must not regress, but it is used less than
reading itself.

**Independent Test**: on the seeded site, ask for questions on a published post and on a draft
address, and send a request that carries its own text.

**Acceptance Scenarios**:

1. **Given** a published post, **When** the panel asks for questions, **Then** they are generated
   from that post's current published text, or served from the cache if already made for that
   version.
2. **Given** a draft or an unknown address, **When** the panel or any caller asks, **Then** the
   answer is "not found" and no model is called.
3. **Given** the first request after the switch for a post whose question set was cached before,
   **When** it arrives, **Then** a new set may be generated once within the usage bucket, and later
   requests are served from the cache.

---

### Edge Cases

- A post has no categories, the same category twice, or more than one series category: it shows no
  topic pills, each topic once, and one series marker (the first in topic-settings order),
  respectively; it never fails.
- A post's feature picture is missing from the media library or has no alt text: the page is drawn
  without the picture, or with the picture marked as decorative, and passes the accessibility check
  (FR-013).
- A reading path or the About career step names a post that is not published or no longer
  exists: the link is left out and the rest of the page is drawn.
- Don changes the address of a published post: the old address forwards permanently to the new
  one through the redirect EmDash records (FR-031), and a reading path or the About career step
  that names the old address follows the same redirect and keeps the link, with the new address
  and current title. A renamed post is not a missing post. If he later gives another post the old
  address, that post is served there, and the lists that name the old address show that post.
- A topic page or series page has no published posts: it answers as it does today for an empty
  topic.
- A page number beyond the last page: it answers as an address that does not exist, as today.
- A post address that collides with a code route under `/writing/` (`all`, `drift`, `convergence`,
  `topics`, `rss.xml`): the code route wins and the post is unreachable. Don avoids these slugs.
- A purge fails or is rate-limited after a publish: the page corrects itself within its cache
  lifetime.
- A signed preview link has expired or been altered: the draft is not shown.
- A result link shared before the move is opened: the Wayfinder post opens at the top and shows no
  result (FR-020).
- A post is published, edited or unpublished: the sitemap, read at request time, follows within
  its cache lifetime, like the listings.
- The content database is briefly unavailable: an uncached post page fails with the site's error
  response, and cached pages keep serving.
- EmDash changes the markup of a built-in block in a minor release: the fixture seed's
  `/built-in-blocks/` page and the post pages are under the visual, accessibility and CSP checks,
  so the gate shows it at upgrade.

## Requirements *(mandatory)*

### Functional Requirements

**Serving posts**

- **FR-001**: Every post page, the writing landing page, the all-posts listing, the two series
  pages, every topic page, every paginated page of these, and the RSS feed MUST read published
  posts from EmDash and keep their current addresses, titles, order, page size and content.
- **FR-002**: These pages MUST be rendered on request and served from the edge cache, with a cache
  lifetime, and publishing, editing or unpublishing a post MUST purge the pages that show it.
- **FR-003**: The home page, which lists posts in its Recent writing and its Start here reading
  paths, MUST be drawn on request and served from the edge cache with a cache lifetime, purged
  when a post is published, edited or unpublished, like the pages in FR-002. Its own content stays
  in files until slice 9. It MUST show published posts from EmDash with their current titles,
  follow a renamed post by FR-003b, and leave out any post it cannot find. The home page and the
  About page (FR-003a) are the only pages still in files that are drawn on request; every other
  page still in files stays built ahead of time until slice 9.
- **FR-003a**: The About page, whose career timeline has one step that links the four real posts,
  MUST be drawn on request and served from the edge cache with a cache lifetime, purged when a
  post is published, edited or unpublished, like the home page. Its own content and the career
  steps stay in files until slices 9 and 11. The step MUST list its post links with each post's
  current published title from EmDash, follow a renamed post by FR-003b, and leave out a post that
  is unpublished or cannot be found. A title changed in the admin shows within the cache lifetime.
- **FR-003b**: When a reading path or the About career step names a post by an address that Don
  has since changed in the admin, the list MUST follow the redirect EmDash recorded (FR-031) and
  keep the link, with the post's new address and current title, with no change to the files. A
  renamed post is not a missing post. A test MUST cover it.
- **FR-004**: A post page MUST show the same parts as today: title, date, updated date, summary,
  feature picture with alt text and caption, topic pills, series marker, reading time, body, author
  card, views note, related posts and the questions panel.
- **FR-005**: Reading time MUST be computed from the post's rich text, and MUST be within one
  minute of today's figure for each migrated post.
- **FR-006**: Related posts MUST be chosen by the same rule as today, from published posts only.
- **FR-007**: The RSS feed MUST stay at its current address and format and list published posts
  only.
- **FR-008**: Post pages MUST keep the strict content security policy (hashes, no
  `'unsafe-inline'`), the header contract, the performance budget and WCAG 2.2 AA, and stay
  readable with JavaScript off.
- **FR-009**: Body images MUST be served resized to the widths the post column needs, and the
  post's share image MUST be 1200 px wide, within the free image-transform allowance.

**Bodies**

- **FR-010**: A post body MUST be drawn by EmDash's built-in renderers, except the table, which is
  drawn by the site's existing table renderer because EmDash's breaks the content security policy.
  No other site renderer, custom block or plugin is added.
- **FR-011**: Site CSS MUST style the built-in code block (with its file name), table and captioned
  image, and the prose blocks, in both themes, meeting contrast requirements, including the caption
  colour fix found in slice 6.

**Changed addresses**

- **FR-031**: When Don changes the address of a published post in the admin, the old address MUST
  forward permanently to the post's new address, using the redirect EmDash records, and a test
  MUST cover it.

**Topics and defensive templates**

- **FR-012**: Post pages, listings and topic pages MUST read a post's topics from its Categories
  only and ignore its Tags. A category with a topic-settings entry takes that entry's name, colour,
  description and series flag; one without is a free-form topic. A post with no category, a
  repeated category or two series MUST still render (see Edge Cases).
- **FR-013**: A template MUST NOT fail on a missing or unusable value: it leaves out what it cannot
  use and draws the rest. A feature picture with no alt text MUST be drawn as decorative, so the
  page still passes the accessibility check. (This settles lost rule 6 in `docs/content-model.md`.)

**Drafts and previews**

- **FR-014**: A visitor MUST never see an unpublished post: not at its address, in a listing, the
  feed, related posts, the home page, a reading path, the About career step or the questions
  panel.
- **FR-015**: Don MUST be able to open a signed preview link for a draft and see it drawn by the
  site's post template. A preview response MUST be marked not to be indexed and MUST NOT be stored
  in the shared cache. A draft preview MUST leave out the questions panel and MUST NOT call the
  questions service.
- **FR-016**: Every branch preview MUST be marked not to be indexed, as today, and show the shared
  preview copy of content.

**Questions panel**

- **FR-017**: The questions API MUST read a post's text from the site itself, for published posts
  only, with the caller still able to supply only an address and a version, never text. A draft or
  unknown address MUST answer "not found" without calling a model.
- **FR-018**: The cache key MAY change once at the switch; every question set then regenerates at
  most once per post version, within the existing usage bucket.

**Self-assessment and the Wayfinder post**

- **FR-019**: The self-assessment MUST have its own page, a code route at
  `/interactive/wayfinder/`, drawn from the assessment definition that stays a file until slice
  11. `/interactive/` is where the site's interactive custom components are to be consolidated;
  this slice puts only the self-assessment there. It keeps its questions, scoring, chart and result
  link format, and its page meets the same CSP, accessibility and budget rules as other pages. The
  page shows a title, a short introduction written in the page's code and a link to the Wayfinder
  post, then the assessment. It is reached from the post and has no menu entry. It is listed in
  the sitemap.
- **FR-019a**: The result's per-mindset "Read <mindset>" links and the section addresses on the
  printable sheet MUST be removed, since the post's headings have no jump targets. The result MUST
  carry one "Read the Wayfinder post" link, and the printable sheet the post's address.
- **FR-020**: A result link shared before the move (the Wayfinder post's address with a
  `#result=…` fragment) MUST open the Wayfinder post and show no result, a loss the roadmap
  accepts (row 36). No post carries a script that forwards old result links. New result links MUST
  point at `/interactive/wayfinder/`.
- **FR-021**: The Wayfinder post MUST be migrated as plain prose with each of its five Practical
  Application paragraphs written in after its shift, and a plain link to the assessment's page. Its
  two figures become captioned built-in images. Nothing keeps the post's paragraphs equal to the
  assessment definition (accepted, roadmap row 5).
- **FR-022**: The sample post (`sample-everything`) MUST be retired: it is not migrated and its
  file is deleted. Its address answers as an address that does not exist, as it does on production
  today.

**Migration and switch-over**

- **FR-023**: The four real posts MUST be migrated to production as drafts by the slice 6 migration
  script, which Don runs. Code captions that name a file MUST become the code block's file name,
  `<Figure>` wrappers MUST become captioned images, and every picture MUST be uploaded to the
  media library with its alt text, caption and stored dimensions. Each post's categories MUST be
  created from its current topics, with labels Don can correct.
- **FR-024**: Don MUST be able to check each migrated draft through its signed preview link and
  publish it before the switch-over merges, and nothing public changes until the merge.
- **FR-025**: After the merge, every address in the last static sitemap built from files, and every
  line of `public/_redirects`, MUST answer as before. The comparison MUST be run against production
  after the deploy and its result recorded.
- **FR-026**: The sitemap MUST keep listing every published post address after the switch. Until
  slice 9 moves the sitemap to EmDash, the sitemap keeps its current address and `robots.txt`
  keeps naming it, and the published posts are added to it when it is requested, so search
  engines never lose them. Drafts are never listed. The assessment page at
  `/interactive/wayfinder/` is listed as well.

**Removal**

- **FR-027**: The same pull request MUST delete the post files and their images, the posts
  collection schema and post rules, the post validators, the file-based post fixtures, the tests
  that only covered them, `docs/posts.md` and its guard tests, and the components that draw a post
  body today: `CodeBlock`, `ScrollTable`, `PostImage`, `Figure`, the Shiki plugin and theme,
  `PracticalApplication`, the in-post `SelfAssessment` placement and the title-card link to the
  assessment. Components still used by pages or projects that have not moved are kept.
- **FR-028**: Content-coupled tests for posts MUST be rewritten against the fixture seed on the
  seeded test server, with fixed expectations. The assessment's tests MUST follow it to its own
  page.
- **FR-029**: Cross-file checks that named posts (a reading path or career step pointing at a post
  file) MUST be removed, since posts are no longer files; the home page handles missing and
  renamed posts by FR-003 and FR-003b, and the About page's career links by FR-003a and FR-003b.
- **FR-030**: `docs/content-model.md` MUST record that posts are filled and that lost rule 6 is
  settled by FR-013. Author guidance for writing a post in the admin is follow-up work for slice 13
  (`docs/writing.md`).

### Key Entities

- **Post**: an entry in EmDash's `posts` collection, with title, summary, date, optional updated
  date, optional feature picture, featured flag, rich-text body, its Categories (topics) and its
  draft or published state. Its slug is its address under `/writing/`.
- **Category**: a term in EmDash's built-in Categories. Its slug is the topic's address. Its
  presentation (name override, colour, description, series flag) comes from the topic settings in
  code when an entry exists.
- **Topic settings**: the list in code that gives a topic its colour, description and series
  flag. Unchanged by this slice.
- **Self-assessment definition**: the Wayfinder assessment's statements, scale and shifts, still a
  file until slice 11, now drawn on its own page.
- **Result link**: the assessment page's address (`/interactive/wayfinder/`) with a `#result=` fragment holding the statement
  set version, the date and five sums. The fragment is never sent to a server.
- **Question source**: the published text of one post version, read by the questions API.
- **Last static sitemap**: the list of addresses in the sitemap of the last production build that
  served posts from files, kept as the reference for the address comparison.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the addresses in the last static sitemap and 100% of the lines in
  `public/_redirects` answer after the switch with the same status and destination as before.
- **SC-002**: All four real posts are published from EmDash, and a side-by-side read of each
  against the file version finds no lost paragraph, heading, list, link, code block, table or
  picture, apart from the accepted losses (highlighting, copy button, heading ids).
- **SC-003**: Don can take a new post from first draft to live in the admin in under 10 minutes,
  with no pull request, and see it on a signed preview link before publishing.
- **SC-004**: A published change appears on the post page, its listings, the home page and the
  About page within the cache lifetime in every case, and within one minute when the purge
  succeeds.
- **SC-005**: Every post template, listing, series, topic page and the assessment page pass the
  accessibility checks at both viewport widths and in both themes, with zero content security
  policy violations.
- **SC-006**: Post pages served from the cache meet the performance budget on mobile (largest
  contentful paint at most 2.5 s, layout shift under 0.1, at most 10 KB of JavaScript, at most
  150 KB in total).
- **SC-007**: No draft is reachable by a visitor: zero drafts in listings, the feed, related posts,
  the home page, the About page or the questions API.
- **SC-008**: After the merge the repository contains zero post content files and zero of the
  removed body components, and the release gate passes.
- **SC-009**: The monthly running cost added by this slice is $0.

## Assumptions

- The four real posts are `starting-something-new`, `self-contained-development-for-ghost-themes`,
  `building-focus-pocus-what-i-learned-about-ai-coding-and-integration` and
  `the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change`. The sample
  post is a draft today and is not on production.
- The migration script from slice 6 is used as is, apart from fixes found while running it; Don
  runs it against the preview database first and then production, and does the hand repairs the
  slice 6 dry run listed (dropped components, inline HTML, one code caption).
- The fixture seed already holds fixture posts and a `/built-in-blocks/` page from slice 6; this
  slice extends it only where a test needs a case it lacks.
- The real-content test server on port 4321 stays until slice 11, but post tests move to the
  seeded server on port 4322.
- The cache lifetime is short (minutes, not hours), chosen in the plan, so a missed purge corrects
  itself quickly.
- Category labels created by the migration are title-cased from slugs (for example "Agentic Ai");
  Don corrects them in the admin. The site shows the topic-settings name where one exists, so a
  label only shows for a free-form topic.
- The questions panel's behaviour, rate limits and usage bucket are unchanged; only where it reads
  a post's text changes.
- The site stays on Workers Free (decision 6); Workers Paid is the fallback if Cloudflare refuses
  requests.

## Follow-up work (out of scope)

- Pages, menus, the site chrome, the sitemap's move to EmDash and the old-site redirects' move to
  Astro's configuration (slice 9), except as FR-026 decides for posts. Slice 9 replaces this
  slice's request-time post list in the sitemap, and moves the home page's and the About page's
  own content (both drawn on request from this slice, FR-003 and FR-003a) and every other page to
  EmDash.
- Consolidating the site's other interactive custom components under `/interactive/`, where this
  slice puts the self-assessment (FR-019).
- Project stories (slice 10); career steps, reading paths, Now and the assessment definition as a
  data module (slice 11).
- `docs/writing.md`, the retirement of the `/content` skill for posts, and the updates to
  `CLAUDE.md` and the pipeline skills (slice 13).
- Regenerating every visual baseline once (slice 12); this slice refreshes only the shots it moves.
- A way to restore syntax highlighting, a copy button or heading anchors, if Don wants them back
  ("custom functionality is revisited in a later update", decision 15).
- A scheduled crawl of production to check real content, which CI no longer sees (roadmap row 30).
