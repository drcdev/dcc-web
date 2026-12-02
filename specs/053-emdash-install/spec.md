# Feature Specification: EmDash installed, with its content model, admin and resources

**Feature Branch**: `053-emdash-install`

**Created**: 2026-12-02

**Status**: Draft

**Input**: GitHub issue #218, "Install EmDash with its content model, admin and resources" (slice 5
of `docs/emdash-roadmap.md`). EmDash is installed in the site and Don can sign in to its admin at
`/_emdash/admin` on production. No public page reads from it yet, so nothing a visitor sees
changes. The full content model is designed in this slice and committed as a seed file with a
description of every collection and field, because the seed applies only to an empty database. Don
creates the new Cloudflare resources through the setup walkthrough: a content database and a media
bucket, each with a preview twin, and the session store. Sign-in is through Cloudflare Access: one
path on production, and every page of every preview, with a service token so the CI crawl can
still reach a preview. Comments, co-editing, sandboxed plugins and the MCP endpoint are off. No
plugin and no custom block is installed: a body holds standard prose and EmDash's built-in blocks
only, and a project story is modelled as a short form and one body (decision 15). Done when Don
can sign in to the admin on production and on a preview, no public route reads from the content
database, and the budget and CSP tests still pass. Order: after #217 (merged as PR #232).

## Context and fixed decisions

This slice builds on decisions Don has already answered in `docs/emdash-roadmap.md` ("Decisions",
"Answers and review findings", "Decision 15" and "Slice 0 results"). They are constraints here,
not open questions:

- **Decision 1**: everything authored moves into the CMS later, except the self-assessment
  definition, which stays in the repository. The model designed here must hold all of it.
- **Decision 6**: the site stays on Workers Free and adds $0 a month. Workers Paid ($5 a month)
  is the fallback if Cloudflare refuses an admin save or publish.
- **Decision 7**: sign-in is Cloudflare Access, on production and on previews, and the preview
  admin must be usable for testing.
- **Decision 10**: content has its own database, apart from the questions database.
- **Decision 12**: topics are assigned through a taxonomy; their colours and series flags stay in
  the site's code.
- **Decision 14**: no agent token and no MCP endpoint.
- **Decision 15**: a body holds standard prose and EmDash's built-in blocks only. No plugin, no
  custom block. A project story is a short form and one body.

The products are fixed by the constitution's Technology Constraints: EmDash inside the Astro
site, a Cloudflare D1 database for content, an R2 bucket for media, a KV namespace for sessions,
and Cloudflare Access for sign-in.

Items marked **(Don verifies on the deployed site)** cannot be checked by an agent locally. Later
phases carry them as `[PREVIEW-CHECK]` items.

## Clarifications

### Session 2026-12-02

- Q: Should this slice turn on EmDash's scheduled publishing (a Cron Trigger on the Worker), or
  leave it off so Don publishes by hand? → A: Leave it off. No timed job is added; the setup check
  keeps reporting any cron as a problem; scheduling can be added in a later change.
- Q: When does Don create the new resources and the production Access applications? → A: Before
  the PR. Partway through the build the agent hands Don the walkthrough; he creates every resource
  and the production Access applications then, their IDs go into this one pull request, he sets up
  the preview admin while checking the PR's preview, and he sets up production straight after the
  merge.
- Q: Should project themes stay typed text on each story or become a managed list? → A: Managed
  list. Themes become a second taxonomy, picked from a list, each with one spelling and one
  address; the Projects filter and tags read from it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Don signs in to the admin on production (Priority: P1)

Don opens `/_emdash/admin` on the production site. Cloudflare Access asks him to sign in. After
he does, he reaches EmDash's admin as its administrator and sees every collection of the content
model, with no entries in any of them. Anyone else who opens an admin address is stopped by Access
and never reaches the admin or its API.

**Why this priority**: It is the slice's purpose and its "done when". Every later content slice
(8 to 11) needs a working admin on production with the full model in place.

