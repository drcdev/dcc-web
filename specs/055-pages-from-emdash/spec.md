# Feature Specification: Serve pages, menus and site chrome from EmDash

**Feature Branch**: `055-pages-from-emdash`

**Created**: 2026-12-05

**Status**: Draft

**Input**: GitHub issue #222, "Serve pages, menus and site chrome from EmDash" (slice 9 of
`docs/emdash-roadmap.md`; the pull request closes #222). Pages are edited in the EmDash admin and
the site serves them from EmDash. Each page chooses a template (default, home, About or contact),
and the templates place the single-use sections that page bodies place today. The header and
footer menus are EmDash menus. The sitemap, `robots.txt`, the 404 page and the old-site redirects
keep working, and a preview is still never indexable. A page body is standard prose and EmDash's
built-in blocks (decision 15), so three changes to content come with it: About's body is held in
two parts, one each side of the career timeline; its three Recognition entries become ordinary
images and text, which loses the small picture beside each one; and the hidden Work with me page
is rewritten without the two components the plan drops. The page files, their validators,
fixtures, tests and author docs are deleted in the same pull request as the switch. Order: after
#221 (merged). The issue allowed either order with #223; Don chose to run this slice after it
(Clarifications, Q1), and #223 merged on 2026-12-06 (PR #247).

