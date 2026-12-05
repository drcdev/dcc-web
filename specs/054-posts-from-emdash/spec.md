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
  the comparison. FR-024a makes these steps binding, with what starts and ends each one.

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
   and series pages, the home page's recent writing or the feed, **Then** the post appears there
   within 1 minute when the purge succeeds, as it normally does, and within 6 minutes in every case
   (FR-002, SC-004).
4. **Given** a published post that Don edits and republishes, or unpublishes, **When** a reader
   loads its pages afterwards, including the home page and the About page where they link it,
   **Then** they show the change (a new title, or the link gone) by the same timing as scenario 3.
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

- The posts published in the shared preview database are test copies and may drift from production's
  wording. A preview reset (`pnpm content:pull --reset`, then the pull it prints, `docs/operations.md`,
  "Copying content between environments") brings production's published posts back to the preview, so
  after one the four posts are there again with production's wording.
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
  `topics`, `rss.xml`): the code route wins, which a test holds, and the post is unreachable, so
  it is left out of every list, the feed and the sitemap rather than linked to the wrong page. Don
  avoids these slugs; `docs/content-model.md` lists them (FR-030). Nothing checks them on save,
  because EmDash cannot without a plugin.
- A purge fails, is rate-limited or misses a page after a publish: the page corrects itself within
  6 minutes (FR-002). The site raises no alarm for this. A wrong tag is prevented by a test that
  every page in FR-002 carries the `posts` tag, and Don's production check (FR-024a step 9) proves
  a real purge.
- Don views a public page while signed in to the admin: EmDash adds its editing toolbar and marks
  the response private, so it is never cached for visitors (FR-002a).
- A signed preview link has expired or been altered: the draft is not shown.
- A result link shared before the move is opened: the Wayfinder post opens at the top and shows no
  result (FR-020).
- A post is published, edited or unpublished: the sitemap, read at request time, follows by the
  same rule as the listings (FR-002).
- The content database is unavailable: cached pages keep serving until their lifetime ends, and
  after that a page that shows posts answers with the site's error page and a 5xx status, which is
  never cached (FR-024e).
- EmDash changes the markup of a built-in block in a minor release: the fixture seed's
  `/built-in-blocks/` page and the post pages are under the visual, accessibility and CSP checks,
  so the gate shows it at upgrade.

## Requirements *(mandatory)*

### Functional Requirements

**Serving posts**

- **FR-001**: Every post page, the writing landing page, the all-posts listing, the two series
  pages, every topic page, every paginated page of these, and the RSS feed MUST read published
  posts from EmDash and keep their current addresses, titles, order, page size and content.
  Pagination keeps today's markup: a labelled navigation landmark with the current page marked as
  current. A page past the last answers with the site's not-found page (FR-014).
- **FR-002**: These pages MUST be rendered on request and served from the edge cache. One caching
  rule covers every page that shows posts, so the pages cannot drift apart: the post pages, the
  listings, series and topic pages, the feed, the sitemap's post list (FR-026), the question source
  (FR-017), the home page (FR-003) and the About page (FR-003a). Each carries the same `posts` cache
  tag, and EmDash purges that tag whenever any post is published, edited, unpublished, deleted,
  restored, renamed or given different categories, so one purge refreshes all of them. The site
  writes no purge code of its own. Each page is also kept for at most **5 minutes**, after which it
  may be served stale for **1 more minute** while a fresh copy is drawn. The purge is the normal
  path; the lifetime is only the fallback, so a page a purge missed corrects itself within 6
  minutes.
- **FR-002a**: These responses MUST never be stored in the shared cache: a draft preview and any
  other response to a request carrying a preview token; a not-found or error response from the
  routes in FR-002 (so a newly published post's address is not held as not-found, and a passing
  fault is not held as an error); a page drawn for a signed-in editor, which EmDash marks private
  because it carries EmDash's editing toolbar; the admin; and `/api/*`. A cached page is keyed by
  its full address, query string included, and never varies by cookie or header, so a preview or
  editor request can neither fill nor read a visitor's copy. Cache keys, tags and purge calls hold
  addresses, post ids and fixed names only, never anything about a visitor.
- **FR-002b**: Changes that purge nothing MUST still show within a known time. A picture's alt text
  or caption changed in the media library shows within the 6-minute fallback. A change in code or
  in files (topic settings, career steps, reading paths, page files, templates) arrives with a
  deploy, and each deploy starts with an empty cache, so it shows as soon as the deploy is live.
- **FR-002c**: Drawing an uncached page MUST use a fixed number of database queries that does not
  grow with the number of posts, under the Workers Free limit of 50 a request: list pages and
  related posts read all published posts in one query and page or pick from them in code. This is
  sized for up to 200 published posts. Reading time is worked out from the body during the same
  draw, which costs little next to the query and happens only on a cache miss. CPU time over Free's
  10 ms on a cache miss is the risk Don accepted (decision 6). After a purge or a deploy the first
  requests to each page draw it; a burst of readers on a cold page may draw it more than once
  before the cache fills, which is accepted at this site's traffic.
- **FR-003**: The home page, which lists posts in its Recent writing and its Start here reading
  paths, MUST be drawn on request, cached and purged by FR-002. Its own content stays
  in files until slice 9. It MUST show published posts from EmDash with their current titles,
  follow a renamed post by FR-003b, and leave out any post it cannot find. The home page and the
  About page (FR-003a) are the only pages still in files that are drawn on request; every other
  page still in files stays built ahead of time until slice 9.