**Independent Test**: After the deploy, Don opens the admin address on production, signs in
through Access and finishes first-time setup; a request to an admin address from a browser that is
not signed in is sent to the Access sign-in page. **(Don verifies on the deployed site)**

**Acceptance Scenarios**:

1. **Given** the content database on production is empty and Access protects the admin path,
   **When** Don opens `/_emdash/admin` and signs in through Access for the first time, **Then** he
   completes first-time setup and becomes the only administrator, and the admin lists every
   collection, field, taxonomy and menu that the committed seed defines.
2. **Given** setup is complete, **When** someone who is not admitted by the Access policy requests
   any address under `/_emdash/` other than the published-media route, **Then** they are sent to
   Access sign-in and receive no admin page or admin API data.
3. **Given** setup is complete, **When** Don creates a test entry and saves it, then publishes it,
   **Then** both succeed, and the CPU time and query count of each are recorded against the
   Workers Free limits.
4. **Given** setup is complete, **When** a visitor requests a published media file by its
   address, **Then** it is served without sign-in.

---

### User Story 2 - Visitors see no change (Priority: P1)

A visitor uses the site exactly as before: every public page, the feed, the sitemap, the contact
form and the questions panel look and behave the same, load within the same budget, and carry the
same headers and content security policy. No public address reads from the content database.

**Why this priority**: The constitution requires production to work after every slice, and the
backups that must exist before any public page reads from the CMS arrive only in slice 7.

**Independent Test**: The existing visual, accessibility, budget, CSP, header-contract, API and
end-to-end checks pass unchanged on the build that includes EmDash, and a check shows that no
public route reaches the content database.

**Acceptance Scenarios**:

1. **Given** the site with EmDash installed, **When** the release gate runs, **Then** the budget
   and CSP tests pass with no change to their thresholds, and the visual baselines are unchanged.
2. **Given** the site with EmDash installed, **When** any public page, the feed, the sitemap or
   the robots file is requested, **Then** it is served as before, with the site's header contract
   and its hash-based CSP with no `'unsafe-inline'`.
3. **Given** a server-rendered response outside `/_emdash/`, **When** EmDash would add its own
   headers (a weaker frame rule, a shorter permissions policy, a public timing header with query
   counts), **Then** the response carries the site's header contract instead and none of those
   headers leak.
4. **Given** a response under `/_emdash/`, **When** it is served, **Then** it carries EmDash's own
   headers and policy, and that policy is never sent on a public page.

---

### User Story 3 - Don signs in to the admin on a preview (Priority: P2)

On a branch preview, Don signs in once through Access (which already covers every preview page
since slice 2) and reaches the preview admin, which uses the preview copy of each resource. He can
use it to test, for example, a change to the content model, without touching production. The CI
crawl still reaches every preview with its service token.

**Why this priority**: Decision 7 requires the preview admin to be usable, and decision 9 makes it
the place where model changes are tried before production. It is second because production comes
first; the preview copy is set up during review of this slice's pull request, before production.

**Independent Test**: On this slice's own preview, Don opens `/_emdash/admin`, completes setup on
the preview database and sees the full model; the CI crawl of the same preview passes. **(Don
verifies on the deployed site)**

**Acceptance Scenarios**:

1. **Given** a preview of a branch that includes EmDash, **When** Don opens `/_emdash/admin` on
   it, **Then** he reaches the admin of the preview content database, never production's.
2. **Given** the preview content database is empty, **When** Don signs in to it for the first
   time, **Then** he completes setup and becomes its only administrator, as soon as the pull
   request's preview first serves it and before the merge.
3. **Given** a preview with EmDash, **When** the CI crawl requests its pages with the service
   token, **Then** the crawl passes as it did before this slice, and the service token alone
   receives no admin data.

---

### User Story 4 - Don creates the new resources through the setup walkthrough (Priority: P2)

Don runs the setup walkthrough, which takes him step by step through creating the content
database, the media bucket and the session store, each with a preview twin, the secrets and
settings EmDash needs, and the Access applications on the production admin path. The setup check
confirms each item and reports what is missing.