**Reconciled** on 2026-12-06 against slice 10 as merged (PR #247, merge `88a90477`, and docs PR
#248), brought into this branch by merge `07b78c60`.

## Clarifications

### Session 2026-12-05

- Q: How should the pages still built ahead of time get the menus from EmDash? → A: Do slice 10
  first. This feature pauses after its spec; slice 10 (#223) lands first and draws the project
  pages on request; this slice then moves only the assessment page and the not-found page to
  on-request drawing. No menu copy in code, no rewriting of built pages, no constitution exception.
- Q: If the home page's main text box has text, should the site show it? → A: Show it if filled:
  below the introduction card and above Now; when empty, the page looks exactly as today.
- Q: What happens to the old sitemap addresses and Google Search Console? → A: Forward and
  resubmit: the three old addresses forward permanently to `/sitemap.xml`, and after the merge Don
  submits `/sitemap.xml` in Search Console once, a step listed in the pull request and in
  `docs/setup.md`. He is not asked to record that he did it.

### Session 2026-12-06

- Q: After the switch is live, should Don do one short check on the live site that a page change
  and a menu change show within about a minute? → A: One combined check, after the merge: Don
  publishes a scratch page, adds it to the footer menu, watches both appear on the live site, then
  unpublishes it and removes the link; an agent watches the public pages and posts the result on
  the pull request, so Don records nothing. It does not hold back the merge and is not one of the
  pre-approval preview checks (FR-020 step 9, FR-022).
- Q: The contact page is now a seeded page on the seeded test server (port 4322), which has no
  `/api/*`, so where should the 9 contact-form tests that submit to the API run? → A: "Add the API
  to server B": the seeded test server is built with the same Worker entry as production (API
  included) plus a local email binding and the Turnstile test secret, and the submit tests keep
  sending to the real contact API in a real browser, as before. A test-setup change only; nothing
  the visitor sees changes (FR-024).

## Context and fixed decisions

This slice applies decisions already made in `docs/emdash-roadmap.md` ("Decisions", "Answers and
review findings", "Decision 15", "Slice 0 results", "Slices 8 to 11", "Slice 8 status") and in
constitution 5.0.0. They are constraints here, not open questions:

- **Decision 2 and Principle V**: a public page that shows content from the CMS is rendered on
  request and served from the edge cache, with a purge on publish and a cache lifetime as the
  fallback. Pages and menus are CMS content once this slice lands.
- **Decision 3 as replaced by decision 15, and Principle VI**: a page body is rich text made of
  EmDash's built-in blocks, drawn by EmDash's renderers (the table through the site's existing
  table renderer, as slice 8 settled). A template may place a component beside a body, never
  inside one. The home template places Now, Start here and Recent writing; the About template
  places the career timeline between its two body parts; the contact template places the contact
  form. Those widgets keep reading what they read today (career steps, reading paths and Now stay
  in files until slice 11; posts come from EmDash since slice 8).
- **Decision 4, decision 14 and Principle III**: only Don publishes, and no agent holds a token
  for a live content database or the Cloudflare account. Don runs every script that writes to a
  live database, one guarded script per round, and publishes each page himself.
- **Decision 9**: previews use the shared preview copy of content, never production's.
- **Principle VIII**: a change to the content model is applied to the shared preview content
  database first, then production, by Don running a committed script, and the committed baseline
  matches.
- **Transition rules**: this pull request removes the pages collection's files, schema and
  validators, and the two landing files (one home for each collection). Project stories
  moved to EmDash in slice 10 (PR #247, merged 2026-12-06). Career steps, reading
  paths, Now and the self-assessment definition stay in files until slice 11. The backup restore
  Principle VI requires was done in slice 7.
- **Inherited from slice 10** (`specs/056-projects-from-emdash/spec.md`, roadmap "What slice 10
  found"): the Projects page and every project story are drawn on request from EmDash and cached
  with the `projects` tag; the home page carries both the `posts` and `projects` tags. Like the home
  and About pages, they still take the header and footer menus and the page shell from the page
  files, so they pick up the EmDash menus through the same change as every other page drawn on
  request, with no route of their own to rework. Apart from the page files themselves (served by
  the built catch-all route, which this slice replaces), the only pages that show the menus and are
  still built ahead of time are the assessment page (`/interactive/wayfinder/`) and the not-found
  page; the error page (`/500/`) is already drawn on request. Slice 10 deleted nothing this slice
  was to delete.
- **Lessons from slice 10's rounds**: EmDash's field API replaces a field's stored rule with
  whatever an update sends, so a model step reads the field, sends the whole intended rule, and
  reads it back before going on (`scripts/operations/project-model.ts`); the seed only fills a fresh
  database, so a model change reaches the two live databases through the model step in each of
  Don's rounds, while `seed/seed.json` and `seed/fixtures.json` carry it for new databases and the
  fixture server; and a green preview crawl does not show that new content was visited, so its page
  count is compared before and after the entries are published.
- **Inherited from slice 8** (`specs/054-posts-from-emdash/spec.md`): the home and About pages are
  already drawn on request and carry the `posts` cache tag. The sitemap is still as slice 8 left
  it: `/sitemap-index.xml` names one built child, `/sitemap-0.xml` (the page files and the
  assessment page, 6 addresses on 2026-12-06), and one child drawn on request,
  `/sitemap-writing.xml`, which since slice 10 also lists the Projects page and every published
  story (21 addresses on 2026-12-06) and is purged on a publish of either collection; `robots.txt`
  is built and names `/sitemap-index.xml`. The migration reads files from `origin/main` in git: the
  shared round library `scripts/operations/lib/migrate-round.sh`, used by `migrate-posts.sh` and
  `migrate-projects.sh`, is the pattern. The preview crawl that gates the merge needs every linked
  entry published on the shared preview database first.
- **Pictures may be migrated.** The migration tool now records each picture's width and height
  (PR #246, issue #244), which slice 8 required before slices 9 to 11 moved pictures.
- **Standing guidance from Don**: Don's part in every step is to do it, not to record it. No step
  asks him to write down backup times, summary lines or per-page notes; where a record is needed, a
  script writes it. The list of checks he makes on the preview before approving is kept to the few
  that can actually fail. His job title appears only on the About page.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A visitor reads every page at its usual address (Priority: P1)

A visitor opens the home page, About, Contact, the privacy policy, the terms of use, the
technology page or the Tempo privacy policy, from a search result, an old link or the site's own
menus. Each opens at the same address as before and shows the same heading, text, pictures and
sections. The home page still shows its introduction card, Now, Start here and Recent writing.
About still shows its opening text, the career timeline, the Recognition section and the closing
text. Contact still shows its note, the form and the privacy sentence beside it.

**Why this priority**: these are the site's front door and its legal pages. If any address breaks
or a page loses a section, the move has cost visitors something.

**Independent Test**: on a site serving seeded pages, open every page address and compare what
each shows with the same page served from files today; submit the contact form on a preview.

**Acceptance Scenarios**:

1. **Given** a published page with the default template, **When** a visitor opens its address,
   **Then** it shows the page title, description, feature picture (if set) and body, as today.
2. **Given** the published home page, **When** a visitor opens `/`, **Then** it shows the
   introduction card built from the page's introduction fields (photo, name, tagline, short bio
   and up to two buttons), then the home page's own text if it has any, then Now, Start here and
   Recent writing. With no text of its own, the page looks exactly as today.
3. **Given** the published About page, **When** a visitor opens `/about/`, **Then** it shows the
   first body part, the career timeline, then the second body part, which begins with the
   Recognition heading and its three entries, each a picture followed by its text, and ends with
   "About the writing".
4. **Given** the published contact page, **When** a visitor opens `/contact/`, **Then** it shows
   the note, the form and the privacy sentence with its link, laid out as today, and a submitted
   message is sent as today.
5. **Given** the nested Tempo privacy page, **When** a visitor opens `/privacy/tempo/`, **Then** it
   answers with that page, and the old app-store address `/projects/tempo/privacy` still forwards
   to it.
6. **Given** any page, **When** it is read with JavaScript off, in either theme, at 390 px or
   1280 px wide, **Then** it is readable, passes the accessibility checks and has no
   content-security-policy violation.

---

### User Story 2 - A visitor finds their way with the header and footer menus (Priority: P1)

The header and footer show the same links, in the same order and with the same labels, on every
page of the site. The link for the section the visitor is in stays marked as current.

**Why this priority**: the menus are on every page. A missing or wrong link breaks navigation
site-wide.

**Independent Test**: on the seeded site, open a page of each kind (a page, a post, a listing, a
project, the assessment page, the not-found page) and compare the header and footer links with the
seeded menus; change a menu in the seed and see every page follow.

**Acceptance Scenarios**:

1. **Given** the header menu (Home, Writing, Projects, About, Contact today) and the footer menu
   (Privacy policy, Terms of use, Technology today), **When** a visitor opens any page, **Then**
   the header and footer show exactly those links in that order with those labels.
2. **Given** a visitor on a page inside a section, **When** the header is drawn, **Then** the
   section's link is marked as the current page or section, as today.
3. **Given** a menu link to a page that is not published, **When** any page is drawn, **Then** that
   link is left out and the rest of the menu is drawn.
4. **Given** Don changes, adds, reorders or removes a menu link in the admin, **When** a visitor
   loads any page afterwards, **Then** the menu shows the change within the time set by FR-004.

---

### User Story 3 - Don edits, previews and publishes a page in the admin (Priority: P1)

Don edits a page's text, pictures or introduction fields in the admin, chooses its template,
checks the draft on the real site through a signed preview link, and publishes. He can create a new
page at an address of his choosing, including a nested one such as `/privacy/<app>/`, and add it
to a menu. Publishing Work with me later becomes a click in the admin.

**Why this priority**: editing without a pull request is the reason for the move. Pages change
more often than any other content on the site.

**Independent Test**: on a preview with the shared preview content, create a draft page, open its
signed preview link, publish it, add it to the footer menu, and check it shows; then unpublish it
and check its address answers not-found and its menu link is gone.

**Acceptance Scenarios**:

1. **Given** a saved draft page, **When** Don opens its signed preview link, **Then** the page is
   drawn by its chosen template with the draft's content and a draft notice, the response tells
   search engines not to index it, and it is not kept in the shared cache.
2. **Given** a draft page, **When** anyone requests its address without a valid preview link,
   **Then** the site answers with the not-found page, and the page appears in no menu and not in
   the sitemap.
3. **Given** a published page that Don edits and republishes, or unpublishes, **When** a visitor
   loads it afterwards, **Then** it shows the change within 1 minute when the purge succeeds and
   within 6 minutes in every case.
4. **Given** a page whose template Don changes, **When** it is next drawn, **Then** the new
   template draws it, using the fields that template reads and ignoring the rest.

---

### User Story 4 - Search engines see the live site, never a preview (Priority: P2)

Search engines find every public address through `robots.txt` and the sitemap at `/sitemap.xml`,
and find no draft. Every response from a preview tells them not to index it. Old addresses from
the earlier sites keep forwarding.

**Why this priority**: it protects the site's place in search results and keeps preview copies
out of them. It changes addresses search engines already know, so it must be exact.

**Independent Test**: fetch `robots.txt`, `/sitemap.xml` and every old redirect source on the
seeded site; fetch a page with the environment set to preview and to production and compare the
indexing signals.

**Acceptance Scenarios**:

1. **Given** production, **When** a crawler fetches `/robots.txt`, **Then** it allows all crawling
   and names `https://www.doncoleman.ca/sitemap.xml`.
2. **Given** production, **When** a crawler fetches `/sitemap.xml`, **Then** it lists every public
   address the last sitemap production served before the switch listed (FR-021), plus any page published since, and
   no draft, no not-found or error page and no redirect source.
3. **Given** an old sitemap address (`/sitemap-index.xml`, `/sitemap-0.xml`,
   `/sitemap-writing.xml`), **When** it is requested, **Then** it forwards permanently to
   `/sitemap.xml`.
4. **Given** every source address in today's `public/_redirects`, **When** it is requested, **Then**
   it answers with the same status and destination as today, with and without the trailing slash
   where today's file lists both, and an old address with no mapping still answers not-found.
5. **Given** a preview, **When** any page on it is requested, **Then** the response tells search
   engines not to index it. **Given** production, **Then** published pages carry no such signal,
   and the not-found page, the error page and draft previews still do.

---

### User Story 5 - A visitor who follows a broken link gets the site's not-found page (Priority: P2)

A visitor who opens an address that does not exist, or a page that is a draft, sees the site's
not-found page, with the header, the footer and a link home, and the response has a not-found
status.

**Why this priority**: pages now live in a database, so an address that does not exist is decided
at request time; the visitor must still get the same page and status as today.

**Independent Test**: on the seeded site, request an unknown address, a draft page's address and
an address below a page (`/about/nothing/`), and check the status and the page.

**Acceptance Scenarios**:

1. **Given** an address with no route, no published page and no redirect, **When** it is
   requested, **Then** the answer is the site's not-found page with a 404 status, showing the
   current menus, and it is not cached.
2. **Given** the content database is unavailable, **When** a page that is not in the cache is
   requested, **Then** the site answers with its error page and a 5xx status, which is not cached.

---

### User Story 6 - The codebase loses the file-based page machinery (Priority: P3)

After the switch, the repository holds no page files, no landing files, no page schema or
validators, no page fixtures as files, no `docs/pages.md`, no `public/_redirects`, and none of the
body components that only page bodies used.

**Why this priority**: a smaller codebase is the other half of the move's purpose, and the
constitution requires one home for each collection.

**Independent Test**: search the repository after the merge for the removed files and components;
run the full release gate.

**Acceptance Scenarios**:

1. **Given** the merged switch, **When** the repository is searched, **Then** none of the files or
   names listed in FR-026 remains outside `specs/`, `.specify/` and the roadmap's history.
2. **Given** the release gate, **When** it runs, **Then** every check passes, with page and menu
   behaviour tested against the fixture seed.

---

### Edge Cases

- **Home page not published or deleted**: `/` answers with the not-found page; the rest of the
  site works. Nothing stops this on save (lost rule 8, Editor).
- **Two pages chose the same template**: each is drawn by it. Two pages with the contact template
  both show a working form; two with the home template both show the home widgets. Nothing stops
  this, and nothing breaks.
- **A template's own fields are empty**: the home template draws the introduction card with
  whatever is filled in and leaves out the rest, and leaves out a button whose label or address is
  missing (lost rule 7), and draws nothing between the card and Now when the body is empty; the
  About template draws nothing after the timeline when the second part
  is empty; the contact template leaves out an empty note.
- **A picture with no alt text** (feature, introduction or body picture; a share picture is not
  drawn on the page): it is drawn as decorative (`alt=""`, no accessible name, FR-007a), as slice
  8 settled for posts, so the page passes the accessibility check (lost rule 9). A picture missing from the media library is left out and the page draws.
- **A page address that a code route or an old redirect owns**: the code route or the redirect
  wins and the page is unreachable, so it is left out of the sitemap. The `path` rule refuses the
  code-route prefixes on save (FR-015); Don avoids redirect sources, which `docs/content-model.md`
  lists.
- **The no-slash form of a page address** (`/contact`): it answers as it does today.
- **A query string on a page address**: the page is served and cached under its full address, as
  slice 8 set for posts; the canonical link has no query string (FR-005). The no-slash and
  query-string forms are held by seeded requests (contract G5), not by the address reference.
- **A menu link that names an address outside the site, or an address with no page**: an outside
  link is shown as written; a link to a page entry that is not published is left out (story 2,
  scenario 3).
- **An empty menu**: the header or footer is drawn without links and the page still passes the
  accessibility checks.
- **Don is signed in to the admin while viewing a page**: EmDash marks the response private, so it
  is never cached for visitors, as in slice 8.
- **A purge fails or is rate-limited after a publish or a menu change**: the page corrects itself
  within the 6-minute fallback. Until then a cached page may still show a menu link to a page Don
  has just unpublished; following it answers the not-found page with a 404, which is accepted for
  those 6 minutes. EmDash logs the failed purge; the site does nothing further.
- **A page body starts with a level-1 heading**: drawn as written; the page title stays the first
  level-1 heading (lost rule 32, Editor, as slice 8 settled for posts).

## Requirements *(mandatory)*

### Functional Requirements

**Serving pages**

- **FR-001**: Every page that is a file today MUST be served from a published entry in EmDash's
  `pages` collection at the address held in its `path` field, and keep its current address,
  title, description, pictures and content: the home page (`/`), About, Contact, Privacy policy,
  Terms of use, Technology and the Tempo privacy page (`/privacy/tempo/`). Work with me is
  migrated as a draft and stays unpublished (FR-012).
- **FR-002**: Each page MUST be drawn by the template its `template` field names:
  - **default**: title, description, feature picture and body.
  - **home**: the introduction card from the `intro_` fields, then the body when it has content,
    then Now, Start here and Recent writing, placed by the template. An empty body draws nothing,
    so the page looks exactly as today; the migration writes the home body empty, because today it
    holds only those three widgets.
  - **about**: the first body part, the career timeline, then the second body part
    (`content_after`), with the feature picture as today.
  - **contact**: the note from `contact_note`, the contact form, and the privacy sentence with its
    link, which the template owns in code because of how Turnstile handles focus (roadmap row 18).
    The note is plain text: it is split on blank lines and each part is drawn as one `<p>` element,
    escaped, so any markup Don types in it shows as written text and is never interpreted. The
    privacy sentence links to the fixed address `/privacy-policy/`; `docs/content-model.md` lists
    that address among those Don keeps, and the preview crawl and the seeded link check fail on a
    broken internal link. The form is the existing `ContactForm` component, unchanged: the same
    fields, labels, error messages and status announcements, the same contact API, Turnstile
    check, hidden trap field, same-origin check and data handling (specs 033 and 052, Principle
    VII). Each page with the contact template draws one form; the API does not know or care which
    page sent a message, so two such pages share its limits and need no ids of their own.
  A template reads only its own fields and ignores the rest.
- **FR-003**: Pages MUST be rendered on request and served from the edge cache, under the same
  caching rule slice 8 set for posts: a cache tag for pages, purged whenever a page is published,
  edited, unpublished, deleted, restored or has its address or template changed; a lifetime of at
  most 5 minutes plus 1 minute stale. EmDash purges the `pages` tag and the entry's id on each of
  those events, since an address or template change is an edit (research R1). Every cached page
  that shows the header and footer (page entries, posts, listings, project pages and the
  assessment page) carries the `pages` tag and the two menu tags (FR-004). The home page keeps the `posts` and `projects` tags and About the `posts` tag
  as well, since they list posts and projects, so a post or project change refreshes them. The
  site writes no purge code of its own beyond what EmDash offers.
- **FR-004**: A menu change MUST show on every page within 1 minute when the purge works and within
  6 minutes in every case. Every page that shows the header and footer reads the menus with
  EmDash's `getMenuWithCacheHint`, so it carries the tags `emdash:menu:header` and
  `emdash:menu:footer`; EmDash clears the tag `emdash:menu:<name>` on every menu write (a menu or
  item created, edited, deleted or reordered; research R1). Because every such page also carries
  the `pages` tag, a page publish or unpublish that adds or removes a menu link refreshes every
  page's menus too. A purge that fails is logged by EmDash and the page corrects itself when its
  lifetime ends.
- **FR-005**: The responses slice 8 kept out of the shared cache stay out of it for pages: draft
  previews, any request carrying a preview token, not-found and error responses, pages drawn for a
  signed-in editor, the admin and `/api/*`. A response for a signed-in editor is recognised by the
  `Cache-Control: private` (or `no-store`) header EmDash sets on it; the route cache stores no
  response that carries either, and the edge is told `no-store`. A cached page is keyed by its full
  address, query string included, and never varies by cookie or header, as slice 8 set (its
  FR-002a): a query string a visitor or a bot chooses makes a separate copy of the same page, never
  a different page, and the canonical link is built from the page's `path`, never from the request,
  so it cannot be changed by a query string. Cache keys and tags hold addresses, entry ids and fixed
  names only, never anything about a visitor.
- **FR-005a**: Draft previews of pages MUST follow slice 8's preview rules (`specs/054-posts-from-emdash/spec.md`
  FR-014, FR-015): EmDash signs and checks the link; it names one page entry, lasts 1 hour unless
  Don asks for longer (at most 7 days), and cannot be withdrawn one link at a time (changing
  EmDash's preview signing secret withdraws every link). An expired or altered link, or a valid
  link for another entry, answers the shared not-found page with a 404. A preview response carries
  the `noindex` robots meta tag, `X-Robots-Tag: noindex`, `Cache-Control: private, no-store,
  no-transform` and no cache tag, with the header contract, whose `Referrer-Policy:
  strict-origin-when-cross-origin` keeps the token out of links followed to other sites;
  `no-transform` keeps Cloudflare's analytics beacon off it. Its canonical link is the page's
  public address, never the signed link. Site code never logs a preview address, and a preview is
  never stored, so the token is in no cache key.
- **FR-006**: Drawing an uncached page MUST use a fixed number of database queries, whatever the
  number of pages and menu links: at most 15 for each template, the not-found page and the sitemap,
  under the Workers Free hard limit of 50 a request. The count is measured once on the seeded
  server with EmDash's query log (`EMDASH_QUERY_LOG=1`, one uncached cookie-less request each to
  the nested default-template page, `/`, `/about/`, an unknown address and `/sitemap.xml`), and the
  figures are recorded in the pull request and the roadmap's "What slice 9 found".
- **FR-006a**: The not-found answer MUST stay bounded now that every address with no static file
  runs the Worker (`not_found_handling` is removed, research R6), so a broken link or a bot probing
  addresses costs Worker CPU on Workers Free (10 ms of CPU a request, 100,000 requests a day):
  - It is never stored in the shared cache (FR-005, story 5). A cached not-found would hold the
    address of a page Don publishes later as missing, and probes use many different addresses, so a
    cache would not absorb them.
  - An address the `path` rule could never hold (one with an upper-case letter, a dot, an
    underscore or an empty segment, such as `/wp-login.php` or `/.env`) is answered without the
    page lookup query.
  - A not-found render reads only the two menus and the published-page list they are mapped
    against: no post, project or other read. Its query count is measured with the others (FR-006)
    and is no higher than a default page's.
  - The request count does not change, because every request to the site already counts toward
    the daily allowance since slice 8. The CPU of an uncached render (17 to 34 ms on first hits in
    the spike) is over Free's 10 ms; decision 6 and Principle VIII accept that risk. If Cloudflare
    refuses such requests, the visitor gets Cloudflare's error answer in place of the not-found
    page, and the Worker moves to Workers Paid under Principle VIII, in a pull request that states
    the cost. No rate limit or firewall rule is added in this slice, because that is an account
    change; Cloudflare's own edge protections stand in front.
  - The Worker answers only the routes the site defines: the fixture-only routes are absent from
    the production build (a build test), and nothing under `/_emdash/` changes.
  - Every route EmDash, the adapter or Astro adds outside `/_emdash/` is classified in one list
    (`src/config/injected-routes.ts`; research R6, route table) as served or not-found. A route no
    spec makes public (EmDash's two OAuth discovery documents and Astro's server-island route) MUST
    answer the site's not-found page with the status and headers of any unknown address, as 053
    FR-015 requires for EmDash's `/.well-known/` addresses. A build test compares the list with the
    built route manifest, so a route a new EmDash or Astro version adds fails the gate until it is
    classified.
- **FR-007**: Every page drawn on request MUST keep the strict content security policy (hashes, no
  `'unsafe-inline'`), the header contract, the performance budget (SC-005) and WCAG 2.2 AA
  (SC-004, FR-007a), stay readable with JavaScript off, and keep a canonical link to its own address on
  `www.doncoleman.ca` with no query string. A draft preview's canonical link is the page's public
  address. The not-found and error pages have none. The header contract is the `/*` block of
  `public/_headers`, applied to every on-request response outside `/_emdash/` by the header
  middleware and held equal to the static one by a test: `Content-Security-Policy: frame-ancestors
  'none'; object-src 'none'; base-uri 'self'` (the page's hash-based policy is added per page),
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`,
  `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin` and
  `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
- **FR-007a**: Accessibility of pages, menus and the not-found page. Each item holds for every
  template, the not-found page, the error page and a draft preview:
  - The document language is `en`. The `<title>` is built from the page's own title, which is
    required on save; titles are not required to be unique (WCAG 2.4.2 asks for a descriptive
    title).
  - Exactly one `h1`, the page title, first in `<main>`. The skip link is the first focusable
    element and moves focus to `<main>`. The landmarks are the header (`banner`) holding the
    `nav` labelled "Main", `main`, and the footer (`contentinfo`) holding the footer links; there is
    one `nav` landmark, as today.
  - Body headings are drawn as written. A body that starts with a level-1 heading or skips a level
    is not refused (lost rule 32, Editor); `docs/content-model.md` asks Don to start body headings
    at level 2 and not to skip levels.
  - The current page's menu link carries `aria-current="page"`, and a section's link carries
    `aria-current="true"` on every address inside the section, with the same visible current style
    as today (`src/lib/nav.ts`); its contrast is under the checks below.
  - Every menu link opens in the same tab and is drawn with the same markup, in-site or outside;
    EmDash's per-item `target`, title and class settings are ignored, so no link needs an
    "opens in a new tab" announcement. EmDash refuses an empty label on save; labels are Don's text,
    shown as written.
  - An empty header menu draws no list: the `nav` landmark still holds the site name linked home.
    An empty footer menu draws no list; the footer keeps its name link and social links.
  - Focus moves through the skip link, the site name, the menu button (narrow widths with
    JavaScript), the menu links in their order, the body and the footer, at 390 px and 1280 px.
    Without JavaScript the menu button is hidden and every menu link shows.
  - A picture with no alt text (feature picture, introduction photo or a body picture) is drawn
    with `alt=""` and has no accessible name. Every migrated picture keeps the alt text its file
    gave it (FR-013).
  - Link text is the text written in the body. The migrated Recognition links and the
    "Get in touch" link keep their visible text, which names where each goes.
  - The not-found page has the title "Page not found", its `h1`, the landmarks above, the current
    menus and a link home. When the menus cannot be read, the error page answers (GM5), and the
    error page then draws its header and footer with no menu links, keeping the site name linked
    home, so it still offers a way back.
  - Contrast reaches 4.5:1 for text (3:1 for large text and for borders that carry meaning) in
    both themes, measured by the automated check (SC-004). Target size and reflow follow WCAG 2.2
    AA: the automated check includes the WCAG 2.2 target-size rule, and the shell's existing check
    at 320 px wide shows no sideways scrolling, which also covers text enlarged to 200%.
  - With JavaScript off every template's text, pictures and links are readable and every menu link
    works; the contact form behaves without JavaScript as spec 033 and 052 set (unchanged).
- **FR-007b**: A page body (`content` and `content_after`) holds only the built-in block types the
  site's body renderer (`src/lib/cms/EntryBody.astro`) supports and the fixture seed's
  `/built-in-blocks/` page carries: paragraphs, headings, block quotes, bulleted and numbered
  lists, links and inline marks, captioned images (EmDash's renderer), code blocks with a file name
  (EmDash's renderer) and tables (the site's existing table renderer). The isolated HTML block and
  embeds are not used, as slice 8 settled for posts; `docs/content-model.md` says so. Slice 8's
  FR-010b applies to page bodies: no `style` attribute, inline script or inline event handler
  reaches a public page from a body, checked by a seeded test over every one of these block types,
  beside the browser checks for zero content-security-policy violations and the accessibility
  checks (SC-004).
- **FR-008**: Pictures on pages MUST be resized on request within the free transform allowance, as
  slice 8 set for posts: body pictures at EmDash's widths with `sizes` naming the page column and
  loaded lazily; the feature picture and the home introduction photo at the widths they are drawn
  at today, loaded early; the share image as a 1200 px wide JPEG; every picture drawn with its
  stored width and height.

**Menus**

- **FR-009**: The header and footer MUST be drawn from EmDash's `header` and `footer` menus on every
  page that shows them, in the menus' own order, with each link's own label. They replace the `nav`
  settings in page files and the two landing files (`writing.mdx`, `projects.mdx`). The Writing and
  Projects links are ordinary menu links to `/writing/` and `/projects/`; those code routes keep
  their own headings.
- **FR-010**: A menu link to a page entry that is not published MUST be left out. A link to any
  other address is drawn as written. Current-page and current-section marking works as today.
- **FR-011**: Every page that shows the header and footer MUST show the current menus read from
  EmDash on request; no page reads menus from a copy in code or from a build. Slice 10 (#223) has
  merged, so the project listing and stories are already drawn on request; the pages themselves
  move to on-request drawing under FR-003; the assessment page at `/interactive/wayfinder/` and the
  not-found page, the last other pages built ahead of time that show the menus, are drawn on
  request from this slice on (Principle V). No built page is rewritten as it is served.

**Content changes that come with the move**

- **FR-012**: Three pages change shape, by decision 15, and the migration MUST write them in their
  new shape so Don's hand repair is a read, not a rewrite:
  - **About**: its body is split at the career timeline into `content` and `content_after`. Its
    three Recognition entries become, each, an ordinary picture followed by its text and link. The
    picture keeps its alt text and its link keeps its text, so nothing it said is lost; what is lost
    is its small size and its place beside the text.
  - **Work with me**: its `Lead` paragraph becomes the first ordinary paragraph, and its
    `CallToAction` becomes an ordinary paragraph followed by an ordinary "Get in touch" link to
    `/contact/`. It is migrated as a draft and stays a draft; publishing it later is a click
    (issue #122). It is not in either menu until Don adds it.
  - **Contact**: the note becomes the `contact_note` field; the privacy sentence moves into the
    contact template (FR-002).
  - **Home**: the body is written empty (FR-002).
  These changes to three pages, the empty home body, and the menus moving out of the files are
  the only accepted differences; anything
  else a page loses or gains is a migration fault. The eight files use no other component than the
  ones named here (`SideImage`, `Lead`, `CallToAction`, `CareerTimeline`, `ContactForm`, `Now`,
  `StartHere`, `RecentWriting`); Markdown prose, headings, lists, links and pictures map to
  EmDash's built-in blocks as slice 6's tool maps them for posts. A construct the tool cannot map
  is named in its report and stops nothing.
  The `draft` and `visible` settings collapse into EmDash's draft and published states for every
  combination: a page with `draft: false` and `visible: true` (today: live on production) is
  published by Don; a page with `draft: true` or `visible: false`, or both (today: only Work with
  me), is written and left a draft. The migration writes every page as a draft; Don publishes.
  For each page, the migration's report (written by the script under `.cache/`) gives the number of
  paragraphs, headings, list items, links and pictures in the file and in the entry, and names each
  difference with the FR-012 change that accounts for it, so Don's read checks a short list.
- **FR-013**: Every picture on a page MUST be uploaded to the media library with its alt text and
  stored width and height: About's feature picture and three Recognition pictures, and the home
  introduction photo. A migration unit test checks that each mapped picture carries the alt text its
  file gives it, so a lost alt text fails the test.

**Addresses, sitemap, robots and redirects**

- **FR-014**: Pages keep their whole address in the `path` field, so nested addresses such as
  `/privacy/tempo/` work, and a page is looked up by its address. An address with no published page,
  no code route and no redirect answers with the not-found page and a 404 status (story 5). A
  request is resolved in this order: a static file; then `/api/*`, `/_emdash/*` and `/_image`,
  which run the Worker's own handlers first; then Astro's route priority, under which every code
  route and every configured redirect outranks the page catch-all; then the catch-all, which looks
  the address up among published pages; then not-found. A page therefore can never answer an
  address under `/api/`, `/_emdash/` or a code route, and the `path` rule (FR-015) refuses such an
  address on save so Don is told at once.
- **FR-015**: The `path` field's rule MUST refuse addresses under `interactive` (carried from slice
  8, which changed the committed model but not the two live databases), under `500` (now a code
  route; carried from slice 8's follow-up list) and under `pages` (the address EmDash's admin signs
  page previews for, FR-005a; research R5), alongside today's `writing`, `projects`, `api`,
  `files` and `404`; addresses with a dot or underscore (`/sitemap.xml`, `/_emdash/`) are already
  refused by the segment pattern. The list is held once, in `PAGE_RESERVED_SEGMENTS` in
  `src/lib/content-model.ts`; `seed/seed.json` and `seed/fixtures.json` hold the same rule and
  `docs/content-model.md` lists the same words, and a test holds the seed rule equal to the
  constant and checks every first segment of a route under `src/pages` is in it. The change is
  applied to both live content databases through EmDash's API (EmDash's command line cannot change
  an existing field) by the model step of Don's round script, preview round first and then
  production (FR-020), as slice 10's `project-model.ts` did. Because the field API stores whatever
  rule an update sends, the step reads the field, refuses to go on unless the stored rule is one of
  the two earlier committed rules (slice 6's without `interactive`, or slice 8's, each written into
  the script with its source commit) or already the new one, sends the whole new rule, and reads it
  back; a read-back that differs from the new rule stops the round. It is safe to run twice,
  prints what it changed, and leaves the live rule equal to `seed/seed.json`, which a test holds
  against the committed baseline.
- **FR-016**: The sitemap MUST be served at `/sitemap.xml` by the site's own route, drawn on
  request from EmDash's content. EmDash's own sitemap was considered first (Principle IV) and does
  not meet this requirement (research R3): it is an index of per-collection child sitemaps, lists
  no code route, gives pages the address `/pages/<slug>`, and is cached for an hour with no purge
  tag. So the site's route replaces it, and EmDash's per-collection child sitemaps are not served
  (`/sitemap-<name>.xml` for any other name answers an uncached 404). The sitemap is one `urlset`
  listing: every published page at its `path`; every published post; `/writing/`, `/writing/all/`,
  each series and each topic page, each with its numbered pages (the base address, then
  `<base><n>/` for every page from 2 to the last that has posts); `/projects/` and every published
  project story; and `/interactive/wayfinder/`. It never lists a draft, the not-found or error
  page, a preview address, or a page whose address it cannot answer: a page whose first segment is
  a reserved word (FR-015) or whose address equals a source in the site's redirects (FR-018), with
  or without the trailing slash, is left out. Addresses only, in the standard format, absolute on
  `https://www.doncoleman.ca` on production and on the served host on a preview. It carries the
  `pages`, `posts` and `projects` tags and the 5-minute lifetime, so it is purged with what it
  lists. If any read fails it answers 503, never stored in the cache, not a short list. The old
  sitemap addresses (`/sitemap-index.xml`, `/sitemap-0.xml`, `/sitemap-writing.xml`) answer a 301
  to `/sitemap.xml` (story 4, scenario 3), and the address comparison (FR-021) accepts exactly
  that.
- **FR-016a**: After the merge, Don submits `https://www.doncoleman.ca/sitemap.xml` in Google
  Search Console once. The step is listed in the pull request and replaces the old address in
  `docs/setup.md` (Search Console step). Don is not asked to record that he did it.
- **FR-017**: `robots.txt` MUST be served by the site's own route, on request: `User-agent: *`,
  `Allow: /` and `Sitemap: <served origin>/sitemap.xml`, which is
  `https://www.doncoleman.ca/sitemap.xml` on production and the preview's own host on a preview.
  EmDash's was considered first and does not meet this requirement, because it always adds
  `Disallow: /_emdash/` (research R12). It never carries a Disallow rule, because that would hide
  the no-index signal from crawlers. Nothing relies on it for protection: the admin is behind
  Cloudflare Access, each `/api/*` endpoint has its own checks, and every preview is behind Access
  (Principle VIII).
- **FR-018**: The old-site redirects MUST move from `public/_redirects` to Astro's `redirects`
  configuration, so they stay reviewed code, and each MUST answer exactly as today: the same
  status (301), the same destination, for every source line in its slash and no-slash forms,
  including the two topic addresses that forward with the rest of the address kept exactly, its
  trailing slash included (those two are small on-request routes, because Astro's `redirects` drop
  a rest parameter's trailing slash; research R9). Query strings
  are outside "as today": no old source is linked with one, and neither the reference nor the tests
  compare them. A redirect outranks the page catch-all (FR-014), so a page Don gives a redirect's
  source address is never reached, which is why he avoids those addresses (Edge Cases).
  `public/_redirects` is deleted.
- **FR-019**: Every response served by a preview MUST tell search engines not to index it, decided
  at request time from the Worker's environment setting (`SITE_ENVIRONMENT` is `preview` on
  previews and unset on production), not at build time. The rule fails safe: a response is
  indexable only when `SITE_ENVIRONMENT` is unset or empty, so a misspelled value still means
  no-index; a test holds that `wrangler.jsonc` sets `preview` for every preview. On a preview,
  everything the site's middleware answers (pages, the not-found and error pages, the sitemap,
  `robots.txt`, the feed, redirects and the question source) carries `X-Robots-Tag: noindex`, and
  every HTML page also the `noindex` meta tag; static files carry it from `public/_headers`' rule
  for preview hosts. A real build writes the configured redirects to `dist/client/_redirects`, where the asset layer
  answers them without running the middleware; whether the `_headers` preview-host rule is attached to those
  redirect responses is not established (research R9, follow-up list), so the middleware's header on a redirect is
  held only for a redirect the Worker answers; the admin and `/api/*` keep their own headers, and the whole preview is behind
  Access in any case. Production pages are indexable except the not-found page, the error page and
  draft previews. A test holds both cases.

**Migration and switch-over**

- **FR-020**: The switch MUST follow the content-slice order of the roadmap. Each step starts when
  the one before has ended:
  1. **Tests first.** The tests against the fixture seed are written and seen to fail.
  2. **Data path.** The templates, menus, sitemap, robots, redirects, not-found handling and
     no-index rule are built; the seeded tests and the release gate pass on the branch.
  3. **Preview round.** Don takes the first backup of production with the backup script, then runs
     the page round script against the shared preview database. Like slice 10's
     `migrate-projects.sh`, it reads the page files from one printed commit of `origin/main` in git,
     runs the model step first (the `path` rule, FR-015), then the page migration, which writes the
     pages as drafts and the header and footer menus from today's settings, and then pauses. Don
     reads the pages on this branch's preview and publishes every page except Work with me in the
     preview admin, so the preview crawl, which follows the menus to every page, can pass. Ends when
     `verify` passes on a re-run whose crawled list includes all seven published page addresses
     (the crawl fails on the links to `/about/` and `/contact/` before they are published, so a
     green run alone is not proof; research R15).
  4. **Production round.** The same script runs the model step and the migration against
     production, reading the same commit. "The preview round completed on that commit" means: in
     the same run of the script, the preview round finished with no error and no unuploaded
     picture, and Don typed `yes` at the pause; the production round runs only then, from the
     commit already read, so it cannot read another. If Don stops at the pause, or the preview round
     fails, nothing touches production, and the next run starts again with the preview round, which
     skips what it already wrote (FR-020a). Ends when the script prints the production round's
     summary with no error. Edits to pages and menus are frozen from here until step 8 passes.
     Don holds the freeze; nothing in software enforces it. An edit made during it stays; if it
     changes an answer in the reference, the agent captures the reference again before the merge,
     and after the merge the comparison names it as the cause of the mismatch.
  5. **Read and publish.** Don reads each page against its live file version, with the
     migration's per-page report (FR-012), and publishes it on production. Nothing public changes
     yet, because no template reads pages from EmDash until the merge. Ends when Don tells the
     agent the seven pages are published.
  6. **Reference and backup.** The agent captures the reference set (FR-021) from production and
     commits it with the `origin/main` commit it was taken against written in it; before arming
     auto-merge, and again whenever `origin/main` moves before the merge, the agent compares that
     commit with `git rev-parse origin/main`, and a difference means a fresh capture and commit.
     Don takes the second backup with the backup script. Ends when the reference commit is pushed
     and the backup script has finished.
  7. **Merge.** Don approves once the pages are published, the reference is committed, both
     backups are taken and the `[PREVIEW-CHECK]` items are ticked; auto-merge lands it. Ends when
     the deploy of the merge commit is live.
  8. **Compare.** After the deploy the agent runs the comparison of production against the
     reference and posts the result on the pull request. The freeze ends when it passes. Don then
     submits `/sitemap.xml` in Search Console (FR-016a).
  9. **Live check.** After the deploy, Don publishes a scratch page on production, adds it to the
     footer menu, watches the page and the menu link appear on the live site, then unpublishes the
     page and removes the link. An agent watches the public addresses with GET requests, times how
     long each of the four changes (page shown, link shown, page gone, link gone) takes to show, and
     posts the times on the pull request. It passes when every change shows within 6 minutes
     (FR-003, FR-004); a change slower than 1 minute is named in the result as a purge that did not
     work. It takes about 10 minutes of Don's time, runs after the merge and never holds it back. A
     failure is fixed forward in a new issue the agent opens. If the check stops midway, Don still
     unpublishes the scratch page and removes its link, and the agent's watch confirms both are
     gone within 6 minutes, so no scratch content is left live.
  The two backups each cover the production content database (a D1 Time Travel bookmark and an
  offsite dump) and prepare the media bucket copy, as `scripts/operations/backup-content.sh` does
  (`docs/operations.md`); backup A is taken before the preview round, backup B after the pages are
  published on production and before the merge. Restoring to backup A is judged successful when
  the `pages` collection and both menus read back as they were before the production round (no
  page entries, no menu items); the restore procedure itself was proven in slice 7's drill.
  Only Don runs the scripts that write to a live database or the account, publishes, and
  approves (decision 14); an agent runs steps 1 and 2, the capture, the comparison and the
  watching in step 9, which send public GET requests only. The round and backup scripts write their own logs under
  `.cache/operations/`, the reference is committed as files, and the agent posts the comparison
  result; Don is not asked to copy or record anything by hand.
- **FR-020a**: The page migration MUST be safe to run again after a partial failure: it skips any
  page or menu link that already exists and creates only drafts, so a second run creates nothing.
  A page is matched by its entry slug (the file's name) in the `pages` collection, and a menu link
  by its label and target in its menu. An existing page is left unchanged even if it differs from
  its file, and the report says it was skipped; to write it again Don deletes the draft and runs
  again. A failure partway is recovered by running again: pages already written are skipped and
  the rest are written, and the menus are written after the pages, so a menu item never names a
  page that is not there. A picture that could not be uploaded is reported as an error and the
  round stops before the pause or before production; the page is written without it, so Don
  deletes that draft and runs again once the cause is fixed. A picture uploaded by a failed run
  may stay unused in the media library, which is harmless. It keeps tokens, Access values and the
  preview address out of everything it prints or saves, and the migration and round script unit
  tests check that none appears in their output or log. After the merge `main` no longer holds the
  page files, so a re-run names a commit that does (the merge's first parent); the script refuses a
  commit that holds no page files.
- **FR-021**: After the merge, every address in the last sitemap production served before the
  switch, and every source line of today's `public/_redirects`, MUST answer as before: the same status, the same
  destination for a redirect, the same kind of content for a page. "Kind of content" is the
  script's classification from the response's content type: page, feed, sitemap, text, XML or
  other; whether a page's words are unchanged is Don's read (SC-002), not this comparison. The
  no-slash and query-string forms of page addresses are not in the reference; the seeded tests
  hold them (Edge Cases, contract G5). The set is whatever the script captures from the sitemaps
  and the redirect lines at step 6, so a recount cannot differ silently: the committed files list
  every address. The reference is captured by
  the address-reference script slice 8 and slice 10 used (`scripts/site-check/reference.ts`), from
  public responses only (no token), and committed in this feature's `reference/` folder before the
  merge (FR-020, step 6). On 2026-12-06 that set is 55 addresses, the same as slice 10's: the 27 in
  the two child sitemaps (6 built, 21 drawn on request), the 24 source lines of
  `public/_redirects`, the feed, `/sitemap-index.xml`, `robots.txt` and the retired sample post's
  not-found answer. The only accepted differences are the old sitemap addresses, which now forward to
  `/sitemap.xml`, and `robots.txt`, whose sitemap line names `/sitemap.xml`; the list is exhaustive
  and is passed to the comparison by name (`--accept sitemap-move`). On any other mismatch the agent
  posts it on the pull request and opens a fix-forward pull request the same day; if no fix has
  merged by the end of that day, Don decides whether to revert, and the agent prepares the revert
  pull request (FR-023).
- **FR-022**: Before approving, Don checks on the preview only the things no automated check can
  see, and no more than three, each listed under the pull request's `[PREVIEW-CHECK]` heading with
  its reason:
  - the contact form sends a message from the preview (it needs a real browser to pass Turnstile
    and a real email to arrive in Don's inbox, which no test can read);
  - a draft page opens through its signed preview link from the admin (the link is made by the
    admin's preview button in Don's signed-in session behind Access; the seeded tests sign links
    with a fixture-only route, not the admin);
  - a menu change made in the preview admin shows on the preview (it needs Don's admin session and
    the real purge on Cloudflare's edge; the seeded server has neither).
  Everything else is covered by the seeded tests, the preview crawl and the address comparison. The
  live check after the merge (FR-020, step 9) is not one of them and is listed in the pull request
  as a step after the merge.
- **FR-023**: Going back MUST be possible at each stage:
  - **After the preview round.** Nothing public depends on the preview. Delete the preview drafts
    and menu items in the preview admin and run the round again, or roll the preview database back
    with Time Travel.
  - **After the production round, before the merge.** Nothing public reads pages from EmDash.
    Delete the production drafts and menu items in the admin, or restore production to backup A
    (backup B once the pages are published) for a wider mistake, and run again. Holding the pull
    request back changes nothing public.
  - **After the merge, before or after the comparison.** Revert the pull request with a normal
    pull request through the release gate. It brings back the page files, the landing files,
    `public/_redirects` and the sitemap routes as they stood before the switch, until the next
    content slice merges; the entries stay in the database and nothing reads them. Until the
    comparison passes, the freeze means nothing changed in the admin, so the files are current. A
    revert after that is made the same day as the failure it answers (FR-021), so it carries at
    most that day's changes: an agent copies any published page or menu change since the freeze
    ended from the public site into the files in the revert pull request, and Don records nothing.
  Once this slice merges, reverting slice 10 alone is no longer supported (slice 10's FR-024b,
  "After slice 9 merges"). After slice 11 merges, going back is a new migration in the other
  direction (roadmap, "Rollback").

**Removal**

- **FR-024**: Content-coupled page tests MUST be rewritten against the fixture seed on the seeded
  test server (port 4322) with fixed expectations; the plan maps each old test to its replacement
  or names it as deleted with the code it covered, so every test file that reads a page file or a
  module FR-026 deletes appears in the plan's port table, its deleted list or its trimmed list. The
  seed gains the pages, menus and edge cases the tests need: a draft page, a nested page, a menu
  link to a draft page, a home page with partial introduction fields, a home page with body text
  and one without, a picture with no alt text, a page whose body starts with a level-1 heading, an
  About-template page with an empty second part, a contact-template page with no note (so two pages
  use the contact template), and a page whose feature picture names a media record that is not
  there. The other edge cases are covered without seed entries: an empty menu and an outside menu
  link by unit and component tests (seeding them would change the shell's pixels), a page at a
  reserved or redirect-source address by the sitemap unit test and the save rule, the no-slash and
  query-string forms by seeded requests, and the unpublished home page by the same lookup as any
  draft. The real-content guard (`no-real-content-in-tests`) loses only its page-file inputs and
  keeps guarding the rest, and allows the fixture menus' labels and addresses, which are not page
  copy; the page helpers in `tests/helpers/content.ts` that read page files go with the files.
  Visual baselines are refreshed only for what this slice moves: the `sections-*` images are
  deleted with the components they show, and the four shot groups whose subject page changed from a
  page file to a seeded page (`home-now-start-here-*`, `contact-form-*`, `built-in-blocks-*` and the
  phone `career-timeline-*`) are regenerated, each with its cause written in research R14 ("Result");
  every other baseline stays byte-identical, and the visual run is the check. The contact form's submit flows are tested in a
  real browser on the seeded test server against the real contact API: that server is built with
  production's Worker entry (`src/worker.ts`, so `/api/*` reaches the API router), a local
  `send_email` binding restricted as on production and Cloudflare's Turnstile test secret, and
  declares nothing only the questions API needs; a row that sends a message reaches the real API,
  and only the rows written to fake an API answer (503, 200) stub it (Clarifications, Session
  2026-12-06).
- **FR-025**: In this pull request, `docs/content-model.md` MUST record that pages and menus are
  filled, how lost rules 7, 8, 9 and 32 are covered for pages (the template rules in Edge Cases),
  the reserved page addresses (FR-015), the addresses Don keeps (`/`, `/contact/`,
  `/privacy-policy/`), the redirect sources Don should avoid, the block types a page body uses
  (FR-007b), the heading advice (FR-007a) and the job-title convention (only on About), which loses
  its file test; `docs/setup.md`'s Search Console step names `/sitemap.xml` (FR-016a); and
  `docs/emdash-roadmap.md` gains a "What slice 9 found" section with the measured query counts
  (FR-006). The address comparison result is added after the merge in a docs-only follow-up pull
  request, as slice 10's was (PR #248). `CLAUDE.md`, the `/content` skill and the shared
  visual-baselines guide (`.claude/skills/_shared/visual-baselines.md`) lose only the wording this
  slice makes false: the passages that describe pages or landing files as files under
  `src/content/`, the section components, `docs/pages.md`, the note that a `nav` change in a page
  file moves the shell baselines, and the guide's statement that a menu change moves the shell and
  not-found shots taken on the real site (after this slice every shot is taken on the seeded fixture
  site). Any passage that stays true is left for slice 13.
- **FR-025a**: This slice's pull request corrects the roadmap's "Slice 10 status": Don's cache check
  on production after slice 10's merge (its task T076) passed on 2026-12-06, as recorded in a
  comment on PR #247, so it is no longer listed as open. The six diagrams stay listed as open.
- **FR-026**: The same pull request MUST delete the page files and their images, the two landing
  files, the pages and landing collection schemas and page rules, the page validators and address
  checks that only pages used, the draft-page and visible-page handling, the file-based page
  fixtures, the tests that only covered them, `docs/pages.md` and its guard tests,
  `public/_redirects`, the build-time sitemap and `robots.txt` routes, the on-request
  `/sitemap-writing.xml` route (which since slice 10 lists posts and projects), and the body components that
  only page bodies used: `SideImage`, `Lead`, `CallToAction`, `WideImage` and `FullImage`, with the
  section schemas and section validator. `Now`, `StartHere`, `RecentWriting`, `CareerTimeline` and
  `ContactForm` stay, placed by templates. The rule for what goes: a file, export or test is
  deleted when, after the switch, nothing outside the deleted set imports or calls it, which the
  type checker and linter (they fail on a missing import) and a search for its name show; anything
  still used by career steps, reading paths, Now, the assessment, posts or projects stays. So a
  shared helper loses only its page parts: the plan names each (`src/lib/content/addresses.ts`,
  `twins.ts`, `images.ts`, `schema-fields.ts`), with the kept users beside it. `@astrojs/sitemap`
  leaves the Astro configuration here, because its output would be empty; the package stays
  installed until slice 11 removes the file content system. Within the branch each deletion follows
  the change that stops using it, and only the pull request's final state is gated; production gets
  each removal and its replacement in the one deploy of the merge, so no deployed address loses
  its answer. A file still
  used by career steps, reading paths, Now or the assessment is kept, as are
  `scripts/migrate-content/` and the round scripts, which stay until slice 12: a re-run after the
  merge (FR-020a) and a fresh switch after a revert need them. They are not run once the comparison
  passes; nothing the site builds imports them, their unit tests run against stubs and keep
  passing, and the gate has no unused-code check that would flag them. Slice 10 deleted none of the
  files on this list; every one is still in the repository at merge `07b78c60`, which
  `git ls-tree 07b78c60` shows.

### Key Entities

- **Page**: an entry in EmDash's `pages` collection, with title, description, `path` (its whole
  address), `template`, optional share, feature and introduction pictures, the introduction
  fields, the contact note, a rich-text body and a second body part for About, and its draft or
  published state.
- **Template**: one of four page layouts (default, home, about, contact). Each reads its own fields
  and places its own widgets beside the body.
- **Menu**: EmDash's `header` and `footer` menus. Each link has a label, a target (a page entry or
  an address) and a place in the menu's order.
- **Redirect**: a fixed forward from an old address to a new one, held in the site's configuration.
- **Last sitemap before the switch**: the sitemaps production serves before the merge, with the answer for
  every listed address and every redirect source, captured by script as the reference for FR-021.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the addresses in the reference set (FR-021) answer after the switch as
  before, apart from the two accepted differences.
- **SC-002**: All seven live pages are published from EmDash, and for each the migration's report
  (FR-012) shows the same number of paragraphs, headings, list items, links and pictures in the
  entry as in the file apart from the accepted changes in FR-012, and Don's read of each against its
  file version finds nothing lost.
- **SC-003**: Don can change a page's text, or add a page to a menu, and see it live with no pull
  request: within 1 minute when the purge works and within 6 minutes in every case (FR-003,
  FR-004), as the post-merge live check measures (FR-020, step 9).
- **SC-004**: Every page template, the not-found page and the menus pass the automated
  accessibility checks with zero content-security-policy violations on the seeded server. The check
  is axe-core with the WCAG 2.0, 2.1 and 2.2 A and AA rule tags (`tests/e2e/a11y.spec.ts`), run at
  390 px and 1280 px wide in the light and dark themes, on: a default page, the built-in blocks
  page, the nested page, the home page with and without body text, the About page, the About page
  with an empty second part, both contact pages, the page with a picture without alt text, the page
  whose body starts with a level-1 heading, a draft preview, the not-found page and the assessment
  page. The admin is outside this check (Principle X).
- **SC-005**: The home, About, contact and default-template pages each meet the performance budget
  on mobile (largest contentful paint at most 2.5 s, layout shift under 0.1, at most 10 KB of
  JavaScript, at most 150 KB in total), measured as CI measures today.
- **SC-006**: Zero draft pages are reachable by a visitor, listed in a menu or in the sitemap,
  measured on the seeded server with cookie-less requests: the draft page's address answers 404;
  the header menu's link to it is absent from every page kind; `/sitemap.xml` does not list it; and
  a draft is never served from the cache, because it is drawn only for a valid preview link, whose
  response is never stored (FR-005a).
- **SC-007**: Every response from a preview carries a no-index signal, and every published page on
  production carries none.
- **SC-008**: After the merge the repository holds zero page or landing files and none of the
  files and components named in FR-026, and the release gate passes. The check is a search for
  each FR-026 path and component name outside `specs/`, `.specify/` and `docs/emdash-roadmap.md`,
  which finds nothing; the pull request lists the search.
- **SC-009**: The monthly running cost added by this slice is $0, on the assumptions in research
  R16: the request count does not change (every request already counts since slice 8); uncached
  renders after a publish and for not-found answers use CPU over the Free plan's 10 ms, a risk
  decision 6 accepts; one purge per publish or menu edit; under 40 image transforms once against
  5,000 free a month; about 7 database reads per uncached render; under 2 MB of new media.

## Assumptions

- The seven live pages and the draft Work with me page are the eight page files the slice 6 dry run
  counted; the landing files are menu settings only.
- Today's menus are: header Home, Writing, Projects, About, Contact (Work with me is in the header
  settings but hidden); footer Privacy policy, Terms of use, Technology. The migration writes them in
  that order with today's labels, and leaves Work with me out. Every page is a draft when the menus
  are written, so each page link names a draft entry; EmDash leaves it out until Don publishes the
  page (FR-010), and then it shows with no further step.
- Slice 10 (#223) merged on 2026-12-06 (PR #247). It drew the project listing and stories on
  request with their menus read from the page files the way the home and About pages read them,
  and its address comparison passed (55 addresses).
- A menu link to an unpublished page is left out rather than shown, so Don can prepare a link
  before he publishes its page.
- The contact note is plain text in a text field; blank lines separate paragraphs. Its three short
  paragraphs need no other formatting.
- The page migration extends the slice 6 migration tool, which already maps page files (it reports
  each `nav` setting as "slice 9 writes the menus"), and adds a third round script on the shared
  round library `scripts/operations/lib/migrate-round.sh` beside `migrate-posts.sh` and
  `migrate-projects.sh`, rather than adding a second tool. It uses the standing preview and
  production tokens and Access headers slice 10 settled (`docs/operations.md`).
- An agent may run read-only checks against public production addresses (the reference capture
  and comparison); it needs no token.
- The site stays on Workers Free (decision 6).

## Follow-up work (out of scope)

- Whether a preview's redirect responses (answered by the asset layer from `dist/client/_redirects`) carry
  `X-Robots-Tag: noindex` from `public/_headers`' preview-host rule: a preview check for Don with `curl -sI` on a
  redirect source (research R9, T050). If they do not, the fix is a Worker-first rule for the redirect sources, a
  later change.

- Career steps, reading paths, Now and the assessment definition (slice 11, #224); removal of `@astrojs/sitemap` and the rest of the file content system (slice
  11).
- Test suite consolidation and the full visual baseline regeneration (slice 12, #225).
- `docs/writing.md`, retiring the `/content` skill, and the pipeline skill and `CLAUDE.md` rewrite
  (slice 13, #226); closing #122, publishing Work with me.
- The constitution wording about when a page stops being prerendered (issue #243); this slice does
  not amend the constitution.
- A way to bring back the picture beside each Recognition entry, if Don wants it ("custom
  functionality is revisited in a later update", decision 15).
- A field rule or check that refuses a page address equal to an old redirect source; for now Don
  avoids them by the list in `docs/content-model.md`.
- Found while porting the browser checks (tasks.md, Phase 8 close): a paged topic redirect drops the trailing slash of its
  target; `/.well-known/oauth-protected-resource` answers 200 where 053 FR-015 wants the not-found page (the unmatched-path
  404 handling went in Phase 7); EmDash draws body headings with no `id`. The first two are fixed in this slice
  (T060b, T060c); the heading `id` stays open.
- Ask EmDash upstream for a setting that leaves out the OAuth discovery routes when `mcp` is off (today
  `injectCoreRoutes` adds them unconditionally, research R6); the site's not-found list can then lose its two entries.
- Found 2026-12-06 (T060a to T060c runs) and fixed in Phase 11: `tests/e2e/header-contract.spec.ts` used `/sections/`
  as its "static page", which the catch-all now draws on request, so its row expecting the contract's policy alone was
  red. It now compares a static file the asset layer answers on 4321 (`public/og-default.png`) with the probe page on
  4322 (tasks.md, Phase 8 close port table); nothing is left open here.

- Found in Phase 11: the old `privacy-policy.test.ts` row "privacy policy and terms of use both publish `mailto:<site.contactEmail>`" has no counterpart,
  because both pages are EmDash content; a check on the live pages (a post-merge read) or a field rule would restore it.
  The header-contract row now compares a file the repository's server (4321) answers from the asset layer with the probe page
  on 4322 (fixed in this slice).
