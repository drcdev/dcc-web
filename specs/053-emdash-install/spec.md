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
  address; the Projects filter and tags read from it. (The list is now EmDash's Tags; see the
  next answer.)
- Q: EmDash creates its own Categories and Tags on every database. Should the model use those
  instead of the custom Topics and Themes? → A: Yes, to keep the model less custom. Don's words:
  "i think we should use those instead of topics and themes. less custom that way". Categories
  and Tags are each attached to both posts and projects. A post's topics go in Categories and a
  project's themes go in Tags. Nothing stops a post getting a tag or a project getting a
  category. There is no `topics` or `themes` taxonomy. This replaces the earlier answer that
  themes are a taxonomy named `themes`, and the roadmap's choice of a taxonomy named `topics`.
  Public addresses such as `/writing/topics/...` are site code and do not change.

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
   address, **Then** it is served without sign-in; and an address under the media route with no
   file behind it (the bucket is empty in this slice) answers a plain not-found response with no
   admin page or data.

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
   resources: for the content database, the media bucket and the session store, the two names
   differ and, where the resource has an ID, the two IDs differ.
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

**Independent Test**: The committed seed passes EmDash's own validation and contains no entries,
and the model description and the model baseline EmDash generates both name every collection and
field in the seed (a test holds the three equal, FR-021).

**Acceptance Scenarios**:

1. **Given** the committed seed, **When** it is validated, **Then** it is accepted and contains
   collections, fields, taxonomies and menus only, with no content entries.
2. **Given** the seed, the model description and the generated baseline, **When** they are
   compared, **Then** every collection and field in any one of them appears in the other two.
3. **Given** today's content files, **When** each field of each file collection is looked up in
   the model, **Then** it has a home in the model or the description says why it does not (it is
   replaced by an EmDash built-in, such as the draft state, or it stays in code).

---

### Edge Cases

- **First person through becomes administrator.** EmDash does not authenticate first-time setup,
  and in Access mode the first person admitted becomes administrator. The Access policy admits
  only Don (and, on previews, the service token) before either database is first served, and Don
  completes setup on each as soon as it is first served (the preview database during review, the
  production database straight after the merge). FR-012a says what bounds the window and
  FR-012b what to do if setup is done by the wrong identity or left half-done.
- **The service token reaches setup.** In the spike the service token could finish the setup
  step. Setup is completed by Don before the CI crawl has reason to call it, the crawl never
  requests an address under `/_emdash/`, and the re-test records whether the installed release
  still allows it.
- **Auto-merge lands before the preview checks are walked.** This repository arms auto-merge on
  every pull request, and open preview checks do not hold it back. The merge still waits for
  Don's approval (FR-022c). If it lands before he has set up the preview database, nothing is
  exposed, because Access still admits only Don and the service token; he completes the
  preview setup on the next preview and production setup straight after the merge as planned.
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
  stays small. Don, the only user, works in English, so this costs him nothing.
- **SVG uploads.** The media library refuses SVG by default. Only the one image field meant for
  project diagrams accepts it, and a stored SVG is served so that it runs no script when opened
  directly (FR-014a).
- **Nested page addresses.** An entry's slug cannot hold a slash, so a page such as
  `/privacy/tempo/` needs its full address stored in a field of its own, unique across pages.
- **Now is a single entry.** EmDash has no single-entry collection; the model cannot enforce
  exactly one Now entry, and later templates must cope with none or several.
- **Scheduled publishing.** EmDash's scheduler is off (FR-020). An entry given a future publish
  time is not published on its own; Don publishes by hand, and the setup check still reports any
  cron as a problem.
- **The admin is built with the public pages.** One build writes both, so build-wide output can
  carry admin artefacts onto public pages: Astro's single style-hash list (kept off by never
  inlining stylesheets), Vite's shared chunks (the assessment loader now imports a shared preload
  helper, which holds no admin code) and the full-size image originals a server build keeps
  (deployed but linked from nowhere). FR-016 names what is accepted; a build test holds that no
  public page's policy carries a hash of a style no public page renders and that no public page
  loads admin code.
- **Theme spelling.** Themes are terms in EmDash's Tags, so a story picks an existing tag or Don
  adds one; two spellings of one theme are two terms, and the description notes that today's
  spelling-variant matching is replaced by picking from the list.

## Requirements *(mandatory)*

### Functional Requirements

**Installation and configuration**

- **FR-001**: The site MUST include EmDash (the release current at install that the repository's
  package age rule allows) and the packages it needs, running inside the existing Astro site and
  the one existing Worker. Each new package is pinned to an exact version. If the age rule does
  not yet allow a release at install time, the install waits; no exclusion from the rule is ever
  added to get round it.
- **FR-002**: The admin and its API MUST be served under `/_emdash/` by the Worker, on production
  and on previews. Every other route keeps its current serving path: prerendered pages and static
  files are still served without running the Worker, and `/api/*` behaves as before.
- **FR-003**: Comments, co-editing, sandboxed plugins and the MCP endpoint MUST be off, and the
  site MUST install no plugin and no custom block. The admin MUST offer English only. Image
  placeholders that write inline styles MUST be off. EmDash's editor toolbar on public pages, its
  plugin registry and its downloaded admin fonts MUST be off. Each is set by an explicit value in
  the committed configuration that a unit test reads, so an EmDash upgrade that changes a default
  cannot turn a feature back on unnoticed. The observable result of each:
  - MCP: `/_emdash/api/mcp` answers 404.
  - Comments: every collection in the seed has comments off, and the admin shows no comments page.
  - Co-editing and sandboxed plugins: the Worker binds and exports nothing they need.
  - Plugins and custom blocks: the configuration lists no plugin, so a body offers only EmDash's
    built-in blocks.
  - Toolbar, fonts and placeholders: public HTML gains no script, stylesheet, style hash or inline
    style (FR-016).
  - Scheduling: FR-020.