**Why this priority**: The constitution leaves one-time account setup to Don, confirmed by the
setup check. Without the resources nothing can be deployed, but they are created once.

**Independent Test**: Running the setup check reports each new item as present or missing with a
plain instruction, and the setup tests cover each new item with a passing and a failing case.

**Acceptance Scenarios**:

1. **Given** none of the new resources exist, **When** the setup check runs, **Then** it reports
   each missing item with what to create and where.
2. **Given** Don has followed the walkthrough, **When** the setup check runs, **Then** every new
   item reports as present, and the production and preview configurations name different
   resources.
3. **Given** the walkthrough order, **When** Don follows it, **Then** the Access applications are
   in place before the deploy that first serves a content database, and the walkthrough tells him
   to complete setup on each database as soon as it is first served: the preview database while
   he checks this slice's preview, and production straight after the merge.
4. **Given** the build of this slice, **When** it reaches the point where the configuration needs
   the resource IDs, **Then** the agent hands Don the walkthrough, he creates every resource and
   the production Access applications, and their IDs are committed in this same pull request,
   before its preview is checked.

---

### User Story 5 - The content model is written down and reviewable (Priority: P3)

Anyone reading the repository can see the whole content model: what each collection is for, each
field, which fields are required and what rules they carry. A later change to the model shows as a
diff in a pull request.

**Why this priority**: The model must exist before the first production request, because the seed
applies only to an empty database; but its document is useful mainly to the content slices that
follow.

**Independent Test**: The committed seed passes EmDash's own validation, contains no entries, and
the model description names every collection and field in the seed (a test can hold the two
equal).

**Acceptance Scenarios**:

1. **Given** the committed seed, **When** it is validated, **Then** it is accepted and contains
   collections, fields, taxonomies and menus only, with no content entries.
2. **Given** the model description and the seed, **When** they are compared, **Then** every
   collection and field in one appears in the other.
3. **Given** today's content files, **When** each field of each file collection is looked up in
   the model, **Then** it has a home in the model or the description says why it does not (it is
   replaced by an EmDash built-in, such as the draft state, or it stays in code).

---

### Edge Cases

- **First person through becomes administrator.** EmDash does not authenticate first-time setup,
  and in Access mode the first person admitted becomes administrator. The Access policy admits
  only Don (and, on previews, the service token) before either database is first served, and Don
  completes setup on each as soon as it is first served (the preview database during review, the
  production database straight after the merge).
- **The service token reaches setup.** In the spike the service token could finish the setup
  step. Setup is completed by Don before the CI crawl has reason to call it, and the re-test
  records whether the installed release still allows it.
- **The old preview Worker.** `dcc-web-preview` still exists until slice 3 and its addresses are
  open to anyone with the link. It must never serve an admin that someone could reach without
  sign-in, nor bind a content database whose setup is unfinished.
- **Seed applied once.** A seed applies only to an empty database. If the model in a database is
  later changed by hand, the seed no longer describes it; the committed baseline and its
  description must be updated in the same pull request as the change (constitution VIII).
- **A save or publish is refused on Workers Free.** If Cloudflare refuses an admin save or publish
  for going over the Free plan's per-request limits, the fallback is Workers Paid, recorded with
  its monthly cost; it is not a failure of this slice.
- **Admin languages.** EmDash ships many admin languages; only English is included, so the Worker
  stays small.
- **SVG uploads.** The media library refuses SVG by default. Only the one image field meant for
  project diagrams accepts it, and a stored SVG is served so that it runs no script when opened
  directly.
- **Nested page addresses.** An entry's slug cannot hold a slash, so a page such as
  `/privacy/tempo/` needs its full address stored in a field of its own, unique across pages.
- **Now is a single entry.** EmDash has no single-entry collection; the model cannot enforce
  exactly one Now entry, and later templates must cope with none or several.
- **Scheduled publishing.** EmDash's scheduler is off (FR-020). An entry given a future publish
  time is not published on its own; Don publishes by hand, and the setup check still reports any
  cron as a problem.
