# Feature Specification: Read the SEO panel

**Feature Branch**: `058-seo-panel-read`

**Created**: 2026-12-09

**Status**: Draft

**Input**: Item E1 of `docs/complexity-review.md` ("E. Content model and EmDash built-ins"): "Read the SEO
panel. Title, description, share image, canonical and noindex come from the panel, with today's fallbacks. A
noindex entry leaves the sitemap. Remove `description` and `share_image` from pages and projects." (−4 fields.)
Section E's order applies: the code learns to read the built-in, Don moves the values in the admin (14
descriptions), and the old fields are removed last. Don applies every model change, on the preview database
first, with `scripts/operations/model-change.ts` (`remove-field`), which he runs himself.

## Context and fixed decisions

Don settled these on 9 December 2026. They are constraints, not open questions:

1. **The site reads the SEO panel.** The panel is not switched off. (The review's finding 1: the panel is on and
   unread, which is the one wrong state.)
2. **Panel values arrive only on a single-entry read**, never on a list read, so a page that is found by a list
   read takes a second, single-entry read. Checked against the installed EmDash 1.7.0: the loader folds the
   `_emdash_seo` row into the single-entry query only (`loadEntry`); `loadCollection` carries no SEO values. The
   decision stands as recorded.
3. **Don moves the 14 descriptions** into the panel himself, in the EmDash admin. Agents never sign in to the
   admin and never edit content (constitution Principle II, `CLAUDE.md` "Content"). The pipeline stops and
   asks Don before this step.
4. **Don runs every model change himself**, with `scripts/operations/model-change.ts remove-field`, on the
   preview content database first (Principle V). The pipeline stops and asks before any model change.
5. **A full local gate needs Don's go-ahead.**

### What the tree does today (checked on `origin/main` at e43a0baa)

- The SEO panel (`supports: "seo"`) is on for posts, pages and projects, and off for career steps, Now and
  reading paths (`seed/seed.json`).
- No code reads the panel. Every public page's head metadata is drawn by one component from props, with site
  defaults: the document title is "<title> · <site name>" (the site name alone on the home page); the
  description defaults to the site description; the share image defaults to the site's default picture with its
  alt text; the canonical link and `og:url` default to the requested address; `noindex` defaults to "this is a
  preview environment".
- Posts: description is the `summary`; share image is the feature picture at sharing size, else the site
  default; a draft or a signed preview is `noindex`. Read by a single-entry read.
- Projects: description is `description`, else `problem`; share image is `share_image`, else the site default;
  a signed preview is `noindex`. Read by a single-entry read.
- Pages: description is `description`, else the site default; share image is `share_image`, else the site
  default; the canonical is the page's own `path` (so a signed preview link names the public address); a signed
  preview is `noindex`. A public page is found by a list read filtered on `path`, so it carries no panel values
  today; a signed preview uses a single-entry read.
- The sitemap is the site's own (`/sitemap.xml`), built from list reads of pages, posts and projects. It
  replaces EmDash's built-in sitemap routes. EmDash's own sitemap leaves out noindex entries; the site's has no
  way to know about noindex, because list reads do not carry it.
- `description` and `share_image` exist on pages (17 fields) and projects (19 fields). Reading paths also have a
  `description`; it is drawn on the home page and is not part of this item.
- No template draws a page's `description` on the page itself; it is used only in the head.

## Clarifications

### Session 2026-12-09

- Q: When an entry's SEO panel canonical names a different address, should the sitemap still list the entry's own
  address? → A: No. An entry whose panel canonical, once resolved, names an address other than its own public
  address (on this site or another) is left out of the sitemap, and nothing is listed in its place.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - What Don types in the SEO panel reaches search engines and share cards (Priority: P1)

Don opens a post, page or project in the admin, fills in the SEO panel (title, description, image, canonical
address, or "hide from search engines") and publishes. A search engine or a link preview that reads the page
sees those values. Where a panel field is empty, the page shows exactly what it shows today.

**Why this priority**: The panel is on and does nothing, so anything typed there is silently lost. Reading it is
the core of the item, and it must land before any value moves into it.

**Independent Test**: On the seeded site, give one post, one page and one project panel values and leave another
of each with an empty panel; request each and compare the head metadata with the expected values and with
today's output.

**Acceptance Scenarios**:

1. **Given** a published page whose panel description is set, **When** a visitor requests the page, **Then** the
   description meta tag and the share description carry the panel's text, not the page's `description` field.