- **FR-004**: Media addresses on each served host MUST be authorised for image resizing, so that
  a later slice that shows a body image gets resized images rather than full-size originals.
- **FR-005**: The build MUST keep working with the content still in files: the prerendered pages
  are built as today, with the workaround the spike found for EmDash's runtime import during
  prerendering.

**Resources and environments**

- **FR-006**: Production MUST bind a content database, a media bucket and a session store used
  for nothing else. Previews MUST bind a preview twin of each, and MUST NOT bind any production
  database, bucket or namespace. The names are fixed: D1 `dcc-web-content` and
  `dcc-web-content-preview`, R2 `dcc-web-media` and `dcc-web-media-preview`, KV `dcc-web-session`
  and `dcc-web-session-preview`. The database and the buckets are created in the western North
  America location, the same as the existing databases, so all of the site's data sits in one
  region.
- **FR-007**: The questions database and its cache MUST be untouched: the content database is a
  separate database (decision 10).
- **FR-008**: The values EmDash needs MUST be held as follows, and no secret is ever in the
  repository or in client code:

  | Value | Secret? | Production | Previews |
  |---|---|---|---|
  | Encryption key (`EMDASH_ENCRYPTION_KEY`) | yes | Worker secret on `dcc-web` | Previews Base config secret |
  | Access audience tag (`CF_ACCESS_AUDIENCE`) | kept as a secret | Worker secret on `dcc-web` | Previews Base config secret |
  | Site address (`EMDASH_SITE_URL`) | no | committed setting, `https://www.doncoleman.ca` | passed by the preview deploy for each preview's own address |
  | Access team domain | no | committed setting | the same value |

  The audience tag appears in every sign-in token, so it is not strictly secret, but it is
  stored and handled as one in both places. Production and previews MUST carry different
  audience tags and different encryption keys, each generated separately. The hand-off script
  (FR-022a) and the setup check MUST NOT print, log, write to a file or ask for any secret value
  in a way that echoes it; they handle names only, and Don never pastes a secret into chat. The
  walkthrough and the script MUST NOT use the version-level secret or deploy commands
  (`versions secret put`, `versions deploy`), which once wiped every secret on this Worker.
  Nothing is encrypted with the key in this slice, because there are no plugins. If the key is
  lost or exposed, Don generates a new one and puts it in place of the old; `docs/setup.md` says
  how, and says to back the key up before anything is ever encrypted with it.

**Sign-in**

- **FR-009**: The admin MUST use EmDash's Cloudflare Access mode as its only sign-in method, and
  EmDash MUST check the Access token on every admin request. A request with no token, an expired
  token or a token for another audience MUST receive no admin page or data. A change to the
  Access policy takes effect for a signed-in session no later than the end of that Access
  session. Any identity other than the first administrator MUST be given EmDash's lowest role,
  so an identity admitted by mistake cannot publish.
- **FR-010**: On production, an Access application MUST cover `/_emdash` with a policy that admits
  Don alone, and a second, bypass application MUST leave the published-media route open. Public
  pages, resized images and `/api/*` MUST stay open and keep being served from the edge cache
  where they are today. The exact rules:
  - The admin application is on `www.doncoleman.ca` with the path `_emdash`, which covers
    `/_emdash`, `/_emdash/` and every address below it.
  - The media application is on the path `_emdash/api/media/file`, which covers that route and
    every address below it, and nothing else. Access applies the most specific matching path, so
    the media application wins for media files and the admin application for every other address
    under `/_emdash/`. Media listings, uploads and the rest of the media API stay behind the
    admin application.
  - The admin policy admits one email address, Don's, through the identity provider that
    "Previews only" already uses. If that provider is unavailable, nobody reaches the admin,
    which fails safe; Don can still change Access from the Cloudflare dashboard.
  - Any file in the media bucket can be fetched by anyone who has its address, whether or not a
    published entry uses it. This is accepted: Don uploads only what he means to publish, and the
    bucket is empty in this slice.
- **FR-011**: On previews, the existing "Previews only" Access and its service token (since slice
  2) MUST continue to cover every preview page, including the preview admin. The service token
  MUST reach preview pages for the CI crawl and MUST receive no admin data: with the service
  token alone, an admin API address such as `/_emdash/api/content/posts` answers 401 from EmDash,
  not an admin page or data. The production Worker's own `workers.dev` address MUST stay off, and
  every per-version preview address MUST stay behind "Previews only", as since slice 2, so the
  admin is reachable only through `www.doncoleman.ca` under the admin application or through a
  preview behind Access.
- **FR-012**: Don MUST be able to sign in to the admin on production and on a preview, and to
  complete first-time setup on each database as soon as it is first served: the preview database
  on this slice's pull-request preview, before the merge, and production straight after the merge.
  The Access policy admits only Don (and, on previews, the service token) before either is opened.
  **(Don verifies on the deployed site)**