- **FR-003a**: The About page, whose career timeline has one step that links the four real posts,
  MUST be drawn on request, cached and purged by FR-002, like the home page. Its own content and the career
  steps stay in files until slices 9 and 11. The step MUST list its post links with each post's
  current published title from EmDash, follow a renamed post by FR-003b, and leave out a post that
  is unpublished or cannot be found. A title changed in the admin shows by the timing in SC-004.
- **FR-003b**: When a reading path or the About career step names a post by an address that Don
  has since changed in the admin, the list MUST follow the redirect EmDash recorded (FR-031) and
  keep the link, with the post's new address and current title, with no change to the files. A
  renamed post is not a missing post. A test MUST cover it. A list follows at most **3 redirects**
  for one named post. The redirect records are read once per page draw, in one query made only
  when a named post is missing, so following a chain costs no further queries. A loop, a chain
  longer than 3, or a chain that ends at an address with no published post leaves that link out,
  and the rest of the page draws. EmDash shortens chains when it records a rename, so one step is
  the normal case.
- **FR-004**: A post page MUST show the same parts as today: title, date, updated date, summary,
  feature picture with alt text and caption, topic pills, series marker, reading time, body, author
  card, views note, related posts and the questions panel.
- **FR-005**: Reading time MUST be computed from the post's rich text, and MUST be within one
  minute of today's figure for each migrated post. Today's figures are read from production before
  the merge and recorded in the pull request (FR-024a), so the comparison does not depend on files
  the merge deletes.
- **FR-006**: Related posts MUST be chosen by the same rule as today, from published posts only.
- **FR-007**: The RSS feed MUST stay at its current address and format and list published posts
  only.
- **FR-008**: Every page this slice draws on request (post pages, listings, series and topic pages,
  the home page, the About page, a draft preview, and the not-found and error pages they answer
  with) and the new assessment page MUST keep the strict content security policy (hashes, no
  `'unsafe-inline'`), the header contract, the performance budget (SC-006) and WCAG 2.2 AA
  (SC-005), and stay readable with JavaScript off. On a page drawn on request, Astro computes the
  policy's hashes as it draws the page, as it does for a built page. The feed and the sitemap carry
  the same header contract as the static files they replace.
- **FR-008a**: Every page MUST keep a canonical link to its own address on `www.doncoleman.ca`,
  with no query string, as today: post pages, listings and the assessment page included. The
  not-found and error pages have none, as the not-found page has none today. A draft
  preview's canonical link is the post's public address, never the signed link.
- **FR-009**: Pictures MUST be resized on request within the free image-transform allowance, at
  these sizes:
  - Body pictures: WebP at EmDash's widths (640, 750, 828, 960, 1080, 1280, 1600 and 1920 px), with
    `sizes` naming the post column (1280 px on wide screens, the screen less its margins on narrow
    ones), loaded lazily.
  - The feature picture: at the column's widths, loaded early and with high priority, since it is
    usually the largest thing on the page.
  - Card pictures on listings: 320, 400 and 640 px at quality 65, as today. The lead story and the
    series banner keep their current widths.
  - The share image: a 1200 px wide JPEG of the feature picture, keeping its proportions. A post
    with no feature picture uses the site's default share image.
  - Every picture is drawn with its stored width and height, so it does not shift the layout. A
    picture saved without them (FR-023 makes this a migration fault) is drawn without them, and
    only that picture may shift.

  The four posts hold 9 pictures (4 feature pictures and 5 in bodies). At about seven sizes each,
  that is under 100 transformations once, plus a few for each new picture, against 5,000 a month.
  Past the allowance, a size not yet made fails and that picture shows its alt text until the
  month resets, while sizes already made keep working; this is accepted, and Don watches the
  count. Losing build-time resizing means the first request for a new size waits for the
  transform, after which it is cached; pages must still meet the budget (SC-006).

**Bodies**

- **FR-010**: A post body MUST be drawn by EmDash's built-in renderers, except the table, which is
  drawn by the site's existing table renderer because EmDash's breaks the content security policy.
  No other site renderer, custom block or plugin is added. If another built-in block is found to
  fail the content security policy or the accessibility check during this slice, it is fixed in
  site CSS where CSS can fix it; otherwise that block alone gets a site renderer, under the
  constitution's one exception, and the plan records why. None is known today.
- **FR-010a**: The table renderer MUST draw each table inside a region that can be reached and
  scrolled sideways by keyboard, with header cells marked as column or row headers. EmDash's table
  block stores no caption, so the regions are named "Table 1", "Table 2" and so on, in body order.
- **FR-010b**: No `style` attribute, inline script or inline event handler may reach a public page
  from a body. A test on seeded content, covering every built-in block on `/built-in-blocks/` and
  the fixture posts, checks the drawn body for all three, beside the browser checks for zero
  content security policy violations. EmDash's renderers escape body text and link text; a
  `javascript:` link cannot run under the policy; the isolated HTML block is not used; and the
  policy loads pictures only from the site itself, so a body cannot pull in a picture from another
  site.