2. **Given** a published post, page or project whose panel is empty, **When** it is requested, **Then** its
   title, description, share image, canonical link and robots tag are byte-for-byte what they are today.
3. **Given** an entry with a panel title, **When** it is requested, **Then** the document title is the panel
   title followed by " · " and the site name, the share title is the panel title, and the heading on the page
   is still the entry's own title.
4. **Given** an entry with a panel image, **When** it is requested, **Then** the share image is that picture,
   with alt text.
5. **Given** an entry with a panel canonical address, **When** it is requested, **Then** the canonical link and
   `og:url` name that address.
6. **Given** a published entry marked noindex in the panel, **When** it is requested, **Then** the page carries
   a robots `noindex` tag.

---

### User Story 2 - A noindex entry leaves the sitemap (Priority: P1)

Don marks a post, page or project noindex in the panel and publishes. The site's sitemap stops listing its
address, so the sitemap never points a search engine at a page that asks not to be indexed.

**Why this priority**: A sitemap that lists a noindex page sends search engines a contradictory signal; it is
part of what "read the panel" means in the row.

**Independent Test**: On the seeded site, mark one post, one page and one project noindex and check that
`/sitemap.xml` lists none of their addresses and still lists every other address it lists today.

**Acceptance Scenarios**:

1. **Given** a published post, page or project marked noindex, **When** the sitemap is requested, **Then** its
   address is absent.
2. **Given** no entry is marked noindex and no panel canonical names a different address, **When** the sitemap is
   requested, **Then** it lists the same addresses it lists today.
3. **Given** a noindex post, **When** the writing listings, topic pages, feed and home page are requested,
   **Then** the post is still listed there (noindex is about search engines only).
4. **Given** a published post, page or project whose panel canonical names a different address, on this site or
   another, **When** the sitemap is requested, **Then** the entry's own address is absent and no address is
   listed in its place.
5. **Given** a published entry whose panel canonical names its own public address, **When** the sitemap is
   requested, **Then** its address is still listed.

---

### User Story 3 - Don moves the descriptions into the panel (Priority: P2)

With the site already reading the panel and falling back to the old fields, Don copies each page's and each
project's description into its SEO panel in the admin and publishes. Nothing changes for a visitor, because the
panel now holds the same text the fallback showed.

**Why this priority**: The old fields can only go once their values live in the panel. It is Don's step, done in
the admin, and the pipeline waits for it.

**Independent Test**: After Don's step, request each page and project on the live site and check that its
description is unchanged from before the move.

**Acceptance Scenarios**:

1. **Given** stage 1 is live and Don has filled the panel description of a page, **When** the page is requested,
   **Then** the description shown is the panel's, and identical to what was shown before.
2. **Given** the pipeline reaches this step, **When** it runs, **Then** it stops and asks Don, and makes no
   change in the admin itself.

---

### User Story 4 - The four duplicate fields are gone (Priority: P3)

Once the panel holds the descriptions, `description` and `share_image` are removed from pages and projects. Don
no longer sees two places for the same value in the admin, and the content model, its committed baseline, the
generated types, the fixtures and the docs agree.

**Why this priority**: It is the clean-up that gives the item its −4 fields; it depends on stories 1 and 3.

**Independent Test**: After removal, the committed model baseline has no `description` or `share_image` on pages
or projects, the seeded site still draws every page and project with the expected head metadata, and the
fallbacks no longer mention the removed fields.

**Acceptance Scenarios**:

1. **Given** the fields are removed, **When** a page with an empty panel description is requested, **Then** its
   description is the site default.
2. **Given** the fields are removed, **When** a project with an empty panel description is requested, **Then**
   its description is its `problem`.
3. **Given** the pipeline reaches the removal, **When** it runs, **Then** it stops and asks Don to run
   `remove-field` on the preview database first, and runs no model change itself.

---

### Edge Cases

- A panel field holds only whitespace: treated as empty, so the fallback applies.
- A panel image names a picture that no longer exists or cannot be sized: the page still draws, and the share
  image falls back as if the panel image were empty (Principle V: a template does not fail on content it cannot
  use).
- A panel canonical address is a path rather than a full address: it is resolved against the site's own
  address.
- A signed preview of a draft: EmDash's panel values are not revisioned and belong to the entry, so a preview
  shows the live panel values; the preview stays `noindex` whatever the panel says, and a page preview keeps the
  page's public path as canonical unless the panel names one.