- **FR-012a**: The window between a content database first being served and Don completing its
  setup MUST be bounded by Access, not only by timing:
  - **Who can reach setup.** On production, only Don: the admin application's policy admits his
    one address. On a preview, only Don and the service token; the service token gets no admin
    data (FR-011) and the CI crawl never requests an address under `/_emdash/`, which a unit test
    on the crawl's address list holds.
  - **Access is confirmed before each first serving, not assumed.** Setup-check item 23
    (`admin-access`), including its live check that an anonymous request for `/_emdash/admin` on
    production is sent to Access sign-in, MUST be complete before the branch is first pushed.
    Don runs the same live check again straight after the production deploy, before he opens the
    admin (preview check 6).
  - **How soon.** Don completes setup on the preview database the first time this pull
    request's preview serves it, and on production on the same day as the merge (constitution
    VIII). He approves the pull request only when he can do the production setup that day
    (FR-022c). If he cannot, the production database stays empty behind Access, setup-check item
    24 reports it as not set up, and he completes it when he can; nobody else can reach it in the
    meantime. There is no one else to notify: Don is the only person who can act.
  - **Sample content off.** Setup on each database is completed with "include sample content"
    off, so no demo entry, term or byline reaches either database.
  - **A second setup call is refused.** Once setup is complete, a further setup call MUST be
    refused (EmDash answers `ALREADY_CONFIGURED`) and MUST NOT re-apply the seed (preview check 3,
    FR-026).
- **FR-012b**: If setup is completed by anyone other than Don, or is left half-done, it MUST be
  detected and recovered as follows. The database holds no content in this slice, so recovery
  costs only setup.
  - **Detection.** Setup-check item 24 (`admin-sign-in`) reports a problem unless the database
    has setup complete and exactly one user, with the Admin role. Don also confirms in the admin
    that the one user is his own account (preview checks 1 and 7); the setup check does not read
    email addresses (FR-023).
  - **Wrong identity.** If the user is not Don, or there is more than one user, Don first finds
    why Access admitted them and fixes the policy. He then empties the database (deletes and
    re-creates it under the same name, with the new ID committed through a pull request, or
    through this branch before the merge), clears the matching session store, generates a new
    encryption key for that environment, and completes setup again.
  - **Half-done.** If setup is marked complete but no user exists, Don signs in, and as the first
    identity admitted he becomes Admin. If setup failed partway through applying the seed, so the
    admin does not list the whole model, Don empties the database and runs setup again.
  - **Access found missing or wrong after the production deploy.** Don corrects the Access
    application at once in the dashboard, which takes effect without a deploy. If it cannot be
    corrected at once, he reverts the merge (FR-028), so production serves no admin. Either way he
    then runs setup-check item 24, and applies the wrong-identity steps above if anyone else
    completed setup.
- **FR-012c**: Production setup MUST NOT come before preview setup. Don walks the preview checks
  that need this pull request's preview, preview setup included, before he approves. The merge
  needs his approval (constitution III), so auto-merge, armed on every pull request, cannot land
  the change before he has done them. If he approves without walking one, it is carried as an
  open preview check and walked after the merge; the window stays bounded by FR-012a.

**Headers and content security**