- **FR-011**: Site CSS MUST style the built-in code block (with its file name), table and captioned
  image, and the prose blocks, in both themes, including the caption colour fix found in slice 6:
  - Text in every styled block reaches at least 4.5:1 contrast with its background in both themes
    (3:1 for large text and for borders that carry meaning), the dark-theme caption included.
  - Long code lines wrap inside the code block, so at 320 CSS px wide the body never scrolls
    sideways, apart from a table's own region.
  - A captioned picture is a figure with its caption as the figure's caption. Alt text describes
    the picture and the caption comments on it, so the two do not repeat each other.
  - Topic pills carry the topic's name as text, so colour is never the only cue. A free-form
    topic's pill uses the site's neutral pill colours, which reach 4.5:1 in both themes.
  - Body headings start at level 2 with no skipped level; the post title is the only level-1
    heading. Don checks this in the side-by-side read (FR-024a), and the seeded pages are under the
    accessibility check.

  Losing heading ids costs no reader a working link: none of the four posts links to a heading, and
  the assessment's per-mindset links, the only links into a post's headings, are removed (FR-019a).

**Changed addresses**

- **FR-031**: When Don changes the address of a published post in the admin, the old address MUST
  forward permanently (301) to the post's new address, using the redirect EmDash records, and a test
  MUST cover it. The forward does not carry a query string. EmDash keeps these forwards from
  chaining or looping: a second rename points every older address straight at the newest one, and
  renaming a post back to an old address removes the forward from that address. When another post
  is later published at an old address, EmDash removes that address's forward, so the new post is
  served there. EmDash records forwards only for post addresses, so the feed, page-number and
  topic addresses never forward this way.
- **FR-031a**: Every line of `public/_redirects` MUST keep being served by Cloudflare's static
  layer, as today, and wins over any redirect EmDash records for the same address. The static
  layer answers those addresses before the Worker runs, and the four lines under `/writing/`
  (`/writing/topics/drift` and `/writing/topics/convergence`, with and without a tail) are held out
  of the Worker's routes for that reason, which a configuration test checks. A redirect recorded
  in EmDash for an address that `public/_redirects` or a built page answers never takes effect.
  This is defined, not prevented: the only redirects EmDash records in this slice come from
  renamed posts, whose addresses are `/writing/<slug>/`, and none of today's lines uses one. Don
  adds no redirect by hand in the admin in this slice; slice 9 moves the old-site redirects.

**Topics and defensive templates**

- **FR-012**: Post pages, listings and topic pages MUST read a post's topics from its Categories
  only and ignore its Tags. A category with a topic-settings entry takes that entry's name, colour,
  description and series flag; one without is a free-form topic. A post with no category, a
  repeated category or two series MUST still render (see Edge Cases). A category whose slug is a
  series id (`drift`, `convergence`) is that series: its topic address forwards to the series page
  through `public/_redirects`, as today.
- **FR-013**: A template MUST NOT fail on a missing or unusable value: it leaves out what it cannot
  use and draws the rest. A feature picture with no alt text MUST be drawn as decorative, so the
  page still passes the accessibility check. (This settles lost rule 6 in `docs/content-model.md`.)
  This is a safety net for a picture saved later without alt text. Every migrated picture carries
  alt text (FR-023), and an empty alt on a migrated picture is a migration fault that Don repairs
  before publishing.

**Drafts and previews**

- **FR-014**: A visitor MUST never see an unpublished post, or learn that one exists: not at its
  address, in a listing, the feed, the sitemap, related posts, the home page, a reading path, the
  About career step, the question source or the questions panel. A draft's address, an unknown
  address, a page past the last, an unknown topic, and a preview link that has expired or been
  altered all answer 404 with the same not-found page, which meets the same accessibility rules
  as any page. Renaming a draft records no forward (EmDash records one only for a published
  post). A picture uploaded for a draft is in the media library and can be fetched at its media
  address, which nothing public lists; this is accepted, since the picture goes public with the
  post.
- **FR-015**: Don MUST be able to open a signed preview link for a draft and see it drawn by the
  site's post template. EmDash makes and checks the link: it names one post and shows that post's
  latest draft, lasts 1 hour unless Don asks for longer (at most 7 days), and cannot be withdrawn
  one link at a time; changing EmDash's preview signing secret withdraws every link. A preview
  response MUST carry a `noindex` robots meta tag and `Cache-Control: private, no-store,
  no-transform`, with the header contract, whose `Referrer-Policy: strict-origin-when-cross-origin`
  keeps the token out of links followed to other sites. A draft preview MUST leave out the
  questions panel, its script and any request to the questions service, and MUST NOT carry the
  analytics beacon (Cloudflare adds it to pages on the zone, and `no-transform` stops that), so the
  token reaches no other service. Site code never logs a preview address. The draft notice the post
  template shows on a preview meets WCAG 2.2 AA like the rest of the page; EmDash's editing
  toolbar, shown only to Don when he is signed in, is admin interface and outside Principle X. The
  page that signs links for tests exists only in the fixture build, and a build test checks that
  the production build has no such route.