- An entry has no panel row at all (never opened in the panel): treated as an empty panel.
- The panel says "index" (noindex off) on a preview environment or a draft: the page stays `noindex`; the panel
  can add `noindex`, never remove one the site sets.
- The second read for a page fails: the page answers the error page, as a failed read does today, and never
  draws with half its metadata.
- The not-found and error pages, the listing pages, the wayfinder and other pages that are not a single entry:
  unchanged; they have no panel.

## Requirements *(mandatory)*

### Functional Requirements

**Reading the panel (stage 1)**

- **FR-001**: Every published post, page and project MUST draw its head metadata from its SEO panel where a panel
  field is set, and from today's source where it is empty.
- **FR-002**: The document title MUST be the panel title followed by " · " and the site name when the panel title
  is set, and today's title otherwise; the share title MUST follow the same rule without the suffix. The visible
  heading of the entry MUST NOT change.
- **FR-003**: The description (meta description and share description) MUST be, in order: the panel description;
  then for a post its `summary`, for a page its `description` field while that field exists, for a project its
  `description` field while that field exists and then its `problem`; then the site default.
- **FR-004**: The share image MUST be, in order: the panel image; then for a post its feature picture, for a page
  or a project its `share_image` while that field exists; then the site default. Every share image MUST carry
  alt text: the picture's own alt text where the site has it, else the entry's title (the site default keeps its
  own alt text).
- **FR-005**: The canonical link and `og:url` MUST name the panel canonical address when it is set, resolved
  against the site address when it is a path; otherwise they MUST be what they are today (a page's own path, a
  post's or project's requested address).
- **FR-006**: A published entry marked noindex in the panel MUST carry a robots `noindex` tag. The panel MUST NOT
  remove a `noindex` the site sets today (preview environments, drafts and signed previews).
- **FR-007**: A public page MUST obtain its panel values through a single-entry read after the page is found
  (decision 2). A failed second read MUST be treated like a failed first read (the error page, never cached).
- **FR-008**: With every panel empty, the head metadata of every public address MUST be identical to today's
  (stage 1 is invisible to a visitor until Don moves values).

**Sitemap (stage 1)**

- **FR-009**: The site's sitemap MUST leave out the address of every published post, page and project marked
  noindex in the panel, and, apart from FR-009a, MUST otherwise list exactly the addresses it lists today.
- **FR-009a**: The site's sitemap MUST leave out the address of every published post, page and project whose panel
  canonical address, resolved as in FR-005, differs from the entry's own public address (on this site or
  another), and MUST NOT list any other address in its place. An entry whose panel canonical names its own
  address stays listed.
- **FR-010**: A failed read of noindex or canonical information MUST fail the sitemap the way a failed read does today (an
  error that is never cached), never a list that silently includes or drops entries.
- **FR-011**: A change to an entry's panel noindex flag or canonical address MUST reach the sitemap no later than any other change to
  that entry reaches it today (the same cache tags and lifetime).
- **FR-012**: Noindex MUST NOT remove an entry from listings, topic and series pages, the feed, reading paths or
  the home page.

**Don's move (stage 2)**

- **FR-013**: The pipeline MUST stop after stage 1 is live and ask Don to move the page and project descriptions
  (14 on production as of the 8 December export) into the SEO panel in the admin, on the preview database and on
  production. No agent signs in to the admin or edits an entry.
- **FR-014**: Stage 3 MUST NOT start until Don confirms stage 2 is done.

**Field removal (stage 3)**

- **FR-015**: `description` and `share_image` MUST be removed from pages and projects (pages 17 → 15 fields,
  projects 19 → 17), by Don running `scripts/operations/model-change.ts remove-field`, on the preview database
  first and on production after the code that no longer reads them is live. The pipeline MUST stop and ask Don
  before each run and MUST NOT run a model change itself.
- **FR-016**: After removal, the code MUST NOT read `description` or `share_image` on pages or projects, and the
  fallbacks become: page description panel → site default; project description panel → `problem` → site
  default; page and project share image panel → site default.
- **FR-017**: The committed model baseline (`seed/seed.json`), the generated types, the model parts of the
  fixtures and `docs/content-model.md` MUST agree with the model after removal, produced by the E0 routine, not
  by hand where the routine generates them.
- **FR-018**: The reading-path `description` field MUST NOT change.

**Tests, docs and record**

- **FR-019**: The seeded test site MUST hold panel values for at least one post, one page and one project
  (including one noindex entry and one whose canonical names a different address), and entries with an empty panel, so stages 1 and 3 are tested against seeded
  content (Principle I). Each test names its layer, at the cheapest layer that can observe the behaviour.