- **FR-013**: Public responses MUST keep the site's header contract and its hash-based CSP with no
  `'unsafe-inline'`. On a server-rendered response outside `/_emdash/`, the site's header contract
  MUST override any header EmDash sets, and EmDash's timing header with query counts MUST NOT be
  sent. The source of truth is the header contract in `public/_headers`. The EmDash headers this
  covers are `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (EmDash's is
  shorter), `X-Frame-Options` (EmDash's is weaker) and `Server-Timing` (removed). On both serving
  paths the result is the same contract: static assets get it from `public/_headers`, untouched by
  EmDash because the Worker does not run for them, and server-rendered responses get it from the
  site's middleware, with the existing test holding the two equal.
- **FR-014**: Responses under `/_emdash/` MUST carry EmDash's own headers and policy, and that
  policy MUST NOT be sent anywhere else. The rule is by path: a response whose path is `/_emdash`
  or starts with `/_emdash/` carries EmDash's headers, the media route included; every other
  response, error responses included, carries the site's contract.
- **FR-014a**: A stored SVG MUST be served so that opening it directly runs no script: EmDash
  serves it as a download with a sandbox content security policy and with content-type sniffing
  off. Don confirms this on the preview with the diagram field (preview check 2).

**No public reads**

- **FR-015**: Public routes MUST NOT read from the content database or the media bucket in this
  slice. A test MUST show it, so that a later change cannot add a read before the backups of
  slice 7 exist. The test runs in the release gate and fails it. It covers the site's own modules
  and the routes EmDash adds by default (its sitemap, per-collection sitemaps and `/.well-known/`
  addresses): those MUST stay unreachable, answering the site's static 404 page, because the
  Worker runs only for `/api/*` and `/_emdash/*`.
- **FR-016**: What a visitor sees MUST NOT change: the visual baselines, the budget figures and the
  public pages' markup stay as they are. Every public page keeps meeting WCAG 2.2 AA (constitution
  X), and this slice changes nothing that could alter that:
  - **Pass criterion.** Every HTML file the build writes for visitors, the 404 page included, is
    byte for byte the same as a build of `main`, with one named exception: on the one page that
    renders the self-assessment, the address of the assessment's loader script changes. Vite moves
    its small preload helper into a file of its own, because the admin's client code now uses it
    too, so the loader gets a new hashed name and imports that file. The loader runs the same
    code, and the page loads one more same-origin file (1.8 KB, 0.9 KB compressed) that holds no
    admin code; as the loader shrinks by the same helper, the page's scripts grow by 68 bytes
    (180 compressed) in total. The budget passes with its thresholds unchanged. Every other file the build writes
    outside `_astro/` (the sitemap, `robots.txt`, the feed, `_headers`, `_redirects`,
    `.assetsignore`, the question sources, the PDFs, the share image) is byte for byte the same,
    and every file `main` writes under `_astro/` is there and unchanged apart from that loader.
    Equal HTML means the same markup, landmarks, headings, focus order and language. Unchanged
    visual baselines and budget figures mean the same styles and contrast. Together with the
    automated accessibility checks running unchanged (SC-003), that is sufficient evidence; no
    other accessibility evidence is expected. Any other difference is removed, not accepted. The
    result, with the exception above, is recorded in the pull request body.
  - **No EmDash output in public HTML.** No script, stylesheet, style hash, font, meta tag,
    heading or `lang` change from EmDash or from the React integration appears in public HTML,
    on either serving path, and no public page loads any of the admin's client files, directly or
    through an import (contracts/configuration.md P1, P2). Astro keeps one list of style hashes
    for the whole build and puts it in every page's policy, so a stylesheet small enough to be
    inlined on the admin page would put its hash on every public page. Stylesheets are therefore
    never inlined (`build.inlineStylesheets: "never"`, A8); no public page had an inlined
    stylesheet, so public HTML does not change.
  - **What the build adds beside the public pages.** The admin is served from static files, so
    its client code (52 scripts, two stylesheets, and the preload helper above) is written under
    `_astro/` and deployed with the site. Those files are EmDash's open-source admin bundle and
    hold no secret and no content; they are reachable without sign-in, like every `/_astro/` file,
    because Access covers `/_emdash/*` only, and they carry the same `/_astro/*` header rules. The
    build also writes 23 full-size originals of the site's content images beside their resized
    copies: one server-rendered route makes the build a server build, and in a server build Astro
    keeps every image the Worker bundle imports. No page links to them, and they are deployed
    (Wrangler uploads everything under `dist/client` except `.assetsignore`, which names only
    `wrangler.json` and `.dev.vars`). Each is byte for byte a file already published in the
    public repository, so nothing new is disclosed. Removing them is follow-up work.
    **Correction after the first production deploy (2026-12-02):** this holds for previews and
    local builds only. A production build also runs the older step that removes every file under
    `_astro/` that no built file names (`src/lib/prune-unreferenced-assets.ts`, from the
    portfolio work), so production does not serve the originals. That step also removed the
    admin's entry scripts and stylesheets, which only the server code names, and the admin could
    not load on production. The step now keeps a script or stylesheet that the server code names.
    It still removes pictures that only the server code names, so a draft's pictures are never
    served. No comparison in this feature was run on a production build, which is how this was
    missed; a build test now checks a production build.
  - **Privacy.** The privacy policy MUST NOT change, because nothing about visitors is collected
    or stored. This rests on tests, not assertion: the privacy page is in the HTML comparison, and
    the no-reads test (FR-015) shows that no public route reaches the CMS. The content database,
    the session store and the activity record hold only Don's own admin account, his sessions and
    a record of his admin actions, and no visitor identifier ever enters them. Sessions expire as
    EmDash sets them; the activity record is kept as EmDash keeps it. A retention rule for Don's
    own admin data is out of scope.

**Content model**

- **FR-017**: The full content model MUST be committed as a seed that holds the model only
  (collections, fields, taxonomies and menus, with no entries and no fixture content), together
  with a description of every collection and field in plain language. The seed MUST be in place
  before the first production request that sets up the content database. For each field the
  description gives its purpose, which template reads it and where it shows, what happens when
  it is empty, and the rule it carries or the lost rule it had. Where fields have similar jobs
  (a post's summary, a page's or story's description, a story's problem line, a career step's
  scope), it says how they differ. Every one of the six collections has comments off,
  scheduling off and search off, and keeps EmDash's edit locking; the seed test checks each
  collection, not a default. The two taxonomies are EmDash's own Categories (`category`) and Tags
  (`tag`), each attached to posts and projects, and the seed adds no taxonomy of its own
  (clarification of 2026-12-02). The two taxonomies and the two menus are seeded with no terms and
  no items (they are filled in slices 8 to 10), and a later template MUST NOT fail when a taxonomy
  or menu is empty (constitution VI).
- **FR-018**: The model MUST give a home to everything authored that moves in slices 8 to 11
  (decision 1), as listed under Key Entities, and MUST NOT model the self-assessment definition
  (decision 1), topic styling, topic descriptions and series flags (decision 12), series images
  or blog settings, which stay in code. Redirects and former addresses are not content: they stay
  in `public/_redirects` and move to Astro's redirect configuration in slice 9.
- **FR-019**: Where an EmDash field rule can check something on save (required, length, pattern,
  range, unique, a fixed list of options, a repeater's number of items), the model MUST carry the
  rule that today's file schema enforces for that field. Lengths are counted as today's schema
  counts them, in characters of the text, and every limit (120, 140, 160, 200, 300) is today's.
  Rules that span fields or entries, or need code, are not carried. The model description lists
  each lost rule, numbered, with its collection and field and the roadmap item it falls under
  ("Functionality that may be lost", items 1 to 4), so the total can be counted. Among them:
  - Kept: a reading path's one to five items, as the repeater's item limits.
  - Lost: a project story's one to four themes (themes are terms in Tags, and EmDash has no
    rule on how many terms an entry has), at least one topic on a post, alt text on every
    image, no level-1 heading in a body, and every cross-entry rule.
- **FR-019a**: For each lost rule the description MUST name what covers it now: the template
  that tolerates content breaking it (constitution VI: it leaves out what it cannot use and
  renders the rest), Don's care when editing, or nothing. The template work is in slices 8 to 11
  and is recorded as follow-up below. In particular:
  - **Alt text.** EmDash stores alt text on the image but cannot require it, so an image can be
    saved without it. Content does not move in this slice, so no image is at risk yet. The
    description records the loss, and slices 8 (posts), 9 (pages) and 10 (project stories) each
    decide how their templates and checks keep public images meeting WCAG 2.2 AA.
  - **Heading levels.** No level-1 heading in a body is lost; slice 8, which renders bodies
    first, decides how the renderer or template handles one.
  - **Theme count.** A story with no theme or more than four is drawn by slice 10's template
    without failing.
- **FR-020**: EmDash's scheduled-publishing job MUST be left off: the Worker gains no Cron Trigger,
  and the setup check keeps reporting any cron as a problem. Don publishes by hand; scheduling is
  follow-up work if he wants it.
- **FR-021**: The model baseline that EmDash generates from the model MUST be committed beside the
  seed, so that a later model change shows as a diff in a pull request. A unit test MUST hold the
  seed, the description and the generated baseline equal: every collection and field in any one
  of them appears in the other two. The test compares the committed files only; it cannot see a
  live database whose model was changed by hand. Detecting that drift belongs to the routine for
  changing the model, which slice 7 writes (follow-up below).

**Setup walkthrough and setup check**

- **FR-022**: The setup walkthrough and `docs/setup.md` MUST take Don through creating each new
  resource and its preview twin, setting the secrets and the preview base configuration, creating
  the two production Access applications and their policy, and completing first-time setup on both
  databases, in an order that puts Access in place before any content database is first served.
  Don runs it partway through this slice's build, before its pull request's preview is checked, so
  the resource IDs are committed in the same pull request. The order, and why each step comes
  where it does:
  1. The two production Access applications, so the admin is protected before anything can serve
     it.
  2. The six resources, so their IDs exist to commit.
  3. The secrets, because a production deploy fails while a required secret is missing.
  4. The IDs committed, and setup-check items 19 to 23 complete, so the configuration names real
     resources and Access is confirmed (FR-012a).
  5. The first push: the preview builds and first serves the preview database, and Don completes
     its setup.
  6. Don's approval and the merge: production deploys and first serves the production database.
  7. Production setup, straight after, on the same day.

  The walkthrough's dashboard steps are written from Cloudflare's current documentation, and
  each names the documentation page and the date it was read, so a step can be checked again if
  the dashboard changes. The walkthrough skill, `docs/setup.md` and the setup check MUST describe
  the same items: the existing drift test holds `docs/setup.md` equal to the setup-check
  registry, and pull request review holds the walkthrough skill to both.
- **FR-022a**: The build MUST pause exactly once for Don, at the hand-off.
  - **Entry.** Everything that does not need a real resource is built and tested locally with
    placeholder IDs, and the changed-paths tier is green except for the one test that requires
    real IDs. That test is not skipped or weakened: it stays red only on the local machine,
    before anything is pushed, so CI never runs while it is red (constitution II).
  - **What Don does.** He creates the two Access applications in the dashboard, then runs one
    guarded script. The script refuses to start, with a plain message and before changing
    anything, unless it is run from the repository root, on this branch, signed in to the
    account named in `setup/config.json`, and on the `.nvmrc` version of Node. Each of its steps
    is safe to run again: it creates a resource only if it does not already exist, and putting a
    secret replaces the previous value.
  - **What comes back.** The four D1 and KV IDs and the Access team domain, none of them secret,
    which go into the committed configuration. The secrets (FR-008) go only to Cloudflare.
  - **Exit.** The four IDs are committed, setup-check items 19 to 23 report complete, and the
    real-IDs test is green.
  - **Nothing is pushed before the exit**, so no preview of this branch can exist before Access,
    the resources and the secrets do.
- **FR-022b**: If the hand-off script stops partway, nothing MUST be left in a state that is
  unsafe or hard to finish. The script stops at the first step that fails, says which step it
  was, and deletes nothing it has made. Don fixes the cause and runs the script again, and it
  completes only what is missing. The setup check names whatever is still missing, for example
  a secret set for production but not for previews (item 22). A partial run exposes nothing,
  because no configuration names the new resources until the IDs are committed.
- **FR-022c**: The pull request body MUST list the preview checks under their own heading and say
  which must be done before approval (those that need the preview, preview setup first) and
  which straight after the merge. Don approves only after the first group, and only when he can
  complete production setup the same day. An open preview check does not hold back auto-merge
  (CLAUDE.md "Merging"); an item still open at the merge is walked after it, and the slice is not
  done until every item has a recorded result (FR-034).
- **FR-023**: The setup check MUST gain an item for each of: the content database, the media
  bucket and the session store (each with its twin), the EmDash secrets, the production Access
  applications, and admin sign-in, each reporting present or missing with a plain instruction.
  Each item's pass and fail conditions are in `contracts/setup-items.md`.
  - **Phase.** The admin sign-in item belongs after the merge, so it does not block the items
    before it.
  - **Permissions.** The read-only token gains three read permissions (R2, KV, and Access
    applications and policies). Don adds them during the walkthrough, and the check reports
    "could not check" with that instruction while they are missing.
  - **No personal data.** The setup check reads names, counts, states and roles only. It never
    reads an email address or another personal detail from the content database or from Access.
  - **What it cannot confirm, and what closes the gap.** It cannot read secret values, so
    `docs/setup.md` tells Don that the two audience tags and the two keys must differ and where
    each comes from. It does not read who is admitted by the Access policy, so the walkthrough
    has Don check the policy's one address himself. It cannot tell whether the one administrator
    is Don, so Don confirms that in the admin (FR-012b).
- **FR-024**: The old preview Worker (`dcc-web-preview`, kept until slice 3) MUST NOT serve a
  reachable admin without sign-in and MUST NOT bind a content database.
  - **Checked by** the configuration test, which holds that its environment binds no content
    database, bucket or session store.
  - **Why it cannot be built from this branch.** Its Workers Builds have been off since slice 2,
    so it keeps serving its last build from before EmDash, which has no admin route. Even if this
    code were deployed to it by hand, no content database is bound, so every admin route would
    fail.
  - **How long.** The remaining exposure, its open addresses serving that old build, lasts until
    slice 3 (#216) retires the Worker. That issue tracks it. `docs/setup.md` and the walkthrough
    name the exposure until then.

**Measurement and dependency care**

- **FR-025**: An admin save and a publish MUST be re-measured on production on Workers Free with
  the installed release, and the CPU time and query counts recorded in the roadmap. If Cloudflare
  refuses either, the record says so and names Workers Paid ($5 a month) as the step taken or
  proposed. **(Don verifies on the deployed site)**
  - **The trigger is a refusal, not a figure.** The spike measured a save at 37 to 56 ms of CPU
    and 46 to 47 queries, and a publish at 45 ms and 51 queries, against Free's 10 ms and 50
    queries a request, and Cloudflare refused neither. Going over those figures is expected and
    is recorded, not acted on. A refusal is a request whose outcome shows the CPU limit was
    exceeded, or a D1 error for too many queries in one request.
  - **Method.** On the production database with only the model in it, Don saves one throw-away
    post once, then publishes it, each alone in a quiet minute. He reads each request's CPU time
    and outcome from the Worker's live log and the minute's read and write queries from the
    database's metrics, then deletes the post. Quickstart preview check 8 gives the commands.
  - **A refused save.** Don treats a refused request as not saved: he reloads the entry and
    records what was kept, if anything. The post is a throw-away, so nothing is lost.
  - **The fallback.** Don moves the account to Workers Paid in the dashboard (constitution VIII
    allows this with no amendment). The follow-up pull request that records the measurement
    (FR-034) records the move and states the new monthly cost, $5.
  - **What it does not cover.** It measures the admin only, which is the only Worker work this
    slice adds, because every public page stays a static file. Whether public pages rendered on
    request stay inside Free begins with slice 8 and is measured there.
- **FR-026**: The spike's re-test items MUST be re-run on the installed release and recorded: that
  the account step in Access mode offers no passkey sign-up, whether the service token can still
  complete the setup step, and the admin working under its own policy.
  **(Don verifies on the deployed site)**
- **FR-027**: Dependency alerts MUST cover the new packages (the roadmap's mitigation for the
  larger attack surface, "Functionality that may be lost" item 24). Dependabot security alerts
  read the lockfile, so they cover the new packages once installed; the packages are pinned to
  exact versions under the package age rule (FR-001). An open alert is handled as the Security
  Baseline says: fixed or explained in a reviewed pull request, raised by an agent and approved
  by Don.

**Rollback and recovery**

- **FR-028**: Each stage MUST have a stated way back. No public page depends on the content
  database in this slice, so a way back never touches what visitors see.
  - **Before the push.** Nothing is public. To abandon, Don deletes the six resources, the
    secrets and the two Access applications, or leaves them for a later attempt.
  - **After a failed preview check.** Fix on the branch and push again. The preview database
    holds no content, so it can be emptied and set up again (FR-012b).
  - **After the merge.** Revert the pull request; production goes back to the slice 4 build,
    which serves no admin. The resources, secrets and Access applications stay. The Access
    applications are kept in place while any build that serves the admin could be deployed;
    removing or narrowing them is done only after the revert is live, because without them a
    redeployed admin would be open.
  - **Re-merging after a revert.** A production database that was already set up stays set up,
    and the seed is not applied again. If the model changed in between, Don either empties the
    database and sets it up again (it holds no content before slice 8), or applies the change by
    the routine in constitution VIII.
- **FR-029**: If the release gate fails after the real IDs are committed, the agent fixes the
  cause on the branch and the resources are kept; only a reason to abandon the slice leads to
  deleting them (FR-028).
- **FR-030**: A mistake in the model (a wrong field, type or rule) MUST be corrected in a pull
  request that changes the seed, the description and the baseline together. While a database
  holds no content (until slice 8), Don applies the correction by emptying that database and
  running setup again, preview first. Once it holds content, the correction goes through the
  model-change routine in constitution VIII instead. What happens to existing entries when a
  field is added, renamed or removed is part of that routine, which slice 7 writes; nothing in
  this slice depends on it, because no entry exists.
- **FR-031**: Backups and a proven restore arrive in slice 7. Until then, losing either content
  database costs only setup, because it holds only the model and Don's account.

**Cost**

- **FR-032**: The slice MUST add $0 a month. The pull request body states the expected cost, $0,
  and the fallback, Workers Paid at $5 a month, which stays inside the constitution's $13
  ceiling. The expected use against each free allowance:

  | Product | Free allowance | Use in this slice |
  |---|---|---|
  | D1 | 10 databases; 5 million rows read and 100,000 written a day | 4 databases (2 new), the model only |
  | R2 | 10 GB stored; 1 million writes and 10 million reads a month | 2 empty buckets |
  | KV | 1,000 writes and 100,000 reads a day | a few writes per admin sign-in |
  | Access (Zero Trust Free) | 50 users | 1 user, Don; the service token is not a user |
  | Workers Free | 100,000 requests a day; 10 ms CPU and 50 queries a request | admin requests only (FR-025) |
  | Images | 5,000 transformations a month | none until slice 8 |

  No second identity is admitted, so the Access user count stays at one.

**Admin accessibility**

- **FR-033**: The admin is EmDash's own interface, used only by Don after sign-in, and is outside
  the WCAG 2.2 AA standard (constitution X, "These standards are for public pages"). The Access
  sign-in page is Cloudflare's, which Don has used for previews since slice 2, and is outside it
  too. Neither may weaken a public page (FR-014, FR-016). If Don finds an admin barrier, he
  records it with the preview check results. It blocks the slice only if it stops him from
  completing setup, a save or a publish; otherwise it becomes a follow-up issue. The one open
  route under `/_emdash/` serves media files, not pages; the accessibility of an image is set by
  the public page that shows it (FR-019a).

**Records and follow-up**

- **FR-034**: Every item marked "Don verifies on the deployed site" MUST have a recorded result
  before the slice is called done. The preview checks are ticked in the pull request body. The
  measurement (FR-025) and the re-tests (FR-026) are recorded in `docs/emdash-roadmap.md` under
  slice 5, in a docs-only follow-up pull request the agent opens once Don reports the production
  results. That pull request is part of this slice.

### Key Entities *(include if feature involves data)*

Each collection below is designed in this slice and filled in a later one. The model description
gives each field's purpose and rules; the lists here say what each collection must hold.
"Draft" and "published" are EmDash's own states and replace today's `draft` and `visible` flags.
Posts, pages and project stories have addresses, so they also have EmDash's preview links and its
SEO fields. Career steps, reading paths and Now have no address of their own: they keep the draft
and published states, but a draft there is seen only in the admin, and they have no SEO fields
because no page is theirs alone. Rules marked "lost" below are listed under FR-019.

- **Post** (filled in slice 8): title, address slug, summary, date, optional updated date (not
  before the date: lost), topics (one or more, from EmDash's Categories; the count is lost),
  optional feature image with alt text and optional caption, featured flag, and one body of prose
  and built-in blocks. SEO fields are EmDash's own. The `date` field is the date shown on the post
  and the one posts are sorted by; EmDash's own publish date records when Don pressed Publish, is
  not shown, and may differ. The featured flag marks a post for the home page's featured spot and
  its "Featured" mark; how many show and where is decided by templates and blog settings in code.
- **Page** (slice 9): title, description, full address as a unique path that may be nested and
  must not clash with a code route, a template choice (default, home, About, contact), optional
  sharing image with alt text, optional feature image with caption, the home intro (photo with alt
  text, name, tagline, short bio, a main link and an optional second link, each a label and an
  address), the contact page's note, and the body. About's body is split in two around the career
  timeline, so a page has a second body used only by that template; the template places the
  timeline between the two bodies, beside them and never inside one (decision 15).
  - **Address.** An entry's slug cannot hold a slash, so the slug is only the entry's unique name
    in the admin (for example `privacy-tempo`); the `path` field is the address. A path must not
    start with a reserved first segment: `writing`, `projects`, `api`, `files` or `404`, which are
    today's top-level code routes and public folders. A path can never begin with `_`, so
    `/_emdash/` and `/_astro/` cannot be taken. The list is held in one constant, and a test holds
    it equal to the top-level entries of `src/pages/` and `public/` whose names (without the
    file extension) could be a path segment, plus `api`, the Worker's own route.
  - **Templates.** `default` draws the title, description, feature image and body. `home` also
    draws the intro fields, leaving out any that are empty. `about` also draws the career
    timeline and then the second body. `contact` also draws the contact form and the contact
    note; the form and the privacy link stay template markup. A template ignores the fields it
    does not use.
- **Project story** (slice 10): the short form (title, slug, problem as one sentence of at most 140
  characters, description, one to four themes from EmDash's Tags (the count is lost),
  status from `shipped`, `experiment`, `in-progress` or `retired`, date, the list picture with alt
  text and an optional diagram description, an optional sharing picture, an optional demo link on
  drc.dev with a title, an optional stand-in link with a label, an optional source link, an
  optional invitation sentence, and for a retired project either a relation to the project that
  replaced it or a name with an optional link), one image field that accepts SVG so the diagrams
  can be uploaded, and one body. The four parts are plain headings and the comparison a plain
  table inside the body; a reusable section holding them is content for slice 10, not part of the
  model.
  - **One sentence.** The problem line keeps today's rule unchanged: it ends with `.`, `?` or `!`,
    and contains no `.`, `?` or `!` followed by a space. A decimal such as 1.5 passes; an
    abbreviation followed by a space, such as "e.g. this", is refused, as it is today.
  - **Pictures.** The list picture accepts the usual image types and not SVG; a diagram used as
    the list picture is uploaded as PNG. The diagram field is the only route for an SVG into the
    media library, from where the diagram is placed in the body. Pictures beside the parts are
    images placed in the body. The diagram description stays optional because today it is needed
    only when the list picture is a diagram, a rule between two fields that EmDash cannot
    express; it is a lost rule, and the alt text remains the picture's short text alternative.
  - **Replacement.** If EmDash's validator refuses a relation from a story to another story, the
    fallback is a text field holding the replacement's slug, resolved by the template, and the
    description records which form was used.
- **Career step** (slice 11): role, organisation, start month, end month or "present" (not before
  the start: lost), scope, optional decision, what changed, wish and next move, optional lists of
  achievements and leadership items, optional awards (name, year, optional https link), optional
  related posts, and a volunteer flag.
  - **Months.** Start is a month written `YYYY-MM`; end is `YYYY-MM` or the word `present`. Both
    are text with a pattern, not dates, because a career step names a month and not a day, and
    "present" is not a date.
  - **Order.** Steps have no position field. They are ordered as today, newest start month first,
    and the newest is the current role. Related posts are listed in the order the relation keeps;
    slice 11 decides whether its template orders them by date instead.
- **Reading path** (slice 11): title, one-sentence description of at most 160 characters,
  position from 1 to 4, and an ordered list of one to five items (kept as a rule), each a post or
  a project story. Each item is a kind (post or project) and the entry's slug, because one
  reference field can point at only one collection and a path mixes the two in an order that
  matters. The accepted cost: the editor types the slug instead of picking from a list, and a
  renamed entry is not followed. The template drops an item it cannot resolve and shows the rest.
- **Now** (slice 11): the updated date, the four one-line topics (working on, reading, MBA
  research, AI experiments; each at most 200 characters), and the "open to" sentence with a
  required link label. The template always links the label to the contact page, so the link's
  target is code and cannot be broken; the label must say where it goes (today "Get in touch"),
  which is Don's care when editing. One entry is expected; the model cannot enforce it.
- **Categories** (EmDash's built-in `category` taxonomy, on posts and projects, used from slice
  8): holds the post topics. One term per topic, whose slug is the topic's address and equals the
  topic's id in the site's code. Colours, descriptions and series flags stay in the site's code
  (decision 12) and are looked up by that slug; slice 8 creates one term per topic in the code.
  Categories can have parent terms, as EmDash builds them; the topics use none.
- **Tags** (EmDash's built-in `tag` taxonomy, on posts and projects, used from slice 10): holds
  the project themes. One term per theme, each with one spelling (its label) and one address (its
  slug). Project stories pick their themes from it, and the Projects page's tags and filter read
  from it. It replaces today's free-text themes and their spelling-variant matching.
- Both taxonomies are on both collections, so the CMS does not stop a post having a tag or a
  project having a category (clarification of 2026-12-02). Post templates read categories only
  and project templates read tags only.
- **Menus** (slice 9): a header menu and a footer menu, which replace today's menu settings on
  pages and the two settings-only landing files. The Writing and Projects pages are code routes,
  which keep their own heading and description; the menu item supplies only the menu label.
- **Media**: pictures placed in entries, held in the media bucket. Each picture's alt text and
  caption are stored with the image where it is used. Today's images move with their collections
  in slices 8 to 10; none moves in this slice.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Don signs in to the admin on production and on one preview and sees every collection
  of the model in each: on this slice's preview before the merge, and on production straight after
  it. **(Don verifies on the deployed site)**
- **SC-002**: A request to any admin address other than published media, from someone the Access
  policy does not admit, reaches no admin page or data on production or on a preview (0 of the
  addresses tried). **(Don verifies on the deployed site)**
- **SC-003**: The budget, CSP, header-contract, visual, accessibility, API and end-to-end checks
  pass with no change to any threshold or baseline. The automated accessibility check runs on
  every page template with unchanged rules and no new exemption, and the HTML comparison of
  FR-016 finds no difference other than the one it names.
- **SC-004**: No public route reads from the content database or media bucket, shown by a test
  that runs in the release gate.
- **SC-005**: Every collection and field in the committed seed appears in the model description
  and in the generated baseline, and every field of today's file collections has a home in the
  model or a recorded reason not to. The file collections compared are posts, pages, the two
  landing files, project stories, career steps, reading paths and Now; the self-assessment stays
  in code (FR-018). A test reads each schema's fields and finds each one in the description's
  table of where today's fields go.
- **SC-006**: The setup check reports each new resource, secret and Access application, and is
  green once Don has finished the walkthrough.
- **SC-007**: A save and a publish on production are measured and recorded, and the site's
  recurring cost stays $0 a month unless Cloudflare refuses one, in which case the record states
  the $5 a month fallback (FR-032). **(Don verifies on the deployed site)**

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
- The admin API's cross-origin and forged-request protection is left to EmDash's defaults. Every
  admin request must carry a valid Access token for the admin's audience, which a page on another
  origin cannot supply, and the site adds no cross-origin rule of its own.

### Out of scope (follow-up work)

- The fixture seed, the seeded test server and the migration scripts: slice 6 (#219).
- Backups, the restore drill and copying content between environments: slice 7 (#220). Until
  then no public page reads from the CMS.
- The routine for changing the model once entries exist, including what happens to entries when
  a field is added, renamed or removed and how a live database that drifts from the committed
  baseline is found: slice 7's `docs/operations.md` (#220).
- Moving posts, pages, project stories, career steps, reading paths and Now, and the templates,
  route caching, purge on publish, site renderer for the table block and image widths that come
  with them: slices 8 to 11 (#221 to #224). Each of those slices also owns the template side of
  the lost rules (FR-019a), recorded here so it is not forgotten:
  - Slice 8 (#221): how a post image without alt text is kept off a public page or caught, how a
    level-1 heading in a body is handled, and whether the built-in table, code and image blocks
    pass the accessibility check or need a site renderer (constitution IV); and measuring public
    pages rendered on request against Workers Free.
  - Slice 9 (#222): the same alt-text question for page images; redirects moved to Astro's
    configuration.
  - Slice 10 (#223): the same for project pictures and diagrams; a story template that copes
    with no theme or more than four.
  - Slice 11 (#224): a Now template that copes with no entry or several, and career and reading
    path templates that drop what they cannot resolve.
- Where the function of each of today's 13 body components lands (template, built-in block or
  dropped): decision 15 and slices 8 to 10.
- Retiring `dcc-web-preview`: slice 3 (#216).
- The 23 unlinked full-size image originals that a server build keeps (FR-016). Production does
  not serve them, because the production build removes them (see the correction under FR-016);
  previews do. They
  leave the build as the content images they copy move to the media bucket (slices 8 to 10); any
  left after that, such as the portrait under `src/assets/`, needs its own fix, and Don may ask
  for one sooner. One of them, a project screenshot, still carries its capture date and
  the word "Screenshot" in its metadata, in the repository as well as in the build.
- An agent token and any MCP or CLI drafting: slice 13 (#226).
- The reusable section that gives a new project story its four headings and table: content work in
  slice 10.