- **FR-016**: Every branch preview MUST be marked not to be indexed, as today, and show the shared
  preview copy of content. That copy holds content only: copying content to the preview carries no
  users or tokens, and the CMS stores nothing about visitors (Principle VII). The admin and every
  preview stay behind Cloudflare Access. This slice adds public routes only outside `/_emdash/`
  (post and listing pages, the feed, the sitemap, the home and About pages, and the image endpoint
  `/_image`, which resizes only the site's own media) and changes no Access application.

**Questions panel**

- **FR-017**: The questions API MUST read a post's text from the site itself, for published posts
  only, with the caller still able to supply only an address and a version, never text. A draft or
  unknown address MUST answer "not found" without calling a model. The API keeps today's request
  contract: it reads only the post address, the version hash and the "fresh" flag from the request
  body, each checked as today, and ignores every other field, the query string and the headers. A
  draft and an unknown address get the same status and body (how long the answer takes is not part
  of the promise). The API reads the post's text through an in-process call to the site's question
  source that carries no credentials, cookies or preview token, so it can only ever see the
  published post. The same-origin check and the site-wide usage bucket are unchanged and run before
  that read, and the question source itself calls no model.
- **FR-018**: The cache key MAY change once at the switch; every question set then regenerates at
  most once per post version, within the existing usage bucket. For the four real posts that is at
  most 4 of the bucket's 60 tokens. This is the questions service's own cache, held in its own
  database and keyed by post version; it is separate from the page cache in FR-002 and has no
  lifetime of its own.

**Self-assessment and the Wayfinder post**

- **FR-019**: The self-assessment MUST have its own page, a code route at
  `/interactive/wayfinder/`, drawn from the assessment definition that stays a file until slice
  11. `/interactive/` is where the site's interactive custom components are to be consolidated;
  this slice puts only the self-assessment there. It keeps its questions, scoring, chart and result
  link format, and its page meets the same CSP, accessibility and budget rules as other pages. The
  page shows a title, a short introduction written in the page's code and a link to the Wayfinder
  post, then the assessment. It is reached from the post and has no menu entry. It is listed in
  the sitemap and open to search engines: having no menu entry does not mean hidden. Its title is
  the page's only level-1 heading; the introduction, the post link and the assessment sit inside
  the main landmark in reading order, which is also the keyboard order; the assessment's own
  heading is level 2. Without JavaScript it works as the in-post assessment does today: a reader
  can open it and read every statement; answering, scoring, the chart and the result link need
  JavaScript, and a result link opened without JavaScript shows no result. The result's focus
  handling, its spoken status message, the copy-link confirmation and the chart's text alternative
  stay as they are today, and their tests move with it (FR-028). The result fragment stays in the
  browser: the page sends it to no server and no analytics. On this page the assessment sits in the
  first screen, so spec 037's FR-018a ("no layout shift counts before the reader's first input")
  holds by design rather than by distance: with or without a result link, nothing the browser
  counts moves before the first input; for a result link a script that runs before the block is
  drawn marks the page, the block then keeps the footer below the window with its content invisible
  until the earlier result is drawn, and only then shows the content in its final place.
- **FR-019a**: The result's per-mindset "Read <mindset>" links and the section addresses on the
  printable sheet MUST be removed, since the post's headings have no jump targets. The result MUST
  carry one "Read the Wayfinder post" link, and the printable sheet the post's address. The link's
  text names the post, so it makes sense out of context. Nothing left on the page may point at the
  removed links (no ARIA label or description that names their ids); the accessibility check
  catches a broken reference.
- **FR-020**: A result link shared before the move (the Wayfinder post's address with a
  `#result=…` fragment) MUST open the Wayfinder post and show no result, a loss the roadmap
  accepts (row 36). No post carries a script that forwards old result links, and no redirect is
  added at the post's address on purpose: the fragment never reaches a server, so a redirect could
  not tell a result link from a reader. New result links MUST point at `/interactive/wayfinder/`.
- **FR-021**: The Wayfinder post MUST be migrated as plain prose with each of its five Practical
  Application paragraphs written in after its shift, and a plain link to the assessment's page. Its
  two figures become captioned built-in images. Nothing keeps the post's paragraphs equal to the
  assessment definition (accepted, roadmap row 5). The five paragraphs are the text the post shows
  today inside its Practical Application blocks, written in by Don in the admin; his publish is the
  approval of the copy.
- **FR-022**: The sample post (`sample-everything`) MUST be retired: it is not migrated and its
  file is deleted. Its address answers as an address that does not exist, as it does on production
  today. The migration skips a post file marked `draft: true`, which is how the sample post is left
  out.

**Migration and switch-over**

- **FR-023**: The four real posts MUST be migrated to production as drafts by the slice 6 migration
  script, which Don runs. Code captions that name a file MUST become the code block's file name,
  `<Figure>` wrappers MUST become captioned images, and every picture MUST be uploaded to the
  media library with its alt text, caption and stored dimensions. Each post's categories MUST be
  created from its current topics, with labels Don can correct.
  - Pictures are uploaded at their original resolution, each with alt text and stored width and
    height. The media library reuses a picture it already holds (it matches by content), so a
    re-run adds no copy. A picture the script cannot upload (it reports SVGs and does not upload
    them) is uploaded by hand in the repair step.
  - A category that already exists is reused, not duplicated. Don may correct a label at any time
    in the admin; that changes the name shown for a free-form topic and never its slug or address.
  - **Migration source.** The migration reads the post files as they stand on `main` in git, not
    the files in this branch's working tree. The same pull request deletes `src/content/posts/**`
    (FR-027), so the branch cannot be the source, and the migration has to run before the merge.
    Don's script `scripts/operations/migrate-posts.sh` fetches `origin/main`, resolves it to one
    commit, prints that commit, extracts `src/content/posts` from it into a temporary folder
    (`git archive`) and passes that folder to the migration CLI as its content root, in the preview
    round and again in the production round, so both rounds read the same files. It takes an
    optional commit to read instead, for a later re-run. After the merge `main` no longer holds the
    files, so the script refuses with a clear message unless a commit that holds them is named; the
    last such commit is the merge's first parent. The edit freeze (FR-024b) keeps `main`'s post files
    unchanged from the production run until the comparison passes, so what the migration copied is
    what `main` still holds.
  - The script MUST be safe to run again after a partial failure: it skips every post whose
    address already exists and creates only drafts, so a second run creates no duplicate post,
    category or picture. The local dry run proves this by running twice (the second run creates
    nothing).
  - The hand repairs are the ones the script's report lists for each post (for the four real posts,
    from the slice 6 dry run in `docs/emdash-roadmap.md` "What slice 6 found": the components it
    drops, inline HTML, and the one code caption), plus the Wayfinder rewrite (FR-021). A post's
    repairs are done when its report has no open line and its side-by-side read passes.
  - Don runs the script in his own shell with his own token; no agent runs it or holds a token
    (decision 14). The script keeps tokens out of everything it prints or logs, and the report he
    shares in the pull request holds no secret.