- **FR-020**: `docs/content-model.md` and `docs/writing.md` MUST describe the SEO panel as the place for search
  title, description, share image, canonical address and noindex, what each falls back to, and that noindex
  removes an entry from the sitemap; the stale statements that a page's description is drawn on the page MUST be
  corrected.
- **FR-021**: The E1 row in `docs/complexity-review.md` MUST be updated with what was done, what was found stale
  in the row, and what is left open; the "Not yet verified" bullet on list reads MUST be marked settled.
- **FR-022**: Every public page MUST continue to meet WCAG 2.2 AA (Principle IX); every share image keeps alt
  text, and no visible content changes.

### Key Entities

- **SEO panel values**: per post, page or project; title, description, image, canonical address and a noindex
  flag. Held by EmDash apart from the entry's fields; not revisioned; saving a draft of a published entry puts
  them live (`docs/writing.md`, emdash#4028). Returned only on a single-entry read.
- **Head metadata**: what a page tells search engines and link previews: document and share title, description,
  share image and its alt text, canonical address, robots tag.
- **Sitemap**: the site's own list of public addresses at `/sitemap.xml`.
- **Removed fields**: `description` and `share_image` on pages and on projects.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With every panel empty, 100% of public addresses serve the same head metadata as before stage 1.
- **SC-002**: A value typed in any of the five panel fields of a post, page or project appears in that entry's
  head metadata after publishing, for all three collections.
- **SC-003**: 0 noindex entries and 0 entries whose panel canonical names a different address appear in the
  sitemap, and every other address it listed before still appears.
- **SC-004**: After stage 2, all 14 page and project descriptions read on the live site are unchanged from before
  the move.
- **SC-005**: After stage 3, the content model has 4 fewer fields, and the baseline, types, fixtures and docs
  name none of them.
- **SC-006**: A cached page view still reads no database; an uncached page view adds at most one read, and the
  performance budget passes.
- **SC-007**: The accessibility checks pass on every page template, as before.

## Assumptions

- **"14 descriptions"** comes from the production export of 8 December 2026 recorded in
  `docs/complexity-review.md` ("Checked against production"): 8 pages and 6 projects, with `share_image` empty
  on all 14 entries, so only descriptions move. The tree cannot confirm the count; Don's step works from the
  admin as it is then.
- **The panel is empty in production today**: the export shows no SEO values. If Don finds values already typed
  there, stage 1 makes them take effect, which is the intended behaviour.
- **Posts are in scope for reading** though the row names only pages and projects for removal: the panel is on
  for posts too, and the row's first sentence applies to every collection where it is on. Posts keep all their
  fields.
- **The robots value stays `noindex`**, the form the site uses today, not EmDash's `noindex, nofollow`.
- **The panel can only add `noindex`**: preview environments, drafts and signed previews stay `noindex`.
- **Panel title affects only the document and share title**, never the heading on the page, and keeps the
  site-name suffix.
- **Delivery may be one or two pull requests**; the plan decides. The constraint is the order: stage 1 is live
  before Don's move, Don's move is done before the fields go, and production removal follows the code that no
  longer reads them.
- **Seeding panel values**: EmDash's seed format has no per-entry SEO values (`seed/types.ts` in EmDash 1.7.0),
  so the seeded test site needs another first-party way to set them; the plan names it.
- **The sitemap's noindex and canonical source** is the plan's choice; both values come from the same panel row. A per-entry single-entry read for every sitemap address
  would multiply reads; reading EmDash's private tables adds to what F5 plans to remove. The plan weighs the
  first-party options (Principle III) and states the cost.
- **Purge on a panel-only change** behaves as any save of the entry does today; checking purge is item F3.

### Row claims found stale or incomplete

- "Today's fallbacks" differ per collection (a project falls back to `problem`, a post to `summary` and its
  feature picture); the spec states each.
- The row implies only a page needs a second read; posts and projects are already read by a single-entry read,
  so only pages need it. The sitemap, which is built from list reads, also needs noindex from somewhere, which
  the row does not mention.
- The row does not mention posts, which also have the panel on.
- `docs/writing.md` says the default page template draws the description as the lead line, and
  `docs/content-model.md` says it sits under the heading; no template draws it. `docs/content-model.md` also
  says SEO "is not repeated as fields below", while `description` and `share_image` are exactly that.
- The "Not yet verified" question on list reads is answered: EmDash 1.7.0 returns panel values only on a
  single-entry read.