- **Theme spelling.** Themes are taxonomy terms, so a story picks an existing theme or Don adds a
  term; two spellings of one theme are two terms, and the description notes that today's
  spelling-variant matching is replaced by picking from the list.

## Requirements *(mandatory)*

### Functional Requirements

**Installation and configuration**

- **FR-001**: The site MUST include EmDash (the release current at install that the repository's
  package age rule allows) and the packages it needs, running inside the existing Astro site and
  the one existing Worker.
- **FR-002**: The admin and its API MUST be served under `/_emdash/` by the Worker, on production
  and on previews. Every other route keeps its current serving path: prerendered pages and static
  files are still served without running the Worker, and `/api/*` behaves as before.
- **FR-003**: Comments, co-editing, sandboxed plugins and the MCP endpoint MUST be off, and the
  site MUST install no plugin and no custom block. The admin MUST offer English only. Image
  placeholders that write inline styles MUST be off.
- **FR-004**: Media addresses on each served host MUST be authorised for image resizing, so that
  a later slice that shows a body image gets resized images rather than full-size originals.
- **FR-005**: The build MUST keep working with the content still in files: the prerendered pages
  are built as today, with the workaround the spike found for EmDash's runtime import during
  prerendering.

**Resources and environments**

- **FR-006**: Production MUST bind a content database, a media bucket and a session store used
  for nothing else. Previews MUST bind a preview twin of each, and MUST NOT bind any production
  database, bucket or namespace.
- **FR-007**: The questions database and its cache MUST be untouched: the content database is a
  separate database (decision 10).
- **FR-008**: The secrets and settings EmDash needs (its encryption key, the site address it
  builds media addresses from, and the Access audience tag) MUST be held as Worker secrets or
  committed settings for production, and in the preview base configuration for previews, never in
  the repository or in client code. Production and previews MUST carry different audience tags.

**Sign-in**

- **FR-009**: The admin MUST use EmDash's Cloudflare Access mode as its only sign-in method, and
  EmDash MUST check the Access token on every admin request.
- **FR-010**: On production, an Access application MUST cover `/_emdash` with a policy that admits
  Don alone, and a second, bypass application MUST leave the published-media route open. Public
  pages, resized images and `/api/*` MUST stay open and keep being served from the edge cache
  where they are today.
- **FR-011**: On previews, the existing "Previews only" Access and its service token (since slice
  2) MUST continue to cover every preview page, including the preview admin. The service token
  MUST reach preview pages for the CI crawl and MUST receive no admin data.
- **FR-012**: Don MUST be able to sign in to the admin on production and on a preview, and to
  complete first-time setup on each database as soon as it is first served: the preview database
  on this slice's pull-request preview, before the merge, and production straight after the merge.
  The Access policy admits only Don (and, on previews, the service token) before either is opened.
  **(Don verifies on the deployed site)**

**Headers and content security**

- **FR-013**: Public responses MUST keep the site's header contract and its hash-based CSP with no
  `'unsafe-inline'`. On a server-rendered response outside `/_emdash/`, the site's header contract
  MUST override any header EmDash sets, and EmDash's timing header with query counts MUST NOT be
  sent.
- **FR-014**: Responses under `/_emdash/` MUST carry EmDash's own headers and policy, and that
  policy MUST NOT be sent anywhere else.

**No public reads**

- **FR-015**: Public routes MUST NOT read from the content database or the media bucket in this
  slice. A test MUST show it, so that a later change cannot add a read before the backups of
  slice 7 exist.
- **FR-016**: What a visitor sees MUST NOT change: the visual baselines, the budget figures and the
  public pages' markup stay as they are. The privacy policy MUST NOT change, because nothing about
  visitors is collected or stored.

**Content model**

- **FR-017**: The full content model MUST be committed as a seed that holds the model only
  (collections, fields, taxonomies and menus, with no entries and no fixture content), together
  with a description of every collection and field in plain language. The seed MUST be in place
  before the first production request that sets up the content database.