- **FR-024**: Don MUST be able to check each migrated draft through its signed preview link and
  publish it before the switch-over merges, and nothing public changes until the merge: until the
  merge's deploy is live, every address in the reference set (FR-025) answers exactly as recorded
  there, because production's post pages are still built from files and no public address reaches
  a post in EmDash. The reference is recorded after the four posts are published, so recording it
  is the proof.
- **FR-024a**: The switch MUST follow these steps in order; each starts only when the one before
  has ended:
  1. **Tests first.** The tests against the fixture seed are written and seen to fail, because the
     data path does not exist yet (Principle I). Ends when they are committed failing.
  2. **Data path.** The new templates and routes are built. Ends when the seeded tests and the
     release gate pass on the branch.
  3. **Preview run.** Don takes backup A (FR-024c) and runs the migration, reading the post files
     from `main` (FR-023, "Migration source"), against the shared preview database. After reading
     each draft on this branch's preview, Don makes the same hand repairs he will make on
     production (or at least enough that a reviewer can read the post) and publishes the four
     posts in the preview admin. Ends when its report shows four drafts and no error, Don has read
     each draft on this branch's preview, the four posts are published in the preview admin, and the
     pull request's preview crawl passes on a re-run of the failed CI job (`verify`). The preview
     crawl gates the merge, and the project stories and the assessment page link to these posts, so
     `verify` cannot go green while the preview holds no published post. The shared preview
     database also serves every later pull request's preview once this merges, so the four posts
     stay published there.
  4. **Production run.** Don runs the migration against production, reading the same commit of
     `main` that the preview run printed. Ends when four drafts and their
     pictures and categories are there. The edit freeze (FR-024b) starts here.
  5. **Repair, read and publish.** Don makes the hand repairs (FR-023), reads each post side by side
     against production's file version (SC-002), and publishes the four posts on production.
     Before he publishes, each post's reading time on production is recorded in the pull request
     (FR-005). Ends when all four are published.
  6. **Reference and backup.** The reference set is captured from production (FR-025) and
     committed to the pull request, and Don takes backup B. If anything else deploys to production
     before the merge, the reference is captured again.
  7. **Merge.** The pull request is ready to merge when: all four posts are published on
     production; each side-by-side read and reading-time comparison is recorded in the pull request
     with any differences beyond the accepted losses; the reference set is committed; both backups
     are taken; and the `[PREVIEW-CHECK]` items are ticked. Don's approval is the gate; auto-merge
     lands it and CI deploys.
  8. **Comparison.** Once the deploy has finished, the reference set is compared against
     production (FR-025). Ends when it passes; the freeze ends then. While a deploy goes live a
     reader may briefly get either the old built page or the new drawn one; both show the same
     four posts because of the freeze, and each deploy starts with its own empty cache, so old and
     new copies never mix in one cache.
  9. **Don's production check.** Don checks a signed preview link and a publish on production
     (quickstart, step 9) and reports any failure as a comment on the pull request or a new issue.

  Only Don can run steps 3 (including publishing in the preview admin), 4, 5, the backups, the approval in step 7, and step 9 (decision 14).
  He reports each one's result, or a failure, as a comment on the pull request, and the pull
  request body records it: for each migration run, the report's summary line (drafts created,
  skipped, pictures uploaded, categories created, errors).