- **FR-018**: The model MUST give a home to everything authored that moves in slices 8 to 11
  (decision 1), as listed under Key Entities, and MUST NOT model the self-assessment definition,
  topic styling, series images or blog settings, which stay in code.
- **FR-019**: Where an EmDash field rule can check something on save (required, length, pattern,
  range, unique, a fixed list of options), the model MUST carry the rule that today's file schema
  enforces for that field. Rules that span entries or need code are not carried, and the model
  description names them as lost (roadmap "Functionality that may be lost", items 1 to 4).
- **FR-020**: EmDash's scheduled-publishing job MUST be left off: the Worker gains no Cron Trigger,
  and the setup check keeps reporting any cron as a problem. Don publishes by hand; scheduling is
  follow-up work if he wants it.
- **FR-021**: The model baseline that EmDash generates from the model MUST be committed beside the
  seed, so that a later model change shows as a diff in a pull request.

**Setup walkthrough and setup check**

- **FR-022**: The setup walkthrough and `docs/setup.md` MUST take Don through creating each new
  resource and its preview twin, setting the secrets and the preview base configuration, creating
  the two production Access applications and their policy, and completing first-time setup on both
  databases, in an order that puts Access in place before any content database is first served.
  Don runs it partway through this slice's build, before its pull request's preview is checked, so
  the resource IDs are committed in the same pull request.
- **FR-023**: The setup check MUST gain an item for each of: the content database, the media
  bucket and the session store (each with its twin), the EmDash secrets, the production Access
  applications, and admin sign-in, each reporting present or missing with a plain instruction.
- **FR-024**: The old preview Worker (`dcc-web-preview`, kept until slice 3) MUST NOT serve a
  reachable admin without sign-in and MUST NOT bind a content database.

**Measurement and dependency care**

- **FR-025**: An admin save and a publish MUST be re-measured on production on Workers Free with
  the installed release, and the CPU time and query counts recorded in the roadmap. If Cloudflare
  refuses either, the record says so and names Workers Paid ($5 a month) as the step taken or
  proposed. **(Don verifies on the deployed site)**
- **FR-026**: The spike's re-test items MUST be re-run on the installed release and recorded: that
  the account step in Access mode offers no passkey sign-up, whether the service token can still
  complete the setup step, and the admin working under its own policy.
  **(Don verifies on the deployed site)**
- **FR-027**: Dependency alerts MUST cover the new packages (the roadmap's mitigation for the
  larger attack surface, "Functionality that may be lost" item 24).

### Key Entities *(include if feature involves data)*

Each collection below is designed in this slice and filled in a later one. The model description
gives each field's purpose and rules; the lists here say what each collection must hold.
"Draft" and "published" are EmDash's own states and replace today's `draft` and `visible` flags.

- **Post** (filled in slice 8): title, address slug, summary, date, optional updated date (not
  before the date), topics (one or more, from the Topics taxonomy), optional feature image with alt
  text and optional caption, featured flag, and one body of prose and built-in blocks. SEO fields
  are EmDash's own.
- **Page** (slice 9): title, description, full address as a unique path that may be nested and
  must not clash with a code route, a template choice (default, home, About, contact), optional
  sharing image with alt text, optional feature image with caption, the home intro (photo with alt
  text, name, tagline, short bio, a main link and an optional second link, each a label and an
  address), the contact page's note, and the body. About's body is split in two around the career
  timeline, so a page has a second body used only by that template.
- **Project story** (slice 10): the short form (title, slug, problem as one sentence of at most 140
  characters, description, one to four themes from the Themes taxonomy, status from shipped,
  experiment, in progress or retired, date, the list picture with alt text and an optional diagram description, an optional
  sharing picture, an optional demo link on drc.dev with a title, an optional stand-in link with a
  label, an optional source link, an optional invitation sentence, and for a retired project either
  a relation to the project that replaced it or a name with an optional link), one image field that
  accepts SVG so the diagrams can be uploaded, and one body. The four parts are plain headings and
  the comparison a plain table inside the body; a reusable section holding them is content for
  slice 10, not part of the model.
- **Career step** (slice 11): role, organisation, start month, end month or "present" (not before
  the start), scope, optional decision, what changed, wish and next move, optional lists of
  achievements and leadership items, optional awards (name, year, optional https link), optional
  related posts, and a volunteer flag.
- **Reading path** (slice 11): title, one-sentence description of at most 160 characters,
  position from 1 to 4, and an ordered list of one to five items, each a post or a project story.
- **Now** (slice 11): the updated date, the four one-line topics (working on, reading, MBA
  research, AI experiments; each at most 200 characters), and the "open to" line with its link to
  the contact page. One entry is expected; the model cannot enforce it.
- **Topics** (taxonomy, used from slice 8): one term per topic, whose slug is the topic's address.
  Colours, descriptions and series flags stay in the site's code (decision 12).
- **Themes** (taxonomy, used from slice 10): one term per project theme, each with one spelling
  (its label) and one address (its slug). Project stories pick their themes from it, and the
  Projects page's tags and filter read from it. It replaces today's free-text themes and their
  spelling-variant matching.
- **Menus** (slice 9): a header menu and a footer menu, which replace today's menu settings on
  pages and the two settings-only landing files.
- **Media**: pictures placed in entries, held in the media bucket.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Don signs in to the admin on production and on one preview and sees every collection
  of the model in each: on this slice's preview before the merge, and on production straight after
  it. **(Don verifies on the deployed site)**
- **SC-002**: A request to any admin address other than published media, from someone the Access
  policy does not admit, reaches no admin page or data on production or on a preview (0 of the
  addresses tried). **(Don verifies on the deployed site)**
- **SC-003**: The budget, CSP, header-contract, visual, accessibility, API and end-to-end checks
  pass with no change to any threshold or baseline.
- **SC-004**: No public route reads from the content database or media bucket, shown by a test
  that runs in the release gate.
- **SC-005**: Every collection and field in the committed seed appears in the model description,
  and every field of today's file collections has a home in the model or a recorded reason not to.
- **SC-006**: The setup check reports each new resource, secret and Access application, and is
  green once Don has finished the walkthrough.
- **SC-007**: A save and a publish on production are measured and recorded, and the site's
  recurring cost stays $0 a month unless Cloudflare refuses one, in which case the record states
  the $5 a month fallback. **(Don verifies on the deployed site)**

## Assumptions

- Production already runs the adapter build from slice 4 (#217, PR #232), and "Previews only"
  Access with its service token exists since slice 2.
- Don creates every Cloudflare resource, secret and Access application himself through the
  walkthrough; the slice supplies the steps, the configuration and the setup-check items. No agent
  holds a Cloudflare token for this.
- The resources follow the roadmap's names (`dcc-web-content` and `dcc-web-media`, with preview
  twins named alongside), unless the plan finds a reason to differ.
- The session store is a KV namespace for production and one for previews, created now because
  EmDash needs sessions; the `IMAGES` binding and a server-rendered image path wait for slice 8,
  which is the first to show an image from the CMS.
- No collection's templates switch to the CMS here, so the Transition rules of the constitution
  (content in files, prerendering, backups first) still apply to every public page.
- The page template choice, the second body for About and the contact note are designed now so
  that slice 9 needs no model change; slices 8 to 11 may still refine the model through the
  routine in constitution VIII (preview first, then production, with the baseline updated).

### Out of scope (follow-up work)

- The fixture seed, the seeded test server and the migration scripts: slice 6 (#219).
- Backups, the restore drill and copying content between environments: slice 7 (#220). Until
  then no public page reads from the CMS.
- Moving posts, pages, project stories, career steps, reading paths and Now, and the templates,
  route caching, purge on publish, site renderer for the table block and image widths that come
  with them: slices 8 to 11 (#221 to #224).
- Retiring `dcc-web-preview`: slice 3 (#216).
- An agent token and any MCP or CLI drafting: slice 13 (#226).
- The reusable section that gives a new project story its four headings and table: content work in
  slice 10.