- **FR-024b**: Posts are frozen from the production migration run (step 4) until the comparison
  passes (step 8). Don owns the freeze. During it, no post file changes on `main` (the migration's source, FR-023)
  and no post entry changes in the admin, apart from the repairs in step 5. If a post must change inside the
  freeze (a reader reports a mistake), Don makes the same change in both places on the same day
  and that post's side-by-side read is done again.
- **FR-024c**: Don MUST take a backup (`docs/operations.md`, "Backups") twice: **A** before
  the first migration run, and **B** after the four posts are published and before he approves the
  merge. Each is a dump of the content database to his machine and a recorded Time Travel bookmark.
  The pull request records when each was taken and the bookmark, and never any content or secret.
  The post files themselves stay in Git history at the merge's parent commit.
  **Neither backup includes a copy of the media bucket (Don's decision, 2026-12-05).** The copy is a
  dashboard job done by hand, and it protects nothing in this slice: the migration only adds media,
  and every picture it uploads is in Git history at the commit the migration script prints, so
  running the script again uploads a lost picture again. A picture uploaded in the admin after the
  switch exists only in the media bucket until the copy is automated (#242).
- **FR-024d**: Going back MUST be possible as follows, and what cannot be undone is accepted:
  - **Before the merge.** Nothing public depends on EmDash. A bad migration is undone by deleting
    the drafts in the admin, or by a Time Travel restore to backup A for a wider mistake, and then
    running the migration again. Holding the pull request back changes nothing public.
  - **After the merge, before any post is created or changed in the admin.** Revert the merge with
    a normal pull request through the release gate (`docs/emdash-roadmap.md`, "Rollback"). The
    revert brings back the post files, schema, components and built pages, and the site stops
    reading posts from EmDash; the entries stay in EmDash, unread. Nothing is lost, and service is
    back in the time one pull request takes through the gate, normally under an hour.
  - **After the first post change in the admin.** The revert still works, but each post created
    or changed in the admin since the switch must be copied back into files by hand in the revert
    pull request. A post not copied back stays in EmDash and is not public. Forwards from renamed
    posts stop working with the revert.
  - **After slice 9 merges.** Reverting slice 8 alone is no longer supported; going back means a
    new migration in the other direction (roadmap).
  - **A post damaged or deleted in the admin.** Don restores it from EmDash's trash or revisions,
    which bring back its categories and picture references (the trash never deletes media files).
    A wider loss is restored from Time Travel (any minute in the last 7 days on Workers Free) or
    from the latest dump, as `docs/operations.md` describes; Don runs every restore. The four
    migrated posts' pictures come back from Git history by running the migration script again;
    `dcc-web-media-backup` holds only what its last copy held (FR-024c, #242). A restore purges nothing, so pages catch up within the
    6-minute fallback (FR-002).
  - **Accepted as not reversible:** content changed in EmDash is not mirrored to Git (decision 5);
    a restore point older than the Time Travel window cannot be used; the question sets
    regenerated at the switch stay spent (FR-018); and the accepted losses above (highlighting,
    copy button, heading ids, old result links) come back only with a revert.
- **FR-024e**: If the content database is unavailable after the merge, cached pages keep serving
  until their lifetime ends (at most 6 minutes after they were drawn). This is a side effect of the
  cache, not a promise. After that, a page that shows posts answers with the site's error page and
  a 5xx status, which is never cached (FR-002a), so it recovers as soon as the database does. That
  error page meets the same accessibility rules and content security policy as any page. Pages
  that show no posts are unaffected. If an outage lasts longer than Don will accept, going back is
  the revert above.
- **FR-025**: After the merge, every address in the last static sitemap built from files, and every
  line of `public/_redirects`, MUST answer as before. The reference for "before" is stored as files
  in `specs/054-posts-from-emdash/reference/`, captured from production in step 6 of FR-024a, while
  production still serves posts from files: the sitemap index and every child sitemap it names, as
  served, and a list of the answer for every address in the reference set. The reference set is
  every address in those sitemaps, the source address of every line of `public/_redirects`, the
  feed (`/writing/rss.xml`), the sitemap index, `robots.txt` and the sample post's address. Picture
  addresses are not in it: built picture names change at every build and are not addresses anyone
  is promised. The comparison MUST be run against production after the deploy and its result
  recorded in the pull request. It passes only when every address matches. On any mismatch the
  cause is fixed forward the same day; if a post address answers not-found and cannot be fixed
  that day, the merge is reverted (FR-024d).
- **FR-025a**: "Answers as before" means the same status code; for a redirect, the same `Location`;
  and for a page, the same kind of content (a page stays a page, the feed stays a feed). The
  address is requested exactly as listed, trailing slash or not. Cache headers, the page's markup
  and picture addresses may differ, by design. The only exceptions are the two already accepted:
  the sample post, which production answers 404 today and still does (recorded in the reference),
  and old result links, whose fragment never reaches the server, so their address is unchanged.
  There are no others.
- **FR-026**: The sitemap MUST keep listing every published post address after the switch. Until
  slice 9 moves the sitemap to EmDash, the sitemap keeps its current address and `robots.txt`
  keeps naming it, and the published posts are added to it when it is requested, so search
  engines never lose them. Drafts are never listed. The assessment page at
  `/interactive/wayfinder/` is listed as well. The sitemap index names the built pages' sitemap as
  today and one more child sitemap, drawn on request, that lists the home page, the About page,
  every listing, series and topic page with its page numbers, and every published post. Both use
  the standard sitemap format with addresses only, as today: no last-modified date, and order
  carries no meaning, so the comparison is by the set of addresses. The child drawn on request is
  cached and purged by FR-002. It lists addresses only, never a title or a count. If it cannot
  read the posts, it answers with an error status, which is not cached, rather than a short list
  that would tell search engines the posts are gone.

**Removal**

- **FR-027**: The same pull request MUST delete the post files and their images, the posts
  collection schema and post rules, the post validators, the file-based post fixtures, the tests
  that only covered them, `docs/posts.md` and its guard tests, and the components that draw a post
  body today: `CodeBlock`, `ScrollTable`, `PostImage`, `Figure`, the Shiki plugin and theme,
  `PracticalApplication`, the in-post `SelfAssessment` placement and the title-card link to the
  assessment. Components still used by pages or projects that have not moved are kept: `WideImage`,
  `FullImage`, `SideImage`, `Lead` and `CallToAction`. The post files are deleted last, once the
  code that read them is gone, and they stay readable on `main` until the switch merges, which is
  why the migration reads them from `main` (FR-023, "Migration source"). The rule for a file not
  named here: it is
  deleted when everything that uses it is deleted in this pull request, and kept when any page,
  project or remaining test still uses it. A shared helper (address, picture and asset-pruning
  helpers) loses only its post parts. The build steps that read post files lose those reads: the
  sitemap's built part, the feed, the fixture site build, the asset-pruning step and the CI
  changed-paths check. With the Shiki settings gone, code highlighting in Markdown is turned off,
  so a code fence in a page or project shows as plain code and writes no inline style; no page or
  project has one today.
- **FR-028**: Content-coupled tests for posts MUST be rewritten against the fixture seed on the
  seeded test server, with fixed expectations; the plan's test plan maps each old test to its
  replacement or names it as deleted with the code it covered, so none is dropped silently.
  - Every test that opens a post, a listing, a topic or series page or the feed runs on the seeded
    server (port 4322). The real-content server (port 4321) keeps the pages and projects still in
    files until slice 11, and no test on it opens a post address.
  - The test data gains only what a test needs and lacks, which the data model lists. The seed gains
    a draft, a renamed address with its forward, two forwards that loop, a post with both series, a
    feature picture with no alt text, a post whose address is a reserved name, and a long code line.
    Reading paths and career steps are still files in this slice, so their fixture files, not the
    seed, gain the entries that name the old address, a missing post, the loop and the draft. The
    seed already has a post with no category and free-form topics.
  - The assessment's tests MUST follow it to its own page. Tests of the removed per-mindset links
    and section addresses are deleted with them, not loosened.
  - The guards that name posts change with them: the content-derived test helpers lose their post
    exports, the real-content guard loses its post needles, and the changed-paths check drops the
    posts folder.
  - The seeded tests are written and seen to fail before the data path is built (FR-024a step 1).
  - Visual baselines are refreshed only for what this slice moves: the post page, post cards on
    listings, the series banner, the built-in blocks, the home and About pages, and the assessment
    page. Every other baseline waits for the full regeneration in slice 12.
- **FR-029**: Cross-file checks that named posts (a reading path or career step pointing at a post
  file) MUST be removed, since posts are no longer files; the home page handles missing and
  renamed posts by FR-003 and FR-003b, and the About page's career links by FR-003a and FR-003b.
  The topic settings in `src/config/topics.ts` and their own checks are unchanged. The post rule
  that a topic must have a settings entry goes with the post schema; topics are not checked on save
  (lost rule 2), and FR-012 covers what the template does instead.
- **FR-030**: `docs/content-model.md` MUST record that posts are filled, that lost rule 6 is
  settled by FR-013, that lost rules 1 to 5 now apply to live posts and how the templates cope
  (FR-012, FR-013), that career steps and reading paths name posts by plain slug, and the reserved
  post addresses (`all`, `drift`, `convergence`, `topics`, `rss.xml`). Until slice 13 writes
  `docs/writing.md`, Don writes posts in the admin with `docs/content-model.md` "Posts" and
  `docs/operations.md` "Writing and publishing a post" as his reference, and agents write no posts,
  since they hold no token. This slice corrects only the wording in `CLAUDE.md` and the `/content`
  skill that it makes false (posts are no longer files under `src/content/`); redesigning the
  pipeline skills for posts is slice 13 (#226).
- **FR-030a**: `docs/emdash-roadmap.md` MUST gain a "What slice 8 found" section recording the
  slice's results and where it went beyond the roadmap: the home and About pages drawn on request,
  the assessment's address, the extra child sitemap, the request-count finding (FR-002c,
  Assumptions) and the address comparison's result.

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
- **Last static sitemap**: the sitemap index and child sitemaps of the last production build that
  served posts from files, saved with the answer recorded for every address in the reference set,
  in `specs/054-posts-from-emdash/reference/` before the merge (FR-025), as the fixed reference for
  the address comparison.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the addresses in the stored reference set (FR-025) answer after the switch
  as before (FR-025a): the same status, and the same destination for a redirect.
- **SC-002**: All four real posts are published from EmDash, and a side-by-side read of each
  against the file version finds no lost paragraph, heading, list, link, code block, table or
  picture, apart from the accepted losses (highlighting, copy button, heading ids). The read is
  Don's: each migrated post on this branch's preview, or on production before it goes public,
  beside production's file version, element by element. The accepted differences for each post are
  written in the pull request before the read: the accepted losses above, the lines in that post's
  migration report, and for the Wayfinder post its rewrite (FR-021) and the removed assessment and
  title-card link.
- **SC-003**: Don can take a new post from first draft to live in the admin in under 10 minutes,
  with no pull request, and see it on a signed preview link before publishing.
- **SC-004**: A published change (publish, edit or unpublish) appears on the post page, its
  listings, the home page, the About page, the feed and the sitemap within 1 minute when the purge
  succeeds, which is the normal case, and within 6 minutes in every case (the 5-minute lifetime
  plus the 1-minute stale window, FR-002). Time runs from the moment the admin confirms the save to
  the first fresh request that shows the change.
- **SC-005**: Every post page, listing, series and topic page, the home page, the About page, the
  assessment page and the not-found page pass the automated accessibility checks (axe, for WCAG
  2.2 AA) at 390 px and 1280 px wide, in both themes, with zero content security policy violations.
  They run on the seeded server, whose content includes every built-in block (`/built-in-blocks/`)
  and the edge cases the seed adds.
- **SC-006**: The post page, the listings, the series and topic pages, the home page, the About
  page and the assessment page each meet the performance budget on mobile: largest contentful
  paint at most 2.5 s, layout shift under 0.1, at most 10 KB of JavaScript and at most 150 KB in
  total, counted as bytes sent over the network (compressed) and including pictures. CI measures
  each page on its own on the seeded server, as today: one run, simulated slow 4G, four-times CPU
  slowdown, 390 × 844 screen. Production is not measured in CI; a scheduled check of real content
  is follow-up work. The first view of a page after a purge or deploy, which is drawn rather than
  served from the cache, still aims at 2.5 s; Don checks it once on production in his check after
  the merge (FR-024a step 9).
- **SC-007**: No draft is reachable by a visitor: zero drafts in listings, the feed, the sitemap,
  related posts, the home page, the About page, the question source or the questions API.
- **SC-008**: After the merge the repository contains zero post content files and zero of the
  removed body components, and the release gate passes. A search outside `specs/`, `.specify/`
  and the roadmap's history finds no `src/content/posts`, `reference("posts")`,
  `getCollection("posts")`, `docs/posts.md`, `CodeBlock`, `ScrollTable`, `PostImage`, `Figure`,
  `PracticalApplication`, `AssessmentLink` or `shiki`.
- **SC-009**: The monthly running cost added by this slice is $0. That stops being true only if the
  Worker moves to Workers Paid ($5 a month, inside the $13 ceiling). Don decides that when
  Cloudflare refuses requests for CPU or queries, or when the daily request count stays near the
  Free allowance of 100,000; the pull request that moves it states the new cost (Principle VIII).

## Assumptions

- The four real posts are `starting-something-new`, `self-contained-development-for-ghost-themes`,
  `building-focus-pocus-what-i-learned-about-ai-coding-and-integration` and
  `the-systems-leadership-wayfinder-five-mindset-shifts-for-leading-complex-change`. The sample
  post is a draft today and is not on production.
- The migration script from slice 6 is used as is, apart from fixes found while running it and the
  skip of draft post files (FR-022); it reads the post files from `main` in git, not from this branch
  (FR-023, "Migration source"); Don runs it against the preview database first and then production, and does the hand repairs the
  slice 6 dry run listed (dropped components, inline HTML, one code caption).
- The fixture seed already holds fixture posts and a `/built-in-blocks/` page from slice 6; this
  slice extends it only with the cases FR-028 lists.
- The real-content test server on port 4321 stays until slice 11, but post tests move to the
  seeded server on port 4322 (FR-028).
- The cache lifetime is 5 minutes with a 1-minute stale window (FR-002), short enough that a
  missed purge corrects itself quickly and long enough that most views are served from the cache.
- With the edge cache on, every request to the site counts toward Workers Free's 100,000 requests
  a day, cached pages and static files included. A page view is about 5 to 9 requests, so roughly
  11,000 page views a day fit; Don notes the daily count after the first week. Each publish purges
  about 20 pages that show posts (the posts, listings, topic and series pages, feed, sitemap, home
  and About), and each is drawn once on its next view.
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
- Automating the copy of the media bucket into `dcc-web-media-backup` (#242). This slice's two
  backups leave the copy out (FR-024c).
- A way to restore syntax highlighting, a copy button or heading anchors, if Don wants them back
  ("custom functionality is revisited in a later update", decision 15).
- A scheduled crawl of production to check real content and its performance budget, which CI no
  longer sees (roadmap row 30).
- Reading posts in pages rather than all at once, if the site ever nears 200 published posts
  (FR-002c).
- Reserving `500` as a page-address segment (`PAGE_RESERVED_SEGMENTS`, the pattern in `seed/seed.json`), now that
  `src/pages/500.astro` is a route. Changing the pattern changes the content model the production database
  already holds, so it waits for slice 9 (page addresses in the CMS); `seed.test.ts` leaves `500` out of the
  list it compares until then.
- Image resizing on the seeded server (4322): the image endpoint only resizes hosts `image.remotePatterns`
  allows (the production and preview hosts), so the resized addresses on the seeded pages point at
  `localhost` and are refused there; the pictures draw from their stored size. Authorising the fixture host in
  the fixture build, if a test ever needs the resized files.
- A committed end-to-end test of the questions API reading a seeded post's question source. The seeded server
  (4322) is built without the site's Worker entry, so it has no `/api/*` and no `ASSETS` stand-in, and the
  real-content server (4321) holds no posts. Phase 10 proved the path by hand on 4321 with the fixture
  content database loaded into it (correct hash reached generation, a changed hash answered `stale`, an unknown
  address `not_found`); the worker tests (`worker/test/questions-source.test.ts`) hold it in CI through the
  real Worker entry. A running-server test needs the seeded content behind the site's own Worker entry.
- The fixture-seed generator (`scripts/migrate-content/fixture-seed.ts`) was deleted in Phase 13;
  `seed/fixtures.json` is maintained by hand, and `docs/testing.md` ("Changing the seed") and
  `docs/emdash-roadmap.md` now say so.
- Moving the 4321 empty-state a11y targets (the empty writing listing and series pages) to the seeded server: they
  stay on 4321 while its database holds no posts, and need a move when it gets some.
- Phase 12 build-test map for Phase 13: `post-validation`, `question-source`, `blog-listing` and `drafts` build
  tests are left in place for T090. Their surviving behaviours are the seeded rows (a post's page and metadata,
  R1; listings, R2 to R5; feed, R6; sitemap, R10; draft notice, posts-preview-seeded V1 and V2; the question
  source, the questions-API test of Phase 10).
